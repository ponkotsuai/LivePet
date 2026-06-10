import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { env, requireServerEnv } from "@/lib/env";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { ensureStreamerResources } from "@/lib/streamerSetup";

type TwitchUserResponse = {
  data?: Array<{
    id: string;
    display_name: string;
    profile_image_url?: string;
  }>;
};

type YouTubeChannelResponse = {
  items?: Array<{
    id: string;
    snippet?: {
      title?: string;
      thumbnails?: {
        default?: { url?: string };
        medium?: { url?: string };
        high?: { url?: string };
      };
    };
    statistics?: {
      subscriberCount?: string;
      hiddenSubscriberCount?: boolean;
    };
  }>;
};

async function fetchTwitchUser(providerToken: string) {
  if (!providerToken || !env.twitchClientId) {
    return null;
  }

  const response = await fetch("https://api.twitch.tv/helix/users", {
    headers: {
      Authorization: `Bearer ${providerToken}`,
      "Client-Id": env.twitchClientId
    },
    cache: "no-store"
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as TwitchUserResponse;
  return payload.data?.[0] ?? null;
}

async function fetchOwnYouTubeChannel(providerToken: string) {
  if (!providerToken) {
    return null;
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "snippet,statistics");
  url.searchParams.set("mine", "true");
  url.searchParams.set("maxResults", "1");

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${providerToken}`
    },
    cache: "no-store"
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json().catch(() => ({}))) as YouTubeChannelResponse;
  return payload.items?.[0] ?? null;
}

function parseOptionalCount(value: string | undefined) {
  if (!value) return null;

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function getThumbnail(channel: NonNullable<Awaited<ReturnType<typeof fetchOwnYouTubeChannel>>>) {
  return (
    channel.snippet?.thumbnails?.high?.url ??
    channel.snippet?.thumbnails?.medium?.url ??
    channel.snippet?.thumbnails?.default?.url ??
    null
  );
}

function getString(value: unknown, fallback: string) {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? "/dashboard/twitch";
  const requestedPlatform = normalizeDashboardPlatform(
    next.includes("youtube") ? "youtube" : "twitch"
  );

  if (!code) {
    return NextResponse.redirect(new URL("/?auth_error=missing_code", request.url));
  }

  const redirectUrl = new URL(next, request.url);
  const response = NextResponse.redirect(redirectUrl);
  const supabase = createServerClient(
    requireServerEnv("supabaseUrl"),
    requireServerEnv("supabaseAnonKey"),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        }
      }
    }
  );
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user || !data.session) {
    return NextResponse.redirect(
      new URL(
        `/?auth_error=${encodeURIComponent(error?.message ?? "oauth_failed")}`,
        request.url
      )
    );
  }

  const providerToken = data.session.provider_token ?? "";
  const providerRefreshToken = data.session.provider_refresh_token ?? "";
  const metadata = data.user.user_metadata ?? {};
  const identity = data.user.identities?.find((item) =>
    requestedPlatform === "youtube" ? item.provider === "google" : item.provider === "twitch"
  );
  const identityData = identity?.identity_data ?? {};
  const admin = createAdminSupabaseClient();
  const now = new Date().toISOString();

  if (requestedPlatform === "youtube") {
    const channel = await fetchOwnYouTubeChannel(providerToken);
    const thumbnail = channel ? getThumbnail(channel) : null;
    const displayName =
      channel?.snippet?.title ??
      getString(identityData.name ?? identityData.full_name ?? metadata.name, "YouTube Creator");
    const googleUserId = getString(
      identityData.provider_id ?? identityData.sub ?? metadata.provider_id,
      data.user.id
    );
    const subscriberCount = channel?.statistics?.hiddenSubscriberCount
      ? null
      : parseOptionalCount(channel?.statistics?.subscriberCount);
    const patch: Record<string, string | number | null> = {
      auth_user_id: data.user.id,
      google_user_id: googleUserId,
      primary_platform: "youtube",
      display_name: displayName,
      profile_image_url:
        thumbnail ?? getString(identityData.avatar_url ?? metadata.avatar_url, "") ?? null,
      youtube_channel_id: channel?.id ?? googleUserId,
      youtube_channel_title: displayName,
      youtube_profile_image_url:
        thumbnail ?? getString(identityData.avatar_url ?? metadata.avatar_url, "") ?? null,
      youtube_access_token: providerToken,
      youtube_last_subscriber_count: subscriberCount,
      updated_at: now
    };

    if (providerRefreshToken) {
      patch.youtube_refresh_token = providerRefreshToken;
    }

    const { data: streamer, error: upsertError } = await admin
      .from("streamers")
      .upsert(patch, { onConflict: "auth_user_id" })
      .select("id")
      .single();

    if (upsertError || !streamer) {
      return NextResponse.redirect(
        new URL(
          `/?auth_error=${encodeURIComponent(upsertError?.message ?? "streamer_upsert_failed")}`,
          request.url
        )
      );
    }

    await ensureStreamerResources(streamer.id, "youtube");
    return response;
  }

  const twitchUser = await fetchTwitchUser(providerToken);
  const twitchUserId =
    twitchUser?.id ??
    getString(identityData.provider_id ?? identityData.sub ?? metadata.provider_id, data.user.id);
  const displayName =
    twitchUser?.display_name ??
    getString(identityData.name ?? identityData.full_name ?? metadata.name, "Twitch Streamer");
  const profileImageUrl =
    twitchUser?.profile_image_url ??
    getString(identityData.avatar_url ?? metadata.avatar_url, "");

  const { data: streamer, error: upsertError } = await admin
    .from("streamers")
    .upsert(
      {
        auth_user_id: data.user.id,
        twitch_user_id: twitchUserId,
        primary_platform: "twitch",
        display_name: displayName,
        profile_image_url: profileImageUrl || null,
        access_token: providerToken,
        refresh_token: providerRefreshToken,
        updated_at: now
      },
      {
        onConflict: "auth_user_id"
      }
    )
    .select("id")
    .single();

  if (upsertError || !streamer) {
    return NextResponse.redirect(
      new URL(
        `/?auth_error=${encodeURIComponent(upsertError?.message ?? "streamer_upsert_failed")}`,
        request.url
      )
    );
  }

  await ensureStreamerResources(streamer.id, "twitch");

  return response;
}

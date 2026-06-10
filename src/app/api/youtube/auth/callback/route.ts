import { NextResponse } from "next/server";
import { requireStreamerForRequest } from "@/lib/auth";
import { env } from "@/lib/env";
import { jsonError } from "@/lib/http";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ensureStreamerResources } from "@/lib/streamerSetup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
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

async function exchangeCodeForTokens(code: string, redirectUri: string) {
  if (!env.googleClientId || !env.googleClientSecret) {
    throw new Error("Google OAuth environment variables are missing");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code"
    })
  });

  const payload = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description ?? payload.error ?? "Failed to connect YouTube");
  }

  return payload;
}

async function fetchOwnChannel(accessToken: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "snippet,statistics");
  url.searchParams.set("mine", "true");
  url.searchParams.set("maxResults", "1");

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payload = (await response.json().catch(() => ({}))) as YouTubeChannelResponse;

  if (!response.ok || !payload.items?.[0]) {
    throw new Error("Failed to load YouTube channel");
  }

  return payload.items[0];
}

function parseOptionalCount(value: string | undefined) {
  if (!value) return null;

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const oauthError = url.searchParams.get("error");

    if (oauthError) {
      return jsonError(oauthError, 400);
    }

    if (!code) {
      return jsonError("Missing YouTube OAuth code", 400);
    }

    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const origin = env.appUrl || url.origin;
    const redirectUri = env.googleRedirectUri || `${origin}/api/youtube/auth/callback`;
    const tokens = await exchangeCodeForTokens(code, redirectUri);
    const channel = await fetchOwnChannel(tokens.access_token as string);
    const thumbnail =
      channel.snippet?.thumbnails?.high?.url ??
      channel.snippet?.thumbnails?.medium?.url ??
      channel.snippet?.thumbnails?.default?.url ??
      null;
    const subscriberCount = channel.statistics?.hiddenSubscriberCount
      ? null
      : parseOptionalCount(channel.statistics?.subscriberCount);
    const patch: Record<string, string | number | null> = {
      youtube_channel_id: channel.id,
      youtube_channel_title: channel.snippet?.title ?? "YouTube",
      youtube_profile_image_url: thumbnail,
      youtube_access_token: tokens.access_token as string,
      youtube_last_subscriber_count: subscriberCount,
      updated_at: new Date().toISOString()
    };

    if (tokens.refresh_token) {
      patch.youtube_refresh_token = tokens.refresh_token;
    }

    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .from("streamers")
      .update(patch)
      .eq("id", context.streamer.id);

    if (error) {
      throw error;
    }

    await ensureStreamerResources(context.streamer.id, "youtube");

    return NextResponse.redirect(new URL("/dashboard/youtube?youtube=connected", origin));
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to finish YouTube OAuth",
      500
    );
  }
}

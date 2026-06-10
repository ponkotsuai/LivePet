import { requireAdminForRequest } from "@/lib/adminAuth";
import { env } from "@/lib/env";
import { jsonError, jsonOk } from "@/lib/http";
import {
  DASHBOARD_PLATFORMS,
  getPlatformLabel,
  type DashboardPlatform
} from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ensureStreamerResources } from "@/lib/streamerSetup";
import { getTwitchChatAdapter } from "@/lib/twitchChatManager";
import { getYouTubeLiveAdapter } from "@/lib/youtubeLiveManager";
import type { Pet, PetEvent, PetEvolutionStage, PetSettings, Streamer } from "@/types/domain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StreamerRow = Streamer & {
  access_token?: string | null;
  youtube_access_token?: string | null;
};

function key(streamerId: string, platform: DashboardPlatform) {
  return `${streamerId}:${platform}`;
}

function pickLatestEvents(events: PetEvent[]) {
  const map = new Map<string, PetEvent>();

  for (const event of events) {
    const eventKey = key(event.streamer_id, event.platform);
    if (!map.has(eventKey)) {
      map.set(eventKey, event);
    }
  }

  return map;
}

function pickStageCounts(stages: PetEvolutionStage[]) {
  const map = new Map<string, number>();

  for (const stage of stages) {
    const stageKey = key(stage.streamer_id, stage.platform);
    map.set(stageKey, (map.get(stageKey) ?? 0) + 1);
  }

  return map;
}

function toMapByPlatform<T extends { streamer_id: string; platform: DashboardPlatform }>(
  rows: T[]
) {
  const map = new Map<string, T>();

  for (const row of rows) {
    map.set(key(row.streamer_id, row.platform), row);
  }

  return map;
}

async function ensureVisibleResources(streamers: StreamerRow[]) {
  await Promise.all(
    streamers.flatMap((streamer) =>
      DASHBOARD_PLATFORMS.filter((platform) => {
        if (platform === streamer.primary_platform) return true;
        if (platform === "twitch") return Boolean(streamer.twitch_user_id);
        return Boolean(streamer.youtube_channel_id);
      }).map((platform) => ensureStreamerResources(streamer.id, platform))
    )
  );
}

export async function GET(request: Request) {
  try {
    const context = await requireAdminForRequest();
    if (context.error) {
      return jsonError(context.error, context.status);
    }

    const admin = createAdminSupabaseClient();
    const { data: streamers, error: streamersError } = await admin
      .from("streamers")
      .select(
        [
          "id",
          "auth_user_id",
          "twitch_user_id",
          "google_user_id",
          "primary_platform",
          "display_name",
          "profile_image_url",
          "access_token",
          "youtube_channel_id",
          "youtube_channel_title",
          "youtube_profile_image_url",
          "youtube_access_token",
          "youtube_live_video_id",
          "youtube_live_chat_id",
          "created_at",
          "updated_at"
        ].join(",")
      )
      .order("updated_at", { ascending: false });

    if (streamersError) throw streamersError;

    const streamerRows = (streamers ?? []) as unknown as StreamerRow[];
    await ensureVisibleResources(streamerRows);

    const [
      { data: pets, error: petsError },
      { data: settings, error: settingsError },
      { data: stages, error: stagesError },
      { data: events, error: eventsError }
    ] = await Promise.all([
      admin.from("pets").select("*"),
      admin.from("pet_settings").select("*"),
      admin.from("pet_evolution_stages").select("*"),
      admin
        .from("pet_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500)
    ]);

    if (petsError) throw petsError;
    if (settingsError) throw settingsError;
    if (stagesError) throw stagesError;
    if (eventsError) throw eventsError;

    const origin = env.appUrl || new URL(request.url).origin;
    const petMap = toMapByPlatform((pets ?? []) as Pet[]);
    const settingsMap = toMapByPlatform((settings ?? []) as PetSettings[]);
    const latestEventMap = pickLatestEvents((events ?? []) as PetEvent[]);
    const stageCountMap = pickStageCounts((stages ?? []) as PetEvolutionStage[]);

    const monitors = streamerRows.map((streamer) => {
      const twitchStatus = getTwitchChatAdapter().getStatus(streamer.id);
      const youtubeStatus = getYouTubeLiveAdapter().getStatus(streamer.id);

      return {
        id: streamer.id,
        displayName: streamer.display_name,
        profileImageUrl:
          streamer.profile_image_url || streamer.youtube_profile_image_url || null,
        primaryPlatform: streamer.primary_platform,
        createdAt: streamer.created_at,
        updatedAt: streamer.updated_at,
        twitchUserId: streamer.twitch_user_id,
        youtubeChannelId: streamer.youtube_channel_id,
        youtubeChannelTitle: streamer.youtube_channel_title,
        platforms: DASHBOARD_PLATFORMS.map((platform) => {
          const itemKey = key(streamer.id, platform);
          const pet = petMap.get(itemKey) ?? null;
          const platformSettings = settingsMap.get(itemKey) ?? null;
          const latestEvent = latestEventMap.get(itemKey) ?? null;
          const overlayUrl = platformSettings
            ? `${origin}/overlay/${streamer.id}?platform=${platform}&token=${platformSettings.overlay_token}`
            : null;
          const connected =
            platform === "twitch"
              ? Boolean(streamer.twitch_user_id && streamer.access_token)
              : Boolean(streamer.youtube_channel_id && streamer.youtube_access_token);

          return {
            platform,
            label: getPlatformLabel(platform),
            connected,
            pet,
            settings: platformSettings,
            evolutionStageCount: stageCountMap.get(itemKey) ?? 0,
            latestEvent,
            overlayUrl,
            listenerStatus: platform === "twitch" ? twitchStatus : youtubeStatus
          };
        })
      };
    });

    return jsonOk({ monitors });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to load admin monitors",
      500
    );
  }
}

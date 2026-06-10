import { processPlatformEvent } from "@/lib/eventProcessor";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getValidYouTubeAccessToken } from "@/lib/youtubeTokens";
import { YouTubeAdapter } from "@/platforms/youtube/YouTubeAdapter";

declare global {
  // eslint-disable-next-line no-var
  var __livePetYouTubeAdapter: YouTubeAdapter | undefined;
}

async function getYouTubeCredentials(streamerId: string) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("streamers")
    .select(
      [
        "youtube_channel_id",
        "youtube_channel_title",
        "youtube_live_video_id",
        "youtube_live_chat_id",
        "youtube_last_like_count",
        "youtube_last_subscriber_count"
      ].join(",")
    )
    .eq("id", streamerId)
    .single();

  if (error) {
    throw error;
  }

  const row = data as unknown as {
    youtube_channel_id: string | null;
    youtube_channel_title: string | null;
    youtube_live_video_id: string | null;
    youtube_live_chat_id: string | null;
    youtube_last_like_count: number | null;
    youtube_last_subscriber_count: number | null;
  };

  if (!row.youtube_channel_id) {
    throw new Error("YouTube is not connected. Please connect YouTube from the dashboard.");
  }

  return {
    accessToken: await getValidYouTubeAccessToken(streamerId),
    channelId: row.youtube_channel_id,
    channelTitle: row.youtube_channel_title ?? "YouTube",
    liveVideoId: row.youtube_live_video_id,
    liveChatId: row.youtube_live_chat_id,
    lastLikeCount: row.youtube_last_like_count,
    lastSubscriberCount: row.youtube_last_subscriber_count
  };
}

async function saveYouTubeLiveState(
  streamerId: string,
  patch: {
    liveVideoId?: string | null;
    liveChatId?: string | null;
    lastLikeCount?: number | null;
    lastSubscriberCount?: number | null;
  }
) {
  const admin = createAdminSupabaseClient();
  const updatePatch: Record<string, string | number | null> = {};

  if ("liveVideoId" in patch) {
    updatePatch.youtube_live_video_id = patch.liveVideoId ?? null;
  }

  if ("liveChatId" in patch) {
    updatePatch.youtube_live_chat_id = patch.liveChatId ?? null;
  }

  if ("lastLikeCount" in patch) {
    updatePatch.youtube_last_like_count = patch.lastLikeCount ?? null;
  }

  if ("lastSubscriberCount" in patch) {
    updatePatch.youtube_last_subscriber_count = patch.lastSubscriberCount ?? null;
  }

  if (Object.keys(updatePatch).length === 0) return;

  const { error } = await admin.from("streamers").update(updatePatch).eq("id", streamerId);
  if (error) {
    throw error;
  }
}

export function getYouTubeLiveAdapter() {
  if (!globalThis.__livePetYouTubeAdapter) {
    globalThis.__livePetYouTubeAdapter = new YouTubeAdapter({
      getCredentials: getYouTubeCredentials,
      saveLiveState: saveYouTubeLiveState,
      onEvent: async (event) => {
        await processPlatformEvent(event);
      }
    });
  }

  return globalThis.__livePetYouTubeAdapter;
}

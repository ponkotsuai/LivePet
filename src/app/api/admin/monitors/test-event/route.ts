import { z } from "zod";
import { requireAdminForRequest } from "@/lib/adminAuth";
import { processPlatformEvent } from "@/lib/eventProcessor";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createTestEvent } from "@/lib/testEvents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  streamerId: z.string().uuid(),
  platform: z.enum(["twitch", "youtube"]),
  type: z.enum(["comment", "bits", "follow", "subscribe", "like", "join"])
});

export async function POST(request: Request) {
  try {
    const context = await requireAdminForRequest();
    if (context.error) {
      return jsonError(context.error, context.status);
    }

    const body = bodySchema.parse(await request.json());
    const platform = normalizeDashboardPlatform(body.platform);

    if (platform === "twitch" && (body.type === "like" || body.type === "join")) {
      return jsonError("TwitchにはYouTube専用イベントを送信できません", 422);
    }

    if (platform === "youtube" && (body.type === "bits" || body.type === "subscribe")) {
      return jsonError("YouTubeにはTwitch専用イベントを送信できません", 422);
    }

    const admin = createAdminSupabaseClient();
    const { data: streamer, error: streamerError } = await admin
      .from("streamers")
      .select("id")
      .eq("id", body.streamerId)
      .maybeSingle();

    if (streamerError) throw streamerError;
    if (!streamer) {
      return jsonError("配信者が見つかりません", 404);
    }

    const event = createTestEvent(body.type, body.streamerId, platform);
    const result = await processPlatformEvent(event);

    return jsonOk(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("入力内容を確認してください", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to send admin test event",
      500
    );
  }
}

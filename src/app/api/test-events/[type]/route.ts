import { z } from "zod";
import { requireStreamerForRequest } from "@/lib/auth";
import { processPlatformEvent } from "@/lib/eventProcessor";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { createTestEvent } from "@/lib/testEvents";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  type: z.enum(["comment", "bits", "follow", "subscribe", "like", "join"])
});

const bodySchema = z.object({
  platform: z.enum(["twitch", "youtube"]).optional().default("twitch")
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const { type } = paramsSchema.parse(await params);
    const body = bodySchema.parse(await request.json().catch(() => ({})));
    const platform = normalizeDashboardPlatform(body.platform);

    if (platform === "twitch" && (type === "like" || type === "join")) {
      return jsonError("Twitch画面ではYouTubeイベントを送信できません", 422);
    }

    if (platform === "youtube" && (type === "bits" || type === "subscribe")) {
      return jsonError("YouTube画面ではTwitch専用イベントを送信できません", 422);
    }

    const event = createTestEvent(type, context.streamer.id, platform);
    const result = await processPlatformEvent(event);

    return jsonOk(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("テストイベント種別が正しくありません", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to send test event",
      500
    );
  }
}

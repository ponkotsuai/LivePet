import { z } from "zod";
import { requireStreamerForRequest } from "@/lib/auth";
import { processPlatformEvent } from "@/lib/eventProcessor";
import { jsonError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

const eventSchema = z.object({
  platform: z.enum(["twitch", "youtube", "tiktok", "kick"]),
  type: z.enum(["comment", "bits", "follow", "subscribe", "gift", "like", "join"]),
  streamerId: z.string().uuid(),
  viewerId: z.string().min(1).max(120),
  viewerName: z.string().min(1).max(120),
  message: z.string().max(500).optional(),
  amount: z.number().int().nonnegative().optional(),
  rawPayload: z.record(z.unknown()).optional(),
  occurredAt: z.string().datetime()
});

export async function POST(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const event = eventSchema.parse(await request.json());
    if (event.streamerId !== context.streamer.id) {
      return jsonError("他の配信者のイベントは送信できません", 403);
    }

    const result = await processPlatformEvent(event);
    return jsonOk(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("イベント形式が正しくありません", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to ingest event",
      500
    );
  }
}

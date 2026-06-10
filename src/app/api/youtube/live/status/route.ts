import { requireStreamerForRequest } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { getYouTubeLiveAdapter } from "@/lib/youtubeLiveManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    return jsonOk({
      youtubeStatus: getYouTubeLiveAdapter().getStatus(context.streamer.id)
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to load YouTube status",
      500
    );
  }
}

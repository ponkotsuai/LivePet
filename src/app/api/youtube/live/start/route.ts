import { requireStreamerForRequest } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { getYouTubeLiveAdapter } from "@/lib/youtubeLiveManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const adapter = getYouTubeLiveAdapter();
    await adapter.startListening(context.streamer.id);

    return jsonOk({ ok: true, youtubeStatus: adapter.getStatus(context.streamer.id) });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to start YouTube live listener",
      500
    );
  }
}

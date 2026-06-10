import { requireStreamerForRequest } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { getTwitchChatAdapter } from "@/lib/twitchChatManager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const adapter = getTwitchChatAdapter();
    await adapter.startListening(context.streamer.id);

    return jsonOk({ ok: true, twitchStatus: adapter.getStatus(context.streamer.id) });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Failed to start Twitch chat",
      500
    );
  }
}

import { getTwitchChatAdapter } from "@/lib/twitchChatManager";
import { getYouTubeLiveAdapter } from "@/lib/youtubeLiveManager";
import { requireStreamerForRequest } from "@/lib/auth";
import { env } from "@/lib/env";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ensureStreamerResources } from "@/lib/streamerSetup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getDashboardStateError(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message)
        : "Failed to load dashboard state";

  if (
    message.includes("does not exist") &&
    (message.includes("platform") || message.includes("google_user_id"))
  ) {
    return "Supabaseにプラットフォーム分離用SQLが未反映です。supabase/migrations/20260605_platform_dashboards.sql をSQL Editorで実行してください。";
  }

  return message;
}

export async function GET(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const platform = normalizeDashboardPlatform(new URL(request.url).searchParams.get("platform"));

    await ensureStreamerResources(context.streamer.id, platform);

    const admin = createAdminSupabaseClient();
    const [
      { data: pet, error: petError },
      { data: settings, error: settingsError },
      { data: events, error: eventsError },
      { data: evolutionStages, error: stagesError }
    ] =
      await Promise.all([
        admin
          .from("pets")
          .select("*")
          .eq("streamer_id", context.streamer.id)
          .eq("platform", platform)
          .single(),
        admin
          .from("pet_settings")
          .select("*")
          .eq("streamer_id", context.streamer.id)
          .eq("platform", platform)
          .single(),
        admin
          .from("pet_events")
          .select("*")
          .eq("streamer_id", context.streamer.id)
          .eq("platform", platform)
          .order("created_at", { ascending: false })
          .limit(8),
        admin
          .from("pet_evolution_stages")
          .select("*")
          .eq("streamer_id", context.streamer.id)
          .eq("platform", platform)
          .order("stage_order", { ascending: true })
      ]);

    if (petError) throw petError;
    if (settingsError) throw settingsError;
    if (eventsError) throw eventsError;
    if (stagesError) throw stagesError;

    const origin = env.appUrl || new URL(request.url).origin;
    const overlayUrl = `${origin}/overlay/${context.streamer.id}?platform=${platform}&token=${settings.overlay_token}`;
    const twitchStatus = getTwitchChatAdapter().getStatus(context.streamer.id);
    const youtubeStatus = getYouTubeLiveAdapter().getStatus(context.streamer.id);

    return jsonOk({
      platform,
      streamer: context.streamer,
      pet,
      settings,
      evolutionStages: evolutionStages ?? [],
      events: events ?? [],
      overlayUrl,
      twitchStatus,
      youtubeStatus
    });
  } catch (error) {
    return jsonError(getDashboardStateError(error), 500);
  }
}

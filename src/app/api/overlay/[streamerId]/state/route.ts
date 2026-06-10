import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({
  streamerId: z.string().uuid()
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ streamerId: string }> }
) {
  try {
    const { streamerId } = paramsSchema.parse(await params);
    const token = new URL(request.url).searchParams.get("token");

    if (!token) {
      return jsonError("overlay_token が必要です", 401);
    }

    const admin = createAdminSupabaseClient();
    const { data: settings, error: settingsError } = await admin
      .from("pet_settings")
      .select("*")
      .eq("streamer_id", streamerId)
      .eq("overlay_token", token)
      .maybeSingle();

    if (settingsError) throw settingsError;
    if (!settings) {
      return jsonError("OBS URLが正しくありません", 403);
    }
    const platform = settings.platform === "youtube" ? "youtube" : "twitch";

    const [
      { data: pet, error: petError },
      { data: events, error: eventsError },
      { data: evolutionStages, error: stagesError }
    ] =
      await Promise.all([
        admin
          .from("pets")
          .select("*")
          .eq("streamer_id", streamerId)
          .eq("platform", platform)
          .single(),
        admin
          .from("pet_events")
          .select("*")
          .eq("streamer_id", streamerId)
          .eq("platform", platform)
          .order("created_at", { ascending: false })
          .limit(6),
        admin
          .from("pet_evolution_stages")
          .select("*")
          .eq("streamer_id", streamerId)
          .eq("platform", platform)
          .order("stage_order", { ascending: true })
      ]);

    if (petError) throw petError;
    if (eventsError) throw eventsError;
    if (stagesError) throw stagesError;

    return jsonOk({
      pet,
      evolutionStages: evolutionStages ?? [],
      settings: {
        platform,
        overlay_token: settings.overlay_token,
        effects_enabled: settings.effects_enabled,
        event_background_enabled: settings.event_background_enabled ?? true,
        obs_width: settings.obs_width,
        obs_height: settings.obs_height,
        display_position: settings.display_position
      },
      events: events ?? []
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("URLが正しくありません", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to load overlay",
      500
    );
  }
}

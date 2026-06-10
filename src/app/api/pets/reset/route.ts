import { z } from "zod";
import { requireStreamerForRequest } from "@/lib/auth";
import { DEFAULT_PET_NAME } from "@/lib/defaults";
import { normalizeEvolutionStages } from "@/lib/evolutionStages";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const resetSchema = z.object({
  platform: z.enum(["twitch", "youtube"]).optional().default("twitch"),
  mode: z.enum(["exp", "full"]).default("exp")
});

export async function POST(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const body = resetSchema.parse(await request.json().catch(() => ({})));
    const platform = normalizeDashboardPlatform(body.platform);
    const admin = createAdminSupabaseClient();
    const now = new Date().toISOString();
    const { data: stages, error: stagesError } = await admin
      .from("pet_evolution_stages")
      .select("*")
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform)
      .order("stage_order", { ascending: true });

    if (stagesError) throw stagesError;

    const firstStage = normalizeEvolutionStages(stages)[0];
    const petUpdate =
      body.mode === "full"
        ? {
            name: DEFAULT_PET_NAME,
            exp: 0,
            level: 1,
            stage: firstStage.stage_order,
            current_skin: firstStage.image_key,
            updated_at: now
          }
        : {
            exp: 0,
            level: 1,
            stage: firstStage.stage_order,
            current_skin: firstStage.image_key,
            updated_at: now
          };

    const { error: petError } = await admin
      .from("pets")
      .update(petUpdate)
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform);

    if (petError) throw petError;

    if (body.mode === "full") {
      const [{ error: contributionError }, { error: eventError }] = await Promise.all([
        admin
          .from("viewer_contributions")
          .delete()
          .eq("streamer_id", context.streamer.id)
          .eq("viewer_platform", platform),
        admin
          .from("pet_events")
          .delete()
          .eq("streamer_id", context.streamer.id)
          .eq("platform", platform)
      ]);

      if (contributionError) throw contributionError;
      if (eventError) throw eventError;
    }

    const { error: eventInsertError } = await admin.from("pet_events").insert({
      streamer_id: context.streamer.id,
      platform,
      event_type: body.mode === "full" ? "pet_initialized" : "exp_reset",
      viewer_name: null,
      exp_amount: 0,
      message: body.mode === "full" ? "ペットを初期化しました" : "EXPをリセットしました",
      raw_payload: { source: "dashboard-reset" }
    });

    if (eventInsertError) throw eventInsertError;

    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("リセット形式が正しくありません", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to reset pet",
      500
    );
  }
}

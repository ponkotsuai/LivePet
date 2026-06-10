import { z } from "zod";
import { requireAdminForRequest } from "@/lib/adminAuth";
import { DEFAULT_SETTINGS } from "@/lib/defaults";
import { DEFAULT_EVOLUTION_STAGES } from "@/lib/evolutionStages";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { applyEventToPet } from "@/lib/petEngine";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ensureStreamerResources } from "@/lib/streamerSetup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  streamerId: z.string().uuid(),
  platform: z.enum(["twitch", "youtube"])
});

export async function POST(request: Request) {
  try {
    const context = await requireAdminForRequest();
    if (context.error) {
      return jsonError(context.error, context.status);
    }

    const body = bodySchema.parse(await request.json());
    const platform = normalizeDashboardPlatform(body.platform);
    const admin = createAdminSupabaseClient();
    const now = new Date().toISOString();

    const { data: streamer, error: streamerError } = await admin
      .from("streamers")
      .select("id")
      .eq("id", body.streamerId)
      .maybeSingle();

    if (streamerError) throw streamerError;
    if (!streamer) {
      return jsonError("配信者が見つかりません", 404);
    }

    await ensureStreamerResources(body.streamerId, platform);

    const { data: adminStreamer } = await admin
      .from("streamers")
      .select("id")
      .eq("auth_user_id", context.user?.id)
      .maybeSingle();

    const [
      { data: sourceSettings },
      { data: sourceStages },
      { data: sourcePet }
    ] =
      adminStreamer?.id
        ? await Promise.all([
            admin
              .from("pet_settings")
              .select("*")
              .eq("streamer_id", adminStreamer.id)
              .eq("platform", platform)
              .maybeSingle(),
            admin
              .from("pet_evolution_stages")
              .select("*")
              .eq("streamer_id", adminStreamer.id)
              .eq("platform", platform)
              .order("stage_order", { ascending: true }),
            admin
              .from("pets")
              .select("name")
              .eq("streamer_id", adminStreamer.id)
              .eq("platform", platform)
              .maybeSingle()
          ])
        : [
            { data: null },
            { data: null },
            { data: null }
          ];

    const settingsTemplate = sourceSettings
      ? {
          comment_exp: sourceSettings.comment_exp,
          first_comment_exp: sourceSettings.first_comment_exp,
          bits_exp_rate: sourceSettings.bits_exp_rate,
          follow_exp: sourceSettings.follow_exp,
          sub_exp: sourceSettings.sub_exp,
          like_exp: sourceSettings.like_exp ?? DEFAULT_SETTINGS.like_exp,
          effects_enabled: sourceSettings.effects_enabled,
          event_background_enabled:
            sourceSettings.event_background_enabled ?? DEFAULT_SETTINGS.event_background_enabled,
          obs_width: sourceSettings.obs_width,
          obs_height: sourceSettings.obs_height,
          display_position: sourceSettings.display_position
        }
      : DEFAULT_SETTINGS;

    const evolutionTemplate =
      sourceStages && sourceStages.length > 0
        ? sourceStages.map((stage) => ({
            stage_order: stage.stage_order,
            name: stage.name,
            required_level: stage.required_level,
            required_exp: stage.required_exp,
            image_key: stage.image_key,
            image_path: stage.image_path
          }))
        : DEFAULT_EVOLUTION_STAGES;

    const { error: settingsError } = await admin
      .from("pet_settings")
      .update({
        ...settingsTemplate,
        updated_at: now
      })
      .eq("streamer_id", body.streamerId)
      .eq("platform", platform);

    if (settingsError) throw settingsError;

    await admin
      .from("pet_evolution_stages")
      .delete()
      .eq("streamer_id", body.streamerId)
      .eq("platform", platform);

    const { data: savedStages, error: stagesError } = await admin
      .from("pet_evolution_stages")
      .insert(
        evolutionTemplate.map((stage) => ({
          streamer_id: body.streamerId,
          platform,
          stage_order: stage.stage_order,
          name: stage.name,
          required_level: stage.required_level,
          required_exp: stage.required_exp,
          image_key: stage.image_key,
          image_path: stage.image_path
        }))
      )
      .select("*")
      .order("stage_order", { ascending: true });

    if (stagesError) throw stagesError;

    const { data: pet, error: petError } = await admin
      .from("pets")
      .select("id, exp, level, stage, current_skin")
      .eq("streamer_id", body.streamerId)
      .eq("platform", platform)
      .single();

    if (petError) throw petError;

    if (sourcePet?.name) {
      const { error: petNameError } = await admin
        .from("pets")
        .update({ name: sourcePet.name, updated_at: now })
        .eq("id", pet.id);

      if (petNameError) throw petNameError;
    }

    const nextPet = applyEventToPet(pet, 0, savedStages);
    const { error: petUpdateError } = await admin
      .from("pets")
      .update({
        level: nextPet.level,
        stage: nextPet.stage,
        current_skin: nextPet.current_skin,
        updated_at: now
      })
      .eq("id", pet.id);

    if (petUpdateError) throw petUpdateError;

    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("入力内容を確認してください", 422, error.flatten());
    }

    return jsonError(
      error instanceof Error ? error.message : "Failed to apply monitor template",
      500
    );
  }
}

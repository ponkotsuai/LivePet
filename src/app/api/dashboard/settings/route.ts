import { z } from "zod";
import { requireStreamerForRequest } from "@/lib/auth";
import { applyEventToPet, getExpForLevel } from "@/lib/petEngine";
import { jsonError, jsonOk } from "@/lib/http";
import { normalizeDashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const evolutionStageSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(40),
  requiredLevel: z.coerce.number().int().min(1).max(20),
  imageKey: z.string().trim().min(1).max(80),
  imagePath: z.string().trim().max(240).optional().default("")
});

const settingsSchema = z.object({
  platform: z.enum(["twitch", "youtube"]).optional().default("twitch"),
  petName: z.string().trim().min(1).max(24),
  commentExp: z.coerce.number().int().min(0).max(999),
  firstCommentExp: z.coerce.number().int().min(0).max(999),
  bitsExpRate: z.coerce.number().int().min(0).max(999),
  followExp: z.coerce.number().int().min(0).max(9999),
  subExp: z.coerce.number().int().min(0).max(99999),
  likeExp: z.coerce.number().int().min(0).max(9999).optional().default(1),
  effectsEnabled: z.boolean(),
  eventBackgroundEnabled: z.boolean(),
  obsWidth: z.coerce.number().int().min(200).max(1000),
  obsHeight: z.coerce.number().int().min(160).max(800),
  displayPosition: z.string().trim().min(1).max(40),
  evolutionStages: z
    .array(evolutionStageSchema)
    .min(1)
    .max(20)
    .refine((stages) => stages.some((stage) => stage.requiredLevel === 1), {
      message: "At least one evolution stage must start at Lv.1"
    })
});

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === "object") {
    const maybeError = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    const parts = [
      maybeError.message,
      maybeError.details,
      maybeError.hint,
      maybeError.code
    ]
      .filter((part): part is string => typeof part === "string" && part.length > 0);

    if (parts.length > 0) {
      return parts.join(" ");
    }
  }

  return fallback;
}

function toError(error: unknown, fallback: string) {
  return new Error(getErrorMessage(error, fallback));
}

function isMissingColumnError(error: unknown, columnName: string) {
  return getErrorMessage(error, "").toLowerCase().includes(columnName.toLowerCase());
}

export async function POST(request: Request) {
  try {
    const context = await requireStreamerForRequest();
    if (context.error || !context.streamer) {
      return jsonError(context.error ?? "Unauthorized", context.status);
    }

    const body = settingsSchema.parse(await request.json());
    const platform = normalizeDashboardPlatform(body.platform);
    const admin = createAdminSupabaseClient();
    const now = new Date().toISOString();
    const evolutionStages = [...body.evolutionStages]
      .sort((a, b) => a.requiredLevel - b.requiredLevel)
      .map((stage, index) => ({
        streamer_id: context.streamer.id,
        platform,
        stage_order: index + 1,
        name: stage.name,
        required_level: stage.requiredLevel,
        required_exp: getExpForLevel(stage.requiredLevel),
        image_key: stage.imageKey,
        image_path: stage.imagePath || `/pets/default/${stage.imageKey}.png`
      }));

    const { error: petError } = await admin
      .from("pets")
      .update({ name: body.petName, updated_at: now })
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform);

    if (petError) throw toError(petError, "Failed to save pet");

    const settingsPatch = {
      comment_exp: body.commentExp,
      first_comment_exp: body.firstCommentExp,
      bits_exp_rate: body.bitsExpRate,
      follow_exp: body.followExp,
      sub_exp: body.subExp,
      like_exp: body.likeExp,
      effects_enabled: body.effectsEnabled,
      event_background_enabled: body.eventBackgroundEnabled,
      obs_width: body.obsWidth,
      obs_height: body.obsHeight,
      display_position: body.displayPosition,
      updated_at: now
    };

    let safeSettingsPatch: Record<string, unknown> = settingsPatch;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { error: settingsError } = await admin
        .from("pet_settings")
        .update(safeSettingsPatch)
        .eq("streamer_id", context.streamer.id)
        .eq("platform", platform);

      if (!settingsError) break;

      if (
        isMissingColumnError(settingsError, "event_background_enabled") &&
        "event_background_enabled" in safeSettingsPatch
      ) {
        const { event_background_enabled: _eventBackgroundEnabled, ...fallbackPatch } =
          safeSettingsPatch;
        safeSettingsPatch = fallbackPatch;
        continue;
      }

      if (isMissingColumnError(settingsError, "like_exp") && "like_exp" in safeSettingsPatch) {
        const { like_exp: _likeExp, ...fallbackPatch } = safeSettingsPatch;
        safeSettingsPatch = fallbackPatch;
        continue;
      }

      throw toError(settingsError, "Failed to save settings");
    }

    for (const stage of evolutionStages) {
      const { data: existingStage, error: readStageError } = await admin
        .from("pet_evolution_stages")
        .select("id")
        .eq("streamer_id", context.streamer.id)
        .eq("platform", platform)
        .eq("stage_order", stage.stage_order)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (readStageError) {
        throw toError(readStageError, "Failed to read evolution stage");
      }

      if (existingStage?.id) {
        const { error: updateStageError } = await admin
          .from("pet_evolution_stages")
          .update({
            name: stage.name,
            required_level: stage.required_level,
            required_exp: stage.required_exp,
            image_key: stage.image_key,
            image_path: stage.image_path,
            updated_at: now
          })
          .eq("id", existingStage.id);

        if (updateStageError) {
          throw toError(updateStageError, "Failed to update evolution stage");
        }
      } else {
        const { error: insertStageError } = await admin
          .from("pet_evolution_stages")
          .insert(stage);

        if (insertStageError) {
          throw toError(insertStageError, "Failed to create evolution stage");
        }
      }
    }

    const { error: deleteExtraStagesError } = await admin
      .from("pet_evolution_stages")
      .delete()
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform)
      .gt("stage_order", evolutionStages.length);

    if (deleteExtraStagesError) {
      throw toError(deleteExtraStagesError, "Failed to delete extra evolution stages");
    }

    const { data: savedStages, error: readStagesError } = await admin
      .from("pet_evolution_stages")
      .select("*")
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform)
      .order("stage_order", { ascending: true });

    if (readStagesError) throw toError(readStagesError, "Failed to read evolution stages");

    const { data: pet, error: petReadError } = await admin
      .from("pets")
      .select("id, exp, level, stage, current_skin")
      .eq("streamer_id", context.streamer.id)
      .eq("platform", platform)
      .single();

    if (petReadError) throw toError(petReadError, "Failed to read pet");

    const nextPet = applyEventToPet(pet, 0, savedStages);
    const { error: petStageError } = await admin
      .from("pets")
      .update({
        level: nextPet.level,
        stage: nextPet.stage,
        current_skin: nextPet.current_skin,
        updated_at: now
      })
      .eq("id", pet.id);

    if (petStageError) throw toError(petStageError, "Failed to update pet stage");

    return jsonOk({ ok: true, evolutionStages: savedStages });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError("入力値を確認してください", 422, error.flatten());
    }

    return jsonError(
      getErrorMessage(error, "Failed to save settings"),
      500
    );
  }
}

import { createOverlayToken, DEFAULT_PET_NAME, DEFAULT_SETTINGS } from "@/lib/defaults";
import { DEFAULT_EVOLUTION_STAGES } from "@/lib/evolutionStages";
import type { DashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message);
  }

  return "";
}

function isMissingColumnError(error: unknown, columnName: string) {
  return getErrorMessage(error).toLowerCase().includes(columnName.toLowerCase());
}

export async function ensureStreamerResources(
  streamerId: string,
  platform: DashboardPlatform = "twitch"
) {
  const admin = createAdminSupabaseClient();

  const { data: pet, error: petReadError } = await admin
    .from("pets")
    .select("id")
    .eq("streamer_id", streamerId)
    .eq("platform", platform)
    .maybeSingle();

  if (petReadError) {
    throw petReadError;
  }

  if (!pet) {
    const { error } = await admin.from("pets").insert({
      streamer_id: streamerId,
      platform,
      name: DEFAULT_PET_NAME,
      level: 1,
      exp: 0,
      stage: 1,
      current_skin: "egg"
    });

    if (error) {
      throw error;
    }
  }

  const { data: settings, error: settingsReadError } = await admin
    .from("pet_settings")
    .select("id")
    .eq("streamer_id", streamerId)
    .eq("platform", platform)
    .maybeSingle();

  if (settingsReadError) {
    throw settingsReadError;
  }

  if (!settings) {
    let settingsInsert: Record<string, unknown> = {
      streamer_id: streamerId,
      platform,
      ...DEFAULT_SETTINGS,
      overlay_token: createOverlayToken()
    };

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const { error } = await admin.from("pet_settings").insert(settingsInsert);

      if (!error) {
        break;
      }

      if (
        isMissingColumnError(error, "event_background_enabled") &&
        "event_background_enabled" in settingsInsert
      ) {
        const { event_background_enabled: _eventBackgroundEnabled, ...fallback } =
          settingsInsert;
        settingsInsert = fallback;
        continue;
      }

      if (isMissingColumnError(error, "like_exp") && "like_exp" in settingsInsert) {
        const { like_exp: _likeExp, ...fallback } = settingsInsert;
        settingsInsert = fallback;
        continue;
      }

      throw error;
    }
  }

  const { data: stages, error: stagesReadError } = await admin
    .from("pet_evolution_stages")
    .select("id")
    .eq("streamer_id", streamerId)
    .eq("platform", platform)
    .limit(1);

  if (stagesReadError) {
    throw stagesReadError;
  }

  if (!stages || stages.length === 0) {
    const { error } = await admin.from("pet_evolution_stages").insert(
      DEFAULT_EVOLUTION_STAGES.map((stage) => ({
        streamer_id: streamerId,
        platform,
        stage_order: stage.stage_order,
        name: stage.name,
        required_level: stage.required_level,
        required_exp: stage.required_exp,
        image_key: stage.image_key,
        image_path: stage.image_path
      }))
    );

    if (error) {
      throw error;
    }
  }
}

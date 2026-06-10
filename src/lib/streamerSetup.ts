import { createOverlayToken, DEFAULT_PET_NAME, DEFAULT_SETTINGS } from "@/lib/defaults";
import { env } from "@/lib/env";
import { DEFAULT_EVOLUTION_STAGES, type EvolutionStageConfig } from "@/lib/evolutionStages";
import type { DashboardPlatform } from "@/lib/platformDashboard";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { PetSettings } from "@/types/domain";

type SettingsTemplate = Pick<
  PetSettings,
  | "comment_exp"
  | "first_comment_exp"
  | "bits_exp_rate"
  | "follow_exp"
  | "sub_exp"
  | "like_exp"
  | "effects_enabled"
  | "event_background_enabled"
  | "obs_width"
  | "obs_height"
  | "display_position"
>;

type StreamerResourceTemplate = {
  petName?: string;
  settings?: SettingsTemplate;
  stages?: EvolutionStageConfig[];
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function getTemplateAdminEmails() {
  return env.adminEmails
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
}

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

async function findTemplateStreamerId(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  targetStreamerId: string,
  platform: DashboardPlatform
) {
  const adminEmails = getTemplateAdminEmails();
  if (adminEmails.length === 0) {
    return null;
  }

  const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000
  });

  if (usersError) {
    console.warn("Failed to load template admin users", usersError.message);
    return null;
  }

  const usersByEmail = new Map(
    (usersData.users ?? [])
      .filter((user) => user.email)
      .map((user) => [normalizeEmail(user.email ?? ""), user.id])
  );

  const adminUserIds = adminEmails
    .map((email) => usersByEmail.get(email))
    .filter((id): id is string => Boolean(id));

  if (adminUserIds.length === 0) {
    return null;
  }

  const { data: streamers, error: streamersError } = await admin
    .from("streamers")
    .select("id, auth_user_id")
    .in("auth_user_id", adminUserIds)
    .neq("id", targetStreamerId);

  if (streamersError) {
    console.warn("Failed to load template streamers", streamersError.message);
    return null;
  }

  const streamersByAuthUserId = new Map(
    (streamers ?? []).map((streamer) => [streamer.auth_user_id, streamer.id])
  );

  for (const userId of adminUserIds) {
    const streamerId = streamersByAuthUserId.get(userId);
    if (!streamerId) continue;

    const { data: settings, error: settingsError } = await admin
      .from("pet_settings")
      .select("id")
      .eq("streamer_id", streamerId)
      .eq("platform", platform)
      .maybeSingle();

    if (settingsError) {
      console.warn("Failed to load template settings", settingsError.message);
      continue;
    }

    if (settings) {
      return streamerId;
    }
  }

  return null;
}

async function loadStreamerResourceTemplate(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  targetStreamerId: string,
  platform: DashboardPlatform
): Promise<StreamerResourceTemplate | null> {
  const templateStreamerId = await findTemplateStreamerId(admin, targetStreamerId, platform);
  if (!templateStreamerId) {
    return null;
  }

  const [{ data: sourcePet }, { data: sourceSettings }, { data: sourceStages }] =
    await Promise.all([
      admin
        .from("pets")
        .select("name")
        .eq("streamer_id", templateStreamerId)
        .eq("platform", platform)
        .maybeSingle(),
      admin
        .from("pet_settings")
        .select("*")
        .eq("streamer_id", templateStreamerId)
        .eq("platform", platform)
        .maybeSingle(),
      admin
        .from("pet_evolution_stages")
        .select("*")
        .eq("streamer_id", templateStreamerId)
        .eq("platform", platform)
        .order("stage_order", { ascending: true })
    ]);

  return {
    petName: sourcePet?.name,
    settings: sourceSettings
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
      : undefined,
    stages:
      sourceStages && sourceStages.length > 0
        ? sourceStages.map((stage) => ({
            stage_order: stage.stage_order,
            name: stage.name,
            required_level: stage.required_level,
            required_exp: stage.required_exp,
            image_key: stage.image_key,
            image_path: stage.image_path
          }))
        : undefined
  };
}

export async function ensureStreamerResources(
  streamerId: string,
  platform: DashboardPlatform = "twitch"
) {
  const admin = createAdminSupabaseClient();
  let templatePromise: Promise<StreamerResourceTemplate | null> | null = null;

  function getTemplate() {
    templatePromise ??= loadStreamerResourceTemplate(admin, streamerId, platform);
    return templatePromise;
  }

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
    const template = await getTemplate();
    const stagesTemplate = template?.stages?.length ? template.stages : DEFAULT_EVOLUTION_STAGES;
    const initialStage = stagesTemplate[0] ?? DEFAULT_EVOLUTION_STAGES[0];

    const { error } = await admin.from("pets").insert({
      streamer_id: streamerId,
      platform,
      name: template?.petName ?? DEFAULT_PET_NAME,
      level: 1,
      exp: 0,
      stage: 1,
      current_skin: initialStage.image_key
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
    const template = await getTemplate();
    const settingsTemplate = template?.settings ?? DEFAULT_SETTINGS;
    let settingsInsert: Record<string, unknown> = {
      streamer_id: streamerId,
      platform,
      ...settingsTemplate,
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
    const template = await getTemplate();
    const stagesTemplate = template?.stages?.length ? template.stages : DEFAULT_EVOLUTION_STAGES;
    const { error } = await admin.from("pet_evolution_stages").insert(
      stagesTemplate.map((stage) => ({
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

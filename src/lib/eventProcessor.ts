import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  applyEventToPet,
  calculateExp,
  getEventMessage,
  getLevelFromExp
} from "@/lib/petEngine";
import type { DashboardPlatform } from "@/lib/platformDashboard";
import type { PlatformEvent } from "@/platforms/types";
import type {
  Pet,
  PetEvent,
  PetEvolutionStage,
  PetSettings,
  ViewerContribution
} from "@/types/domain";

function slimRawPayload(event: PlatformEvent) {
  return {
    platform: event.platform,
    type: event.type,
    amount: event.amount ?? null,
    message: event.message?.slice(0, 240) ?? null,
    occurredAt: event.occurredAt
  };
}

function getEventPlatform(event: PlatformEvent): DashboardPlatform {
  if (event.platform !== "twitch" && event.platform !== "youtube") {
    throw new Error(`${event.platform} events are not enabled yet`);
  }

  return event.platform;
}

async function getCurrentState(streamerId: string, platform: DashboardPlatform) {
  const admin = createAdminSupabaseClient();

  const [
    { data: pet, error: petError },
    { data: settings, error: settingsError },
    { data: evolutionStages, error: stagesError }
  ] =
    await Promise.all([
      admin
        .from("pets")
        .select("*")
        .eq("streamer_id", streamerId)
        .eq("platform", platform)
        .maybeSingle(),
      admin
        .from("pet_settings")
        .select("*")
        .eq("streamer_id", streamerId)
        .eq("platform", platform)
        .maybeSingle(),
      admin
        .from("pet_evolution_stages")
        .select("*")
        .eq("streamer_id", streamerId)
        .eq("platform", platform)
        .order("stage_order", { ascending: true })
    ]);

  if (petError) throw petError;
  if (settingsError) throw settingsError;
  if (stagesError) throw stagesError;
  if (!pet) throw new Error("Pet is not initialized");
  if (!settings) throw new Error("Pet settings are not initialized");

  return {
    admin,
    pet: pet as Pet,
    settings: settings as PetSettings,
    evolutionStages: evolutionStages as PetEvolutionStage[]
  };
}

async function upsertContribution(
  event: PlatformEvent,
  expAmount: number,
  isFirstComment: boolean
) {
  const admin = createAdminSupabaseClient();
  const now = event.occurredAt;

  const { data: existing, error: readError } = await admin
    .from("viewer_contributions")
    .select("*")
    .eq("streamer_id", event.streamerId)
    .eq("viewer_platform", event.platform)
    .eq("viewer_id", event.viewerId)
    .maybeSingle();

  if (readError) {
    throw readError;
  }

  const next = {
    streamer_id: event.streamerId,
    viewer_platform: event.platform,
    viewer_id: event.viewerId,
    viewer_name: event.viewerName,
    total_comments: (existing?.total_comments ?? 0) + (event.type === "comment" ? 1 : 0),
    total_exp: (existing?.total_exp ?? 0) + expAmount,
    total_bits: (existing?.total_bits ?? 0) + (event.type === "bits" ? event.amount ?? 0 : 0),
    first_seen_at: existing?.first_seen_at ?? now,
    last_seen_at: now
  };

  const { error: upsertError } = await admin.from("viewer_contributions").upsert(next, {
    onConflict: "streamer_id,viewer_platform,viewer_id"
  });

  if (upsertError) {
    throw upsertError;
  }

  return {
    contribution: next as ViewerContribution,
    isFirstComment
  };
}

export async function isFirstCommentForViewer(event: PlatformEvent) {
  if (event.type !== "comment") {
    return false;
  }

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("viewer_contributions")
    .select("total_comments")
    .eq("streamer_id", event.streamerId)
    .eq("viewer_platform", event.platform)
    .eq("viewer_id", event.viewerId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return !data || (data.total_comments ?? 0) === 0;
}

export async function processPlatformEvent(event: PlatformEvent) {
  const platform = getEventPlatform(event);
  const { admin, pet, settings, evolutionStages } = await getCurrentState(
    event.streamerId,
    platform
  );
  const isFirstComment = await isFirstCommentForViewer(event);
  const expAmount = calculateExp(event, settings, { isFirstComment });
  const nextPet = applyEventToPet(pet, expAmount, evolutionStages);
  const message = getEventMessage(event, expAmount);
  const eventTimestamp = Date.now();

  await upsertContribution(event, expAmount, isFirstComment);

  const { data: updatedPet, error: petUpdateError } = await admin
    .from("pets")
    .update({
      exp: nextPet.exp,
      level: nextPet.level,
      stage: nextPet.stage,
      current_skin: nextPet.current_skin,
      updated_at: new Date(eventTimestamp).toISOString()
    })
    .eq("id", pet.id)
    .select("*")
    .single();

  if (petUpdateError) {
    throw petUpdateError;
  }

  const { data: insertedEvent, error: eventInsertError } = await admin
    .from("pet_events")
    .insert({
      streamer_id: event.streamerId,
      platform,
      event_type: event.type,
      viewer_name: event.viewerName,
      exp_amount: expAmount,
      message,
      raw_payload: slimRawPayload(event),
      created_at: new Date(eventTimestamp).toISOString()
    })
    .select("*")
    .single();

  if (eventInsertError) {
    throw eventInsertError;
  }

  const milestoneEvents: Array<Partial<PetEvent>> = [];

  if (nextPet.leveledUp) {
    milestoneEvents.push({
      streamer_id: event.streamerId,
      platform,
      event_type: "level_up",
      viewer_name: event.viewerName,
      exp_amount: 0,
      message: `ペットがLv${getLevelFromExp(nextPet.exp)}に成長！`,
      raw_payload: slimRawPayload(event),
      created_at: new Date(eventTimestamp + 1).toISOString()
    });
  }

  if (nextPet.evolved) {
    milestoneEvents.push({
      streamer_id: event.streamerId,
      platform,
      event_type: "evolution",
      viewer_name: event.viewerName,
      exp_amount: 0,
      message: `ペットが${nextPet.evolutionStage.name}に進化！`,
      raw_payload: slimRawPayload(event),
      created_at: new Date(eventTimestamp + 2).toISOString()
    });
  }

  if (milestoneEvents.length > 0) {
    const { error: milestoneError } = await admin.from("pet_events").insert(milestoneEvents);
    if (milestoneError) {
      throw milestoneError;
    }
  }

  return {
    pet: updatedPet as Pet,
    event: insertedEvent as PetEvent,
    expAmount,
    leveledUp: nextPet.leveledUp,
    evolved: nextPet.evolved
  };
}

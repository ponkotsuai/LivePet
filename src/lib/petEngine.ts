import {
  getEvolutionStageForLevel,
  getNextEvolutionProgress,
  type EvolutionStageConfig
} from "@/lib/evolutionStages";
import type { PlatformEvent } from "@/platforms/types";
import type { Pet, PetSettings } from "@/types/domain";

export const LEVEL_THRESHOLDS = [
  { level: 1, exp: 0 },
  { level: 2, exp: 100 },
  { level: 3, exp: 300 },
  { level: 4, exp: 700 },
  { level: 5, exp: 1500 },
  { level: 6, exp: 2500 },
  { level: 7, exp: 4000 },
  { level: 8, exp: 6000 },
  { level: 9, exp: 8500 },
  { level: 10, exp: 12000 },
  { level: 11, exp: 16000 },
  { level: 12, exp: 21000 },
  { level: 13, exp: 27000 },
  { level: 14, exp: 34000 },
  { level: 15, exp: 42000 },
  { level: 16, exp: 51000 },
  { level: 17, exp: 61000 },
  { level: 18, exp: 73000 },
  { level: 19, exp: 86000 },
  { level: 20, exp: 100000 }
] as const;

export function calculateExp(
  event: PlatformEvent,
  settings: Pick<
    PetSettings,
    | "comment_exp"
    | "first_comment_exp"
    | "bits_exp_rate"
    | "follow_exp"
    | "sub_exp"
    | "like_exp"
  >,
  options: { isFirstComment?: boolean } = {}
) {
  const amount = Math.max(1, event.amount ?? 1);

  switch (event.type) {
    case "comment":
      return options.isFirstComment ? settings.first_comment_exp : settings.comment_exp;
    case "bits": {
      const bits = Math.max(0, event.amount ?? 0);
      return Math.floor(bits / 10) * settings.bits_exp_rate;
    }
    case "follow":
      return amount * settings.follow_exp;
    case "subscribe":
    case "join":
      return amount * settings.sub_exp;
    case "gift":
      return Math.max(settings.sub_exp, amount * settings.sub_exp);
    case "like":
      return amount * (settings.like_exp ?? 1);
    default:
      return 0;
  }
}

export function getLevelFromExp(exp: number) {
  const normalizedExp = Math.max(0, exp);
  return LEVEL_THRESHOLDS.reduce((currentLevel, threshold) => {
    return normalizedExp >= threshold.exp ? threshold.level : currentLevel;
  }, 1);
}

export function getLevelProgress(exp: number) {
  const level = getLevelFromExp(exp);
  const current = LEVEL_THRESHOLDS.find((threshold) => threshold.level === level);
  const next = LEVEL_THRESHOLDS.find((threshold) => threshold.level === level + 1);

  if (!current || !next) {
    return {
      level,
      currentLevelExp: current?.exp ?? 0,
      nextLevelExp: null,
      gainedInLevel: 0,
      neededForNext: 0,
      progressRatio: 1
    };
  }

  const gainedInLevel = exp - current.exp;
  const neededForNext = next.exp - current.exp;

  return {
    level,
    currentLevelExp: current.exp,
    nextLevelExp: next.exp,
    gainedInLevel,
    neededForNext,
    progressRatio: Math.min(1, Math.max(0, gainedInLevel / neededForNext))
  };
}

export function getExpForLevel(level: number) {
  const normalizedLevel = Math.max(1, Math.floor(level));
  return (
    LEVEL_THRESHOLDS.find((threshold) => threshold.level === normalizedLevel)?.exp ??
    LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1].exp
  );
}

export { getEvolutionStageForLevel, getNextEvolutionProgress };

export function applyEventToPet(
  pet: Pick<Pet, "exp" | "level" | "stage" | "current_skin">,
  expAmount: number,
  evolutionStages?: EvolutionStageConfig[] | null
) {
  const exp = Math.max(0, pet.exp + expAmount);
  const level = getLevelFromExp(exp);
  const evolutionStage = getEvolutionStageForLevel(level, evolutionStages);
  const stage = evolutionStage.stage_order;
  const current_skin = evolutionStage.image_key;

  return {
    exp,
    level,
    stage,
    current_skin,
    evolutionStage,
    leveledUp: level > pet.level,
    evolved: stage > pet.stage
  };
}

export function getEventMessage(event: PlatformEvent, expAmount: number) {
  const name = event.viewerName || "視聴者";

  switch (event.type) {
    case "comment":
      return `${name}さんのコメントで +${expAmount} EXP!`;
    case "bits":
      return `${name}さんのBitsで +${expAmount} EXP!`;
    case "follow":
      return `${name}さんのフォロー/登録で +${expAmount} EXP!`;
    case "subscribe":
      return `${name}さんのサブスクで +${expAmount} EXP!`;
    case "gift":
      return `${name}さんのギフトで +${expAmount} EXP!`;
    case "like":
      return `${name}さんのいいねで +${expAmount} EXP!`;
    case "join":
      return `${name}さんのメンバー加入で +${expAmount} EXP!`;
  }
}

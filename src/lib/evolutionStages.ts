import type { PetEvolutionStage } from "@/types/domain";

export type EvolutionStageConfig = Pick<
  PetEvolutionStage,
  "stage_order" | "name" | "required_exp" | "image_key" | "image_path"
> &
  Partial<
    Pick<PetEvolutionStage, "id" | "streamer_id" | "required_level" | "created_at" | "updated_at">
  >;

const LEGACY_LEVEL_THRESHOLDS = [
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

export const DEFAULT_EVOLUTION_STAGES: EvolutionStageConfig[] = [
  {
    stage_order: 1,
    name: "Initial",
    required_level: 1,
    required_exp: 0,
    image_key: "egg",
    image_path: "/pets/default/egg.png"
  },
  {
    stage_order: 2,
    name: "Evolution 1",
    required_level: 3,
    required_exp: 300,
    image_key: "baby",
    image_path: "/pets/default/baby.png"
  },
  {
    stage_order: 3,
    name: "Evolution 2",
    required_level: 5,
    required_exp: 1500,
    image_key: "adult",
    image_path: "/pets/default/adult.png"
  },
  {
    stage_order: 4,
    name: "Evolution 3",
    required_level: 10,
    required_exp: 12000,
    image_key: "rare",
    image_path: "/pets/default/rare.png"
  },
  {
    stage_order: 5,
    name: "Evolution 4",
    required_level: 20,
    required_exp: 100000,
    image_key: "legend",
    image_path: "/pets/default/rare.png"
  }
];

function getLevelFromLegacyExp(exp: number) {
  const normalizedExp = Math.max(0, exp);

  return LEGACY_LEVEL_THRESHOLDS.reduce((currentLevel, threshold) => {
    return normalizedExp >= threshold.exp ? threshold.level : currentLevel;
  }, 1);
}

export function normalizeEvolutionStages(stages?: EvolutionStageConfig[] | null) {
  const source = stages?.length ? stages : DEFAULT_EVOLUTION_STAGES;

  return [...source]
    .filter((stage) => stage.name.trim() && stage.image_key.trim())
    .sort((a, b) => {
      const levelA = a.required_level ?? getLevelFromLegacyExp(a.required_exp);
      const levelB = b.required_level ?? getLevelFromLegacyExp(b.required_exp);

      if (levelA !== levelB) {
        return levelA - levelB;
      }

      return a.stage_order - b.stage_order;
    })
    .map((stage, index) => {
      const requiredLevel = stage.required_level ?? getLevelFromLegacyExp(stage.required_exp);

      return {
        ...stage,
        stage_order: index + 1,
        required_level: Math.max(1, Math.floor(requiredLevel)),
        required_exp: Math.max(0, Math.floor(stage.required_exp)),
        image_path: stage.image_path?.trim() || `/pets/default/${stage.image_key}.png`
      };
    });
}

export function getEvolutionStageForLevel(
  level: number,
  stages?: EvolutionStageConfig[] | null
) {
  const normalized = normalizeEvolutionStages(stages);
  const normalizedLevel = Math.max(1, level);

  return normalized.reduce((current, stage) => {
    return normalizedLevel >= stage.required_level ? stage : current;
  }, normalized[0]);
}

export function getNextEvolutionStage(level: number, stages?: EvolutionStageConfig[] | null) {
  const normalized = normalizeEvolutionStages(stages);
  const normalizedLevel = Math.max(1, level);

  return normalized.find((stage) => stage.required_level > normalizedLevel) ?? null;
}

export function getNextEvolutionProgress(level: number, stages?: EvolutionStageConfig[] | null) {
  const currentStage = getEvolutionStageForLevel(level, stages);
  const nextStage = getNextEvolutionStage(level, stages);

  if (!nextStage) {
    return {
      currentStage,
      nextStage,
      progressRatio: 1,
      remainingLevels: 0,
      targetLevel: currentStage.required_level
    };
  }

  const span = Math.max(1, nextStage.required_level - currentStage.required_level);

  return {
    currentStage,
    nextStage,
    progressRatio: Math.min(1, Math.max(0, (level - currentStage.required_level) / span)),
    remainingLevels: Math.max(0, nextStage.required_level - level),
    targetLevel: nextStage.required_level
  };
}

export function getEvolutionRules(stages?: EvolutionStageConfig[] | null) {
  return normalizeEvolutionStages(stages).map(
    (stage) => `Lv.${stage.required_level}で${stage.name}`
  );
}

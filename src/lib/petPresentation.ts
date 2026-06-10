import { DEFAULT_EVOLUTION_STAGES, getEvolutionRules } from "@/lib/evolutionStages";

export { getEvolutionRules };

export const skinEmoji: Record<string, string> = {
  egg: "🥚",
  baby: "🐣",
  adult: "🐾",
  rare: "💎",
  default: "✨"
};

export const evolutionRules = getEvolutionRules(DEFAULT_EVOLUTION_STAGES);

export function getStageLabel(stageOrder: number, name?: string) {
  return `Stage ${stageOrder}：${name ?? "進化段階"}`;
}

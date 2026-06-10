"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getLevelProgress, getNextEvolutionProgress } from "@/lib/petEngine";
import { getStageLabel } from "@/lib/petPresentation";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/ui";
import { PetImage } from "@/components/PetImage";
import { ProgressBar } from "@/components/ProgressBar";
import type { Pet, PetEvent, PetEvolutionStage } from "@/types/domain";

type OverlayState = {
  pet: Pet;
  evolutionStages: PetEvolutionStage[];
  settings: {
    platform: "twitch" | "youtube";
    overlay_token: string;
    effects_enabled: boolean;
    event_background_enabled: boolean;
    obs_width: number;
    obs_height: number;
    display_position: string;
  };
  events: PetEvent[];
};

type OverlayClientProps = {
  streamerId: string;
  token: string;
};

type SpecialEffect = "level_up" | "evolution" | null;

function pickPriorityEffectEvent(
  events: PetEvent[],
  previousLatestEventId: string | null
) {
  const newEvents: PetEvent[] = [];

  for (const event of events) {
    if (event.id === previousLatestEventId) {
      break;
    }

    newEvents.push(event);
  }

  return (
    newEvents.find((event) => event.event_type === "evolution") ??
    newEvents.find((event) => event.event_type === "level_up") ??
    newEvents[0] ??
    null
  );
}

function positionClass(position: string) {
  switch (position) {
    case "bottom-left":
      return "items-end justify-start";
    case "top-left":
      return "items-start justify-start";
    case "top-right":
      return "items-start justify-end";
    case "bottom-right":
    default:
      return "items-end justify-end";
  }
}

function sourceAreaVerticalClass(position: string) {
  return position.startsWith("top") ? "justify-start" : "justify-end";
}

function clampNumber(value: number | null | undefined, min: number, max: number) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

export function OverlayClient({ streamerId, token }: OverlayClientProps) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [state, setState] = useState<OverlayState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(false);
  const [specialEffect, setSpecialEffect] = useState<SpecialEffect>(null);
  const latestEventIdRef = useRef<string | null>(null);
  const specialEffectTimeoutRef = useRef<number | null>(null);

  const triggerEventEffect = useCallback((event?: PetEvent | null) => {
    setPulse(true);
    window.setTimeout(() => setPulse(false), 900);

    if (event?.event_type !== "level_up" && event?.event_type !== "evolution") {
      return;
    }

    if (specialEffectTimeoutRef.current) {
      window.clearTimeout(specialEffectTimeoutRef.current);
    }

    setSpecialEffect(event.event_type);
    specialEffectTimeoutRef.current = window.setTimeout(
      () => setSpecialEffect(null),
      event.event_type === "evolution" ? 2800 : 1800
    );
  }, []);

  const load = useCallback(async () => {
    const response = await fetch(
      `/api/overlay/${streamerId}/state?token=${encodeURIComponent(token)}`,
      { cache: "no-store" }
    );
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setError(payload.error ?? "OBS表示を読み込めません");
      return;
    }

    const events = (payload as OverlayState).events ?? [];
    const latestEventId = events[0]?.id ?? null;
    const previousLatestEventId = latestEventIdRef.current;
    latestEventIdRef.current = latestEventId;

    setError(null);
    setState(payload);

    if (previousLatestEventId && latestEventId && previousLatestEventId !== latestEventId) {
      triggerEventEffect(pickPriorityEffectEvent(events, previousLatestEventId));
    }
  }, [streamerId, token, triggerEventEffect]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (specialEffectTimeoutRef.current) {
        window.clearTimeout(specialEffectTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const fallbackRefreshId = window.setInterval(() => {
      void load();
    }, 2000);

    return () => {
      window.clearInterval(fallbackRefreshId);
    };
  }, [load]);

  useEffect(() => {
    if (!state?.pet.streamer_id) return;

    const channel = supabase
      .channel(`overlay-${streamerId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "pets",
          filter: `streamer_id=eq.${streamerId}`
        },
        (payload) => {
          const pet = payload.new as Pet;
          if (pet.platform !== state.settings.platform) return;
          setState((current) =>
            current ? { ...current, pet } : current
          );
          void load();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "pet_events",
          filter: `streamer_id=eq.${streamerId}`
        },
        (payload) => {
          const event = payload.new as PetEvent;
          if (event.platform !== state.settings.platform) return;
          latestEventIdRef.current = event.id;
          setState((current) =>
            current
              ? {
                  ...current,
                  events: [event, ...current.events].slice(0, 6)
                }
              : current
          );
          triggerEventEffect(event);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "pet_settings",
          filter: `streamer_id=eq.${streamerId}`
        },
        () => {
          void load();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pet_evolution_stages",
          filter: `streamer_id=eq.${streamerId}`
        },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [
    load,
    state?.pet.streamer_id,
    state?.settings.platform,
    streamerId,
    supabase,
    triggerEventEffect
  ]);

  if (error) {
    return (
      <div className="grid min-h-screen place-items-center bg-transparent p-4">
        <div className="rounded-2xl bg-black/55 px-4 py-3 text-sm font-bold text-white">
          {error}
        </div>
      </div>
    );
  }

  if (!state) {
    return <div className="min-h-screen bg-transparent" />;
  }

  const progress = getLevelProgress(state.pet.exp);
  const evolution = getNextEvolutionProgress(state.pet.level, state.evolutionStages);
  const currentStage = evolution.currentStage;
  const latestEvent = state.events[0];
  const panelBackgroundEnabled = state.settings.event_background_enabled ?? true;
  const specialEffectsEnabled = state.settings.effects_enabled && specialEffect;
  const obsWidth = clampNumber(state.settings.obs_width, 240, 1000);
  const obsHeight = clampNumber(state.settings.obs_height, 160, 800);

  return (
    <main
      className={cn(
        "flex min-h-screen bg-transparent p-3",
        positionClass(state.settings.display_position)
      )}
    >
      <section
        className={cn(
          "relative flex flex-col overflow-visible text-ink transition-transform duration-300",
          sourceAreaVerticalClass(state.settings.display_position),
          pulse && state.settings.effects_enabled && "scale-[1.035]"
        )}
        style={{
          width: `min(calc(100vw - 24px), ${obsWidth}px)`,
          height: obsHeight
        }}
      >
        {specialEffectsEnabled === "evolution" ? (
          <>
            <div className="livepet-evolution-flash pointer-events-none absolute -inset-8 z-0 rounded-[36px]" />
            <div className="livepet-evolution-ring pointer-events-none absolute left-[-10px] top-[-8px] z-10 h-40 w-40 rounded-full border-4 border-honey/90" />
            <div className="livepet-evolution-ring livepet-evolution-ring-delay pointer-events-none absolute left-[-18px] top-[-16px] z-10 h-44 w-44 rounded-full border-4 border-berry/75" />
            <div className="livepet-evolution-text pointer-events-none absolute -top-11 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-white bg-berry px-5 py-2 text-2xl font-black text-white shadow-[0_8px_0_rgba(32,31,47,0.22)]">
              EVOLUTION!
            </div>
            <div className="livepet-sparkle livepet-sparkle-a pointer-events-none absolute z-30 text-3xl">
              *
            </div>
            <div className="livepet-sparkle livepet-sparkle-b pointer-events-none absolute z-30 text-4xl">
              *
            </div>
            <div className="livepet-sparkle livepet-sparkle-c pointer-events-none absolute z-30 text-3xl">
              *
            </div>
          </>
        ) : null}
        {specialEffectsEnabled === "level_up" ? (
          <div className="livepet-level-up-label pointer-events-none absolute -top-8 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-ink bg-honey px-5 py-2 text-2xl font-black text-ink shadow-[0_8px_0_rgba(32,31,47,0.2)]">
            Level Up!
          </div>
        ) : null}
        <div className="relative z-20 flex h-full min-h-0 w-full flex-col">
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col justify-center rounded-[24px] p-3 transition-colors",
            panelBackgroundEnabled
              ? "border-2 border-white bg-white text-ink shadow-[0_16px_48px_rgba(0,0,0,0.28)]"
              : "text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.75)]"
          )}
        >
        <div className="grid grid-cols-[92px_1fr] items-center gap-3">
          <div className="relative">
            <div
              className={cn(
                "absolute inset-2 rounded-full bg-honey/40 blur-xl transition-opacity",
                pulse && state.settings.effects_enabled ? "opacity-100" : "opacity-50"
              )}
            />
            <PetImage
              skin={currentStage.image_key}
              imagePath={currentStage.image_path}
              name={state.pet.name}
              className={cn(
                "relative z-20 h-[92px] w-[92px]",
                specialEffectsEnabled === "level_up" && "livepet-pet-level-up",
                specialEffectsEnabled === "evolution" && "livepet-pet-evolution"
              )}
              emojiClassName="text-5xl"
            />
          </div>
          <div className="min-w-0">
            <p
              className={cn(
                "truncate text-xs font-black",
                panelBackgroundEnabled ? "text-berry" : "text-white"
              )}
            >
              {getStageLabel(currentStage.stage_order, currentStage.name)}
            </p>
            <h1 className="truncate text-xl font-black">{state.pet.name}</h1>
            <p className="mt-1 inline-flex rounded-full border-2 border-ink bg-honey px-3 py-0.5 text-sm font-black text-ink shadow-[0_4px_0_rgba(32,31,47,0.16)]">
              Lv.{state.pet.level}
            </p>
            <p className="mt-2 text-xs font-black">
              EXP: {state.pet.exp} / {progress.nextLevelExp ?? "MAX"}
            </p>
            <ProgressBar value={progress.progressRatio} className="mt-1.5 h-3" />
          </div>
        </div>

        <div
          className={cn(
            "mt-2 rounded-2xl p-2",
            panelBackgroundEnabled
              ? "border-2 border-ink/10 bg-skyglass text-ink"
              : "border-2 border-white/35 bg-black/20 text-white"
          )}
        >
          <div
            className={cn(
              "mb-2 flex items-center justify-between text-xs font-black",
              panelBackgroundEnabled ? "text-ink/65" : "text-white/90"
            )}
          >
            <span>次の進化</span>
            <span>{evolution.nextStage ? evolution.nextStage.name : "完成"}</span>
          </div>
          <ProgressBar
            value={evolution.progressRatio}
            className="h-2.5"
            barClassName="from-berry via-honey to-mint"
          />
        </div>
        </div>

        <div
          className={cn(
            "mt-2 min-h-[48px] shrink-0 rounded-2xl px-3 py-2 transition-colors",
            panelBackgroundEnabled
              ? "border-2 border-ink bg-white text-ink shadow-[0_5px_0_rgba(32,31,47,0.14)]"
              : "text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.75)]"
          )}
        >
          <p
            className={cn(
              "text-xs font-black",
              panelBackgroundEnabled ? "text-ink/55" : "text-white/80"
            )}
          >
            イベント
          </p>
          <p className="mt-1 line-clamp-2 text-sm font-black leading-snug">
            {latestEvent?.message ?? "配信イベントを待っています"}
          </p>
        </div>
        </div>
      </section>
    </main>
  );
}

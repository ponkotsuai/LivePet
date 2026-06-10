"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Copy,
  Heart,
  LogOut,
  MessageCircle,
  Play,
  Plus,
  Radio,
  RefreshCcw,
  Save,
  Sparkles,
  Square,
  Star,
  Trash2,
  type LucideIcon,
  Upload,
  Wand2,
  UserPlus,
  Youtube,
  Zap
} from "lucide-react";
import Link from "next/link";
import { getEvolutionRules, getStageLabel } from "@/lib/petPresentation";
import { getLevelProgress, getNextEvolutionProgress } from "@/lib/petEngine";
import {
  getPlatformDashboardPath,
  getPlatformLabel,
  type DashboardPlatform
} from "@/lib/platformDashboard";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/ui";
import { PetImage } from "@/components/PetImage";
import { ProgressBar } from "@/components/ProgressBar";
import { TwitchLoginButton } from "@/components/TwitchLoginButton";
import { YouTubeLoginButton } from "@/components/YouTubeLoginButton";
import type {
  Pet,
  PetEvent,
  PetEvolutionStage,
  PetSettings,
  Streamer
} from "@/types/domain";

type TwitchStatus = {
  status: "connecting" | "connected" | "disconnected" | "error";
  channelName?: string;
  startedAt?: string;
  lastMessageAt?: string;
  error?: string;
};

type YouTubeStatus = TwitchStatus & {
  liveVideoId?: string;
  liveChatId?: string;
  lastStatsAt?: string;
};

type DashboardState = {
  platform: DashboardPlatform;
  streamer: Streamer;
  pet: Pet;
  settings: PetSettings;
  evolutionStages: PetEvolutionStage[];
  events: PetEvent[];
  overlayUrl: string;
  twitchStatus: TwitchStatus;
  youtubeStatus: YouTubeStatus;
};

type EvolutionStageForm = {
  id?: string;
  name: string;
  requiredLevel: number;
  imageKey: string;
  imagePath: string;
};

type FormState = {
  petName: string;
  commentExp: number;
  firstCommentExp: number;
  bitsExpRate: number;
  followExp: number;
  subExp: number;
  likeExp: number;
  effectsEnabled: boolean;
  eventBackgroundEnabled: boolean;
  obsWidth: number;
  obsHeight: number;
  displayPosition: string;
  evolutionStages: EvolutionStageForm[];
};

const stagePreviewFallbackImages = [
  "/画像/生成画像1.png",
  "/画像/生成画像２.png",
  "/画像/生成画像３.png"
];

const statusLabels: Record<TwitchStatus["status"], string> = {
  connected: "接続中",
  connecting: "接続準備中",
  disconnected: "未接続",
  error: "エラー"
};

const testEventButtons: Array<{
  type: "comment" | "bits" | "follow" | "subscribe" | "like" | "join";
  label: string;
  Icon: LucideIcon;
  platforms: DashboardPlatform[];
}> = [
  { type: "comment", label: "コメント", Icon: MessageCircle, platforms: ["twitch", "youtube"] },
  { type: "bits", label: "Bits", Icon: Zap, platforms: ["twitch"] },
  { type: "follow", label: "フォロー/登録", Icon: Star, platforms: ["twitch", "youtube"] },
  { type: "subscribe", label: "サブスク", Icon: Sparkles, platforms: ["twitch"] },
  { type: "like", label: "いいね", Icon: Heart, platforms: ["youtube"] },
  { type: "join", label: "メンバー", Icon: UserPlus, platforms: ["youtube"] }
];

const numberFields: Array<{
  label: string;
  key: keyof Pick<
    FormState,
    | "commentExp"
    | "firstCommentExp"
    | "bitsExpRate"
    | "followExp"
    | "subExp"
    | "likeExp"
    | "obsWidth"
    | "obsHeight"
      >;
  platforms: DashboardPlatform[];
}> = [
  { label: "コメントEXP", key: "commentExp", platforms: ["twitch", "youtube"] },
  { label: "初回コメントEXP", key: "firstCommentExp", platforms: ["twitch", "youtube"] },
  { label: "10 BitsあたりEXP", key: "bitsExpRate", platforms: ["twitch"] },
  { label: "フォローEXP", key: "followExp", platforms: ["twitch"] },
  { label: "サブスクEXP", key: "subExp", platforms: ["twitch"] },
  { label: "いいねEXP", key: "likeExp", platforms: ["youtube"] },
  { label: "チャンネル登録EXP", key: "followExp", platforms: ["youtube"] },
  { label: "メンバーEXP", key: "subExp", platforms: ["youtube"] },
  { label: "OBS幅", key: "obsWidth", platforms: ["twitch", "youtube"] },
  { label: "OBS高さ", key: "obsHeight", platforms: ["twitch", "youtube"] }
];

function normalizePublicImagePath(path: string) {
  const trimmed = path.trim();

  if (!trimmed) {
    return "";
  }

  if (trimmed.startsWith("/") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  return `/${trimmed}`;
}

function clampNumber(value: number | null | undefined, min: number, max: number) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

function previewPositionClass(position: string) {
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

function createFormState(state: DashboardState): FormState {
  return {
    petName: state.pet.name,
    commentExp: state.settings.comment_exp,
    firstCommentExp: state.settings.first_comment_exp,
    bitsExpRate: state.settings.bits_exp_rate,
    followExp: state.settings.follow_exp,
    subExp: state.settings.sub_exp,
    likeExp: state.settings.like_exp ?? 1,
    effectsEnabled: state.settings.effects_enabled,
    eventBackgroundEnabled: state.settings.event_background_enabled ?? true,
    obsWidth: state.settings.obs_width,
    obsHeight: state.settings.obs_height,
    displayPosition: state.settings.display_position,
    evolutionStages: state.evolutionStages.map((stage) => ({
      id: stage.id,
      name: stage.name,
      requiredLevel: stage.required_level ?? 1,
      imageKey: stage.image_key,
      imagePath: stage.image_path || `/pets/default/${stage.image_key}.png`
    }))
  };
}

function StageImagePreview({ stage, index }: { stage: EvolutionStageForm; index: number }) {
  const imageCandidates = useMemo(() => {
    const fallback = stagePreviewFallbackImages[index % stagePreviewFallbackImages.length];
    const paths = [
      normalizePublicImagePath(stage.imagePath),
      normalizePublicImagePath(`/pets/default/${stage.imageKey}.png`),
      fallback
    ];

    return Array.from(new Set(paths.filter(Boolean)));
  }, [index, stage.imageKey, stage.imagePath]);

  const [imageIndex, setImageIndex] = useState(0);
  const src = imageCandidates[imageIndex];

  useEffect(() => {
    setImageIndex(0);
  }, [imageCandidates]);

  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-honey">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt={stage.name}
          className="block h-full w-full object-contain p-1"
          onError={() => setImageIndex((current) => current + 1)}
        />
      ) : (
        <span aria-hidden="true" />
      )}
    </div>
  );
}

function toPreviewEvolutionStages(form: FormState) {
  return form.evolutionStages.map((stage, index) => ({
    stage_order: index + 1,
    name: stage.name || `Stage ${index + 1}`,
    required_level: stage.requiredLevel || 1,
    required_exp: 0,
    image_key: stage.imageKey || `stage-${index + 1}`,
    image_path: stage.imagePath
  }));
}

function DashboardObsPreview({
  pet,
  form,
  latestEvent
}: {
  pet: Pet;
  form: FormState;
  latestEvent?: PetEvent;
}) {
  const previewStages = useMemo(() => toPreviewEvolutionStages(form), [form]);
  const progress = getLevelProgress(pet.exp);
  const evolution = getNextEvolutionProgress(pet.level, previewStages);
  const currentStage = evolution.currentStage;
  const panelBackgroundEnabled = form.eventBackgroundEnabled;
  const previewWidth = clampNumber(form.obsWidth, 240, 1000);
  const previewHeight = clampNumber(form.obsHeight, 160, 800);

  return (
    <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-black">OBSプレビュー</h2>
          <p className="mt-1 text-sm font-bold text-ink/55">
            保存前の表示をここで確認できます。
          </p>
        </div>
        <span className="rounded-full border-2 border-ink/10 bg-skyglass px-3 py-1 text-xs font-black text-ink/60">
          {form.obsWidth} x {form.obsHeight}
        </span>
      </div>

      <div className="mt-4 w-fit max-w-full overflow-auto rounded-3xl border-2 border-ink/10 bg-skyglass p-4">
        <div
          className={cn(
            "flex overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_22%_18%,#fff7c7_0,#fff7c7_12%,transparent_32%),linear-gradient(135deg,#86d7ff_0%,#b4f1d6_46%,#ffd6e4_100%)] p-3",
            previewPositionClass(form.displayPosition)
          )}
          style={{
            width: previewWidth,
            height: previewHeight
          }}
        >
        <div className="flex h-full min-h-0 w-full flex-col">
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
                <div className="absolute inset-2 rounded-full bg-honey/40 blur-xl" />
                <PetImage
                  skin={currentStage.image_key}
                  imagePath={currentStage.image_path}
                  name={form.petName}
                  className="relative z-20 h-[92px] w-[92px]"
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
                <h3 className="truncate text-xl font-black">{form.petName}</h3>
                <p className="mt-1 inline-flex rounded-full border-2 border-ink bg-honey px-3 py-0.5 text-sm font-black text-ink shadow-[0_4px_0_rgba(32,31,47,0.16)]">
                  Lv.{pet.level}
                </p>
                <p className="mt-2 text-xs font-black">
                  EXP: {pet.exp} / {progress.nextLevelExp ?? "MAX"}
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
              {latestEvent?.message ?? "配信イベントを待っています。"}
            </p>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  tone = "white"
}: {
  label: string;
  value: string;
  tone?: "white" | "mint" | "honey" | "berry";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border-2 border-ink/10 p-4 shadow-soft",
        tone === "white" && "bg-white",
        tone === "mint" && "bg-mint/15",
        tone === "honey" && "bg-honey/20",
        tone === "berry" && "bg-berry/10"
      )}
    >
      <p className="text-xs font-bold uppercase text-ink/55">{label}</p>
      <p className="mt-1 text-2xl font-black text-ink">{value}</p>
    </div>
  );
}

export function DashboardClient({ platform }: { platform: DashboardPlatform }) {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [authChecked, setAuthChecked] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [state, setState] = useState<DashboardState | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshState = useCallback(async (options?: { syncForm?: boolean }) => {
    const response = await fetch(`/api/dashboard/state?platform=${platform}`, {
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    const syncForm = options?.syncForm ?? true;

    if (response.status === 401) {
      setSignedIn(false);
      setState(null);
      return;
    }

    if (response.status === 404) {
      setSignedIn(false);
      setState(null);
      setError(payload.error ?? "ログインまたは連携をもう一度行ってください");
      return;
    }

    if (!response.ok) {
      throw new Error(payload.error ?? "ダッシュボードの取得に失敗しました");
    }

    setState(payload);
    if (syncForm) {
      setForm(createFormState(payload));
    }
    setSignedIn(true);
  }, [platform]);

  useEffect(() => {
    let mounted = true;

    async function boot() {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        setSignedIn(Boolean(data.session));
        setAuthChecked(true);

        if (data.session) {
          await refreshState();
        }
      } catch (bootError) {
        setError(bootError instanceof Error ? bootError.message : "初期化に失敗しました");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void boot();

    return () => {
      mounted = false;
    };
  }, [refreshState, supabase.auth]);

  useEffect(() => {
    if (!state?.streamer.id) return;

    const fallbackRefreshId = window.setInterval(() => {
      void refreshState({ syncForm: false });
    }, 3000);

    const channel = supabase
      .channel(`dashboard-${state.streamer.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "pets",
          filter: `streamer_id=eq.${state.streamer.id}`
        },
        (payload) => {
          const pet = payload.new as Pet;
          if (pet.platform !== platform) return;
          setState((current) =>
            current ? { ...current, pet } : current
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "pet_events",
          filter: `streamer_id=eq.${state.streamer.id}`
        },
        (payload) => {
          const event = payload.new as PetEvent;
          if (event.platform !== platform) return;
          setState((current) =>
            current
              ? {
                  ...current,
                  events: [event, ...current.events].slice(0, 8)
                }
              : current
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pet_evolution_stages",
          filter: `streamer_id=eq.${state.streamer.id}`
        },
        () => {
          void refreshState({ syncForm: false });
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(fallbackRefreshId);
      void supabase.removeChannel(channel);
    };
  }, [platform, refreshState, state?.streamer.id, supabase]);

  async function runAction(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError(null);
    setNotice(null);

    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "操作に失敗しました");
    } finally {
      setBusy(null);
    }
  }

  async function postJson(url: string, body?: unknown) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error ?? "APIエラーが発生しました");
    }

    return payload;
  }

  async function uploadStageImage(index: number, file: File) {
    if (!form) return;

    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/api/dashboard/upload-pet-image", {
      method: "POST",
      body: formData
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.error ?? "画像アップロードに失敗しました");
    }

    updateStage(index, {
      imagePath: payload.imagePath as string
    });
    setNotice("画像をアップロードしました。設定を保存するとOBSに反映されます。");
  }

  async function saveSettings() {
    if (!form) return;
    await postJson("/api/dashboard/settings", { ...form, platform });
    await refreshState();
    setNotice("設定を保存しました");
  }

  async function sendTestEvent(
    type: "comment" | "bits" | "follow" | "subscribe" | "like" | "join"
  ) {
    const payload = await postJson(`/api/test-events/${type}`, { platform });
    setState((current) =>
      current
        ? {
            ...current,
            pet: (payload.pet as Pet | undefined) ?? current.pet,
            events: payload.event
              ? [payload.event as PetEvent, ...current.events].slice(0, 8)
              : current.events
          }
        : current
    );
    await refreshState({ syncForm: false });
    setNotice("テストイベントを送信しました");
  }

  async function resetPet(mode: "exp" | "full") {
    await postJson("/api/pets/reset", { mode, platform });
    await refreshState();
    setNotice(mode === "full" ? "ペットを初期化しました" : "EXPをリセットしました");
  }

  async function toggleTwitchChat(nextAction: "start" | "stop") {
    const payload = await postJson(`/api/twitch/chat/${nextAction}`);
    setState((current) =>
      current ? { ...current, twitchStatus: payload.twitchStatus } : current
    );
    setNotice(
      nextAction === "start"
        ? "Twitchチャット接続を開始しました"
        : "Twitchチャット接続を停止しました"
    );
  }

  async function toggleYouTubeLive(nextAction: "start" | "stop") {
    const payload = await postJson(`/api/youtube/live/${nextAction}`);
    setState((current) =>
      current ? { ...current, youtubeStatus: payload.youtubeStatus } : current
    );
    setNotice(
      nextAction === "start"
        ? "YouTube Live接続を開始しました"
        : "YouTube Live接続を停止しました"
    );
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSignedIn(false);
    setState(null);
    setForm(null);
  }

  function updateStage(index: number, patch: Partial<EvolutionStageForm>) {
    if (!form) return;
    setForm({
      ...form,
      evolutionStages: form.evolutionStages.map((stage, stageIndex) =>
        stageIndex === index ? { ...stage, ...patch } : stage
      )
    });
  }

  function addStage() {
    if (!form) return;

    const nextNumber = form.evolutionStages.length + 1;
    const maxRequiredLevel = Math.max(
      1,
      ...form.evolutionStages.map((stage) => stage.requiredLevel)
    );
    const imageKey = `stage-${nextNumber}`;

    setForm({
      ...form,
      evolutionStages: [
        ...form.evolutionStages,
        {
          name: `進化${nextNumber}`,
          requiredLevel: Math.min(20, maxRequiredLevel + 1),
          imageKey,
          imagePath: `/pets/default/${imageKey}.png`
        }
      ]
    });
  }

  function removeStage(index: number) {
    if (!form || form.evolutionStages.length <= 1) return;

    setForm({
      ...form,
      evolutionStages: form.evolutionStages.filter((_, stageIndex) => stageIndex !== index)
    });
  }

  if (!authChecked || loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-skyglass px-6">
        <div className="rounded-3xl border-2 border-ink bg-white p-8 text-center shadow-game">
          <Sparkles className="mx-auto h-8 w-8 text-berry" aria-hidden="true" />
          <p className="mt-4 font-bold text-ink">ダッシュボードを準備中...</p>
        </div>
      </div>
    );
  }

  if (!signedIn) {
    const loginTitle =
      platform === "youtube" ? "YouTube Liveペット管理" : "Twitchペット管理";
    const loginDescription =
      platform === "youtube"
        ? "YouTubeでログインすると、YouTube Live用のペット設定とOBS URLを管理できます。"
        : "Twitchでログインすると、Twitch用のペット設定とOBS URLを管理できます。";

    return (
      <div className="min-h-screen bg-[linear-gradient(135deg,#e9f8ff_0%,#fff7d6_48%,#ffe5ec_100%)] px-6 py-10">
        <div className="mx-auto max-w-xl rounded-3xl border-2 border-ink bg-white p-8 text-center shadow-game">
          <Radio className="mx-auto h-10 w-10 text-berry" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-black text-ink">{loginTitle}</h1>
          <p className="mt-3 text-ink/70">
            {loginDescription}
          </p>
          {error ? <p className="mt-3 text-sm font-bold text-berry">{error}</p> : null}
          <p className="mt-4 rounded-2xl bg-skyglass px-4 py-3 text-sm font-bold leading-6 text-ink/65">
            TwitchとYouTubeは別画面で管理します。配信先に合わせてログインしてください。
          </p>
          {platform === "youtube" ? (
            <YouTubeLoginButton className="mt-6" />
          ) : (
            <TwitchLoginButton className="mt-6" />
          )}
        </div>
      </div>
    );
  }

  if (!state || !form) {
    return (
      <div className="grid min-h-screen place-items-center bg-skyglass px-6">
        <div className="rounded-3xl border-2 border-ink bg-white p-8 shadow-game">
          <p className="font-bold text-ink">データを読み込めませんでした。</p>
          {error ? <p className="mt-2 text-sm text-berry">{error}</p> : null}
        </div>
      </div>
    );
  }

  const progress = getLevelProgress(state.pet.exp);
  const evolution = getNextEvolutionProgress(state.pet.level, state.evolutionStages);
  const currentStage = evolution.currentStage;
  const previewStages = toPreviewEvolutionStages(form);
  const stageRules = getEvolutionRules(previewStages);
  const platformLabel = getPlatformLabel(platform);
  const platformStatus = platform === "youtube" ? state.youtubeStatus : state.twitchStatus;
  const platformIcon = platform === "youtube" ? Youtube : Activity;
  const PlatformIcon = platformIcon;
  const platformDisplayName =
    platform === "youtube"
      ? state.streamer.youtube_channel_title ?? state.streamer.display_name
      : state.streamer.display_name;
  const platformProfileImage =
    platform === "youtube"
      ? state.streamer.youtube_profile_image_url ?? state.streamer.profile_image_url
      : state.streamer.profile_image_url;

  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#e9f8ff_0%,#fffdf4_46%,#ffe5ec_100%)] px-4 py-6 text-ink sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="flex flex-col gap-4 rounded-3xl border-2 border-ink bg-white p-5 shadow-game lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            {platformProfileImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={platformProfileImage}
                alt={platformDisplayName}
                className="h-14 w-14 rounded-2xl border-2 border-ink object-cover"
              />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-ink bg-honey text-xl font-black">
                {platform === "youtube" ? "Y" : "T"}
              </div>
            )}
            <div>
              <p className="text-sm font-bold text-ink/55">{platformLabel} 管理画面</p>
              <h1 className="text-2xl font-black">{platformDisplayName}</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={getPlatformDashboardPath("twitch")}
              className={cn(
                "inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-ink px-4 py-2 text-sm font-black shadow-game transition hover:-translate-y-0.5",
                platform === "twitch" ? "bg-mint text-white" : "bg-white text-ink"
              )}
            >
              Twitch
            </Link>
            <Link
              href={getPlatformDashboardPath("youtube")}
              className={cn(
                "inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-ink px-4 py-2 text-sm font-black shadow-game transition hover:-translate-y-0.5",
                platform === "youtube" ? "bg-berry text-white" : "bg-white text-ink"
              )}
            >
              YouTube
            </Link>
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full border-2 px-4 py-2 text-sm font-black",
                platformStatus.status === "connected"
                  ? "border-mint bg-mint/15 text-ink"
                  : platformStatus.status === "error"
                    ? "border-berry bg-berry/10 text-berry"
                    : "border-ink/20 bg-white text-ink/65"
              )}
            >
              <PlatformIcon className="h-4 w-4" aria-hidden="true" />
              {platformLabel}: {statusLabels[platformStatus.status]}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 text-sm font-bold shadow-game transition hover:-translate-y-0.5"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              ログアウト
            </button>
          </div>
        </header>

        {(notice || error) && (
          <div
            className={cn(
              "rounded-2xl border-2 px-5 py-3 text-sm font-bold shadow-soft",
              error ? "border-berry bg-berry/10 text-berry" : "border-mint bg-mint/15 text-ink"
            )}
          >
            {error ?? notice}
          </div>
        )}

        <section className="grid gap-6 2xl:grid-cols-[420px_1fr]">
          <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-ink/55">現在のペット</p>
                <h2 className="mt-1 text-3xl font-black">{state.pet.name}</h2>
                <p className="mt-1 font-bold text-berry">
                  {getStageLabel(currentStage.stage_order, currentStage.name)}
                </p>
              </div>
              <span className="rounded-2xl border-2 border-ink bg-honey px-4 py-2 text-xl font-black shadow-game">
                Lv.{state.pet.level}
              </span>
            </div>

            <div className="mt-6 grid place-items-center rounded-3xl bg-skyglass p-6">
              <PetImage
                skin={currentStage.image_key}
                imagePath={currentStage.image_path}
                name={state.pet.name}
                className="h-52 w-52"
              />
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm font-black">
                  <span>EXP</span>
                  <span>
                    {state.pet.exp} / {progress.nextLevelExp ?? "MAX"}
                  </span>
                </div>
                <ProgressBar value={progress.progressRatio} />
                <p className="mt-2 text-sm font-bold text-ink/60">
                  次のレベルまで {progress.neededForNext} EXP
                </p>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between text-sm font-black">
                  <span>次の進化</span>
                  <span>{evolution.nextStage ? evolution.nextStage.name : "完了"}</span>
                </div>
                <ProgressBar
                  value={evolution.progressRatio}
                  barClassName="from-berry via-honey to-mint"
                />
                <p className="mt-2 text-sm font-bold text-ink/60">
                  {evolution.nextStage
                    ? `進化まであと ${evolution.remainingLevels} Lv`
                    : "最終進化済み"}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatTile label="現在EXP" value={String(state.pet.exp)} tone="mint" />
              <StatTile label="次Lvまで" value={String(progress.neededForNext)} tone="honey" />
              <StatTile label="進化段階" value={`Stage ${currentStage.stage_order}`} tone="berry" />
              <StatTile label="OBSサイズ" value={`${form.obsWidth}x${form.obsHeight}`} />
            </div>

            <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-xl font-black">OBS表示用URL</h2>
                  <p className="mt-1 text-sm font-bold text-ink/55">
                    Browser Sourceに貼り付ける専用URLです。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(state.overlayUrl);
                    setNotice("OBS URLをコピーしました");
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-mint px-4 py-2 font-black text-white shadow-game transition hover:-translate-y-0.5"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  コピー
                </button>
              </div>
              <p className="mt-4 break-all rounded-2xl border-2 border-ink/10 bg-skyglass px-4 py-3 text-sm font-bold text-ink/75">
                {state.overlayUrl}
              </p>
            </div>

            <DashboardObsPreview
              pet={state.pet}
              form={form}
              latestEvent={state.events[0]}
            />

            <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
              <h2 className="text-xl font-black">育成設定</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="text-sm font-black">ペット名</span>
                  <input
                    value={form.petName}
                    onChange={(event) => setForm({ ...form, petName: event.target.value })}
                    className="mt-2 min-h-11 w-full rounded-xl border-2 border-ink/20 bg-white px-3 font-bold outline-none transition focus:border-berry"
                  />
                </label>
                {numberFields
                  .filter((field) => field.platforms.includes(platform))
                  .map(({ label, key }) => (
                  <label key={`${platform}-${key}-${label}`}>
                    <span className="text-sm font-black">{label}</span>
                    <input
                      type="number"
                      min={0}
                      value={form[key]}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          [key]: Number(event.target.value)
                        })
                      }
                      className="mt-2 min-h-11 w-full rounded-xl border-2 border-ink/20 bg-white px-3 font-bold outline-none transition focus:border-berry"
                    />
                  </label>
                ))}
                <label className="sm:col-span-2">
                  <span className="text-sm font-black">表示位置</span>
                  <select
                    value={form.displayPosition}
                    onChange={(event) =>
                      setForm({ ...form, displayPosition: event.target.value })
                    }
                    className="mt-2 min-h-11 w-full rounded-xl border-2 border-ink/20 bg-white px-3 font-bold outline-none transition focus:border-berry"
                  >
                    <option value="bottom-right">右下</option>
                    <option value="bottom-left">左下</option>
                    <option value="top-right">右上</option>
                    <option value="top-left">左上</option>
                  </select>
                </label>
                <label className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-ink/10 bg-skyglass px-3 font-black sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.effectsEnabled}
                    onChange={(event) =>
                      setForm({ ...form, effectsEnabled: event.target.checked })
                    }
                    className="h-5 w-5 accent-berry"
                  />
                  演出ON/OFF
                </label>
                <label className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-ink/10 bg-skyglass px-3 font-black sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.eventBackgroundEnabled}
                    onChange={(event) =>
                      setForm({ ...form, eventBackgroundEnabled: event.target.checked })
                    }
                    className="h-5 w-5 accent-berry"
                  />
                  OBSパネル背景ON/OFF
                </label>
              </div>

              <div className="mt-6 rounded-2xl border-2 border-ink/10 bg-skyglass p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-black">進化ステージ管理</h3>
                    <p className="mt-1 text-sm font-bold text-ink/60">
                      画像パス例: /pets/custom/generated.png
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addStage}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 text-sm font-black shadow-game transition hover:-translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    進化を追加
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto pb-1">
                  <div className="grid gap-3">
                    {form.evolutionStages.map((stage, index) => (
                      <div
                        key={`${stage.id ?? "new"}-${index}`}
                        className="grid min-w-[900px] items-end gap-3 rounded-2xl border-2 border-ink/10 bg-white p-3 lg:min-w-0 lg:grid-cols-[100px_minmax(120px,1fr)_130px_minmax(140px,1.1fr)_minmax(170px,1.25fr)_120px_48px]"
                      >
                        <div className="flex min-w-0 items-center gap-3 pb-1 font-black">
                          <StageImagePreview stage={stage} index={index} />
                          <span>#{index + 1}</span>
                        </div>
                        <label className="min-w-0">
                          <span className="text-xs font-black text-ink/55">進化名</span>
                          <input
                            value={stage.name}
                            onChange={(event) =>
                              updateStage(index, { name: event.target.value })
                            }
                            className="mt-1 min-h-10 w-full rounded-xl border-2 border-ink/15 px-3 font-bold outline-none focus:border-berry"
                          />
                        </label>
                        <label className="min-w-0">
                          <span className="text-xs font-black text-ink/55">進化Lv</span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={stage.requiredLevel}
                            onChange={(event) =>
                              updateStage(index, { requiredLevel: Number(event.target.value) })
                            }
                            className="mt-1 min-h-10 w-full rounded-xl border-2 border-ink/15 px-3 font-bold outline-none focus:border-berry"
                          />
                        </label>
                        <label className="min-w-0">
                          <span className="text-xs font-black text-ink/55">画像キー</span>
                          <input
                            value={stage.imageKey}
                            onChange={(event) =>
                              updateStage(index, { imageKey: event.target.value })
                            }
                            className="mt-1 min-h-10 w-full rounded-xl border-2 border-ink/15 px-3 font-bold outline-none focus:border-berry"
                          />
                        </label>
                        <label className="min-w-0">
                          <span className="text-xs font-black text-ink/55">画像パス</span>
                          <input
                            value={stage.imagePath}
                            onChange={(event) =>
                              updateStage(index, { imagePath: event.target.value })
                            }
                            className="mt-1 min-h-10 w-full rounded-xl border-2 border-ink/15 px-3 font-bold outline-none focus:border-berry"
                          />
                        </label>
                        <label
                          className={cn(
                            "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-3 text-xs font-black shadow-game transition hover:-translate-y-0.5",
                            Boolean(busy) && "pointer-events-none opacity-60"
                          )}
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          {busy === `upload-${index}` ? "アップロード中..." : "画像を選択"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            disabled={Boolean(busy)}
                            className="sr-only"
                            onChange={(event) => {
                              const file = event.currentTarget.files?.[0];
                              event.currentTarget.value = "";

                              if (file) {
                                void runAction(`upload-${index}`, () =>
                                  uploadStageImage(index, file)
                                );
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => removeStage(index)}
                          disabled={form.evolutionStages.length <= 1}
                          className="grid h-10 w-10 place-items-center justify-self-start rounded-xl border-2 border-ink bg-white shadow-game transition hover:-translate-y-0.5 disabled:opacity-40"
                          aria-label="進化を削除"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="mt-3 text-sm font-bold text-ink/60">
                  {stageRules.join(" / ")}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void runAction("save", saveSettings)}
                disabled={Boolean(busy)}
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-berry px-4 py-2 font-black text-white shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {busy === "save" ? "保存中..." : "設定を保存"}
              </button>
            </div>

            <div className="grid gap-6 xl:grid-cols-4">
              {platform === "youtube" ? (
              <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
                <h2 className="flex items-center gap-2 text-xl font-black">
                  <Youtube className="h-5 w-5 text-berry" aria-hidden="true" />
                  YouTube Live
                </h2>
                {state.streamer.youtube_channel_id ? (
                  <p className="mt-2 text-sm font-bold text-ink/60">
                    {state.streamer.youtube_channel_title ?? "YouTube channel"}
                  </p>
                ) : (
                  <p className="mt-2 text-sm font-bold text-ink/60">
                    YouTubeコメント、いいね、登録者数差分を使うには連携してください。
                  </p>
                )}
                {state.youtubeStatus.error ? (
                  <p className="mt-2 rounded-xl bg-berry/10 px-3 py-2 text-sm font-bold text-berry">
                    {state.youtubeStatus.error}
                  </p>
                ) : null}
                <div className="mt-5 grid gap-3">
                  {state.streamer.youtube_channel_id ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction("youtube-start", () => toggleYouTubeLive("start"))
                        }
                        disabled={Boolean(busy)}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-berry px-4 py-2 font-black text-white shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        接続開始
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction("youtube-stop", () => toggleYouTubeLive("stop"))
                        }
                        disabled={Boolean(busy)}
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 font-black shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                      >
                        <Square className="h-4 w-4" aria-hidden="true" />
                        停止
                      </button>
                    </>
                  ) : (
                    <a
                      href="/api/youtube/auth/start"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-berry px-4 py-2 font-black text-white shadow-game transition hover:-translate-y-0.5"
                    >
                      <Youtube className="h-4 w-4" aria-hidden="true" />
                      YouTubeで連携
                    </a>
                  )}
                </div>
              </div>
              ) : null}

              <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
                <h2 className="text-xl font-black">テストイベント</h2>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                  {testEventButtons
                    .filter((button) => button.platforms.includes(platform))
                    .map(({ type, label, Icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() =>
                        void runAction(`test-${type}`, () => sendTestEvent(type))
                      }
                      disabled={Boolean(busy)}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 font-black shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {platform === "twitch" ? (
              <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
                <h2 className="text-xl font-black">Twitchチャット</h2>
                {!state.streamer.twitch_user_id ? (
                  <p className="mt-2 rounded-xl bg-honey/25 px-3 py-2 text-sm font-bold text-ink/70">
                    Twitchチャットを使うにはTwitchでログインしてください。
                  </p>
                ) : null}
                {state.twitchStatus.error ? (
                  <p className="mt-2 rounded-xl bg-berry/10 px-3 py-2 text-sm font-bold text-berry">
                    {state.twitchStatus.error}
                  </p>
                ) : null}
                <div className="mt-5 grid gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("twitch-start", () => toggleTwitchChat("start"))
                    }
                    disabled={Boolean(busy) || !state.streamer.twitch_user_id}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-mint px-4 py-2 font-black text-white shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    接続開始
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("twitch-stop", () => toggleTwitchChat("stop"))
                    }
                    disabled={Boolean(busy) || !state.streamer.twitch_user_id}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 font-black shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                    停止
                  </button>
                </div>
              </div>
              ) : null}

              <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
                <h2 className="text-xl font-black">リセット</h2>
                <div className="mt-5 grid gap-3">
                  <button
                    type="button"
                    onClick={() => void runAction("reset-exp", () => resetPet("exp"))}
                    disabled={Boolean(busy)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-white px-4 py-2 font-black shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                    EXPリセット
                  </button>
                  <button
                    type="button"
                    onClick={() => void runAction("reset-full", () => resetPet("full"))}
                    disabled={Boolean(busy)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-honey px-4 py-2 font-black shadow-game transition hover:-translate-y-0.5 disabled:opacity-60"
                  >
                    <Wand2 className="h-4 w-4" aria-hidden="true" />
                    初期化
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
              <h2 className="text-xl font-black">直近イベント</h2>
              <div className="mt-4 grid gap-3">
                {state.events.length === 0 ? (
                  <p className="rounded-2xl bg-skyglass px-4 py-3 text-sm font-bold text-ink/65">
                    まだイベントがありません。
                  </p>
                ) : (
                  state.events.map((event) => (
                    <div
                      key={event.id}
                      className="flex items-center justify-between gap-4 rounded-2xl border-2 border-ink/10 bg-skyglass px-4 py-3"
                    >
                      <p className="font-bold">{event.message}</p>
                      <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-black text-ink/60">
                        +{event.exp_amount}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

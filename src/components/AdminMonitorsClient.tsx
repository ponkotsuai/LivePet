"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Copy,
  ExternalLink,
  Play,
  Radio,
  RefreshCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Wand2,
  Youtube
} from "lucide-react";
import type { DashboardPlatform } from "@/lib/platformDashboard";
import type { Pet, PetEvent, PetSettings } from "@/types/domain";

type ListenerStatus = {
  status: "connecting" | "connected" | "disconnected" | "error";
  channelName?: string;
  startedAt?: string;
  lastMessageAt?: string;
  lastStatsAt?: string;
  error?: string;
};

type MonitorPlatformState = {
  platform: DashboardPlatform;
  label: string;
  connected: boolean;
  pet: Pet | null;
  settings: PetSettings | null;
  evolutionStageCount: number;
  latestEvent: PetEvent | null;
  overlayUrl: string | null;
  listenerStatus: ListenerStatus;
};

type MonitorStreamer = {
  id: string;
  displayName: string;
  profileImageUrl: string | null;
  primaryPlatform: DashboardPlatform;
  createdAt: string;
  updatedAt: string;
  twitchUserId: string | null;
  youtubeChannelId: string | null;
  youtubeChannelTitle: string | null;
  platforms: MonitorPlatformState[];
};

type MonitorsResponse = {
  monitors: MonitorStreamer[];
};

type ActionState = {
  key: string;
  message: string;
};

function formatDate(value?: string | null) {
  if (!value) return "-";

  return new Intl.DateTimeFormat("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function getStatusLabel(status?: ListenerStatus["status"]) {
  switch (status) {
    case "connected":
      return "接続中";
    case "connecting":
      return "接続中...";
    case "error":
      return "エラー";
    default:
      return "未接続";
  }
}

function getStatusClass(status?: ListenerStatus["status"]) {
  switch (status) {
    case "connected":
      return "border-emerald-300 bg-emerald-50 text-emerald-700";
    case "connecting":
      return "border-amber-300 bg-amber-50 text-amber-700";
    case "error":
      return "border-rose-300 bg-rose-50 text-rose-700";
    default:
      return "border-slate-200 bg-slate-50 text-slate-500";
  }
}

function getPlatformIcon(platform: DashboardPlatform) {
  return platform === "youtube" ? Youtube : Radio;
}

async function readJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      typeof data?.error === "string" ? data.error : "リクエストに失敗しました"
    );
  }

  return data as T;
}

export function AdminMonitorsClient({ adminEmail }: { adminEmail: string }) {
  const [monitors, setMonitors] = useState<MonitorStreamer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState<ActionState | null>(null);

  const loadMonitors = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await readJson<MonitorsResponse>(
        await fetch("/api/admin/monitors", { cache: "no-store" })
      );
      setMonitors(data.monitors);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "管理データを読み込めませんでした");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMonitors();
  }, [loadMonitors]);

  const filteredMonitors = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return monitors;

    return monitors.filter((monitor) => {
      return [
        monitor.displayName,
        monitor.twitchUserId,
        monitor.youtubeChannelTitle,
        monitor.youtubeChannelId
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    });
  }, [monitors, query]);

  async function runAction(key: string, label: string, actionFn: () => Promise<void>) {
    setAction({ key, message: `${label}中...` });
    setError(null);

    try {
      await actionFn();
      setAction({ key, message: `${label}しました` });
      await loadMonitors();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : `${label}に失敗しました`);
    } finally {
      setTimeout(() => {
        setAction((current) => (current?.key === key ? null : current));
      }, 1800);
    }
  }

  async function copyOverlayUrl(url: string) {
    await navigator.clipboard.writeText(url);
  }

  async function sendTestEvent(
    streamerId: string,
    platform: DashboardPlatform,
    type: "comment" | "bits" | "follow" | "subscribe" | "like" | "join"
  ) {
    await readJson(
      await fetch("/api/admin/monitors/test-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ streamerId, platform, type })
      })
    );
  }

  async function applyTemplate(streamerId: string, platform: DashboardPlatform) {
    await readJson(
      await fetch("/api/admin/monitors/apply-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ streamerId, platform })
      })
    );
  }

  return (
    <main className="min-h-screen bg-[#f4fbff] px-5 py-8 text-slate-950 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="rounded-[28px] border-4 border-[#202033] bg-white p-6 shadow-[8px_8px_0_rgba(32,32,51,0.14)]">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border-2 border-[#202033] bg-[#f7c855] px-4 py-2 text-sm font-black">
                <ShieldCheck size={18} />
                管理者専用
              </p>
              <h1 className="mt-4 text-3xl font-black sm:text-4xl">モニター配信者管理</h1>
              <p className="mt-3 max-w-3xl font-bold leading-7 text-slate-600">
                登録配信者の接続状態、OBS URL、最終イベント、テスト送信をまとめて確認できます。
                この画面は管理者メールに登録されたアカウントだけが表示できます。
              </p>
            </div>
            <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 px-5 py-4">
              <p className="text-xs font-black text-slate-500">ADMIN</p>
              <p className="mt-1 font-black">{adminEmail || "-"}</p>
              <p className="mt-2 text-sm font-bold text-slate-500">配信者 {monitors.length} 件</p>
            </div>
          </div>
        </header>

        <section className="mt-6 flex flex-col gap-3 rounded-[24px] border-2 border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border-2 border-slate-200 px-4 py-3">
            <Search size={20} className="shrink-0 text-slate-400" />
            <input
              className="min-w-0 flex-1 bg-transparent font-bold outline-none"
              placeholder="配信者名、Twitch ID、YouTubeチャンネルで検索"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => void loadMonitors()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#202033] bg-white px-5 py-3 font-black shadow-[4px_4px_0_rgba(32,32,51,0.16)]"
          >
            <RefreshCcw size={18} />
            更新
          </button>
        </section>

        {error ? (
          <div className="mt-5 rounded-[22px] border-2 border-[#dc4774] bg-rose-50 p-5 font-bold text-[#dc4774]">
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="mt-8 rounded-[28px] border-4 border-[#202033] bg-white p-8 text-center text-xl font-black shadow-[8px_8px_0_rgba(32,32,51,0.14)]">
            管理データを読み込み中...
          </div>
        ) : null}

        {!loading && filteredMonitors.length === 0 ? (
          <div className="mt-8 rounded-[28px] border-4 border-[#202033] bg-white p-8 text-center text-xl font-black shadow-[8px_8px_0_rgba(32,32,51,0.14)]">
            対象の配信者が見つかりません
          </div>
        ) : null}

        <div className="mt-6 grid gap-6">
          {filteredMonitors.map((monitor) => (
            <article
              key={monitor.id}
              className="rounded-[28px] border-4 border-[#202033] bg-white p-5 shadow-[8px_8px_0_rgba(32,32,51,0.12)]"
            >
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#202033] bg-[#f7c855] text-xl font-black">
                    {monitor.profileImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={monitor.profileImageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      monitor.displayName.slice(0, 2)
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-2xl font-black">{monitor.displayName}</h2>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-black">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
                        主: {monitor.primaryPlatform === "youtube" ? "YouTube" : "Twitch"}
                      </span>
                      {monitor.twitchUserId ? (
                        <span className="rounded-full bg-violet-50 px-3 py-1 text-violet-700">
                          Twitch ID: {monitor.twitchUserId}
                        </span>
                      ) : null}
                      {monitor.youtubeChannelTitle ? (
                        <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">
                          YouTube: {monitor.youtubeChannelTitle}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="text-sm font-bold text-slate-500">
                  <p>登録: {formatDate(monitor.createdAt)}</p>
                  <p>更新: {formatDate(monitor.updatedAt)}</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 xl:grid-cols-2">
                {monitor.platforms.map((platformState) => {
                  const PlatformIcon = getPlatformIcon(platformState.platform);
                  const actionPrefix = `${monitor.id}:${platformState.platform}`;

                  return (
                    <section
                      key={platformState.platform}
                      className="rounded-[22px] border-2 border-slate-200 bg-[#fbfdff] p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="inline-flex items-center gap-2 text-xl font-black">
                            <PlatformIcon size={22} />
                            {platformState.label}
                          </h3>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs font-black">
                            <span
                              className={`rounded-full border px-3 py-1 ${
                                platformState.connected
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-50 text-slate-500"
                              }`}
                            >
                              {platformState.connected ? "アカウント連携済み" : "未連携"}
                            </span>
                            <span
                              className={`rounded-full border px-3 py-1 ${getStatusClass(
                                platformState.listenerStatus?.status
                              )}`}
                            >
                              {getStatusLabel(platformState.listenerStatus?.status)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              `${actionPrefix}:template`,
                              "自分の設定を適用",
                              () => applyTemplate(monitor.id, platformState.platform)
                            )
                          }
                          className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#202033] bg-[#f7c855] px-4 py-2 text-sm font-black shadow-[3px_3px_0_rgba(32,32,51,0.15)]"
                        >
                          <Wand2 size={16} />
                          自分の設定を適用
                        </button>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <Metric label="ペット" value={platformState.pet?.name ?? "-"} />
                        <Metric label="Lv / EXP" value={platformState.pet ? `Lv.${platformState.pet.level} / ${platformState.pet.exp}` : "-"} />
                        <Metric label="進化数" value={`${platformState.evolutionStageCount}`} />
                      </div>

                      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-400">OBS URL</p>
                            <p className="mt-1 truncate text-sm font-bold text-slate-600">
                              {platformState.overlayUrl ?? "未作成"}
                            </p>
                          </div>
                          <div className="flex shrink-0 gap-2">
                            {platformState.overlayUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void runAction(`${actionPrefix}:copy`, "OBS URLをコピー", () =>
                                      copyOverlayUrl(platformState.overlayUrl ?? "")
                                    )
                                  }
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#202033] bg-white"
                                  title="OBS URLをコピー"
                                >
                                  <Copy size={17} />
                                </button>
                                <a
                                  href={platformState.overlayUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#202033] bg-white"
                                  title="OBS表示を開く"
                                >
                                  <ExternalLink size={17} />
                                </a>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <p className="inline-flex items-center gap-2 text-xs font-black text-slate-400">
                            <Activity size={14} />
                            最終イベント
                          </p>
                          <p className="mt-2 line-clamp-2 text-sm font-bold text-slate-700">
                            {platformState.latestEvent?.message ?? "まだイベントがありません"}
                          </p>
                          <p className="mt-1 text-xs font-bold text-slate-400">
                            {formatDate(platformState.latestEvent?.created_at)}
                          </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-3">
                          <p className="inline-flex items-center gap-2 text-xs font-black text-slate-400">
                            <Sparkles size={14} />
                            代理テスト送信
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <TestButton
                              label="コメント"
                              onClick={() =>
                                void runAction(`${actionPrefix}:comment`, "テストコメントを送信", () =>
                                  sendTestEvent(monitor.id, platformState.platform, "comment")
                                )
                              }
                            />
                            {platformState.platform === "twitch" ? (
                              <>
                                <TestButton
                                  label="フォロー"
                                  onClick={() =>
                                    void runAction(`${actionPrefix}:follow`, "テストフォローを送信", () =>
                                      sendTestEvent(monitor.id, platformState.platform, "follow")
                                    )
                                  }
                                />
                                <TestButton
                                  label="Bits"
                                  onClick={() =>
                                    void runAction(`${actionPrefix}:bits`, "テストBitsを送信", () =>
                                      sendTestEvent(monitor.id, platformState.platform, "bits")
                                    )
                                  }
                                />
                              </>
                            ) : (
                              <>
                                <TestButton
                                  label="いいね"
                                  onClick={() =>
                                    void runAction(`${actionPrefix}:like`, "テストいいねを送信", () =>
                                      sendTestEvent(monitor.id, platformState.platform, "like")
                                    )
                                  }
                                />
                                <TestButton
                                  label="メンバー"
                                  onClick={() =>
                                    void runAction(`${actionPrefix}:join`, "テストメンバーを送信", () =>
                                      sendTestEvent(monitor.id, platformState.platform, "join")
                                    )
                                  }
                                />
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {platformState.listenerStatus?.error ? (
                        <p className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-600">
                          {platformState.listenerStatus.error}
                        </p>
                      ) : null}

                      {action?.key.startsWith(actionPrefix) ? (
                        <p className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-black text-emerald-700">
                          {action.message}
                        </p>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <p className="text-xs font-black text-slate-400">{label}</p>
      <p className="mt-1 truncate text-sm font-black text-slate-800">{value}</p>
    </div>
  );
}

function TestButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-black text-slate-700 hover:bg-white"
    >
      <Play size={12} />
      {label}
    </button>
  );
}

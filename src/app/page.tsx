import {
  Flame,
  HeartHandshake,
  MessageCircle,
  Radio,
  Sparkles,
  Youtube
} from "lucide-react";
import { DashboardEntryButton } from "@/components/DashboardEntryButton";
import { TwitchLoginButton } from "@/components/TwitchLoginButton";
import { YouTubeLoginButton } from "@/components/YouTubeLoginButton";

const benefits = [
  {
    icon: MessageCircle,
    title: "コメントが増える",
    text: "コメントがそのままペットの成長につながるため、視聴者が参加しやすくなります。"
  },
  {
    icon: HeartHandshake,
    title: "継続視聴につながる",
    text: "レベルアップや進化を待つ流れができ、配信に小さな目標が生まれます。"
  },
  {
    icon: Flame,
    title: "配信画面が盛り上がる",
    text: "OBS上でEXPバーやイベント通知が動き、場の熱量が見えるようになります。"
  },
  {
    icon: Sparkles,
    title: "配信先ごとに育成できる",
    text: "Twitch用とYouTube用を分けて管理でき、配信スタイルに合わせて育成できます。"
  }
];

export default async function Home({
  searchParams
}: {
  searchParams?: Promise<{ auth_error?: string }>;
}) {
  const params = await searchParams;
  const authError = params?.auth_error;

  return (
    <main className="min-h-screen bg-[linear-gradient(135deg,#e9f8ff_0%,#fff7d6_45%,#ffe5ec_100%)] text-ink">
      <section className="mx-auto grid min-h-[82vh] max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_440px] lg:items-center lg:px-8">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-black shadow-game">
            <Radio className="h-4 w-4 text-berry" aria-hidden="true" />
            配信を視聴者参加型ゲームに
          </div>
          <h1 className="mt-6 max-w-3xl text-5xl font-black leading-tight sm:text-6xl">
            LivePet
          </h1>
          <p className="mt-5 max-w-2xl text-lg font-bold leading-8 text-ink/72">
            TwitchとYouTube Liveのコメント、Bits、フォロー、サブスク、いいねに反応して、
            OBS上のペットが育つ配信者向けWebアプリです。配信先ごとに管理画面を分け、
            迷わず設定できるようにしています。
          </p>

          <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
            <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
              <div className="flex items-center gap-3">
                <Radio className="h-6 w-6 text-berry" aria-hidden="true" />
                <h2 className="text-xl font-black">Twitch用</h2>
              </div>
              <p className="mt-3 text-sm font-bold leading-6 text-ink/65">
                コメント、Bits、フォロー、サブスクで育つTwitch専用ペットを管理します。
              </p>
              <TwitchLoginButton className="mt-5" />
            </div>

            <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-game">
              <div className="flex items-center gap-3">
                <Youtube className="h-6 w-6 text-berry" aria-hidden="true" />
                <h2 className="text-xl font-black">YouTube用</h2>
              </div>
              <p className="mt-3 text-sm font-bold leading-6 text-ink/65">
                コメント、いいね、チャンネル登録、メンバー加入で育つYouTube専用ペットを管理します。
              </p>
              <YouTubeLoginButton className="mt-5" />
            </div>
          </div>

          <div className="mt-4">
            <DashboardEntryButton />
          </div>

          {authError ? (
            <p className="mt-4 max-w-xl rounded-2xl border-2 border-berry bg-berry/10 px-4 py-3 text-sm font-bold text-berry">
              ログインに失敗しました: {decodeURIComponent(authError)}
            </p>
          ) : null}
        </div>

        <div className="relative mx-auto w-full max-w-[440px]">
          <div className="absolute -left-4 top-10 h-24 w-24 rounded-[32px] border-2 border-ink bg-mint/40" />
          <div className="absolute -right-3 bottom-8 h-20 w-20 rounded-full border-2 border-ink bg-honey/65" />
          <div className="relative rounded-[32px] border-2 border-ink bg-white p-5 shadow-game">
            <div className="rounded-[28px] bg-skyglass p-6">
              <div className="mx-auto grid h-44 w-44 place-items-center rounded-[32%] border-4 border-white bg-white/75 text-8xl shadow-soft">
                🐣
              </div>
              <div className="mt-5 rounded-2xl border-2 border-ink bg-white p-4 shadow-game">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-black text-berry">もちたま</p>
                    <p className="text-2xl font-black">Lv.1</p>
                  </div>
                  <span className="rounded-full bg-honey px-3 py-1 text-sm font-black">
                    EXP +5
                  </span>
                </div>
                <div className="mt-4 h-4 overflow-hidden rounded-full border-2 border-ink/15 bg-skyglass">
                  <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-mint via-honey to-berry" />
                </div>
                <p className="mt-3 text-sm font-bold text-ink/70">
                  初見さんのコメントで +5 EXP!
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y-2 border-ink bg-white py-10">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {benefits.map((benefit) => (
            <div
              key={benefit.title}
              className="rounded-3xl border-2 border-ink/10 bg-skyglass p-5 shadow-soft"
            >
              <benefit.icon className="h-8 w-8 text-berry" aria-hidden="true" />
              <h2 className="mt-4 text-xl font-black">{benefit.title}</h2>
              <p className="mt-2 text-sm font-bold leading-6 text-ink/70">
                {benefit.text}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

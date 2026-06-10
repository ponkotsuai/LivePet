"use client";

import { useState } from "react";
import { Gamepad2 } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { env } from "@/lib/env";

type TwitchLoginButtonProps = {
  className?: string;
  nextPath?: string;
};

export function TwitchLoginButton({
  className,
  nextPath = "/dashboard/twitch"
}: TwitchLoginButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = Boolean(env.supabaseUrl && env.supabaseAnonKey);

  async function signIn() {
    if (!configured) {
      setError("Supabase環境変数を設定してください。");
      return;
    }

    setLoading(true);
    setError(null);

    const supabase = createBrowserSupabaseClient();
    const appOrigin = env.appUrl || window.location.origin;
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "twitch",
      options: {
        redirectTo: `${appOrigin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        scopes:
          "user:read:email chat:read bits:read channel:read:subscriptions moderator:read:followers"
      }
    });

    if (signInError) {
      setLoading(false);
      setError(signInError.message);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={signIn}
        disabled={loading || !configured}
        className="inline-flex min-h-12 items-center justify-center gap-3 rounded-2xl border-2 border-ink bg-berry px-6 py-3 font-bold text-white shadow-game transition hover:-translate-y-0.5 hover:bg-[#d94067] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Gamepad2 className="h-5 w-5" aria-hidden="true" />
        {loading ? "Twitchへ移動中..." : "Twitchで始める"}
      </button>
      {error ? <p className="mt-3 text-sm font-semibold text-berry">{error}</p> : null}
    </div>
  );
}

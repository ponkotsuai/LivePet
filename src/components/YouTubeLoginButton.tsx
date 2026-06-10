"use client";

import { useState } from "react";
import { Youtube } from "lucide-react";
import { env } from "@/lib/env";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

type YouTubeLoginButtonProps = {
  className?: string;
  nextPath?: string;
};

export function YouTubeLoginButton({
  className,
  nextPath = "/dashboard/youtube"
}: YouTubeLoginButtonProps) {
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
      provider: "google",
      options: {
        redirectTo: `${appOrigin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        scopes:
          "openid email profile https://www.googleapis.com/auth/youtube.readonly",
        queryParams: {
          access_type: "offline",
          prompt: "consent"
        }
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
        className="inline-flex min-h-12 items-center justify-center gap-3 rounded-2xl border-2 border-ink bg-white px-6 py-3 font-bold text-berry shadow-game transition hover:-translate-y-0.5 hover:bg-berry/5 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Youtube className="h-5 w-5" aria-hidden="true" />
        {loading ? "YouTubeへ移動中..." : "YouTubeで始める"}
      </button>
      {error ? <p className="mt-3 text-sm font-semibold text-berry">{error}</p> : null}
    </div>
  );
}

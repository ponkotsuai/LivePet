"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";

export function DashboardEntryButton() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    const supabase = createBrowserSupabaseClient();

    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSignedIn(Boolean(data.session));
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (signedIn) {
    return (
      <div className="flex flex-wrap gap-3">
        <Link
          href="/dashboard/twitch"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white px-6 py-3 font-bold text-ink shadow-game transition hover:-translate-y-0.5"
        >
          Twitch管理へ
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
        <Link
          href="/dashboard/youtube"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-white px-6 py-3 font-bold text-ink shadow-game transition hover:-translate-y-0.5"
        >
          YouTube管理へ
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink/20 bg-white/70 px-6 py-3 font-bold text-ink/55">
      <LockKeyhole className="h-5 w-5" aria-hidden="true" />
      ログイン後に管理画面を開けます
    </div>
  );
}

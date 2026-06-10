"use client";

import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";

export function createBrowserSupabaseClient() {
  const url = env.supabaseUrl || "http://localhost:54321";
  const anonKey = env.supabaseAnonKey || "missing-supabase-anon-key";

  return createBrowserClient(url, anonKey);
}

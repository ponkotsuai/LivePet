import { cookies } from "next/headers";
import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { env, requireServerEnv } from "@/lib/env";

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient(
    requireServerEnv("supabaseUrl"),
    requireServerEnv("supabaseAnonKey"),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Server components cannot set cookies. Route handlers can.
          }
        }
      }
    }
  );
}

export function getSupabasePublicConfig() {
  return {
    url: env.supabaseUrl,
    anonKey: env.supabaseAnonKey
  };
}

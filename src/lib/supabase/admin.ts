import { createClient } from "@supabase/supabase-js";
import { requireServerEnv } from "@/lib/env";

export function createAdminSupabaseClient() {
  return createClient(
    requireServerEnv("supabaseUrl"),
    requireServerEnv("supabaseServiceRoleKey"),
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}

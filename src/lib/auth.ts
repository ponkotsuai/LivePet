import type { User } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getAuthenticatedUser(): Promise<User | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return null;
  }

  return data.user;
}

export async function getStreamerByAuthUserId(authUserId: string) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("streamers")
    .select("*")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

export async function requireStreamerForRequest() {
  const user = await getAuthenticatedUser();

  if (!user) {
    return {
      error: "ログインが必要です",
      status: 401 as const,
      user: null,
      streamer: null
    };
  }

  const streamer = await getStreamerByAuthUserId(user.id);

  if (!streamer) {
    return {
      error: "配信者データが見つかりません。TwitchまたはYouTubeでログインしてください",
      status: 404 as const,
      user,
      streamer: null
    };
  }

  return {
    error: null,
    status: 200 as const,
    user,
    streamer
  };
}

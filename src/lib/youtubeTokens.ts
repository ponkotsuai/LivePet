import { env } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  error?: string;
  error_description?: string;
};

async function refreshYouTubeAccessToken(streamerId: string, refreshToken: string) {
  if (!env.googleClientId || !env.googleClientSecret) {
    throw new Error("Google OAuth environment variables are missing");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    })
  });

  const payload = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description ?? payload.error ?? "Failed to refresh YouTube token");
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("streamers")
    .update({
      youtube_access_token: payload.access_token,
      updated_at: new Date().toISOString()
    })
    .eq("id", streamerId);

  if (error) {
    throw error;
  }

  return payload.access_token;
}

async function canUseAccessToken(accessToken: string) {
  const response = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=1",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  return response.ok;
}

export async function getValidYouTubeAccessToken(streamerId: string) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("streamers")
    .select("youtube_access_token, youtube_refresh_token")
    .eq("id", streamerId)
    .single();

  if (error) {
    throw error;
  }

  const accessToken = data.youtube_access_token as string | null;
  const refreshToken = data.youtube_refresh_token as string | null;

  if (accessToken && (await canUseAccessToken(accessToken))) {
    return accessToken;
  }

  if (!refreshToken) {
    throw new Error("YouTube refresh token is missing. Please reconnect YouTube.");
  }

  return refreshYouTubeAccessToken(streamerId, refreshToken);
}

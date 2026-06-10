import { env } from "@/lib/env";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

type TwitchTokenValidation = {
  client_id: string;
  login: string;
  scopes: string[];
  user_id: string;
  expires_in: number;
};

type TwitchTokenRefreshResponse = {
  access_token?: string;
  refresh_token?: string;
  scope?: string[];
  expires_in?: number;
  token_type?: string;
  message?: string;
  error?: string;
};

async function validateTwitchToken(accessToken: string) {
  const response = await fetch("https://id.twitch.tv/oauth2/validate", {
    headers: {
      Authorization: `OAuth ${accessToken}`
    },
    cache: "no-store"
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as TwitchTokenValidation;
}

async function refreshTwitchToken(refreshToken: string) {
  const response = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: env.twitchClientId,
      client_secret: env.twitchClientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken
    }),
    cache: "no-store"
  });

  const payload = (await response.json()) as TwitchTokenRefreshResponse;

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.message ?? payload.error ?? "Twitch token refresh failed");
  }

  return payload;
}

export async function getValidTwitchAccessToken(streamerId: string) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("streamers")
    .select("access_token, refresh_token")
    .eq("id", streamerId)
    .single();

  if (error) {
    throw error;
  }

  if (!data.access_token || !data.refresh_token) {
    throw new Error("Twitch access token is missing. Please sign in again.");
  }

  const validation = await validateTwitchToken(data.access_token);
  const hasChatRead = validation?.scopes?.includes("chat:read") ?? false;

  if (validation && validation.expires_in > 300 && hasChatRead) {
    return data.access_token;
  }

  if (validation && !hasChatRead) {
    throw new Error("Twitch chat:read permission is missing. Please sign in with Twitch again.");
  }

  const refreshed = await refreshTwitchToken(data.refresh_token);

  if (refreshed.scope && !refreshed.scope.includes("chat:read")) {
    throw new Error("Twitch chat:read permission is missing. Please sign in with Twitch again.");
  }

  const { error: updateError } = await admin
    .from("streamers")
    .update({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token ?? data.refresh_token,
      updated_at: new Date().toISOString()
    })
    .eq("id", streamerId);

  if (updateError) {
    throw updateError;
  }

  return refreshed.access_token;
}

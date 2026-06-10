import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { processPlatformEvent } from "@/lib/eventProcessor";
import { getValidTwitchAccessToken } from "@/lib/twitchTokens";
import { TwitchAdapter } from "@/platforms/twitch/TwitchAdapter";

declare global {
  // eslint-disable-next-line no-var
  var __livePetTwitchAdapter: TwitchAdapter | undefined;
}

async function getTwitchCredentials(streamerId: string) {
  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("streamers")
    .select("twitch_user_id, display_name")
    .eq("id", streamerId)
    .single();

  if (error) {
    throw error;
  }

  if (!data.twitch_user_id) {
    throw new Error("Twitchアカウントが連携されていません。Twitchでログインしてください。");
  }

  return {
    twitchUserId: data.twitch_user_id,
    displayName: data.display_name,
    accessToken: await getValidTwitchAccessToken(streamerId)
  };
}

export function getTwitchChatAdapter() {
  if (!globalThis.__livePetTwitchAdapter) {
    globalThis.__livePetTwitchAdapter = new TwitchAdapter({
      getCredentials: getTwitchCredentials,
      onEvent: async (event) => {
        await processPlatformEvent(event);
      }
    });
  }

  return globalThis.__livePetTwitchAdapter;
}

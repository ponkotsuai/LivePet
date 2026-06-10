export type PetStage = number;

export type PetSkin = string;

export type Streamer = {
  id: string;
  auth_user_id: string | null;
  twitch_user_id: string | null;
  google_user_id: string | null;
  primary_platform: "twitch" | "youtube";
  display_name: string;
  profile_image_url: string | null;
  youtube_channel_id: string | null;
  youtube_channel_title: string | null;
  youtube_profile_image_url: string | null;
  youtube_live_video_id: string | null;
  youtube_live_chat_id: string | null;
  youtube_last_like_count: number | null;
  youtube_last_subscriber_count: number | null;
  created_at: string;
  updated_at: string;
};

export type Pet = {
  id: string;
  streamer_id: string;
  platform: "twitch" | "youtube";
  name: string;
  level: number;
  exp: number;
  stage: PetStage;
  current_skin: PetSkin;
  created_at: string;
  updated_at: string;
};

export type PetSettings = {
  id: string;
  streamer_id: string;
  platform: "twitch" | "youtube";
  comment_exp: number;
  first_comment_exp: number;
  bits_exp_rate: number;
  follow_exp: number;
  sub_exp: number;
  like_exp: number;
  overlay_token: string;
  effects_enabled: boolean;
  event_background_enabled: boolean;
  obs_width: number;
  obs_height: number;
  display_position: string;
  created_at: string;
  updated_at: string;
};

export type PetEvolutionStage = {
  id: string;
  streamer_id: string;
  platform: "twitch" | "youtube";
  stage_order: number;
  name: string;
  required_level: number;
  required_exp: number;
  image_key: string;
  image_path: string | null;
  created_at: string;
  updated_at: string;
};

export type ViewerContribution = {
  id: string;
  streamer_id: string;
  viewer_platform: string;
  viewer_id: string;
  viewer_name: string;
  total_comments: number;
  total_exp: number;
  total_bits: number;
  first_seen_at: string;
  last_seen_at: string;
};

export type PetEvent = {
  id: string;
  streamer_id: string;
  platform: "twitch" | "youtube";
  event_type: string;
  viewer_name: string | null;
  exp_amount: number;
  message: string;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
};

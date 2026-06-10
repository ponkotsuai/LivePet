alter table public.streamers
  add column if not exists youtube_channel_id text,
  add column if not exists youtube_channel_title text,
  add column if not exists youtube_profile_image_url text,
  add column if not exists youtube_access_token text,
  add column if not exists youtube_refresh_token text,
  add column if not exists youtube_live_video_id text,
  add column if not exists youtube_live_chat_id text,
  add column if not exists youtube_last_like_count integer,
  add column if not exists youtube_last_subscriber_count integer;

alter table public.pet_settings
  add column if not exists like_exp integer not null default 1 check (like_exp >= 0);

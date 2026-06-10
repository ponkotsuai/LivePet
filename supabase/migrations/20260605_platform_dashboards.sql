alter table public.streamers
  alter column twitch_user_id drop not null,
  add column if not exists google_user_id text,
  add column if not exists primary_platform text not null default 'twitch';

alter table public.streamers
  drop constraint if exists streamers_primary_platform_check;

alter table public.streamers
  add constraint streamers_primary_platform_check
  check (primary_platform in ('twitch', 'youtube'));

alter table public.pets
  add column if not exists platform text not null default 'twitch';

alter table public.pets
  drop constraint if exists pets_platform_check;

alter table public.pets
  add constraint pets_platform_check
  check (platform in ('twitch', 'youtube'));

alter table public.pets
  drop constraint if exists pets_streamer_id_key;

alter table public.pets
  drop constraint if exists pets_streamer_platform_key;

alter table public.pets
  add constraint pets_streamer_platform_key unique (streamer_id, platform);

alter table public.pet_settings
  add column if not exists platform text not null default 'twitch';

alter table public.pet_settings
  drop constraint if exists pet_settings_platform_check;

alter table public.pet_settings
  add constraint pet_settings_platform_check
  check (platform in ('twitch', 'youtube'));

alter table public.pet_settings
  drop constraint if exists pet_settings_streamer_id_key;

alter table public.pet_settings
  drop constraint if exists pet_settings_streamer_platform_key;

alter table public.pet_settings
  add constraint pet_settings_streamer_platform_key unique (streamer_id, platform);

alter table public.pet_evolution_stages
  add column if not exists platform text not null default 'twitch';

alter table public.pet_evolution_stages
  drop constraint if exists pet_evolution_stages_platform_check;

alter table public.pet_evolution_stages
  add constraint pet_evolution_stages_platform_check
  check (platform in ('twitch', 'youtube'));

alter table public.pet_evolution_stages
  drop constraint if exists pet_evolution_stages_streamer_id_stage_order_key;

alter table public.pet_evolution_stages
  drop constraint if exists pet_evolution_stages_streamer_platform_stage_order_key;

alter table public.pet_evolution_stages
  add constraint pet_evolution_stages_streamer_platform_stage_order_key
  unique (streamer_id, platform, stage_order);

alter table public.pet_events
  add column if not exists platform text not null default 'twitch';

alter table public.pet_events
  drop constraint if exists pet_events_platform_check;

alter table public.pet_events
  add constraint pet_events_platform_check
  check (platform in ('twitch', 'youtube'));

update public.pet_events
set platform = case
  when raw_payload->>'platform' in ('twitch', 'youtube') then raw_payload->>'platform'
  else coalesce(platform, 'twitch')
end
where raw_payload ? 'platform';

create index if not exists idx_pets_streamer_platform
  on public.pets (streamer_id, platform);

create index if not exists idx_pet_settings_streamer_platform
  on public.pet_settings (streamer_id, platform);

create index if not exists idx_pet_events_streamer_platform_created
  on public.pet_events (streamer_id, platform, created_at desc);

create index if not exists idx_pet_evolution_stages_streamer_platform_order
  on public.pet_evolution_stages (streamer_id, platform, stage_order);

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.streamers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  twitch_user_id text unique,
  google_user_id text,
  primary_platform text not null default 'twitch' check (primary_platform in ('twitch', 'youtube')),
  display_name text not null,
  profile_image_url text,
  access_token text,
  refresh_token text,
  youtube_channel_id text,
  youtube_channel_title text,
  youtube_profile_image_url text,
  youtube_access_token text,
  youtube_refresh_token text,
  youtube_live_video_id text,
  youtube_live_chat_id text,
  youtube_last_like_count integer,
  youtube_last_subscriber_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  platform text not null default 'twitch' check (platform in ('twitch', 'youtube')),
  name text not null default 'もちたま',
  level integer not null default 1 check (level between 1 and 20),
  exp integer not null default 0 check (exp >= 0),
  stage integer not null default 1 check (stage >= 1),
  current_skin text not null default 'egg',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pet_evolution_stages (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  platform text not null default 'twitch' check (platform in ('twitch', 'youtube')),
  stage_order integer not null check (stage_order >= 1),
  name text not null,
  required_level integer not null default 1 check (required_level between 1 and 20),
  required_exp integer not null check (required_exp >= 0),
  image_key text not null,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (streamer_id, platform, stage_order)
);

create table if not exists public.pet_settings (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  platform text not null default 'twitch' check (platform in ('twitch', 'youtube')),
  comment_exp integer not null default 1 check (comment_exp >= 0),
  first_comment_exp integer not null default 5 check (first_comment_exp >= 0),
  bits_exp_rate integer not null default 10 check (bits_exp_rate >= 0),
  follow_exp integer not null default 20 check (follow_exp >= 0),
  sub_exp integer not null default 100 check (sub_exp >= 0),
  like_exp integer not null default 1 check (like_exp >= 0),
  overlay_token text not null unique default encode(gen_random_bytes(24), 'base64'),
  effects_enabled boolean not null default true,
  event_background_enabled boolean not null default true,
  obs_width integer not null default 360,
  obs_height integer not null default 260,
  display_position text not null default 'bottom-right',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.viewer_contributions (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  viewer_platform text not null,
  viewer_id text not null,
  viewer_name text not null,
  total_comments integer not null default 0 check (total_comments >= 0),
  total_exp integer not null default 0 check (total_exp >= 0),
  total_bits integer not null default 0 check (total_bits >= 0),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (streamer_id, viewer_platform, viewer_id)
);

create table if not exists public.pet_events (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  platform text not null default 'twitch' check (platform in ('twitch', 'youtube')),
  event_type text not null,
  viewer_name text,
  exp_amount integer not null default 0 check (exp_amount >= 0),
  message text not null,
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_pet_events_streamer_created
  on public.pet_events (streamer_id, created_at desc);

create index if not exists idx_pet_events_streamer_platform_created
  on public.pet_events (streamer_id, platform, created_at desc);

create index if not exists idx_viewer_contributions_streamer_exp
  on public.viewer_contributions (streamer_id, total_exp desc);

create index if not exists idx_pet_evolution_stages_streamer_order
  on public.pet_evolution_stages (streamer_id, stage_order);

create index if not exists idx_pet_evolution_stages_streamer_platform_order
  on public.pet_evolution_stages (streamer_id, platform, stage_order);

create unique index if not exists idx_pets_streamer_platform_unique
  on public.pets (streamer_id, platform);

create unique index if not exists idx_pet_settings_streamer_platform_unique
  on public.pet_settings (streamer_id, platform);

drop trigger if exists trg_streamers_updated_at on public.streamers;
create trigger trg_streamers_updated_at
before update on public.streamers
for each row execute function public.set_updated_at();

drop trigger if exists trg_pets_updated_at on public.pets;
create trigger trg_pets_updated_at
before update on public.pets
for each row execute function public.set_updated_at();

drop trigger if exists trg_pet_settings_updated_at on public.pet_settings;
create trigger trg_pet_settings_updated_at
before update on public.pet_settings
for each row execute function public.set_updated_at();

drop trigger if exists trg_pet_evolution_stages_updated_at on public.pet_evolution_stages;
create trigger trg_pet_evolution_stages_updated_at
before update on public.pet_evolution_stages
for each row execute function public.set_updated_at();

alter table public.streamers enable row level security;
alter table public.pets enable row level security;
alter table public.pet_settings enable row level security;
alter table public.pet_evolution_stages enable row level security;
alter table public.viewer_contributions enable row level security;
alter table public.pet_events enable row level security;

create or replace function public.is_streamer_owner(target_streamer_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.streamers
    where streamers.id = target_streamer_id
      and streamers.auth_user_id = auth.uid()
  );
$$;

grant execute on function public.is_streamer_owner(uuid) to authenticated;

drop policy if exists "Owners can read pet state" on public.pets;
create policy "Owners can read pet state"
on public.pets
for select
to authenticated
using (public.is_streamer_owner(streamer_id));

drop policy if exists "Overlay can read pet state" on public.pets;
create policy "Overlay can read pet state"
on public.pets
for select
to anon
using (true);

drop policy if exists "Owners can update pet state" on public.pets;
create policy "Owners can update pet state"
on public.pets
for update
to authenticated
using (public.is_streamer_owner(streamer_id))
with check (public.is_streamer_owner(streamer_id));

drop policy if exists "Owners can read settings" on public.pet_settings;
create policy "Owners can read settings"
on public.pet_settings
for select
to authenticated
using (public.is_streamer_owner(streamer_id));

drop policy if exists "Owners can update settings" on public.pet_settings;
create policy "Owners can update settings"
on public.pet_settings
for update
to authenticated
using (public.is_streamer_owner(streamer_id))
with check (public.is_streamer_owner(streamer_id));

drop policy if exists "Owners can read evolution stages" on public.pet_evolution_stages;
create policy "Owners can read evolution stages"
on public.pet_evolution_stages
for select
to authenticated
using (public.is_streamer_owner(streamer_id));

drop policy if exists "Overlay can read evolution stages" on public.pet_evolution_stages;
create policy "Overlay can read evolution stages"
on public.pet_evolution_stages
for select
to anon
using (true);

drop policy if exists "Owners can update evolution stages" on public.pet_evolution_stages;
create policy "Owners can update evolution stages"
on public.pet_evolution_stages
for all
to authenticated
using (public.is_streamer_owner(streamer_id))
with check (public.is_streamer_owner(streamer_id));

drop policy if exists "Owners can read contributions" on public.viewer_contributions;
create policy "Owners can read contributions"
on public.viewer_contributions
for select
to authenticated
using (public.is_streamer_owner(streamer_id));

drop policy if exists "Owners can read events" on public.pet_events;
create policy "Owners can read events"
on public.pet_events
for select
to authenticated
using (public.is_streamer_owner(streamer_id));

drop policy if exists "Overlay can read events" on public.pet_events;
create policy "Overlay can read events"
on public.pet_events
for select
to anon
using (true);

grant select on public.pets to anon, authenticated;
grant select on public.pet_events to anon, authenticated;
grant select on public.pet_evolution_stages to anon, authenticated;
grant insert, update, delete on public.pet_evolution_stages to authenticated;
grant select, update on public.pet_settings to authenticated;
grant select, update on public.viewer_contributions to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.pets;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.pet_evolution_stages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.pet_events;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.pet_settings;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

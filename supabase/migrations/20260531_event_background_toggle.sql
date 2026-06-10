alter table public.pet_settings
  add column if not exists event_background_enabled boolean not null default true;

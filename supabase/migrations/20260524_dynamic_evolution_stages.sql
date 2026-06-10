alter table public.pets
  drop constraint if exists pets_stage_check;

alter table public.pets
  add constraint pets_stage_check check (stage >= 1);

create table if not exists public.pet_evolution_stages (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.streamers(id) on delete cascade,
  stage_order integer not null check (stage_order >= 1),
  name text not null,
  required_exp integer not null check (required_exp >= 0),
  image_key text not null,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (streamer_id, stage_order)
);

create index if not exists idx_pet_evolution_stages_streamer_order
  on public.pet_evolution_stages (streamer_id, stage_order);

drop trigger if exists trg_pet_evolution_stages_updated_at on public.pet_evolution_stages;
create trigger trg_pet_evolution_stages_updated_at
before update on public.pet_evolution_stages
for each row execute function public.set_updated_at();

alter table public.pet_evolution_stages enable row level security;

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

grant select on public.pet_evolution_stages to anon, authenticated;
grant insert, update, delete on public.pet_evolution_stages to authenticated;

insert into public.pet_evolution_stages (
  streamer_id,
  stage_order,
  name,
  required_exp,
  image_key,
  image_path
)
select
  streamers.id,
  defaults.stage_order,
  defaults.name,
  defaults.required_exp,
  defaults.image_key,
  defaults.image_path
from public.streamers
cross join (
  values
    (1, 'Egg', 0, 'egg', '/pets/default/egg.png'),
    (2, 'Baby', 100, 'baby', '/pets/default/baby.png'),
    (3, 'Adult', 700, 'adult', '/pets/default/adult.png'),
    (4, 'Rare', 1500, 'rare', '/pets/default/rare.png')
) as defaults(stage_order, name, required_exp, image_key, image_path)
where not exists (
  select 1
  from public.pet_evolution_stages existing
  where existing.streamer_id = streamers.id
);

do $$
begin
  alter publication supabase_realtime add table public.pet_evolution_stages;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

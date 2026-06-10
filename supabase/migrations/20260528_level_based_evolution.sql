alter table public.pets
  drop constraint if exists pets_level_check;

alter table public.pets
  add constraint pets_level_check check (level between 1 and 20);

alter table public.pet_evolution_stages
  add column if not exists required_level integer;

update public.pet_evolution_stages
set required_level = case
  when stage_order <= 1 then 1
  when stage_order = 2 then 3
  when stage_order = 3 then 5
  when stage_order = 4 then 10
  when stage_order = 5 then 20
  else least(20, greatest(1, stage_order * 5))
end
where required_level is null;

alter table public.pet_evolution_stages
  alter column required_level set default 1;

alter table public.pet_evolution_stages
  alter column required_level set not null;

alter table public.pet_evolution_stages
  drop constraint if exists pet_evolution_stages_required_level_check;

alter table public.pet_evolution_stages
  add constraint pet_evolution_stages_required_level_check
  check (required_level between 1 and 20);

create index if not exists idx_pet_evolution_stages_streamer_level
  on public.pet_evolution_stages (streamer_id, required_level);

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

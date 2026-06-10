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
  alter publication supabase_realtime add table public.pet_events;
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

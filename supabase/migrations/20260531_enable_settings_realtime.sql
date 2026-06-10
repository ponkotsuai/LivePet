do $$
begin
  alter publication supabase_realtime add table public.pet_settings;
exception
  when duplicate_object then null;
end $$;

-- Phase 2.1 identity only. No workspace membership or financial rows.
-- Explicit grants and RLS are required even if gateway access defaults change.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (
    display_name is null or (
      display_name = btrim(display_name) and char_length(display_name) between 1 and 60
    )
  ),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, display_name) on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

create policy profiles_select_self on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_self on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_self on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
-- No delete policy/grant; account lifecycle is a later reviewed operation.

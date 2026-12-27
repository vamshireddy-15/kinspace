-- Phase 5: Group Travel (trip workspaces only)
-- Trip details/budget, destination board with group voting, day-by-day itinerary & reorder,
-- group/personal checklists, and strictly owner-only personal travel expenses.
-- Zero paid APIs; zero workspace-owner/admin overrides on personal expenses or personal checklists.

-- 1. Tables -------------------------------------------------------------------

create table public.trip_details (
  workspace_id uuid primary key references public.workspaces(id) on delete restrict,
  origin text check (origin is null or (origin = btrim(origin) and char_length(origin) between 1 and 80)),
  destinations text[] not null default '{}',
  start_date date,
  end_date date,
  lifecycle text not null default 'planning'
    check (lifecycle in ('planning', 'upcoming', 'in_progress', 'completed', 'archived')),
  budget_minor bigint not null default 0 check (budget_minor >= 0),
  category_budgets jsonb not null default '{}'::jsonb,
  updated_by uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.trip_places (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  city text check (city is null or (city = btrim(city) and char_length(city) between 1 and 80)),
  category text not null default 'sight'
    check (category in ('stay', 'food', 'sight', 'activity', 'transport', 'other')),
  link_url text check (
    link_url is null or (
      char_length(link_url) between 8 and 500
      and link_url ~* '^https?://'
    )
  ),
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 300)),
  estimated_minor bigint check (estimated_minor is null or estimated_minor >= 0),
  status text not null default 'suggested'
    check (status in ('suggested', 'shortlisted', 'selected', 'archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index trip_places_workspace_status_idx on public.trip_places (workspace_id, status, created_at desc);

create table public.trip_place_votes (
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  place_id uuid not null,
  user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id),
  foreign key (workspace_id, place_id) references public.trip_places(workspace_id, id) on delete cascade
);

create index trip_place_votes_workspace_idx on public.trip_place_votes (workspace_id, place_id);

create table public.trip_itinerary_days (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  day_number integer not null check (day_number between 1 and 90),
  day_date date,
  city text check (city is null or (city = btrim(city) and char_length(city) between 1 and 80)),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 80),
  created_at timestamptz not null default now(),
  unique (workspace_id, day_number),
  unique (workspace_id, id)
);

create index trip_itinerary_days_workspace_idx on public.trip_itinerary_days (workspace_id, day_number);

create table public.trip_itinerary_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  day_id uuid not null,
  place_id uuid,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  start_time time,
  end_time time,
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 300)),
  link_url text check (
    link_url is null or (
      char_length(link_url) between 8 and 500
      and link_url ~* '^https?://'
    )
  ),
  position integer not null default 0 check (position >= 0),
  status text not null default 'planned' check (status in ('planned', 'completed', 'skipped')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, day_id) references public.trip_itinerary_days(workspace_id, id) on delete cascade,
  foreign key (workspace_id, place_id) references public.trip_places(workspace_id, id) on delete set null
);

create index trip_itinerary_items_day_pos_idx on public.trip_itinerary_items (day_id, position, created_at);

create table public.trip_checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 100),
  scope text not null default 'group' check (scope in ('group', 'personal')),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  assigned_member_id uuid,
  category text not null default 'Packing' check (category = btrim(category) and char_length(category) between 1 and 40),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, assigned_member_id) references public.workspace_members(workspace_id, id) on delete set null
);

create index trip_checklist_workspace_scope_idx on public.trip_checklist_items (workspace_id, scope, done);
create index trip_checklist_owner_idx on public.trip_checklist_items (owner_user_id) where scope = 'personal';

-- Owner-only personal travel expenses: NEVER visible to workspace owner, admin, or other accounts.
create table public.personal_trip_expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  category text not null default 'Misc'
    check (category in ('Transport', 'Accommodation', 'Food', 'Activities', 'Shopping', 'Misc')),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  spent_on date not null default current_date,
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 280)),
  created_at timestamptz not null default now()
);

create index personal_trip_expenses_owner_ws_idx
  on public.personal_trip_expenses (workspace_id, owner_user_id, spent_on desc);

-- 2. Strict RLS & least-privilege grants -------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'trip_details', 'trip_places', 'trip_place_votes',
    'trip_itinerary_days', 'trip_itinerary_items',
    'trip_checklist_items', 'personal_trip_expenses'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end;
$$;

-- Shared trip tables: active members only
create policy trip_details_select_member on public.trip_details
  for select to authenticated using (private.is_active_member(workspace_id));
create policy trip_places_select_member on public.trip_places
  for select to authenticated using (private.is_active_member(workspace_id));
create policy trip_place_votes_select_member on public.trip_place_votes
  for select to authenticated using (private.is_active_member(workspace_id));
create policy trip_itinerary_days_select_member on public.trip_itinerary_days
  for select to authenticated using (private.is_active_member(workspace_id));
create policy trip_itinerary_items_select_member on public.trip_itinerary_items
  for select to authenticated using (private.is_active_member(workspace_id));

-- Checklists: group items visible to active members; personal items strictly owner-only
create policy trip_checklist_select_scoped on public.trip_checklist_items
  for select to authenticated using (
    private.is_active_member(workspace_id)
    and (scope = 'group' or owner_user_id = (select auth.uid()))
  );

-- Personal travel expenses: STRICTLY owner-only — zero workspace owner/admin override
create policy personal_trip_expenses_select_owner on public.personal_trip_expenses
  for select to authenticated using (
    owner_user_id = (select auth.uid())
    and private.is_active_member(workspace_id)
  );

-- 3. Private helper checking active TRIP workspace membership ----------------

create or replace function private.require_active_trip(p_workspace_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_type text;
  v_status text;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.type, w.status into v_type, v_status from public.workspaces w where w.id = p_workspace_id;
  if v_type is distinct from 'trip' then raise exception 'TRIP_ONLY' using errcode = '42501'; end if;
  if v_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
end;
$$;

revoke all on function private.require_active_trip(uuid) from public, anon, authenticated;

-- 4. Trip details & budget RPC -----------------------------------------------

create or replace function public.upsert_trip_details(
  p_workspace_id uuid,
  p_origin text,
  p_destinations text[],
  p_start_date date,
  p_end_date date,
  p_lifecycle text,
  p_budget_minor bigint,
  p_category_budgets jsonb default '{}'::jsonb
)
returns public.trip_details
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.trip_details;
  v_clean_dests text[] := '{}';
  v_d text;
begin
  perform private.require_active_trip(p_workspace_id);
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_lifecycle not in ('planning', 'upcoming', 'in_progress', 'completed') then
    raise exception 'INVALID_LIFECYCLE' using errcode = '22023';
  end if;
  if p_budget_minor is null or p_budget_minor < 0 then
    raise exception 'INVALID_BUDGET' using errcode = '22023';
  end if;
  if p_start_date is not null and p_end_date is not null and p_end_date < p_start_date then
    raise exception 'INVALID_DATES' using errcode = '22023';
  end if;

  if p_destinations is not null then
    foreach v_d in array p_destinations loop
      if btrim(coalesce(v_d, '')) <> '' then
        v_clean_dests := array_append(v_clean_dests, left(btrim(v_d), 80));
      end if;
    end loop;
  end if;

  insert into public.trip_details (
    workspace_id, origin, destinations, start_date, end_date,
    lifecycle, budget_minor, category_budgets, updated_by, updated_at
  )
  values (
    p_workspace_id,
    nullif(btrim(coalesce(p_origin, '')), ''),
    v_clean_dests,
    p_start_date,
    p_end_date,
    p_lifecycle,
    p_budget_minor,
    coalesce(p_category_budgets, '{}'::jsonb),
    v_uid,
    now()
  )
  on conflict (workspace_id) do update set
    origin = excluded.origin,
    destinations = excluded.destinations,
    start_date = excluded.start_date,
    end_date = excluded.end_date,
    lifecycle = excluded.lifecycle,
    budget_minor = excluded.budget_minor,
    category_budgets = excluded.category_budgets,
    updated_by = v_uid,
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

-- 5. Destination board & voting RPCs -----------------------------------------

create or replace function public.add_trip_place(
  p_workspace_id uuid,
  p_title text,
  p_city text,
  p_category text,
  p_link_url text,
  p_note text,
  p_estimated_minor bigint
)
returns public.trip_places
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.trip_places;
  v_url text := nullif(btrim(coalesce(p_link_url, '')), '');
begin
  perform private.require_active_trip(p_workspace_id);
  if p_category not in ('stay', 'food', 'sight', 'activity', 'transport', 'other') then
    raise exception 'INVALID_CATEGORY' using errcode = '22023';
  end if;
  if v_url is not null and v_url !~* '^https?://' then
    raise exception 'INVALID_URL' using errcode = '22023';
  end if;
  if p_estimated_minor is not null and p_estimated_minor < 0 then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;

  insert into public.trip_places (
    workspace_id, title, city, category, link_url, note, estimated_minor, created_by
  )
  values (
    p_workspace_id,
    btrim(coalesce(p_title, '')),
    nullif(btrim(coalesce(p_city, '')), ''),
    p_category,
    v_url,
    nullif(btrim(coalesce(p_note, '')), ''),
    p_estimated_minor,
    v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.toggle_trip_place_vote(
  p_workspace_id uuid,
  p_place_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_exists boolean;
begin
  perform private.require_active_trip(p_workspace_id);
  if not exists (
    select 1 from public.trip_places tp
    where tp.id = p_place_id and tp.workspace_id = p_workspace_id
  ) then
    raise exception 'PLACE_NOT_FOUND' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.trip_place_votes v
    where v.place_id = p_place_id and v.user_id = v_uid
  ) into v_exists;

  if v_exists then
    delete from public.trip_place_votes
    where place_id = p_place_id and user_id = v_uid;
    return false;
  else
    insert into public.trip_place_votes (workspace_id, place_id, user_id)
    values (p_workspace_id, p_place_id, v_uid)
    on conflict (place_id, user_id) do nothing;
    return true;
  end if;
end;
$$;

-- Organizer (owner/admin) records final destination decision explicitly (no auto winner).
create or replace function public.set_trip_place_status(
  p_workspace_id uuid,
  p_place_id uuid,
  p_status text
)
returns public.trip_places
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.trip_places;
begin
  perform private.require_active_trip(p_workspace_id);
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_status not in ('suggested', 'shortlisted', 'selected', 'archived') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;

  update public.trip_places
  set status = p_status
  where id = p_place_id and workspace_id = p_workspace_id
  returning * into v_row;

  if v_row.id is null then raise exception 'PLACE_NOT_FOUND' using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

-- 6. Day-by-day itinerary & reorder RPCs -------------------------------------

create or replace function public.add_trip_itinerary_day(
  p_workspace_id uuid,
  p_day_number integer,
  p_day_date date,
  p_city text,
  p_title text
)
returns public.trip_itinerary_days
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.trip_itinerary_days;
begin
  perform private.require_active_trip(p_workspace_id);
  if p_day_number is null or p_day_number not between 1 and 90 then
    raise exception 'INVALID_DAY' using errcode = '22023';
  end if;

  insert into public.trip_itinerary_days (workspace_id, day_number, day_date, city, title)
  values (
    p_workspace_id,
    p_day_number,
    p_day_date,
    nullif(btrim(coalesce(p_city, '')), ''),
    btrim(coalesce(p_title, ''))
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.add_trip_itinerary_item(
  p_workspace_id uuid,
  p_day_id uuid,
  p_place_id uuid,
  p_title text,
  p_start_time time,
  p_end_time time,
  p_note text,
  p_link_url text
)
returns public.trip_itinerary_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pos integer;
  v_url text := nullif(btrim(coalesce(p_link_url, '')), '');
  v_row public.trip_itinerary_items;
begin
  perform private.require_active_trip(p_workspace_id);
  if not exists (
    select 1 from public.trip_itinerary_days d
    where d.id = p_day_id and d.workspace_id = p_workspace_id
  ) then
    raise exception 'DAY_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_url is not null and v_url !~* '^https?://' then
    raise exception 'INVALID_URL' using errcode = '22023';
  end if;

  select coalesce(max(i.position) + 1, 0) into v_pos
  from public.trip_itinerary_items i
  where i.day_id = p_day_id;

  insert into public.trip_itinerary_items (
    workspace_id, day_id, place_id, title, start_time, end_time, note, link_url, position, created_by
  )
  values (
    p_workspace_id, p_day_id, p_place_id, btrim(coalesce(p_title, '')),
    p_start_time, p_end_time, nullif(btrim(coalesce(p_note, '')), ''), v_url, v_pos, v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.update_trip_itinerary_item(
  p_workspace_id uuid,
  p_item_id uuid,
  p_title text,
  p_start_time time,
  p_end_time time,
  p_note text,
  p_status text
)
returns public.trip_itinerary_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.trip_itinerary_items;
begin
  perform private.require_active_trip(p_workspace_id);
  if p_status not in ('planned', 'completed', 'skipped') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;

  update public.trip_itinerary_items
  set title = btrim(coalesce(p_title, '')),
      start_time = p_start_time,
      end_time = p_end_time,
      note = nullif(btrim(coalesce(p_note, '')), ''),
      status = p_status
  where id = p_item_id and workspace_id = p_workspace_id
  returning * into v_row;

  if v_row.id is null then raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

create or replace function public.reorder_trip_itinerary_item(
  p_workspace_id uuid,
  p_item_id uuid,
  p_direction text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cur public.trip_itinerary_items;
  v_swap public.trip_itinerary_items;
  v_cur_pos integer;
  v_swap_pos integer;
begin
  perform private.require_active_trip(p_workspace_id);
  if p_direction not in ('up', 'down') then
    raise exception 'INVALID_DIRECTION' using errcode = '22023';
  end if;

  select * into v_cur from public.trip_itinerary_items i
  where i.id = p_item_id and i.workspace_id = p_workspace_id
  for update;
  if v_cur.id is null then raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002'; end if;

  -- Lock sibling items in deterministic order to avoid race conditions.
  perform 1 from public.trip_itinerary_items i
  where i.day_id = v_cur.day_id
  order by i.position, i.created_at, i.id
  for update;

  if p_direction = 'up' then
    select * into v_swap from public.trip_itinerary_items i
    where i.day_id = v_cur.day_id
      and (i.position < v_cur.position or (i.position = v_cur.position and i.created_at < v_cur.created_at))
    order by i.position desc, i.created_at desc
    limit 1;
  else
    select * into v_swap from public.trip_itinerary_items i
    where i.day_id = v_cur.day_id
      and (i.position > v_cur.position or (i.position = v_cur.position and i.created_at > v_cur.created_at))
    order by i.position asc, i.created_at asc
    limit 1;
  end if;

  if v_swap.id is null then return; end if;

  v_cur_pos := v_cur.position;
  v_swap_pos := v_swap.position;
  if v_cur_pos = v_swap_pos then
    if p_direction = 'up' then v_swap_pos := v_cur_pos + 1; else v_cur_pos := v_swap_pos + 1; end if;
    update public.trip_itinerary_items set position = v_cur_pos where id = v_cur.id;
    update public.trip_itinerary_items set position = v_swap_pos where id = v_swap.id;
  else
    update public.trip_itinerary_items set position = v_swap_pos where id = v_cur.id;
    update public.trip_itinerary_items set position = v_cur_pos where id = v_swap.id;
  end if;
end;
$$;

-- 7. Packing checklists (group + owner-only personal) ------------------------

create or replace function public.add_trip_checklist_item(
  p_workspace_id uuid,
  p_title text,
  p_scope text,
  p_category text,
  p_assigned_member_id uuid default null
)
returns public.trip_checklist_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.trip_checklist_items;
begin
  perform private.require_active_trip(p_workspace_id);
  if p_scope not in ('group', 'personal') then
    raise exception 'INVALID_SCOPE' using errcode = '22023';
  end if;
  insert into public.trip_checklist_items (
    workspace_id, title, scope, owner_user_id, assigned_member_id, category
  )
  values (
    p_workspace_id,
    btrim(coalesce(p_title, '')),
    p_scope,
    v_uid,
    case when p_scope = 'group' then p_assigned_member_id else null end,
    coalesce(nullif(btrim(coalesce(p_category, '')), ''), 'Packing')
  )
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.toggle_trip_checklist_item(
  p_workspace_id uuid,
  p_item_id uuid,
  p_done boolean
)
returns public.trip_checklist_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.trip_checklist_items;
  v_updated public.trip_checklist_items;
begin
  perform private.require_active_trip(p_workspace_id);
  select * into v_item from public.trip_checklist_items ci
  where ci.id = p_item_id and ci.workspace_id = p_workspace_id
  for update;

  if v_item.id is null then raise exception 'ITEM_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_item.scope = 'personal' and v_item.owner_user_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.trip_checklist_items set done = coalesce(p_done, false)
  where id = v_item.id
  returning * into v_updated;

  return v_updated;
end;
$$;

-- 8. Owner-only personal travel expenses RPCs (NO admin/owner overrides!) ----

create or replace function public.add_personal_trip_expense(
  p_workspace_id uuid,
  p_title text,
  p_category text,
  p_amount_minor bigint,
  p_spent_on date,
  p_note text
)
returns public.personal_trip_expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.personal_trip_expenses;
begin
  perform private.require_active_trip(p_workspace_id);
  if p_category not in ('Transport', 'Accommodation', 'Food', 'Activities', 'Shopping', 'Misc') then
    raise exception 'INVALID_CATEGORY' using errcode = '22023';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;

  insert into public.personal_trip_expenses (
    workspace_id, owner_user_id, title, category, amount_minor, spent_on, note
  )
  values (
    p_workspace_id,
    v_uid,
    btrim(coalesce(p_title, '')),
    p_category,
    p_amount_minor,
    coalesce(p_spent_on, current_date),
    nullif(btrim(coalesce(p_note, '')), '')
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.delete_personal_trip_expense(
  p_workspace_id uuid,
  p_expense_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_deleted uuid;
begin
  perform private.require_active_trip(p_workspace_id);
  -- Strictly owner_user_id = auth.uid(); no workspace owner/admin override.
  delete from public.personal_trip_expenses pe
  where pe.id = p_expense_id
    and pe.workspace_id = p_workspace_id
    and pe.owner_user_id = v_uid
  returning pe.id into v_deleted;

  if v_deleted is null then
    raise exception 'PERSONAL_EXPENSE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- Restrict execute strictly to authenticated callers.
revoke all on function public.upsert_trip_details(uuid, text, text[], date, date, text, bigint, jsonb) from public, anon;
revoke all on function public.add_trip_place(uuid, text, text, text, text, text, bigint) from public, anon;
revoke all on function public.toggle_trip_place_vote(uuid, uuid) from public, anon;
revoke all on function public.set_trip_place_status(uuid, uuid, text) from public, anon;
revoke all on function public.add_trip_itinerary_day(uuid, integer, date, text, text) from public, anon;
revoke all on function public.add_trip_itinerary_item(uuid, uuid, uuid, text, time, time, text, text) from public, anon;
revoke all on function public.update_trip_itinerary_item(uuid, uuid, text, time, time, text, text) from public, anon;
revoke all on function public.reorder_trip_itinerary_item(uuid, uuid, text) from public, anon;
revoke all on function public.add_trip_checklist_item(uuid, text, text, text, uuid) from public, anon;
revoke all on function public.toggle_trip_checklist_item(uuid, uuid, boolean) from public, anon;
revoke all on function public.add_personal_trip_expense(uuid, text, text, bigint, date, text) from public, anon;
revoke all on function public.delete_personal_trip_expense(uuid, uuid) from public, anon;

grant execute on function public.upsert_trip_details(uuid, text, text[], date, date, text, bigint, jsonb) to authenticated;
grant execute on function public.add_trip_place(uuid, text, text, text, text, text, bigint) to authenticated;
grant execute on function public.toggle_trip_place_vote(uuid, uuid) to authenticated;
grant execute on function public.set_trip_place_status(uuid, uuid, text) to authenticated;
grant execute on function public.add_trip_itinerary_day(uuid, integer, date, text, text) to authenticated;
grant execute on function public.add_trip_itinerary_item(uuid, uuid, uuid, text, time, time, text, text) to authenticated;
grant execute on function public.update_trip_itinerary_item(uuid, uuid, text, time, time, text, text) to authenticated;
grant execute on function public.reorder_trip_itinerary_item(uuid, uuid, text) to authenticated;
grant execute on function public.add_trip_checklist_item(uuid, text, text, text, uuid) to authenticated;
grant execute on function public.toggle_trip_checklist_item(uuid, uuid, boolean) to authenticated;
grant execute on function public.add_personal_trip_expense(uuid, text, text, bigint, date, text) to authenticated;
grant execute on function public.delete_personal_trip_expense(uuid, uuid) to authenticated;

-- Phase 6: Workspace Communication
-- Real-time group chat (replies, cursor pagination, idempotent nonce, rate limit),
-- unread message tracking, admin-only announcements, interactive polls & closing decisions,
-- and private Realtime channel rotation via workspaces.realtime_version.
-- Zero paid services; strict RLS; zero IOU or personal expense data ever enters channels.

-- 1. Channel rotation column & revocation trigger ----------------------------

alter table public.workspaces
  add column if not exists realtime_version integer not null default 1 check (realtime_version >= 1);

create or replace function private.bump_realtime_version_on_revocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'active' and new.status in ('left', 'removed') then
    update public.workspaces
    set realtime_version = realtime_version + 1,
        updated_at = now()
    where id = new.workspace_id;
  end if;
  return new;
end;
$$;

revoke all on function private.bump_realtime_version_on_revocation() from public, anon, authenticated;

drop trigger if exists workspace_members_bump_rt_trg on public.workspace_members;
create trigger workspace_members_bump_rt_trg
  after update of status on public.workspace_members
  for each row execute function private.bump_realtime_version_on_revocation();

-- 2. Communication tables ----------------------------------------------------

create table public.workspace_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  sender_id uuid not null references auth.users(id) on delete restrict,
  sender_name_snapshot text not null check (char_length(sender_name_snapshot) between 1 and 80),
  reply_to_id uuid,
  body text not null check (body = btrim(body) and char_length(body) between 1 and 1000),
  client_nonce text not null check (char_length(client_nonce) between 8 and 80),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, sender_id, client_nonce),
  foreign key (workspace_id, reply_to_id) references public.workspace_messages(workspace_id, id) on delete set null
);

create index workspace_messages_ws_created_idx
  on public.workspace_messages (workspace_id, created_at desc, id desc);
create index workspace_messages_rate_idx
  on public.workspace_messages (workspace_id, sender_id, created_at desc);

create table public.workspace_read_state (
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  last_read_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.workspace_announcements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  author_id uuid not null references auth.users(id) on delete restrict,
  author_name_snapshot text not null check (char_length(author_name_snapshot) between 1 and 80),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 120),
  body text not null check (body = btrim(body) and char_length(body) between 1 and 1500),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create index workspace_announcements_ws_idx
  on public.workspace_announcements (workspace_id, pinned desc, created_at desc);

create table public.workspace_polls (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_by_name text not null check (char_length(created_by_name) between 1 and 80),
  question text not null check (question = btrim(question) and char_length(question) between 3 and 200),
  status text not null default 'open' check (status in ('open', 'closed')),
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  closed_by uuid references auth.users(id) on delete restrict,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index workspace_polls_ws_status_idx
  on public.workspace_polls (workspace_id, status, created_at desc);

create table public.workspace_poll_options (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  poll_id uuid not null,
  label text not null check (label = btrim(label) and char_length(label) between 1 and 100),
  position integer not null default 0 check (position >= 0),
  unique (workspace_id, id),
  foreign key (workspace_id, poll_id) references public.workspace_polls(workspace_id, id) on delete cascade
);

create table public.workspace_poll_votes (
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  poll_id uuid not null,
  option_id uuid not null,
  user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id),
  foreign key (workspace_id, poll_id) references public.workspace_polls(workspace_id, id) on delete cascade,
  foreign key (workspace_id, option_id) references public.workspace_poll_options(workspace_id, id) on delete cascade
);

create index workspace_poll_votes_poll_idx on public.workspace_poll_votes (poll_id, option_id);

-- 3. Strict RLS & least-privilege grants -------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'workspace_messages', 'workspace_read_state', 'workspace_announcements',
    'workspace_polls', 'workspace_poll_options', 'workspace_poll_votes'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end;
$$;

create policy ws_messages_select_member on public.workspace_messages
  for select to authenticated using (private.is_active_member(workspace_id));
create policy ws_read_state_select_own on public.workspace_read_state
  for select to authenticated using (user_id = (select auth.uid()) and private.is_active_member(workspace_id));
create policy ws_announcements_select_member on public.workspace_announcements
  for select to authenticated using (private.is_active_member(workspace_id));
create policy ws_polls_select_member on public.workspace_polls
  for select to authenticated using (private.is_active_member(workspace_id));
create policy ws_poll_options_select_member on public.workspace_poll_options
  for select to authenticated using (private.is_active_member(workspace_id));
create policy ws_poll_votes_select_member on public.workspace_poll_votes
  for select to authenticated using (private.is_active_member(workspace_id));

-- 4. Private Realtime channel authorization (guarded for environments with realtime.messages)
create or replace function private.can_access_workspace_channel(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_ws_text text;
  v_ver_text text;
  v_ws_id uuid;
  v_ver integer;
  v_current_ver integer;
begin
  if (select auth.uid()) is null or p_topic is null then return false; end if;
  v_prefix := split_part(p_topic, ':', 1);
  v_ws_text := split_part(p_topic, ':', 2);
  v_ver_text := split_part(p_topic, ':', 3);
  if v_prefix <> 'workspace' or v_ver_text !~ '^v\d+$' then return false; end if;
  if v_ws_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_ws_id := v_ws_text::uuid;
  v_ver := substring(v_ver_text from 2)::integer;

  if not private.is_active_member(v_ws_id) then return false; end if;
  select w.realtime_version into v_current_ver from public.workspaces w where w.id = v_ws_id;
  return v_current_ver = v_ver;
end;
$$;

revoke all on function private.can_access_workspace_channel(text) from public, anon;
grant execute on function private.can_access_workspace_channel(text) to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'realtime' and c.relname = 'messages'
  ) then
    execute 'drop policy if exists ws_realtime_select on realtime.messages';
    execute 'drop policy if exists ws_realtime_insert on realtime.messages';
    execute 'create policy ws_realtime_select on realtime.messages for select to authenticated using (private.can_access_workspace_channel(realtime.topic()))';
    execute 'create policy ws_realtime_insert on realtime.messages for insert to authenticated with check (private.can_access_workspace_channel(realtime.topic()))';
  end if;
exception
  when insufficient_privilege then
    -- Some constrained environments restrict policies on realtime schema outside dashboard.
    raise notice 'Skipped realtime.messages policy creation due to privilege boundary.';
end;
$$;

-- 5. Transactional RPCs ------------------------------------------------------

create or replace function public.send_workspace_message(
  p_workspace_id uuid,
  p_body text,
  p_client_nonce text,
  p_reply_to_id uuid default null
)
returns public.workspace_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.workspace_messages;
  v_sender_name text;
  v_body text := btrim(coalesce(p_body, ''));
  v_nonce text := btrim(coalesce(p_client_nonce, ''));
  v_recent integer;
  v_row public.workspace_messages;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 1000 then
    raise exception 'INVALID_MESSAGE' using errcode = '22023';
  end if;
  if char_length(v_nonce) < 8 or char_length(v_nonce) > 80 then
    raise exception 'INVALID_NONCE' using errcode = '22023';
  end if;

  -- Idempotent duplicate check (safe retries across flaky mobile networks)
  select * into v_existing from public.workspace_messages m
  where m.workspace_id = p_workspace_id and m.sender_id = v_uid and m.client_nonce = v_nonce;
  if v_existing.id is not null then return v_existing; end if;

  -- Rate limit: max 10 messages per 10 seconds per member per workspace
  select count(*) into v_recent from public.workspace_messages m
  where m.workspace_id = p_workspace_id
    and m.sender_id = v_uid
    and m.created_at > now() - interval '10 seconds';
  if v_recent >= 10 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;

  if p_reply_to_id is not null and not exists (
    select 1 from public.workspace_messages m
    where m.id = p_reply_to_id and m.workspace_id = p_workspace_id
  ) then
    raise exception 'REPLY_TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Member') into v_sender_name
  from public.profiles p where p.id = v_uid;

  insert into public.workspace_messages (
    workspace_id, sender_id, sender_name_snapshot, reply_to_id, body, client_nonce
  )
  values (
    p_workspace_id, v_uid, coalesce(v_sender_name, 'Member'), p_reply_to_id, v_body, v_nonce
  )
  returning * into v_row;

  -- Sender has read up to their own message
  insert into public.workspace_read_state (workspace_id, user_id, last_read_at)
  values (p_workspace_id, v_uid, v_row.created_at)
  on conflict (workspace_id, user_id) do update
    set last_read_at = greatest(public.workspace_read_state.last_read_at, excluded.last_read_at);

  return v_row;
end;
$$;

create or replace function public.mark_workspace_messages_read(p_workspace_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  insert into public.workspace_read_state (workspace_id, user_id, last_read_at)
  values (p_workspace_id, v_uid, v_now)
  on conflict (workspace_id, user_id) do update set last_read_at = v_now;
  return v_now;
end;
$$;

create or replace function public.post_workspace_announcement(
  p_workspace_id uuid,
  p_title text,
  p_body text,
  p_pinned boolean default false
)
returns public.workspace_announcements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_author_name text;
  v_row public.workspace_announcements;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Admin') into v_author_name
  from public.profiles p where p.id = v_uid;

  insert into public.workspace_announcements (
    workspace_id, author_id, author_name_snapshot, title, body, pinned
  )
  values (
    p_workspace_id, v_uid, coalesce(v_author_name, 'Admin'),
    btrim(coalesce(p_title, '')), btrim(coalesce(p_body, '')), coalesce(p_pinned, false)
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.delete_workspace_announcement(
  p_workspace_id uuid,
  p_announcement_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  delete from public.workspace_announcements
  where id = p_announcement_id and workspace_id = p_workspace_id;
end;
$$;

create or replace function public.create_workspace_poll(
  p_workspace_id uuid,
  p_question text,
  p_options text[]
)
returns public.workspace_polls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text;
  v_poll public.workspace_polls;
  v_opt text;
  v_idx integer := 0;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if array_length(p_options, 1) is null or array_length(p_options, 1) < 2 or array_length(p_options, 1) > 8 then
    raise exception 'INVALID_OPTIONS' using errcode = '22023';
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), 'Member') into v_name
  from public.profiles p where p.id = v_uid;

  insert into public.workspace_polls (workspace_id, created_by, created_by_name, question)
  values (p_workspace_id, v_uid, coalesce(v_name, 'Member'), btrim(coalesce(p_question, '')))
  returning * into v_poll;

  foreach v_opt in array p_options loop
    if btrim(coalesce(v_opt, '')) = '' then
      raise exception 'INVALID_OPTIONS' using errcode = '22023';
    end if;
    insert into public.workspace_poll_options (workspace_id, poll_id, label, position)
    values (p_workspace_id, v_poll.id, left(btrim(v_opt), 100), v_idx);
    v_idx := v_idx + 1;
  end loop;

  return v_poll;
end;
$$;

create or replace function public.cast_workspace_poll_vote(
  p_workspace_id uuid,
  p_poll_id uuid,
  p_option_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_poll public.workspace_polls;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;

  select * into v_poll from public.workspace_polls p
  where p.id = p_poll_id and p.workspace_id = p_workspace_id
  for update;
  if v_poll.id is null then raise exception 'POLL_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_poll.status <> 'open' then raise exception 'POLL_CLOSED' using errcode = 'P0001'; end if;

  if not exists (
    select 1 from public.workspace_poll_options o
    where o.id = p_option_id and o.poll_id = p_poll_id and o.workspace_id = p_workspace_id
  ) then
    raise exception 'OPTION_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.workspace_poll_votes (workspace_id, poll_id, option_id, user_id)
  values (p_workspace_id, p_poll_id, p_option_id, v_uid)
  on conflict (poll_id, user_id) do update set option_id = excluded.option_id, created_at = now();
end;
$$;

create or replace function public.close_workspace_poll(
  p_workspace_id uuid,
  p_poll_id uuid,
  p_decision_note text default null
)
returns public.workspace_polls
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_poll public.workspace_polls;
  v_updated public.workspace_polls;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  select * into v_poll from public.workspace_polls p
  where p.id = p_poll_id and p.workspace_id = p_workspace_id
  for update;
  if v_poll.id is null then raise exception 'POLL_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_poll.created_by <> v_uid and not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_poll.status <> 'open' then raise exception 'POLL_CLOSED' using errcode = 'P0001'; end if;

  update public.workspace_polls
  set status = 'closed',
      decision_note = nullif(btrim(coalesce(p_decision_note, '')), ''),
      closed_by = v_uid,
      closed_at = now()
  where id = p_poll_id
  returning * into v_updated;

  return v_updated;
end;
$$;

revoke all on function public.send_workspace_message(uuid, text, text, uuid) from public, anon;
revoke all on function public.mark_workspace_messages_read(uuid) from public, anon;
revoke all on function public.post_workspace_announcement(uuid, text, text, boolean) from public, anon;
revoke all on function public.delete_workspace_announcement(uuid, uuid) from public, anon;
revoke all on function public.create_workspace_poll(uuid, text, text[]) from public, anon;
revoke all on function public.cast_workspace_poll_vote(uuid, uuid, uuid) from public, anon;
revoke all on function public.close_workspace_poll(uuid, uuid, text) from public, anon;

grant execute on function public.send_workspace_message(uuid, text, text, uuid) to authenticated;
grant execute on function public.mark_workspace_messages_read(uuid) to authenticated;
grant execute on function public.post_workspace_announcement(uuid, text, text, boolean) to authenticated;
grant execute on function public.delete_workspace_announcement(uuid, uuid) to authenticated;
grant execute on function public.create_workspace_poll(uuid, text, text[]) to authenticated;
grant execute on function public.cast_workspace_poll_vote(uuid, uuid, uuid) to authenticated;
grant execute on function public.close_workspace_poll(uuid, uuid, text) to authenticated;

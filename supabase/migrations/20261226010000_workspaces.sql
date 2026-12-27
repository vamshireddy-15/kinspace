-- Phase 2.3: Workspaces, memberships, invitations, atomic RPCs, and strict RLS.
-- No chores, bills, expenses, itinerary, or private IOUs in this migration.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- 1. Tables -------------------------------------------------------------------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 2 and 80),
  type text not null check (type in ('household', 'trip')),
  description text check (
    description is null or (description = btrim(description) and char_length(description) between 1 and 240)
  ),
  currency text not null default 'INR' check (currency = 'INR'),
  timezone text not null default 'Asia/Kolkata' check (
    timezone = btrim(timezone) and char_length(timezone) between 1 and 64
  ),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index workspaces_status_idx on public.workspaces (status);
create index workspaces_created_by_idx on public.workspaces (created_by);

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'left', 'removed')),
  display_name_snapshot text check (
    display_name_snapshot is null or char_length(display_name_snapshot) between 1 and 60
  ),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (workspace_id, user_id),
  check ((status = 'active' and left_at is null) or (status <> 'active' and left_at is not null))
);

create index workspace_members_user_status_idx on public.workspace_members (user_id, status);
create index workspace_members_workspace_status_idx on public.workspace_members (workspace_id, status);
create unique index workspace_one_active_owner_idx
  on public.workspace_members (workspace_id)
  where role = 'owner' and status = 'active';

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  token_hash text not null unique check (char_length(token_hash) = 64),
  code_hash text not null unique check (char_length(code_hash) = 64),
  code_hint text not null check (char_length(code_hint) between 4 and 12),
  label text check (label is null or (label = btrim(label) and char_length(label) between 1 and 60)),
  max_uses integer not null default 10 check (max_uses between 1 and 100),
  uses_count integer not null default 0 check (uses_count >= 0 and uses_count <= max_uses),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create index workspace_invitations_workspace_idx
  on public.workspace_invitations (workspace_id, created_at desc);

-- 2. Private non-recursive RLS helpers ---------------------------------------

create or replace function private.is_active_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.status = 'active'
  );
$$;

create or replace function private.is_workspace_admin(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.status = 'active'
      and wm.role in ('owner', 'admin')
  );
$$;

create or replace function private.is_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = (select auth.uid())
      and wm.status = 'active'
      and wm.role = 'owner'
  );
$$;

revoke all on function private.is_active_member(uuid) from public, anon;
revoke all on function private.is_workspace_admin(uuid) from public, anon;
revoke all on function private.is_workspace_owner(uuid) from public, anon;
grant execute on function private.is_active_member(uuid) to authenticated;
grant execute on function private.is_workspace_admin(uuid) to authenticated;
grant execute on function private.is_workspace_owner(uuid) to authenticated;

-- 3. RLS & least-privilege grants --------------------------------------------
-- All writes go through validated transactional RPCs below; direct DML is revoked.

alter table public.workspaces enable row level security;
revoke all on table public.workspaces from public, anon, authenticated;
grant select on table public.workspaces to authenticated;

create policy workspaces_select_member on public.workspaces
  for select to authenticated
  using (private.is_active_member(id));

alter table public.workspace_members enable row level security;
revoke all on table public.workspace_members from public, anon, authenticated;
grant select on table public.workspace_members to authenticated;

create policy workspace_members_select_same_workspace on public.workspace_members
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    or private.is_active_member(workspace_id)
  );

alter table public.workspace_invitations enable row level security;
revoke all on table public.workspace_invitations from public, anon, authenticated;
-- Exclude token_hash and code_hash from column grants even for admins.
grant select (id, workspace_id, created_by, code_hint, label, max_uses, uses_count, expires_at, revoked_at, created_at)
  on table public.workspace_invitations to authenticated;

create policy workspace_invitations_select_admin on public.workspace_invitations
  for select to authenticated
  using (private.is_workspace_admin(workspace_id));

-- 4. Transactional RPCs ------------------------------------------------------

create or replace function public.create_workspace(
  p_name text,
  p_type text,
  p_description text default null,
  p_timezone text default 'Asia/Kolkata'
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_tz text := coalesce(nullif(btrim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');
  v_label text;
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if p_type not in ('household', 'trip') then
    raise exception 'INVALID_WORKSPACE_TYPE' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'INVALID_WORKSPACE_NAME' using errcode = '22023';
  end if;
  if v_desc is not null and char_length(v_desc) > 240 then
    raise exception 'INVALID_WORKSPACE_DESCRIPTION' using errcode = '22023';
  end if;
  if char_length(v_tz) > 64 then
    raise exception 'INVALID_TIMEZONE' using errcode = '22023';
  end if;

  select p.display_name into v_label from public.profiles p where p.id = v_uid;

  insert into public.workspaces (name, type, description, timezone, created_by)
  values (v_name, p_type, v_desc, v_tz, v_uid)
  returning * into v_ws;

  insert into public.workspace_members (workspace_id, user_id, role, status, display_name_snapshot)
  values (v_ws.id, v_uid, 'owner', 'active', v_label);

  return v_ws;
end;
$$;

create or replace function public.update_workspace(
  p_workspace_id uuid,
  p_name text,
  p_description text default null,
  p_timezone text default null
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_tz text := nullif(btrim(coalesce(p_timezone, '')), '');
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'INVALID_WORKSPACE_NAME' using errcode = '22023';
  end if;
  if v_desc is not null and char_length(v_desc) > 240 then
    raise exception 'INVALID_WORKSPACE_DESCRIPTION' using errcode = '22023';
  end if;
  if v_tz is not null and char_length(v_tz) > 64 then
    raise exception 'INVALID_TIMEZONE' using errcode = '22023';
  end if;

  update public.workspaces
  set name = v_name,
      description = v_desc,
      timezone = coalesce(v_tz, timezone),
      updated_at = now()
  where id = p_workspace_id and status = 'active'
  returning * into v_ws;

  if v_ws.id is null then
    raise exception 'WORKSPACE_ARCHIVED_OR_MISSING' using errcode = 'P0001';
  end if;

  return v_ws;
end;
$$;

create or replace function public.set_workspace_status(
  p_workspace_id uuid,
  p_status text
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if not private.is_workspace_owner(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_status not in ('active', 'archived') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;

  update public.workspaces
  set status = p_status,
      updated_at = now()
  where id = p_workspace_id
  returning * into v_ws;

  return v_ws;
end;
$$;

create or replace function public.create_workspace_invitation(
  p_workspace_id uuid,
  p_token_hash text,
  p_code_hash text,
  p_code_hint text,
  p_label text default null,
  p_expires_in_hours integer default 168,
  p_max_uses integer default 10
)
returns table (
  id uuid,
  workspace_id uuid,
  code_hint text,
  label text,
  max_uses integer,
  uses_count integer,
  expires_at timestamptz,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_status text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select w.status into v_status from public.workspaces w where w.id = p_workspace_id;
  if v_status is distinct from 'active' then
    raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001';
  end if;

  if p_expires_in_hours is null or p_expires_in_hours < 1 or p_expires_in_hours > 720 then
    raise exception 'INVALID_EXPIRY' using errcode = '22023';
  end if;
  if p_max_uses is null or p_max_uses < 1 or p_max_uses > 100 then
    raise exception 'INVALID_MAX_USES' using errcode = '22023';
  end if;
  if char_length(coalesce(p_token_hash, '')) <> 64 or char_length(coalesce(p_code_hash, '')) <> 64 then
    raise exception 'INVALID_DIGEST' using errcode = '22023';
  end if;
  if v_label is not null and char_length(v_label) > 60 then
    raise exception 'INVALID_LABEL' using errcode = '22023';
  end if;

  return query
  insert into public.workspace_invitations (
    workspace_id, created_by, token_hash, code_hash, code_hint, label, max_uses, expires_at
  )
  values (
    p_workspace_id,
    v_uid,
    p_token_hash,
    p_code_hash,
    p_code_hint,
    v_label,
    p_max_uses,
    now() + make_interval(hours => p_expires_in_hours)
  )
  returning
    workspace_invitations.id,
    workspace_invitations.workspace_id,
    workspace_invitations.code_hint,
    workspace_invitations.label,
    workspace_invitations.max_uses,
    workspace_invitations.uses_count,
    workspace_invitations.expires_at,
    workspace_invitations.created_at;
end;
$$;

create or replace function public.revoke_workspace_invitation(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_workspace_id uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select wi.workspace_id into v_workspace_id
  from public.workspace_invitations wi
  where wi.id = p_invitation_id;

  if v_workspace_id is null or not private.is_workspace_admin(v_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.workspace_invitations
  set revoked_at = coalesce(revoked_at, now())
  where id = p_invitation_id;

  return true;
end;
$$;

create or replace function public.redeem_workspace_invitation(
  p_hash text,
  p_mode text
)
returns table (
  workspace_id uuid,
  workspace_name text,
  workspace_type text,
  role text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.workspace_invitations;
  v_ws public.workspaces;
  v_existing public.workspace_members;
  v_label text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if p_mode not in ('token', 'code') or char_length(coalesce(p_hash, '')) <> 64 then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  -- Lock invitation row to prevent concurrent over-redemption.
  if p_mode = 'token' then
    select * into v_inv
    from public.workspace_invitations wi
    where wi.token_hash = p_hash
    for update;
  else
    select * into v_inv
    from public.workspace_invitations wi
    where wi.code_hash = p_hash
    for update;
  end if;

  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.expires_at <= now() or v_inv.uses_count >= v_inv.max_uses then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  select * into v_ws from public.workspaces w where w.id = v_inv.workspace_id;
  if v_ws.id is null or v_ws.status <> 'active' then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.workspace_members wm
  where wm.workspace_id = v_inv.workspace_id and wm.user_id = v_uid;

  if v_existing.id is not null and v_existing.status = 'active' then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;
  if v_existing.id is not null and v_existing.status = 'removed' then
    raise exception 'MEMBER_REMOVED' using errcode = '42501';
  end if;

  select p.display_name into v_label from public.profiles p where p.id = v_uid;

  if v_existing.id is not null and v_existing.status = 'left' then
    update public.workspace_members
    set status = 'active',
        role = 'member',
        display_name_snapshot = v_label,
        joined_at = now(),
        left_at = null
    where id = v_existing.id;
  else
    insert into public.workspace_members (workspace_id, user_id, role, status, display_name_snapshot)
    values (v_inv.workspace_id, v_uid, 'member', 'active', v_label);
  end if;

  update public.workspace_invitations
  set uses_count = uses_count + 1
  where id = v_inv.id;

  return query select v_ws.id, v_ws.name, v_ws.type, 'member'::text;
end;
$$;

create or replace function public.update_member_role(
  p_workspace_id uuid,
  p_member_id uuid,
  p_role text
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_target public.workspace_members;
  v_updated public.workspace_members;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if not private.is_workspace_owner(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'member') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  select * into v_target
  from public.workspace_members wm
  where wm.id = p_member_id and wm.workspace_id = p_workspace_id and wm.status = 'active'
  for update;

  if v_target.id is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_target.role = 'owner' then
    raise exception 'CANNOT_CHANGE_OWNER' using errcode = '42501';
  end if;

  update public.workspace_members
  set role = p_role
  where id = v_target.id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.transfer_workspace_ownership(
  p_workspace_id uuid,
  p_new_owner_member_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_current public.workspace_members;
  v_target public.workspace_members;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  select * into v_current
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.role = 'owner' and wm.status = 'active'
  for update;

  if v_current.id is null then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_target
  from public.workspace_members wm
  where wm.id = p_new_owner_member_id and wm.workspace_id = p_workspace_id and wm.status = 'active'
  for update;

  if v_target.id is null or v_target.id = v_current.id then
    raise exception 'INVALID_TARGET' using errcode = '22023';
  end if;

  -- Demote first so partial unique index (one active owner) always holds.
  update public.workspace_members set role = 'admin' where id = v_current.id;
  update public.workspace_members set role = 'owner' where id = v_target.id;

  return true;
end;
$$;

create or replace function public.remove_workspace_member(
  p_workspace_id uuid,
  p_member_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_actor public.workspace_members;
  v_target public.workspace_members;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select * into v_actor
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active';

  if v_actor.id is null or v_actor.role not in ('owner', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_target
  from public.workspace_members wm
  where wm.id = p_member_id and wm.workspace_id = p_workspace_id and wm.status = 'active'
  for update;

  if v_target.id is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_target.role = 'owner' then
    raise exception 'CANNOT_REMOVE_OWNER' using errcode = '42501';
  end if;
  if v_actor.role = 'admin' and v_target.role <> 'member' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.workspace_members
  set status = 'removed', left_at = now()
  where id = v_target.id;

  return true;
end;
$$;

create or replace function public.leave_workspace(p_workspace_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.workspace_members;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;

  select * into v_member
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active'
  for update;

  if v_member.id is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_member.role = 'owner' then
    raise exception 'OWNER_MUST_TRANSFER' using errcode = 'P0001';
  end if;

  update public.workspace_members
  set status = 'left', left_at = now()
  where id = v_member.id;

  return true;
end;
$$;

-- Restrict execute privileges on all RPCs strictly to authenticated users.
revoke all on function public.create_workspace(text, text, text, text) from public, anon;
revoke all on function public.update_workspace(uuid, text, text, text) from public, anon;
revoke all on function public.set_workspace_status(uuid, text) from public, anon;
revoke all on function public.create_workspace_invitation(uuid, text, text, text, text, integer, integer) from public, anon;
revoke all on function public.revoke_workspace_invitation(uuid) from public, anon;
revoke all on function public.redeem_workspace_invitation(text, text) from public, anon;
revoke all on function public.update_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.transfer_workspace_ownership(uuid, uuid) from public, anon;
revoke all on function public.remove_workspace_member(uuid, uuid) from public, anon;
revoke all on function public.leave_workspace(uuid) from public, anon;

grant execute on function public.create_workspace(text, text, text, text) to authenticated;
grant execute on function public.update_workspace(uuid, text, text, text) to authenticated;
grant execute on function public.set_workspace_status(uuid, text) to authenticated;
grant execute on function public.create_workspace_invitation(uuid, text, text, text, text, integer, integer) to authenticated;
grant execute on function public.revoke_workspace_invitation(uuid) to authenticated;
grant execute on function public.redeem_workspace_invitation(text, text) to authenticated;
grant execute on function public.update_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.transfer_workspace_ownership(uuid, uuid) to authenticated;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated;
grant execute on function public.leave_workspace(uuid) to authenticated;

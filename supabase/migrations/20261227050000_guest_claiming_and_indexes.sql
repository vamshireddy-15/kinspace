-- Phase 3.6 + Phase 6/7 support:
-- 1. Secure, single-use, expiring, consent-based guest account claiming (no unsafe user_id overwrites).
-- 2. Partial indexes accelerating unified dashboard queries (pending approvals, pending settlements).

-- 1. Guest claim invitations table -------------------------------------------

create table public.guest_claim_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  guest_member_id uuid not null,
  token_hash text not null unique check (char_length(token_hash) = 64 and token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  used_at timestamptz,
  claimed_by uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, guest_member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index guest_claim_workspace_guest_idx
  on public.guest_claim_invitations (workspace_id, guest_member_id, created_at desc);

alter table public.guest_claim_invitations enable row level security;
revoke all on table public.guest_claim_invitations from public, anon, authenticated;
-- Exclude token_hash from SELECT grants even for owners/admins.
grant select (id, workspace_id, guest_member_id, created_by, expires_at, used_at, claimed_by, revoked_at, created_at)
  on table public.guest_claim_invitations to authenticated;

create policy guest_claim_select_admin on public.guest_claim_invitations
  for select to authenticated using (private.is_workspace_admin(workspace_id));

-- 2. Partial indexes for unified dashboard & activity queries ----------------

create index if not exists expense_rev_approvals_pending_member_idx
  on public.expense_revision_approvals (member_id, workspace_id)
  where decision = 'pending';

create index if not exists settlements_pending_recipient_idx
  on public.settlements (to_member_id, workspace_id)
  where status = 'pending';

-- 3. Narrow transactional claiming RPCs --------------------------------------

create or replace function public.create_guest_claim_invitation(
  p_workspace_id uuid,
  p_guest_member_id uuid,
  p_token_hash text,
  p_expires_hours integer default 72
)
returns public.guest_claim_invitations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_guest public.workspace_members;
  v_ws_status text;
  v_row public.guest_claim_invitations;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_workspace_admin(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_ws_status from public.workspaces w where w.id = p_workspace_id;
  if v_ws_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_TOKEN_HASH' using errcode = '22023';
  end if;
  if p_expires_hours is null or p_expires_hours not between 1 and 336 then
    raise exception 'INVALID_EXPIRY' using errcode = '22023';
  end if;

  select * into v_guest
  from public.workspace_members wm
  where wm.id = p_guest_member_id
    and wm.workspace_id = p_workspace_id
    and wm.participant_kind = 'guest'
    and wm.status = 'active'
  for update;
  if v_guest.id is null then raise exception 'GUEST_NOT_FOUND' using errcode = 'P0002'; end if;

  -- Revoke any prior unused claim tokens for this guest so only one active link exists.
  update public.guest_claim_invitations
  set revoked_at = now()
  where workspace_id = p_workspace_id
    and guest_member_id = p_guest_member_id
    and used_at is null
    and revoked_at is null;

  insert into public.guest_claim_invitations (
    workspace_id, guest_member_id, token_hash, created_by, expires_at
  )
  values (
    p_workspace_id, p_guest_member_id, p_token_hash, v_uid,
    now() + make_interval(hours => p_expires_hours)
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.revoke_guest_claim_invitation(
  p_workspace_id uuid,
  p_claim_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_workspace_admin(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update public.guest_claim_invitations
  set revoked_at = now()
  where id = p_claim_id and workspace_id = p_workspace_id and used_at is null and revoked_at is null;
end;
$$;

-- Returns a privacy-safe consent preview for an authenticated claimant ONLY.
create or replace function public.preview_guest_claim(p_token_hash text)
returns table (
  workspace_name text,
  workspace_type text,
  guest_display_name text,
  expense_count bigint,
  settlement_count bigint,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claim public.guest_claim_invitations;
  v_guest public.workspace_members;
  v_ws public.workspaces;
  v_exp_cnt bigint;
  v_set_cnt bigint;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_claim from public.guest_claim_invitations c where c.token_hash = p_token_hash;
  if v_claim.id is null or v_claim.used_at is not null or v_claim.revoked_at is not null or v_claim.expires_at <= now() then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_guest from public.workspace_members wm
  where wm.id = v_claim.guest_member_id and wm.participant_kind = 'guest' and wm.status = 'active';
  if v_guest.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  select * into v_ws from public.workspaces w where w.id = v_claim.workspace_id and w.status = 'active';
  if v_ws.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  select count(distinct er.expense_id) into v_exp_cnt
  from public.expense_revisions er
  where er.workspace_id = v_claim.workspace_id
    and er.status = 'effective'
    and (
      exists (select 1 from public.expense_payers ep where ep.revision_id = er.id and ep.member_id = v_guest.id)
      or exists (select 1 from public.expense_splits es where es.revision_id = er.id and es.member_id = v_guest.id)
    );

  select count(*) into v_set_cnt
  from public.settlements s
  where s.workspace_id = v_claim.workspace_id
    and (s.from_member_id = v_guest.id or s.to_member_id = v_guest.id);

  return query select v_ws.name, v_ws.type, v_guest.display_name_snapshot, v_exp_cnt, v_set_cnt, v_claim.expires_at;
end;
$$;

-- Atomically transitions guest -> registered member preserving member UUID and ALL historical balances.
-- Strictly rejects if caller already belongs to the workspace (prevents duplicate balances).
create or replace function public.accept_guest_claim(p_token_hash text)
returns table (workspace_id uuid, workspace_name text, member_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claim public.guest_claim_invitations;
  v_guest public.workspace_members;
  v_ws public.workspaces;
  v_display text;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_claim
  from public.guest_claim_invitations c
  where c.token_hash = p_token_hash
  for update;
  if v_claim.id is null or v_claim.used_at is not null or v_claim.revoked_at is not null or v_claim.expires_at <= now() then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_ws from public.workspaces w where w.id = v_claim.workspace_id and w.status = 'active';
  if v_ws.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_claim.workspace_id and wm.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;

  select * into v_guest
  from public.workspace_members wm
  where wm.id = v_claim.guest_member_id
    and wm.workspace_id = v_claim.workspace_id
    and wm.participant_kind = 'guest'
    and wm.status = 'active'
  for update;
  if v_guest.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  select coalesce(nullif(btrim(p.display_name), ''), v_guest.display_name_snapshot)
    into v_display
  from public.profiles p where p.id = v_uid;

  update public.workspace_members
  set user_id = v_uid,
      participant_kind = 'member',
      role = 'member',
      display_name_snapshot = coalesce(v_display, v_guest.display_name_snapshot)
  where id = v_guest.id;

  update public.guest_claim_invitations
  set used_at = now(), claimed_by = v_uid
  where id = v_claim.id;

  update public.guest_claim_invitations gci
  set revoked_at = now()
  where gci.workspace_id = v_claim.workspace_id
    and gci.guest_member_id = v_guest.id
    and gci.id <> v_claim.id
    and gci.used_at is null
    and gci.revoked_at is null;

  return query select v_ws.id, v_ws.name, v_guest.id;
end;
$$;

revoke all on function public.create_guest_claim_invitation(uuid, uuid, text, integer) from public, anon;
revoke all on function public.revoke_guest_claim_invitation(uuid, uuid) from public, anon;
revoke all on function public.preview_guest_claim(text) from public, anon;
revoke all on function public.accept_guest_claim(text) from public, anon;

grant execute on function public.create_guest_claim_invitation(uuid, uuid, text, integer) to authenticated;
grant execute on function public.revoke_guest_claim_invitation(uuid, uuid) to authenticated;
grant execute on function public.preview_guest_claim(text) to authenticated;
grant execute on function public.accept_guest_claim(text) to authenticated;

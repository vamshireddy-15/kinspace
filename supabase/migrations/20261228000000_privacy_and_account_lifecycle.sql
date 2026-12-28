-- Phase 7: Privacy, Preferences & Safe Account Deletion/Anonymization
-- Preserves shared financial history while removing/anonymizing personal identifiers.
-- Blocks deletion when user owns active workspaces or has unresolved financial obligations.
-- Never uses service_role from client or Worker requests; final auth.users erasure noted explicitly.

-- 1. Extend profiles with timezone preference & soft-deactivation columns ---

alter table public.profiles
  add column if not exists preferred_timezone text not null default 'Asia/Kolkata'
    check (preferred_timezone = btrim(preferred_timezone) and char_length(preferred_timezone) between 1 and 60),
  add column if not exists deleted_at timestamptz,
  add column if not exists deletion_reason text
    check (deletion_reason is null or (deletion_reason = btrim(deletion_reason) and char_length(deletion_reason) between 1 and 200));

grant update (display_name, preferred_timezone) on table public.profiles to authenticated;

-- 2. Live account deletion readiness check RPC -------------------------------

create or replace function public.get_account_deletion_check()
returns table (
  owned_workspaces_count bigint,
  open_ious_count bigint,
  pending_settlements_count bigint,
  pending_approvals_count bigint,
  can_delete boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owned bigint;
  v_ious bigint;
  v_settle bigint;
  v_appr bigint;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;

  select count(*) into v_owned
  from public.workspace_members wm
  join public.workspaces w on w.id = wm.workspace_id
  where wm.user_id = v_uid
    and wm.status = 'active'
    and wm.role = 'owner'
    and w.status = 'active';

  select count(*) into v_ious
  from public.ious i
  where (i.lender_id = v_uid or i.borrower_id = v_uid)
    and i.status in ('pending', 'active');

  select count(*) into v_settle
  from public.settlements s
  join public.workspace_members wm
    on wm.id in (s.from_member_id, s.to_member_id)
  where wm.user_id = v_uid
    and s.status = 'pending';

  select count(*) into v_appr
  from public.expense_revision_approvals a
  join public.workspace_members wm on wm.id = a.member_id
  join public.workspaces w on w.id = a.workspace_id
  where wm.user_id = v_uid
    and a.decision = 'pending'
    and w.status = 'active';

  return query select
    v_owned,
    v_ious,
    v_settle,
    v_appr,
    (v_owned = 0 and v_ious = 0 and v_settle = 0 and v_appr = 0);
end;
$$;

-- 3. Safe transactional account deletion & anonymization RPC -----------------

create or replace function public.delete_my_account(
  p_confirm_phrase text,
  p_reason text default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_check record;
  v_now timestamptz := now();
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 200), '');
  v_iat bigint;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_confirm_phrase is distinct from 'DELETE MY ACCOUNT' then
    raise exception 'CONFIRMATION_REQUIRED' using errcode = '22023';
  end if;

  -- Enforce reasonably fresh token (<= 15 minutes old) when JWT carries iat.
  v_iat := nullif((select auth.jwt()) ->> 'iat', '')::bigint;
  if v_iat is not null and (extract(epoch from now())::bigint - v_iat) > 900 then
    raise exception 'REAUTH_REQUIRED' using errcode = '28000';
  end if;

  -- Serialize repeated requests on the profile row.
  perform 1 from public.profiles p where p.id = v_uid for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.deleted_at is not null) then
    raise exception 'ALREADY_DELETED' using errcode = 'P0001';
  end if;

  select * into v_check from public.get_account_deletion_check();
  if v_check.owned_workspaces_count > 0 then
    raise exception 'OWNERSHIP_TRANSFER_REQUIRED' using errcode = 'P0001';
  end if;
  if v_check.open_ious_count > 0 then
    raise exception 'IOU_OBLIGATION_OPEN' using errcode = 'P0001';
  end if;
  if v_check.pending_settlements_count > 0 then
    raise exception 'PENDING_SETTLEMENT_OPEN' using errcode = 'P0001';
  end if;
  if v_check.pending_approvals_count > 0 then
    raise exception 'PENDING_APPROVAL_OPEN' using errcode = 'P0001';
  end if;

  -- 1) Delete strictly owner-only private personal data
  delete from public.personal_trip_expenses pe where pe.owner_user_id = v_uid;
  delete from public.trip_checklist_items ci where ci.owner_user_id = v_uid and ci.scope = 'personal';
  delete from public.workspace_read_state rs where rs.user_id = v_uid;

  -- 2) Remove from active workspaces (fires realtime_version rotation trigger!)
  --    and anonymize display name snapshots while preserving historical ledger UUIDs.
  update public.workspace_members wm
  set status = case when wm.status = 'active' then 'left' else wm.status end,
      left_at = case when wm.status = 'active' then v_now else wm.left_at end,
      display_name_snapshot = 'Former Member'
  where wm.user_id = v_uid;

  -- 3) Anonymize authored snapshots in shared communication (history kept coherent)
  update public.workspace_messages m
  set sender_name_snapshot = 'Former Member'
  where m.sender_id = v_uid;

  update public.workspace_announcements a
  set author_name_snapshot = 'Former Member'
  where a.author_id = v_uid;

  update public.workspace_polls pl
  set created_by_name = 'Former Member'
  where pl.created_by = v_uid;

  -- 4) Anonymize & mark profile deleted
  update public.profiles p
  set display_name = 'Deleted User',
      deleted_at = v_now,
      deletion_reason = v_reason
  where p.id = v_uid;

  return v_now;
end;
$$;

revoke all on function public.get_account_deletion_check() from public, anon;
revoke all on function public.delete_my_account(text, text) from public, anon;

grant execute on function public.get_account_deletion_check() to authenticated;
grant execute on function public.delete_my_account(text, text) to authenticated;

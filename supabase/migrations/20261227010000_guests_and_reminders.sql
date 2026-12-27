-- Phase 3.5: Guest participants (no login/email/invites), optional expense due dates,
-- and manually recorded guest settlements (never weakens bilateral confirmation).

-- 1. Extend workspace_members to support guest participants ------------------

alter table public.workspace_members
  alter column user_id drop not null,
  add column participant_kind text not null default 'member'
    check (participant_kind in ('member', 'guest')),
  add column created_by uuid references auth.users(id) on delete restrict;

-- Replace inline CHECK constraints safely by inspecting pg_constraint.
do $$
declare
  c_name text;
begin
  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.workspace_members'::regclass
      and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%role%' or pg_get_constraintdef(oid) ilike '%status%')
      and pg_get_constraintdef(oid) not ilike '%left_at%'
  loop
    execute format('alter table public.workspace_members drop constraint %I', c_name);
  end loop;
end;
$$;

alter table public.workspace_members
  add constraint workspace_members_role_check
    check (role in ('owner', 'admin', 'member', 'guest')),
  add constraint workspace_members_status_check
    check (status in ('active', 'left', 'removed', 'archived')),
  add constraint workspace_members_participant_consistency_check
    check (
      (participant_kind = 'member' and user_id is not null and role in ('owner', 'admin', 'member'))
      or (participant_kind = 'guest' and user_id is null and role = 'guest')
    );

-- Prevent duplicate active guest names (case-insensitive, trimmed) inside one workspace.
create unique index workspace_unique_active_guest_name_idx
  on public.workspace_members (workspace_id, lower(btrim(display_name_snapshot)))
  where participant_kind = 'guest' and status = 'active';

-- 2. Optional due date on expense_revisions ----------------------------------

alter table public.expense_revisions
  add column due_on date;

-- 3. Distinguish bilateral vs manually recorded guest settlements ------------

alter table public.settlements
  add column entry_mode text not null default 'bilateral'
    check (entry_mode in ('bilateral', 'guest_manual'));

do $$
declare
  c_name text;
begin
  for c_name in
    select conname from pg_constraint
    where conrelid = 'public.settlements'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.settlements drop constraint %I', c_name);
  end loop;
end;
$$;

alter table public.settlements
  add constraint settlements_status_check
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled', 'recorded_manual')),
  add constraint settlements_entry_mode_status_check
    check (
      (entry_mode = 'bilateral' and status in ('pending', 'confirmed', 'rejected', 'cancelled'))
      or (entry_mode = 'guest_manual' and status = 'recorded_manual')
    );

-- 4. Update create_expense & propose_expense_revision (avoiding overloads) ---

drop function if exists public.create_expense(uuid, text, text, bigint, date, text, text, jsonb, jsonb, text);
create or replace function public.create_expense(
  p_workspace_id uuid,
  p_title text,
  p_category text,
  p_total_minor bigint,
  p_occurred_on date,
  p_note text,
  p_split_method text,
  p_payers jsonb,
  p_splits jsonb,
  p_idempotency_key text,
  p_due_on date default null
)
returns table (expense_id uuid, revision_id uuid, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status text;
  v_existing public.expenses;
  v_exp_id uuid;
  v_rev_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_cat text := coalesce(nullif(btrim(coalesce(p_category, '')), ''), 'General');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_status from public.workspaces w where w.id = p_workspace_id;
  if v_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;
  if p_total_minor is null or p_total_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_title) < 2 or char_length(v_title) > 100 then raise exception 'INVALID_TITLE' using errcode = '22023'; end if;
  if p_split_method not in ('equal', 'exact', 'percentage', 'shares') then raise exception 'INVALID_SPLIT_METHOD' using errcode = '22023'; end if;

  select * into v_existing
  from public.expenses e
  where e.workspace_id = p_workspace_id and e.idempotency_key = v_key;
  if v_existing.id is not null then
    return query select v_existing.id, v_existing.current_revision_id, false;
    return;
  end if;

  insert into public.expenses (workspace_id, idempotency_key, created_by)
  values (p_workspace_id, v_key, v_uid)
  returning id into v_exp_id;

  insert into public.expense_revisions (
    workspace_id, expense_id, revision_number, total_minor, title, category,
    occurred_on, due_on, note, split_method, status, created_by
  )
  values (
    p_workspace_id, v_exp_id, 1, p_total_minor, v_title, v_cat,
    coalesce(p_occurred_on, current_date), p_due_on, v_note, p_split_method, 'effective', v_uid
  )
  returning id into v_rev_id;

  perform private.insert_payers_and_splits(p_workspace_id, v_rev_id, p_total_minor, p_payers, p_splits);

  update public.expenses set current_revision_id = v_rev_id, updated_at = now() where id = v_exp_id;

  return query select v_exp_id, v_rev_id, true;
end;
$$;

drop function if exists public.propose_expense_revision(uuid, uuid, text, text, bigint, date, text, text, jsonb, jsonb);
create or replace function public.propose_expense_revision(
  p_workspace_id uuid,
  p_expense_id uuid,
  p_title text,
  p_category text,
  p_total_minor bigint,
  p_occurred_on date,
  p_note text,
  p_split_method text,
  p_payers jsonb,
  p_splits jsonb,
  p_due_on date default null
)
returns table (revision_id uuid, status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ws_status text;
  v_exp public.expenses;
  v_caller_member_id uuid;
  v_next_num integer;
  v_rev_id uuid;
  v_affected record;
  v_pending_count integer := 0;
  v_title text := btrim(coalesce(p_title, ''));
  v_cat text := coalesce(nullif(btrim(coalesce(p_category, '')), ''), 'General');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  select wm.id into v_caller_member_id
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active';
  if v_caller_member_id is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_ws_status from public.workspaces w where w.id = p_workspace_id;
  if v_ws_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;

  select * into v_exp
  from public.expenses e
  where e.id = p_expense_id and e.workspace_id = p_workspace_id and e.status = 'active'
  for update;
  if v_exp.id is null then raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002'; end if;
  if p_total_minor is null or p_total_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_title) < 2 or char_length(v_title) > 100 then raise exception 'INVALID_TITLE' using errcode = '22023'; end if;

  select coalesce(max(r.revision_number), 0) + 1 into v_next_num
  from public.expense_revisions r
  where r.expense_id = p_expense_id;

  insert into public.expense_revisions (
    workspace_id, expense_id, revision_number, prior_revision_id, total_minor, title,
    category, occurred_on, due_on, note, split_method, status, created_by
  )
  values (
    p_workspace_id, p_expense_id, v_next_num, v_exp.current_revision_id, p_total_minor, v_title,
    v_cat, coalesce(p_occurred_on, current_date), p_due_on, v_note, p_split_method, 'pending_approval', v_uid
  )
  returning id into v_rev_id;

  perform private.insert_payers_and_splits(p_workspace_id, v_rev_id, p_total_minor, p_payers, p_splits);

  -- Only registered members approve revisions; guests have no account/login.
  for v_affected in (
    select distinct wm.id as m_id, wm.participant_kind
    from (
      select ep.member_id as mid from public.expense_payers ep where ep.revision_id in (v_exp.current_revision_id, v_rev_id)
      union
      select es.member_id as mid from public.expense_splits es where es.revision_id in (v_exp.current_revision_id, v_rev_id)
    ) ids
    join public.workspace_members wm on wm.id = ids.mid and wm.workspace_id = p_workspace_id
    where wm.participant_kind = 'member'
  ) loop
    if v_affected.m_id = v_caller_member_id then
      insert into public.expense_revision_approvals (workspace_id, revision_id, member_id, decision, decided_at)
      values (p_workspace_id, v_rev_id, v_affected.m_id, 'approved', now());
    else
      insert into public.expense_revision_approvals (workspace_id, revision_id, member_id, decision)
      values (p_workspace_id, v_rev_id, v_affected.m_id, 'pending');
      v_pending_count := v_pending_count + 1;
    end if;
  end loop;

  if v_pending_count = 0 then
    update public.expense_revisions set status = 'superseded' where id = v_exp.current_revision_id;
    update public.expense_revisions set status = 'effective' where id = v_rev_id;
    update public.expenses set current_revision_id = v_rev_id, updated_at = now() where id = p_expense_id;
    return query select v_rev_id, 'effective'::text;
  else
    return query select v_rev_id, 'pending_approval'::text;
  end if;
end;
$$;

-- 5. Guest Management & Guest Settlement RPCs --------------------------------

create or replace function public.add_workspace_guest(
  p_workspace_id uuid,
  p_display_name text
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ws_status text;
  v_name text := btrim(coalesce(p_display_name, ''));
  v_row public.workspace_members;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_ws_status from public.workspaces w where w.id = p_workspace_id;
  if v_ws_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'INVALID_GUEST_NAME' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.participant_kind = 'guest'
      and wm.status = 'active'
      and lower(btrim(wm.display_name_snapshot)) = lower(v_name)
  ) then
    raise exception 'DUPLICATE_GUEST_NAME' using errcode = '23505';
  end if;

  insert into public.workspace_members (
    workspace_id, user_id, role, status, participant_kind, display_name_snapshot, created_by
  )
  values (
    p_workspace_id, null, 'guest', 'active', 'guest', v_name, v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.rename_workspace_guest(
  p_workspace_id uuid,
  p_guest_member_id uuid,
  p_display_name text
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_display_name, ''));
  v_guest public.workspace_members;
  v_updated public.workspace_members;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'INVALID_GUEST_NAME' using errcode = '22023';
  end if;

  select * into v_guest
  from public.workspace_members wm
  where wm.id = p_guest_member_id
    and wm.workspace_id = p_workspace_id
    and wm.participant_kind = 'guest'
  for update;
  if v_guest.id is null then raise exception 'GUEST_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_guest.created_by <> v_uid and not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.participant_kind = 'guest'
      and wm.status = 'active'
      and wm.id <> p_guest_member_id
      and lower(btrim(wm.display_name_snapshot)) = lower(v_name)
  ) then
    raise exception 'DUPLICATE_GUEST_NAME' using errcode = '23505';
  end if;

  update public.workspace_members
  set display_name_snapshot = v_name
  where id = p_guest_member_id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.archive_workspace_guest(
  p_workspace_id uuid,
  p_guest_member_id uuid,
  p_archived boolean
)
returns public.workspace_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_guest public.workspace_members;
  v_updated public.workspace_members;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_workspace_admin(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;

  select * into v_guest
  from public.workspace_members wm
  where wm.id = p_guest_member_id
    and wm.workspace_id = p_workspace_id
    and wm.participant_kind = 'guest'
  for update;
  if v_guest.id is null then raise exception 'GUEST_NOT_FOUND' using errcode = 'P0002'; end if;

  if not p_archived and exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.participant_kind = 'guest'
      and wm.status = 'active'
      and wm.id <> p_guest_member_id
      and lower(btrim(wm.display_name_snapshot)) = lower(btrim(v_guest.display_name_snapshot))
  ) then
    raise exception 'DUPLICATE_GUEST_NAME' using errcode = '23505';
  end if;

  update public.workspace_members
  set status = case when p_archived then 'archived' else 'active' end,
      left_at = case when p_archived then coalesce(left_at, now()) else null end
  where id = p_guest_member_id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.record_guest_settlement(
  p_workspace_id uuid,
  p_from_member_id uuid,
  p_to_member_id uuid,
  p_amount_minor bigint,
  p_method text,
  p_settled_on date,
  p_note text,
  p_idempotency_key text
)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ws_status text;
  v_from public.workspace_members;
  v_to public.workspace_members;
  v_existing public.settlements;
  v_row public.settlements;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_ws_status from public.workspaces w where w.id = p_workspace_id;
  if v_ws_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if p_method not in ('upi', 'bank', 'cash', 'other') then raise exception 'INVALID_METHOD' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;
  if p_from_member_id = p_to_member_id then raise exception 'CANNOT_SETTLE_SELF' using errcode = '22023'; end if;

  select * into v_from from public.workspace_members wm where wm.id = p_from_member_id and wm.workspace_id = p_workspace_id;
  select * into v_to from public.workspace_members wm where wm.id = p_to_member_id and wm.workspace_id = p_workspace_id;
  if v_from.id is null or v_to.id is null then raise exception 'INVALID_MEMBER' using errcode = '22023'; end if;

  -- Strictly disallow bypassing bilateral confirmation between registered members.
  if v_from.participant_kind <> 'guest' and v_to.participant_kind <> 'guest' then
    raise exception 'USE_BILATERAL_SETTLEMENT' using errcode = '42501';
  end if;

  select * into v_existing from public.settlements
  where workspace_id = p_workspace_id and idempotency_key = v_key;
  if v_existing.id is not null then return v_existing; end if;

  insert into public.settlements (
    workspace_id, from_member_id, to_member_id, amount_minor, method, settled_on,
    note, status, entry_mode, idempotency_key, created_by
  )
  values (
    p_workspace_id, p_from_member_id, p_to_member_id, p_amount_minor, p_method,
    coalesce(p_settled_on, current_date), v_note, 'recorded_manual', 'guest_manual', v_key, v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- Restrict RPC execute strictly to authenticated callers.
revoke all on function public.create_expense(uuid, text, text, bigint, date, text, text, jsonb, jsonb, text, date) from public, anon;
revoke all on function public.propose_expense_revision(uuid, uuid, text, text, bigint, date, text, text, jsonb, jsonb, date) from public, anon;
revoke all on function public.add_workspace_guest(uuid, text) from public, anon;
revoke all on function public.rename_workspace_guest(uuid, uuid, text) from public, anon;
revoke all on function public.archive_workspace_guest(uuid, uuid, boolean) from public, anon;
revoke all on function public.record_guest_settlement(uuid, uuid, uuid, bigint, text, date, text, text) from public, anon;

grant execute on function public.create_expense(uuid, text, text, bigint, date, text, text, jsonb, jsonb, text, date) to authenticated;
grant execute on function public.propose_expense_revision(uuid, uuid, text, text, bigint, date, text, text, jsonb, jsonb, date) to authenticated;
grant execute on function public.add_workspace_guest(uuid, text) to authenticated;
grant execute on function public.rename_workspace_guest(uuid, uuid, text) to authenticated;
grant execute on function public.archive_workspace_guest(uuid, uuid, boolean) to authenticated;
grant execute on function public.record_guest_settlement(uuid, uuid, uuid, bigint, text, date, text, text) to authenticated;

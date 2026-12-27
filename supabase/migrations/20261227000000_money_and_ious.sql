-- Phase 3: Shared workspace expenses, immutable revisions/approvals, disputes, settlements,
-- and standalone strictly private 1-to-1 IOUs (integer bigint paise, strict RLS, no service_role).

-- Composite uniqueness enables same-workspace FK enforcement across all financial rows.
alter table public.workspace_members
  add constraint workspace_members_workspace_id_id_key unique (workspace_id, id);

-- 1. Shared Workspace Money Tables -------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  current_revision_id uuid,
  status text not null default 'active' check (status in ('active', 'voided')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  unique (workspace_id, id)
);

create index expenses_workspace_created_idx on public.expenses (workspace_id, created_at desc);

create table public.expense_revisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  expense_id uuid not null,
  revision_number integer not null check (revision_number >= 1),
  prior_revision_id uuid references public.expense_revisions(id) on delete restrict,
  total_minor bigint not null check (total_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  category text not null default 'General' check (category = btrim(category) and char_length(category) between 1 and 40),
  occurred_on date not null default current_date,
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 280)),
  split_method text not null check (split_method in ('equal', 'exact', 'percentage', 'shares')),
  status text not null check (status in ('effective', 'pending_approval', 'rejected', 'superseded')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (expense_id, revision_number),
  unique (workspace_id, id),
  foreign key (workspace_id, expense_id) references public.expenses(workspace_id, id) on delete restrict
);

create index expense_revisions_expense_idx on public.expense_revisions (expense_id, revision_number desc);
create index expense_revisions_workspace_status_idx on public.expense_revisions (workspace_id, status);

alter table public.expenses
  add constraint expenses_current_revision_fk
  foreign key (workspace_id, current_revision_id)
  references public.expense_revisions(workspace_id, id)
  on delete restrict;

create table public.expense_payers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  revision_id uuid not null,
  member_id uuid not null,
  paid_minor bigint not null check (paid_minor >= 0),
  unique (revision_id, member_id),
  foreign key (workspace_id, revision_id) references public.expense_revisions(workspace_id, id) on delete restrict,
  foreign key (workspace_id, member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index expense_payers_revision_idx on public.expense_payers (revision_id);
create index expense_payers_workspace_member_idx on public.expense_payers (workspace_id, member_id);

create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  revision_id uuid not null,
  member_id uuid not null,
  owed_minor bigint not null check (owed_minor >= 0),
  weight_value integer check (weight_value is null or weight_value > 0),
  unique (revision_id, member_id),
  foreign key (workspace_id, revision_id) references public.expense_revisions(workspace_id, id) on delete restrict,
  foreign key (workspace_id, member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index expense_splits_revision_idx on public.expense_splits (revision_id);
create index expense_splits_workspace_member_idx on public.expense_splits (workspace_id, member_id);

create table public.expense_revision_approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  revision_id uuid not null,
  member_id uuid not null,
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'rejected')),
  decided_at timestamptz,
  unique (revision_id, member_id),
  foreign key (workspace_id, revision_id) references public.expense_revisions(workspace_id, id) on delete restrict,
  foreign key (workspace_id, member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index expense_revision_approvals_revision_idx on public.expense_revision_approvals (revision_id);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  from_member_id uuid not null,
  to_member_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  method text not null default 'upi' check (method in ('upi', 'bank', 'cash', 'other')),
  settled_on date not null default current_date,
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 200)),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  responded_by uuid references auth.users(id) on delete restrict,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_member_id <> to_member_id),
  unique (workspace_id, idempotency_key),
  foreign key (workspace_id, from_member_id) references public.workspace_members(workspace_id, id) on delete restrict,
  foreign key (workspace_id, to_member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index settlements_workspace_created_idx on public.settlements (workspace_id, created_at desc);
create index settlements_workspace_status_idx on public.settlements (workspace_id, status);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  expense_id uuid not null,
  opened_by uuid not null references auth.users(id) on delete restrict,
  reason text not null check (reason = btrim(reason) and char_length(reason) between 3 and 280),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolution_note text check (resolution_note is null or (resolution_note = btrim(resolution_note) and char_length(resolution_note) between 1 and 280)),
  resolved_by uuid references auth.users(id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, expense_id) references public.expenses(workspace_id, id) on delete restrict
);

create index disputes_workspace_status_idx on public.disputes (workspace_id, status);
create index disputes_expense_idx on public.disputes (expense_id);

-- 2. Standalone Private 1-to-1 IOU Tables (NO workspace_id!) -----------------

create table public.ious (
  id uuid primary key default gen_random_uuid(),
  lender_id uuid references auth.users(id) on delete restrict,
  borrower_id uuid references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  principal_minor bigint not null check (principal_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 280)),
  due_on date,
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'cancelled', 'settled')),
  invite_token_hash text unique check (invite_token_hash is null or char_length(invite_token_hash) = 64),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (lender_id is not null or borrower_id is not null),
  check (lender_id is null or borrower_id is null or lender_id <> borrower_id),
  check (created_by = lender_id or created_by = borrower_id),
  unique (created_by, idempotency_key)
);

create index ious_lender_idx on public.ious (lender_id, status);
create index ious_borrower_idx on public.ious (borrower_id, status);

create table public.iou_repayments (
  id uuid primary key default gen_random_uuid(),
  iou_id uuid not null references public.ious(id) on delete restrict,
  payer_id uuid not null references auth.users(id) on delete restrict,
  recipient_id uuid not null references auth.users(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  method text not null default 'upi' check (method in ('upi', 'bank', 'cash', 'other')),
  paid_on date not null default current_date,
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 200)),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  check (payer_id <> recipient_id),
  unique (iou_id, idempotency_key)
);

create index iou_repayments_iou_idx on public.iou_repayments (iou_id, created_at desc);

create table public.iou_events (
  id uuid primary key default gen_random_uuid(),
  iou_id uuid not null references public.ious(id) on delete restrict,
  actor_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in (
    'requested', 'accepted', 'rejected', 'cancelled',
    'repayment_recorded', 'repayment_confirmed', 'repayment_rejected', 'repayment_cancelled', 'settled'
  )),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now()
);

create index iou_events_iou_idx on public.iou_events (iou_id, created_at desc);

-- 3. Strict RLS & Least-Privilege Grants -------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'expenses', 'expense_revisions', 'expense_payers', 'expense_splits',
    'expense_revision_approvals', 'settlements', 'disputes',
    'ious', 'iou_repayments', 'iou_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end;
$$;

grant select on table
  public.expenses,
  public.expense_revisions,
  public.expense_payers,
  public.expense_splits,
  public.expense_revision_approvals,
  public.settlements,
  public.disputes,
  public.iou_repayments,
  public.iou_events
to authenticated;

-- Exclude invite_token_hash from SELECT even for the creator.
grant select (id, lender_id, borrower_id, created_by, principal_minor, currency, title, note, due_on, status, created_at, updated_at)
  on table public.ious to authenticated;

create policy expenses_select_member on public.expenses
  for select to authenticated using (private.is_active_member(workspace_id));
create policy expense_revisions_select_member on public.expense_revisions
  for select to authenticated using (private.is_active_member(workspace_id));
create policy expense_payers_select_member on public.expense_payers
  for select to authenticated using (private.is_active_member(workspace_id));
create policy expense_splits_select_member on public.expense_splits
  for select to authenticated using (private.is_active_member(workspace_id));
create policy expense_revision_approvals_select_member on public.expense_revision_approvals
  for select to authenticated using (private.is_active_member(workspace_id));
create policy settlements_select_member on public.settlements
  for select to authenticated using (private.is_active_member(workspace_id));
create policy disputes_select_member on public.disputes
  for select to authenticated using (private.is_active_member(workspace_id));

-- Strictly two participants ONLY — zero workspace/admin overrides.
create policy ious_select_participant on public.ious
  for select to authenticated using ((select auth.uid()) in (lender_id, borrower_id));
create policy iou_repayments_select_participant on public.iou_repayments
  for select to authenticated using (
    exists (
      select 1 from public.ious i
      where i.id = iou_repayments.iou_id
        and (select auth.uid()) in (i.lender_id, i.borrower_id)
    )
  );
create policy iou_events_select_participant on public.iou_events
  for select to authenticated using (
    exists (
      select 1 from public.ious i
      where i.id = iou_events.iou_id
        and (select auth.uid()) in (i.lender_id, i.borrower_id)
    )
  );

-- 4. Shared Money Transactional RPCs -----------------------------------------

create or replace function private.insert_payers_and_splits(
  p_workspace_id uuid,
  p_revision_id uuid,
  p_total_minor bigint,
  p_payers jsonb,
  p_splits jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid_sum bigint := 0;
  v_split_sum bigint := 0;
  v_entry jsonb;
  v_member_id uuid;
  v_amount bigint;
  v_weight integer;
  v_count integer;
begin
  if jsonb_typeof(p_payers) <> 'array' or jsonb_array_length(p_payers) < 1 then
    raise exception 'INVALID_PAYERS' using errcode = '22023';
  end if;
  if jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) < 1 then
    raise exception 'INVALID_SPLITS' using errcode = '22023';
  end if;

  for v_entry in select * from jsonb_array_elements(p_payers) loop
    v_member_id := (v_entry ->> 'member_id')::uuid;
    v_amount := (v_entry ->> 'paid_minor')::bigint;
    if v_amount is null or v_amount < 0 then
      raise exception 'INVALID_PAYERS' using errcode = '22023';
    end if;
    select count(*) into v_count
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id and wm.id = v_member_id and wm.status = 'active';
    if v_count <> 1 then
      raise exception 'INVALID_MEMBER' using errcode = '22023';
    end if;
    insert into public.expense_payers (workspace_id, revision_id, member_id, paid_minor)
    values (p_workspace_id, p_revision_id, v_member_id, v_amount);
    v_paid_sum := v_paid_sum + v_amount;
  end loop;

  if v_paid_sum <> p_total_minor then
    raise exception 'PAYER_SUM_MISMATCH' using errcode = '22023';
  end if;

  for v_entry in select * from jsonb_array_elements(p_splits) loop
    v_member_id := (v_entry ->> 'member_id')::uuid;
    v_amount := (v_entry ->> 'owed_minor')::bigint;
    v_weight := nullif(v_entry ->> 'weight_value', '')::integer;
    if v_amount is null or v_amount < 0 then
      raise exception 'INVALID_SPLITS' using errcode = '22023';
    end if;
    select count(*) into v_count
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id and wm.id = v_member_id and wm.status = 'active';
    if v_count <> 1 then
      raise exception 'INVALID_MEMBER' using errcode = '22023';
    end if;
    insert into public.expense_splits (workspace_id, revision_id, member_id, owed_minor, weight_value)
    values (p_workspace_id, p_revision_id, v_member_id, v_amount, v_weight);
    v_split_sum := v_split_sum + v_amount;
  end loop;

  if v_split_sum <> p_total_minor then
    raise exception 'SPLIT_SUM_MISMATCH' using errcode = '22023';
  end if;
end;
$$;

revoke all on function private.insert_payers_and_splits(uuid, uuid, bigint, jsonb, jsonb) from public, anon, authenticated;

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
  p_idempotency_key text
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
    occurred_on, note, split_method, status, created_by
  )
  values (
    p_workspace_id, v_exp_id, 1, p_total_minor, v_title, v_cat,
    coalesce(p_occurred_on, current_date), v_note, p_split_method, 'effective', v_uid
  )
  returning id into v_rev_id;

  perform private.insert_payers_and_splits(p_workspace_id, v_rev_id, p_total_minor, p_payers, p_splits);

  update public.expenses set current_revision_id = v_rev_id, updated_at = now() where id = v_exp_id;

  return query select v_exp_id, v_rev_id, true;
end;
$$;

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
  p_splits jsonb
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
  v_affected uuid;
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
    category, occurred_on, note, split_method, status, created_by
  )
  values (
    p_workspace_id, p_expense_id, v_next_num, v_exp.current_revision_id, p_total_minor, v_title,
    v_cat, coalesce(p_occurred_on, current_date), v_note, p_split_method, 'pending_approval', v_uid
  )
  returning id into v_rev_id;

  perform private.insert_payers_and_splits(p_workspace_id, v_rev_id, p_total_minor, p_payers, p_splits);

  -- Every affected member from either prior effective or proposed revision must approve.
  for v_affected in (
    select distinct affected.m_id from (
      select ep.member_id as m_id from public.expense_payers ep where ep.revision_id in (v_exp.current_revision_id, v_rev_id)
      union
      select es.member_id as m_id from public.expense_splits es where es.revision_id in (v_exp.current_revision_id, v_rev_id)
    ) affected
  ) loop
    if v_affected = v_caller_member_id then
      insert into public.expense_revision_approvals (workspace_id, revision_id, member_id, decision, decided_at)
      values (p_workspace_id, v_rev_id, v_affected, 'approved', now());
    else
      insert into public.expense_revision_approvals (workspace_id, revision_id, member_id, decision)
      values (p_workspace_id, v_rev_id, v_affected, 'pending');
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

create or replace function public.respond_expense_revision(
  p_workspace_id uuid,
  p_revision_id uuid,
  p_decision text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_caller_member_id uuid;
  v_rev public.expense_revisions;
  v_exp public.expenses;
  v_remaining integer;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'INVALID_DECISION' using errcode = '22023'; end if;

  select wm.id into v_caller_member_id
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active';
  if v_caller_member_id is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;

  select * into v_rev
  from public.expense_revisions r
  where r.id = p_revision_id and r.workspace_id = p_workspace_id
  for update;
  if v_rev.id is null or v_rev.status <> 'pending_approval' then
    raise exception 'REVISION_NOT_PENDING' using errcode = 'P0001';
  end if;

  update public.expense_revision_approvals
  set decision = p_decision, decided_at = now()
  where revision_id = p_revision_id and member_id = v_caller_member_id and decision = 'pending';
  if not found then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_decision = 'rejected' then
    update public.expense_revisions set status = 'rejected' where id = p_revision_id;
    return 'rejected';
  end if;

  select count(*) into v_remaining
  from public.expense_revision_approvals
  where revision_id = p_revision_id and decision <> 'approved';

  if v_remaining = 0 then
    select * into v_exp from public.expenses where id = v_rev.expense_id for update;
    update public.expense_revisions set status = 'superseded' where id = v_exp.current_revision_id;
    update public.expense_revisions set status = 'effective' where id = p_revision_id;
    update public.expenses set current_revision_id = p_revision_id, updated_at = now() where id = v_exp.id;
    return 'effective';
  end if;

  return 'pending_approval';
end;
$$;

create or replace function public.record_settlement(
  p_workspace_id uuid,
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
  v_from_member_id uuid;
  v_to_exists boolean;
  v_ws_status text;
  v_existing public.settlements;
  v_row public.settlements;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  select wm.id into v_from_member_id
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active';
  if v_from_member_id is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select w.status into v_ws_status from public.workspaces w where w.id = p_workspace_id;
  if v_ws_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if p_method not in ('upi', 'bank', 'cash', 'other') then raise exception 'INVALID_METHOD' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;
  if p_to_member_id = v_from_member_id then raise exception 'CANNOT_SETTLE_SELF' using errcode = '22023'; end if;

  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = p_workspace_id and wm.id = p_to_member_id and wm.status = 'active'
  ) into v_to_exists;
  if not v_to_exists then raise exception 'INVALID_MEMBER' using errcode = '22023'; end if;

  select * into v_existing from public.settlements
  where workspace_id = p_workspace_id and idempotency_key = v_key;
  if v_existing.id is not null then return v_existing; end if;

  insert into public.settlements (
    workspace_id, from_member_id, to_member_id, amount_minor, method, settled_on, note, idempotency_key, created_by
  )
  values (
    p_workspace_id, v_from_member_id, p_to_member_id, p_amount_minor, p_method,
    coalesce(p_settled_on, current_date), v_note, v_key, v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.respond_settlement(
  p_workspace_id uuid,
  p_settlement_id uuid,
  p_action text
)
returns public.settlements
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_caller_member_id uuid;
  v_s public.settlements;
  v_updated public.settlements;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_action not in ('confirm', 'reject', 'cancel') then raise exception 'INVALID_ACTION' using errcode = '22023'; end if;

  select wm.id into v_caller_member_id
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = v_uid and wm.status = 'active';
  if v_caller_member_id is null then raise exception 'FORBIDDEN' using errcode = '42501'; end if;

  select * into v_s
  from public.settlements s
  where s.id = p_settlement_id and s.workspace_id = p_workspace_id
  for update;
  if v_s.id is null or v_s.status <> 'pending' then
    raise exception 'SETTLEMENT_NOT_PENDING' using errcode = 'P0001';
  end if;

  -- Only RECIPIENT can confirm or reject; only SENDER can cancel.
  if p_action in ('confirm', 'reject') and v_s.to_member_id <> v_caller_member_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_action = 'cancel' and v_s.from_member_id <> v_caller_member_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.settlements
  set status = case p_action
      when 'confirm' then 'confirmed'
      when 'reject' then 'rejected'
      else 'cancelled'
    end,
    responded_by = v_uid,
    responded_at = now()
  where id = v_s.id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.open_expense_dispute(
  p_workspace_id uuid,
  p_expense_id uuid,
  p_reason text
)
returns public.disputes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_row public.disputes;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if not private.is_active_member(p_workspace_id) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 280 then raise exception 'INVALID_REASON' using errcode = '22023'; end if;
  if not exists (select 1 from public.expenses e where e.id = p_expense_id and e.workspace_id = p_workspace_id) then
    raise exception 'EXPENSE_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.disputes (workspace_id, expense_id, opened_by, reason)
  values (p_workspace_id, p_expense_id, v_uid, v_reason)
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.resolve_expense_dispute(
  p_workspace_id uuid,
  p_dispute_id uuid,
  p_resolution_note text
)
returns public.disputes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_d public.disputes;
  v_updated public.disputes;
  v_note text := btrim(coalesce(p_resolution_note, ''));
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if char_length(v_note) < 1 or char_length(v_note) > 280 then raise exception 'INVALID_NOTE' using errcode = '22023'; end if;

  select * into v_d
  from public.disputes d
  where d.id = p_dispute_id and d.workspace_id = p_workspace_id
  for update;
  if v_d.id is null then raise exception 'DISPUTE_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_d.status <> 'open' then raise exception 'DISPUTE_ALREADY_RESOLVED' using errcode = 'P0001'; end if;
  if v_d.opened_by <> v_uid and not private.is_workspace_admin(p_workspace_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.disputes
  set status = 'resolved', resolution_note = v_note, resolved_by = v_uid, resolved_at = now()
  where id = v_d.id
  returning * into v_updated;

  return v_updated;
end;
$$;

-- 5. Private 1-to-1 IOU Transactional RPCs ----------------------------------

create or replace function public.create_iou_request(
  p_direction text,
  p_principal_minor bigint,
  p_title text,
  p_note text,
  p_due_on date,
  p_invite_token_hash text,
  p_idempotency_key text
)
returns table (
  id uuid, lender_id uuid, borrower_id uuid, created_by uuid,
  principal_minor bigint, currency text, title text, note text,
  due_on date, status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.ious;
  v_row public.ious;
  v_title text := btrim(coalesce(p_title, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_direction not in ('lent', 'borrowed') then raise exception 'INVALID_DIRECTION' using errcode = '22023'; end if;
  if p_principal_minor is null or p_principal_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_title) < 2 or char_length(v_title) > 100 then raise exception 'INVALID_TITLE' using errcode = '22023'; end if;
  if char_length(coalesce(p_invite_token_hash, '')) <> 64 then raise exception 'INVALID_DIGEST' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;

  select * into v_existing from public.ious where public.ious.created_by = v_uid and public.ious.idempotency_key = v_key;
  if v_existing.id is not null then
    return query select v_existing.id, v_existing.lender_id, v_existing.borrower_id, v_existing.created_by,
      v_existing.principal_minor, v_existing.currency, v_existing.title, v_existing.note,
      v_existing.due_on, v_existing.status, v_existing.created_at;
    return;
  end if;

  insert into public.ious (
    lender_id, borrower_id, created_by, principal_minor, title, note, due_on, invite_token_hash, idempotency_key
  )
  values (
    case when p_direction = 'lent' then v_uid else null end,
    case when p_direction = 'borrowed' then v_uid else null end,
    v_uid, p_principal_minor, v_title, v_note, p_due_on, p_invite_token_hash, v_key
  )
  returning * into v_row;

  insert into public.iou_events (iou_id, actor_id, event_type, note)
  values (v_row.id, v_uid, 'requested', p_direction);

  return query select v_row.id, v_row.lender_id, v_row.borrower_id, v_row.created_by,
    v_row.principal_minor, v_row.currency, v_row.title, v_row.note,
    v_row.due_on, v_row.status, v_row.created_at;
end;
$$;

create or replace function public.claim_and_accept_iou(p_token_hash text)
returns table (id uuid, title text, principal_minor bigint, status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_iou public.ious;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if char_length(coalesce(p_token_hash, '')) <> 64 then raise exception 'INVALID_INVITE' using errcode = 'P0002'; end if;

  select * into v_iou
  from public.ious i
  where i.invite_token_hash = p_token_hash and i.status = 'pending'
  for update;

  if v_iou.id is null then raise exception 'INVALID_INVITE' using errcode = 'P0002'; end if;
  if v_iou.created_by = v_uid then raise exception 'SELF_IOU_FORBIDDEN' using errcode = '22023'; end if;

  update public.ious
  set lender_id = coalesce(lender_id, v_uid),
      borrower_id = coalesce(borrower_id, v_uid),
      status = 'active',
      invite_token_hash = null,
      updated_at = now()
  where public.ious.id = v_iou.id;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (v_iou.id, v_uid, 'accepted');

  return query select v_iou.id, v_iou.title, v_iou.principal_minor, 'active'::text;
end;
$$;

create or replace function public.cancel_or_reject_iou(p_iou_id uuid, p_action text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_iou public.ious;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_action not in ('cancel', 'reject') then raise exception 'INVALID_ACTION' using errcode = '22023'; end if;

  select * into v_iou from public.ious i where i.id = p_iou_id for update;
  if v_iou.id is null or v_uid not in (v_iou.lender_id, v_iou.borrower_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_iou.status <> 'pending' then raise exception 'IOU_NOT_PENDING' using errcode = 'P0001'; end if;
  if p_action = 'cancel' and v_iou.created_by <> v_uid then raise exception 'FORBIDDEN' using errcode = '42501'; end if;

  update public.ious
  set status = case when p_action = 'cancel' then 'cancelled' else 'rejected' end,
      invite_token_hash = null,
      updated_at = now()
  where id = v_iou.id;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (v_iou.id, v_uid, case when p_action = 'cancel' then 'cancelled' else 'rejected' end);

  return case when p_action = 'cancel' then 'cancelled' else 'rejected' end;
end;
$$;

create or replace function public.record_iou_repayment(
  p_iou_id uuid,
  p_amount_minor bigint,
  p_method text,
  p_paid_on date,
  p_note text,
  p_idempotency_key text
)
returns public.iou_repayments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_iou public.ious;
  v_existing public.iou_repayments;
  v_confirmed_sum bigint;
  v_row public.iou_repayments;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if p_method not in ('upi', 'bank', 'cash', 'other') then raise exception 'INVALID_METHOD' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;

  select * into v_iou from public.ious i where i.id = p_iou_id for update;
  if v_iou.id is null or v_uid not in (v_iou.lender_id, v_iou.borrower_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_iou.status <> 'active' then raise exception 'IOU_NOT_ACTIVE' using errcode = 'P0001'; end if;
  if v_uid <> v_iou.borrower_id then raise exception 'ONLY_BORROWER_RECORDS_REPAYMENT' using errcode = '42501'; end if;

  select * into v_existing from public.iou_repayments r where r.iou_id = p_iou_id and r.idempotency_key = v_key;
  if v_existing.id is not null then return v_existing; end if;

  select coalesce(sum(r.amount_minor), 0) into v_confirmed_sum
  from public.iou_repayments r
  where r.iou_id = p_iou_id and r.status = 'confirmed';

  if v_confirmed_sum + p_amount_minor > v_iou.principal_minor then
    raise exception 'OVERPAYMENT_REJECTED' using errcode = '22023';
  end if;

  insert into public.iou_repayments (
    iou_id, payer_id, recipient_id, amount_minor, method, paid_on, note, idempotency_key
  )
  values (
    p_iou_id, v_iou.borrower_id, v_iou.lender_id, p_amount_minor, p_method,
    coalesce(p_paid_on, current_date), v_note, v_key
  )
  returning * into v_row;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (p_iou_id, v_uid, 'repayment_recorded');

  return v_row;
end;
$$;

create or replace function public.respond_iou_repayment(
  p_repayment_id uuid,
  p_action text
)
returns public.iou_repayments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rep public.iou_repayments;
  v_iou public.ious;
  v_confirmed_sum bigint;
  v_updated public.iou_repayments;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_action not in ('confirm', 'reject', 'cancel') then raise exception 'INVALID_ACTION' using errcode = '22023'; end if;

  select * into v_rep from public.iou_repayments r where r.id = p_repayment_id for update;
  if v_rep.id is null or v_uid not in (v_rep.payer_id, v_rep.recipient_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_rep.status <> 'pending' then raise exception 'REPAYMENT_NOT_PENDING' using errcode = 'P0001'; end if;

  -- Only RECIPIENT (lender) confirms/rejects; only PAYER (borrower) cancels.
  if p_action in ('confirm', 'reject') and v_rep.recipient_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_action = 'cancel' and v_rep.payer_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_iou from public.ious i where i.id = v_rep.iou_id for update;

  update public.iou_repayments
  set status = case p_action
      when 'confirm' then 'confirmed'
      when 'reject' then 'rejected'
      else 'cancelled'
    end,
    responded_at = now()
  where id = v_rep.id
  returning * into v_updated;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (v_rep.iou_id, v_uid, case p_action
    when 'confirm' then 'repayment_confirmed'
    when 'reject' then 'repayment_rejected'
    else 'repayment_cancelled'
  end);

  if p_action = 'confirm' then
    select coalesce(sum(r.amount_minor), 0) into v_confirmed_sum
    from public.iou_repayments r
    where r.iou_id = v_rep.iou_id and r.status = 'confirmed';
    if v_confirmed_sum >= v_iou.principal_minor then
      update public.ious set status = 'settled', updated_at = now() where id = v_iou.id;
      insert into public.iou_events (iou_id, actor_id, event_type) values (v_iou.id, v_uid, 'settled');
    end if;
  end if;

  return v_updated;
end;
$$;

-- Restrict RPC execute strictly to authenticated callers.
revoke all on function public.create_expense(uuid, text, text, bigint, date, text, text, jsonb, jsonb, text) from public, anon;
revoke all on function public.propose_expense_revision(uuid, uuid, text, text, bigint, date, text, text, jsonb, jsonb) from public, anon;
revoke all on function public.respond_expense_revision(uuid, uuid, text) from public, anon;
revoke all on function public.record_settlement(uuid, uuid, bigint, text, date, text, text) from public, anon;
revoke all on function public.respond_settlement(uuid, uuid, text) from public, anon;
revoke all on function public.open_expense_dispute(uuid, uuid, text) from public, anon;
revoke all on function public.resolve_expense_dispute(uuid, uuid, text) from public, anon;
revoke all on function public.create_iou_request(text, bigint, text, text, date, text, text) from public, anon;
revoke all on function public.claim_and_accept_iou(text) from public, anon;
revoke all on function public.cancel_or_reject_iou(uuid, text) from public, anon;
revoke all on function public.record_iou_repayment(uuid, bigint, text, date, text, text) from public, anon;
revoke all on function public.respond_iou_repayment(uuid, text) from public, anon;

grant execute on function public.create_expense(uuid, text, text, bigint, date, text, text, jsonb, jsonb, text) to authenticated;
grant execute on function public.propose_expense_revision(uuid, uuid, text, text, bigint, date, text, text, jsonb, jsonb) to authenticated;
grant execute on function public.respond_expense_revision(uuid, uuid, text) to authenticated;
grant execute on function public.record_settlement(uuid, uuid, bigint, text, date, text, text) to authenticated;
grant execute on function public.respond_settlement(uuid, uuid, text) to authenticated;
grant execute on function public.open_expense_dispute(uuid, uuid, text) to authenticated;
grant execute on function public.resolve_expense_dispute(uuid, uuid, text) to authenticated;
grant execute on function public.create_iou_request(text, bigint, text, text, date, text, text) to authenticated;
grant execute on function public.claim_and_accept_iou(text) to authenticated;
grant execute on function public.cancel_or_reject_iou(uuid, text) to authenticated;
grant execute on function public.record_iou_repayment(uuid, bigint, text, date, text, text) to authenticated;
grant execute on function public.respond_iou_repayment(uuid, text) to authenticated;

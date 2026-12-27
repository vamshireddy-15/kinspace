-- Phase 4: Shared Living (household workspaces only)
-- Recurring bills + partial provider payments, chores + rotation, groceries, maintenance,
-- with atomic, duplicate-safe conversion to shared expenses (integer bigint paise).

-- 1. Tables -------------------------------------------------------------------

create table public.bill_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 80),
  category text not null default 'Utilities' check (category = btrim(category) and char_length(category) between 1 and 40),
  expected_minor bigint not null check (expected_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  due_day integer not null default 1 check (due_day between 1 and 28),
  cadence text not null default 'monthly' check (cadence in ('monthly', 'quarterly', 'once')),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index bill_templates_workspace_idx on public.bill_templates (workspace_id, active);

create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  bill_template_id uuid not null,
  payer_member_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  paid_on date not null default current_date,
  billing_period text not null check (billing_period ~ '^\d{4}-\d{2}$'),
  note text check (note is null or (note = btrim(note) and char_length(note) between 1 and 200)),
  linked_expense_id uuid not null unique,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  foreign key (workspace_id, bill_template_id) references public.bill_templates(workspace_id, id) on delete restrict,
  foreign key (workspace_id, payer_member_id) references public.workspace_members(workspace_id, id) on delete restrict,
  foreign key (workspace_id, linked_expense_id) references public.expenses(workspace_id, id) on delete restrict
);

create index bill_payments_workspace_period_idx on public.bill_payments (workspace_id, billing_period desc);
create index bill_payments_template_idx on public.bill_payments (bill_template_id, paid_on desc);

create table public.chore_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 80),
  cadence text not null default 'weekly' check (cadence in ('daily', 'weekly', 'monthly')),
  rotation_member_ids uuid[] not null check (array_length(rotation_member_ids, 1) >= 1),
  next_index integer not null default 0 check (next_index >= 0),
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create index chore_templates_workspace_idx on public.chore_templates (workspace_id, active);

create table public.chore_occurrences (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  chore_template_id uuid not null,
  assigned_member_id uuid not null,
  due_on date not null,
  status text not null default 'open' check (status in ('open', 'done', 'skipped')),
  completed_by uuid references auth.users(id) on delete restrict,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (chore_template_id, due_on),
  foreign key (workspace_id, chore_template_id) references public.chore_templates(workspace_id, id) on delete restrict,
  foreign key (workspace_id, assigned_member_id) references public.workspace_members(workspace_id, id) on delete restrict
);

create index chore_occurrences_workspace_status_idx on public.chore_occurrences (workspace_id, status, due_on);

create table public.grocery_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  quantity text check (quantity is null or (quantity = btrim(quantity) and char_length(quantity) between 1 and 40)),
  status text not null default 'needed' check (status in ('needed', 'bought', 'converted')),
  converted_expense_id uuid,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, converted_expense_id) references public.expenses(workspace_id, id) on delete restrict
);

create index grocery_items_workspace_status_idx on public.grocery_items (workspace_id, status, created_at desc);

create table public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  title text not null check (title = btrim(title) and char_length(title) between 2 and 100),
  description text check (description is null or (description = btrim(description) and char_length(description) between 1 and 300)),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  converted_expense_id uuid unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, converted_expense_id) references public.expenses(workspace_id, id) on delete restrict
);

create index maintenance_workspace_status_idx on public.maintenance_requests (workspace_id, status, created_at desc);

-- 2. Strict RLS & least-privilege grants -------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'bill_templates', 'bill_payments', 'chore_templates',
    'chore_occurrences', 'grocery_items', 'maintenance_requests'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_active_member(workspace_id))',
      t || '_select_member',
      t
    );
  end loop;
end;
$$;

-- 3. Private helper checking active HOUSEHOLD workspace membership -----------

create or replace function private.require_active_household(p_workspace_id uuid)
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
  if v_type is distinct from 'household' then raise exception 'HOUSEHOLD_ONLY' using errcode = '42501'; end if;
  if v_status is distinct from 'active' then raise exception 'WORKSPACE_ARCHIVED' using errcode = 'P0001'; end if;
end;
$$;

revoke all on function private.require_active_household(uuid) from public, anon, authenticated;

-- 4. Bills & partial provider payment RPCs -----------------------------------

create or replace function public.create_bill_template(
  p_workspace_id uuid,
  p_title text,
  p_category text,
  p_expected_minor bigint,
  p_due_day integer,
  p_cadence text
)
returns public.bill_templates
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.bill_templates;
begin
  perform private.require_active_household(p_workspace_id);
  if p_expected_minor is null or p_expected_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if p_due_day is null or p_due_day not between 1 and 28 then raise exception 'INVALID_DUE_DAY' using errcode = '22023'; end if;
  if p_cadence not in ('monthly', 'quarterly', 'once') then raise exception 'INVALID_CADENCE' using errcode = '22023'; end if;

  insert into public.bill_templates (workspace_id, title, category, expected_minor, due_day, cadence, created_by)
  values (
    p_workspace_id,
    btrim(coalesce(p_title, '')),
    coalesce(nullif(btrim(coalesce(p_category, '')), ''), 'Utilities'),
    p_expected_minor,
    p_due_day,
    p_cadence,
    v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- Records an actual (full or partial) provider payment and creates ONE linked shared expense.
create or replace function public.record_bill_payment(
  p_workspace_id uuid,
  p_bill_template_id uuid,
  p_payer_member_id uuid,
  p_amount_minor bigint,
  p_billing_period text,
  p_paid_on date,
  p_note text,
  p_splits jsonb,
  p_idempotency_key text
)
returns public.bill_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_bill public.bill_templates;
  v_existing public.bill_payments;
  v_exp_id uuid;
  v_row public.bill_payments;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  perform private.require_active_household(p_workspace_id);
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 95 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;
  if coalesce(p_billing_period, '') !~ '^\d{4}-\d{2}$' then raise exception 'INVALID_PERIOD' using errcode = '22023'; end if;

  select * into v_existing from public.bill_payments bp
  where bp.workspace_id = p_workspace_id and bp.idempotency_key = v_key;
  if v_existing.id is not null then return v_existing; end if;

  select * into v_bill from public.bill_templates bt
  where bt.id = p_bill_template_id and bt.workspace_id = p_workspace_id;
  if v_bill.id is null then raise exception 'BILL_NOT_FOUND' using errcode = 'P0002'; end if;

  select ce.expense_id into v_exp_id
  from public.create_expense(
    p_workspace_id,
    v_bill.title || ' (' || p_billing_period || ')',
    v_bill.category,
    p_amount_minor,
    coalesce(p_paid_on, current_date),
    nullif(btrim(coalesce(p_note, '')), ''),
    'equal',
    jsonb_build_array(jsonb_build_object('member_id', p_payer_member_id, 'paid_minor', p_amount_minor)),
    p_splits,
    'bill:' || v_key,
    null
  ) ce;

  insert into public.bill_payments (
    workspace_id, bill_template_id, payer_member_id, amount_minor, paid_on,
    billing_period, note, linked_expense_id, idempotency_key, created_by
  )
  values (
    p_workspace_id, p_bill_template_id, p_payer_member_id, p_amount_minor,
    coalesce(p_paid_on, current_date), p_billing_period, nullif(btrim(coalesce(p_note, '')), ''),
    v_exp_id, v_key, v_uid
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- 5. Chore template & rotation RPCs ------------------------------------------

create or replace function public.create_chore_template(
  p_workspace_id uuid,
  p_title text,
  p_cadence text,
  p_rotation_member_ids uuid[],
  p_first_due_on date default current_date
)
returns public.chore_templates
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.chore_templates;
  v_member_id uuid;
begin
  perform private.require_active_household(p_workspace_id);
  if p_cadence not in ('daily', 'weekly', 'monthly') then raise exception 'INVALID_CADENCE' using errcode = '22023'; end if;
  if array_length(p_rotation_member_ids, 1) is null or array_length(p_rotation_member_ids, 1) < 1 then
    raise exception 'EMPTY_ROTATION' using errcode = '22023';
  end if;

  foreach v_member_id in array p_rotation_member_ids loop
    if not exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = p_workspace_id and wm.id = v_member_id and wm.status = 'active'
    ) then
      raise exception 'INVALID_MEMBER' using errcode = '22023';
    end if;
  end loop;

  insert into public.chore_templates (workspace_id, title, cadence, rotation_member_ids, next_index, created_by)
  values (p_workspace_id, btrim(coalesce(p_title, '')), p_cadence, p_rotation_member_ids, 1 % array_length(p_rotation_member_ids, 1), v_uid)
  returning * into v_row;

  insert into public.chore_occurrences (workspace_id, chore_template_id, assigned_member_id, due_on)
  values (p_workspace_id, v_row.id, p_rotation_member_ids[1], coalesce(p_first_due_on, current_date))
  on conflict (chore_template_id, due_on) do nothing;

  return v_row;
end;
$$;

create or replace function public.complete_chore_occurrence(
  p_workspace_id uuid,
  p_occurrence_id uuid,
  p_status text default 'done'
)
returns public.chore_occurrences
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_occ public.chore_occurrences;
  v_tpl public.chore_templates;
  v_updated public.chore_occurrences;
  v_next_due date;
  v_len integer;
  v_next_member uuid;
begin
  perform private.require_active_household(p_workspace_id);
  if p_status not in ('done', 'skipped') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;

  select * into v_occ from public.chore_occurrences o
  where o.id = p_occurrence_id and o.workspace_id = p_workspace_id
  for update;
  if v_occ.id is null or v_occ.status <> 'open' then raise exception 'CHORE_NOT_OPEN' using errcode = 'P0001'; end if;

  update public.chore_occurrences
  set status = p_status, completed_by = v_uid, completed_at = now()
  where id = v_occ.id
  returning * into v_updated;

  select * into v_tpl from public.chore_templates t where t.id = v_occ.chore_template_id for update;
  if v_tpl.active then
    v_len := array_length(v_tpl.rotation_member_ids, 1);
    v_next_member := v_tpl.rotation_member_ids[(v_tpl.next_index % v_len) + 1];
    v_next_due := case v_tpl.cadence
      when 'daily' then v_occ.due_on + 1
      when 'weekly' then v_occ.due_on + 7
      else (v_occ.due_on + interval '1 month')::date
    end;

    insert into public.chore_occurrences (workspace_id, chore_template_id, assigned_member_id, due_on)
    values (p_workspace_id, v_tpl.id, v_next_member, v_next_due)
    on conflict (chore_template_id, due_on) do nothing;

    update public.chore_templates set next_index = (v_tpl.next_index + 1) % v_len where id = v_tpl.id;
  end if;

  return v_updated;
end;
$$;

-- 6. Groceries & atomic batch conversion RPCs --------------------------------

create or replace function public.add_grocery_item(
  p_workspace_id uuid,
  p_name text,
  p_quantity text default null
)
returns public.grocery_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.grocery_items;
begin
  perform private.require_active_household(p_workspace_id);
  insert into public.grocery_items (workspace_id, name, quantity, created_by)
  values (p_workspace_id, btrim(coalesce(p_name, '')), nullif(btrim(coalesce(p_quantity, '')), ''), v_uid)
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.toggle_grocery_item(
  p_workspace_id uuid,
  p_item_id uuid,
  p_bought boolean
)
returns public.grocery_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.grocery_items;
begin
  perform private.require_active_household(p_workspace_id);
  update public.grocery_items
  set status = case when p_bought then 'bought' else 'needed' end
  where id = p_item_id and workspace_id = p_workspace_id and status <> 'converted'
  returning * into v_row;
  if v_row.id is null then raise exception 'ITEM_NOT_EDITABLE' using errcode = 'P0001'; end if;
  return v_row;
end;
$$;

create or replace function public.convert_groceries_to_expense(
  p_workspace_id uuid,
  p_item_ids uuid[],
  p_payer_member_id uuid,
  p_total_minor bigint,
  p_splits jsonb,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exp_id uuid;
  v_count integer;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  perform private.require_active_household(p_workspace_id);
  if array_length(p_item_ids, 1) is null or array_length(p_item_ids, 1) < 1 then
    raise exception 'EMPTY_ITEMS' using errcode = '22023';
  end if;
  if char_length(v_key) < 8 or char_length(v_key) > 95 then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;

  -- Lock candidate rows in deterministic order to serialize concurrent conversions.
  perform 1
  from public.grocery_items gi
  where gi.workspace_id = p_workspace_id
    and gi.id = any(p_item_ids)
  order by gi.id
  for update;

  select count(*) into v_count
  from public.grocery_items gi
  where gi.workspace_id = p_workspace_id
    and gi.id = any(p_item_ids)
    and gi.status <> 'converted'
    and gi.converted_expense_id is null;
  if v_count <> array_length(p_item_ids, 1) then
    raise exception 'ALREADY_CONVERTED' using errcode = '23505';
  end if;

  select ce.expense_id into v_exp_id
  from public.create_expense(
    p_workspace_id,
    'Grocery run (' || v_count || ' items)',
    'Groceries',
    p_total_minor,
    current_date,
    null,
    'equal',
    jsonb_build_array(jsonb_build_object('member_id', p_payer_member_id, 'paid_minor', p_total_minor)),
    p_splits,
    'groc:' || v_key,
    null
  ) ce;

  update public.grocery_items
  set status = 'converted', converted_expense_id = v_exp_id
  where workspace_id = p_workspace_id and id = any(p_item_ids);

  return v_exp_id;
end;
$$;

-- 7. Maintenance requests & repair-cost conversion RPCs ----------------------

create or replace function public.create_maintenance_request(
  p_workspace_id uuid,
  p_title text,
  p_description text default null,
  p_priority text default 'normal'
)
returns public.maintenance_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.maintenance_requests;
begin
  perform private.require_active_household(p_workspace_id);
  if p_priority not in ('low', 'normal', 'high') then raise exception 'INVALID_PRIORITY' using errcode = '22023'; end if;
  insert into public.maintenance_requests (workspace_id, title, description, priority, created_by)
  values (p_workspace_id, btrim(coalesce(p_title, '')), nullif(btrim(coalesce(p_description, '')), ''), p_priority, v_uid)
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.update_maintenance_status(
  p_workspace_id uuid,
  p_request_id uuid,
  p_status text
)
returns public.maintenance_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.maintenance_requests;
begin
  perform private.require_active_household(p_workspace_id);
  if p_status not in ('open', 'in_progress', 'resolved') then raise exception 'INVALID_STATUS' using errcode = '22023'; end if;
  update public.maintenance_requests
  set status = p_status,
      resolved_at = case when p_status = 'resolved' then now() else null end
  where id = p_request_id and workspace_id = p_workspace_id
  returning * into v_row;
  if v_row.id is null then raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

create or replace function public.convert_maintenance_to_expense(
  p_workspace_id uuid,
  p_request_id uuid,
  p_payer_member_id uuid,
  p_total_minor bigint,
  p_splits jsonb,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.maintenance_requests;
  v_exp_id uuid;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  perform private.require_active_household(p_workspace_id);
  if char_length(v_key) < 8 or char_length(v_key) > 94 then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;
  select * into v_req from public.maintenance_requests mr
  where mr.id = p_request_id and mr.workspace_id = p_workspace_id
  for update;
  if v_req.id is null then raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_req.converted_expense_id is not null then raise exception 'ALREADY_CONVERTED' using errcode = '23505'; end if;

  select ce.expense_id into v_exp_id
  from public.create_expense(
    p_workspace_id,
    'Repair: ' || v_req.title,
    'Utilities',
    p_total_minor,
    current_date,
    null,
    'equal',
    jsonb_build_array(jsonb_build_object('member_id', p_payer_member_id, 'paid_minor', p_total_minor)),
    p_splits,
    'maint:' || v_key,
    null
  ) ce;

  update public.maintenance_requests set converted_expense_id = v_exp_id where id = v_req.id;
  return v_exp_id;
end;
$$;

-- Restrict execute strictly to authenticated callers.
revoke all on function public.create_bill_template(uuid, text, text, bigint, integer, text) from public, anon;
revoke all on function public.record_bill_payment(uuid, uuid, uuid, bigint, text, date, text, jsonb, text) from public, anon;
revoke all on function public.create_chore_template(uuid, text, text, uuid[], date) from public, anon;
revoke all on function public.complete_chore_occurrence(uuid, uuid, text) from public, anon;
revoke all on function public.add_grocery_item(uuid, text, text) from public, anon;
revoke all on function public.toggle_grocery_item(uuid, uuid, boolean) from public, anon;
revoke all on function public.convert_groceries_to_expense(uuid, uuid[], uuid, bigint, jsonb, text) from public, anon;
revoke all on function public.create_maintenance_request(uuid, text, text, text) from public, anon;
revoke all on function public.update_maintenance_status(uuid, uuid, text) from public, anon;
revoke all on function public.convert_maintenance_to_expense(uuid, uuid, uuid, bigint, jsonb, text) from public, anon;

grant execute on function public.create_bill_template(uuid, text, text, bigint, integer, text) to authenticated;
grant execute on function public.record_bill_payment(uuid, uuid, uuid, bigint, text, date, text, jsonb, text) to authenticated;
grant execute on function public.create_chore_template(uuid, text, text, uuid[], date) to authenticated;
grant execute on function public.complete_chore_occurrence(uuid, uuid, text) to authenticated;
grant execute on function public.add_grocery_item(uuid, text, text) to authenticated;
grant execute on function public.toggle_grocery_item(uuid, uuid, boolean) to authenticated;
grant execute on function public.convert_groceries_to_expense(uuid, uuid[], uuid, bigint, jsonb, text) to authenticated;
grant execute on function public.create_maintenance_request(uuid, text, text, text) to authenticated;
grant execute on function public.update_maintenance_status(uuid, uuid, text) to authenticated;
grant execute on function public.convert_maintenance_to_expense(uuid, uuid, uuid, bigint, jsonb, text) to authenticated;

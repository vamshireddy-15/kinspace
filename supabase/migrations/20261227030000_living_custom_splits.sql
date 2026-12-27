-- Forward migration: support custom split methods (equal, exact, percentage, shares)
-- on bill payments, grocery conversions, and maintenance conversions.
-- Purely additive RPC signature updates — all existing tables and historical records are preserved.

drop function if exists public.record_bill_payment(uuid, uuid, uuid, bigint, text, date, text, jsonb, text);
create or replace function public.record_bill_payment(
  p_workspace_id uuid,
  p_bill_template_id uuid,
  p_payer_member_id uuid,
  p_amount_minor bigint,
  p_billing_period text,
  p_paid_on date,
  p_note text,
  p_splits jsonb,
  p_idempotency_key text,
  p_split_method text default 'equal'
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
  v_method text := coalesce(nullif(btrim(coalesce(p_split_method, '')), ''), 'equal');
begin
  perform private.require_active_household(p_workspace_id);
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 95 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;
  if coalesce(p_billing_period, '') !~ '^\d{4}-\d{2}$' then raise exception 'INVALID_PERIOD' using errcode = '22023'; end if;
  if v_method not in ('equal', 'exact', 'percentage', 'shares') then raise exception 'INVALID_SPLIT_METHOD' using errcode = '22023'; end if;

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
    v_method,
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

drop function if exists public.convert_groceries_to_expense(uuid, uuid[], uuid, bigint, jsonb, text);
create or replace function public.convert_groceries_to_expense(
  p_workspace_id uuid,
  p_item_ids uuid[],
  p_payer_member_id uuid,
  p_total_minor bigint,
  p_splits jsonb,
  p_idempotency_key text,
  p_split_method text default 'equal'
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
  v_method text := coalesce(nullif(btrim(coalesce(p_split_method, '')), ''), 'equal');
begin
  perform private.require_active_household(p_workspace_id);
  if array_length(p_item_ids, 1) is null or array_length(p_item_ids, 1) < 1 then
    raise exception 'EMPTY_ITEMS' using errcode = '22023';
  end if;
  if char_length(v_key) < 8 or char_length(v_key) > 95 then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;
  if v_method not in ('equal', 'exact', 'percentage', 'shares') then
    raise exception 'INVALID_SPLIT_METHOD' using errcode = '22023';
  end if;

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
    v_method,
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

drop function if exists public.convert_maintenance_to_expense(uuid, uuid, uuid, bigint, jsonb, text);
create or replace function public.convert_maintenance_to_expense(
  p_workspace_id uuid,
  p_request_id uuid,
  p_payer_member_id uuid,
  p_total_minor bigint,
  p_splits jsonb,
  p_idempotency_key text,
  p_split_method text default 'equal'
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
  v_method text := coalesce(nullif(btrim(coalesce(p_split_method, '')), ''), 'equal');
begin
  perform private.require_active_household(p_workspace_id);
  if char_length(v_key) < 8 or char_length(v_key) > 94 then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;
  if v_method not in ('equal', 'exact', 'percentage', 'shares') then
    raise exception 'INVALID_SPLIT_METHOD' using errcode = '22023';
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
    v_method,
    jsonb_build_array(jsonb_build_object('member_id', p_payer_member_id, 'paid_minor', p_total_minor)),
    p_splits,
    'maint:' || v_key,
    null
  ) ce;

  update public.maintenance_requests set converted_expense_id = v_exp_id where id = v_req.id;
  return v_exp_id;
end;
$$;

revoke all on function public.record_bill_payment(uuid, uuid, uuid, bigint, text, date, text, jsonb, text, text) from public, anon;
revoke all on function public.convert_groceries_to_expense(uuid, uuid[], uuid, bigint, jsonb, text, text) from public, anon;
revoke all on function public.convert_maintenance_to_expense(uuid, uuid, uuid, bigint, jsonb, text, text) from public, anon;

grant execute on function public.record_bill_payment(uuid, uuid, uuid, bigint, text, date, text, jsonb, text, text) to authenticated;
grant execute on function public.convert_groceries_to_expense(uuid, uuid[], uuid, bigint, jsonb, text, text) to authenticated;
grant execute on function public.convert_maintenance_to_expense(uuid, uuid, uuid, bigint, jsonb, text, text) to authenticated;

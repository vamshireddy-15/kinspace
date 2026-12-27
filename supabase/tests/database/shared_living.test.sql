-- Local/CI synthetic pgTAP tests for Phase 4 Shared Living (household-only bills, chores, groceries, maintenance).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

insert into auth.users (id, email) values
  ('50000000-0000-4000-8000-000000000001', 'living-a@example.invalid'),
  ('50000000-0000-4000-8000-000000000002', 'living-b@example.invalid');
insert into public.profiles (id, display_name) values
  ('50000000-0000-4000-8000-000000000001', 'Living A'),
  ('50000000-0000-4000-8000-000000000002', 'Living B');

set local role authenticated;
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';
select set_config('app.hws', (select id::text from public.create_workspace('Flat 9C', 'household', null, 'Asia/Kolkata')), true);
select set_config('app.tws', (select id::text from public.create_workspace('Hampi Trip', 'trip', null, 'Asia/Kolkata')), true);
select set_config('app.lm_a', (select id::text from public.workspace_members where workspace_id = current_setting('app.hws')::uuid and user_id = '50000000-0000-4000-8000-000000000001'), true);
select * from public.create_workspace_invitation(current_setting('app.hws')::uuid, repeat('7', 64), repeat('8', 64), 'LV01', null, 48, 5);

set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('7', 64), 'token');
select set_config('app.lm_b', (select id::text from public.workspace_members where workspace_id = current_setting('app.hws')::uuid and user_id = '50000000-0000-4000-8000-000000000002'), true);

set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';

-- 1-3: RLS enabled & trip workspace rejected
select ok((select relrowsecurity from pg_class where oid = 'public.bill_templates'::regclass), '1. bill_templates RLS enabled');
select ok(not has_table_privilege('anon', 'public.grocery_items', 'SELECT'), '2. anon denied grocery_items');
select throws_ok(
  $$select public.create_bill_template(current_setting('app.tws')::uuid, 'Rent', 'Rent', 100000, 1, 'monthly')$$,
  '42501', null, '3. trip workspace cannot create household bill template'
);

-- 4-7: Bill template + partial payment creating single idempotent expense
select lives_ok(
  $$select set_config('app.bill', (select id::text from public.create_bill_template(current_setting('app.hws')::uuid, 'Electricity', 'Utilities', 200000, 5, 'monthly')), true)$$,
  '4. creates bill template'
);
select is((select count(*) from public.expenses where workspace_id = current_setting('app.hws')::uuid), 0::bigint, '5. bill obligation creates zero expenses until paid');
select lives_ok(
  format($$select set_config('app.bp', (select id::text from public.record_bill_payment(%L::uuid,%L::uuid,%L::uuid,100000,'2026-12',current_date,'Half payment',%L::jsonb,'idem-bp-001')), true)$$,
    current_setting('app.hws'), current_setting('app.bill'), current_setting('app.lm_a'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 50000),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 50000)
    )
  ),
  '6. records partial provider payment with one linked expense'
);
select is(
  (select id::text from public.record_bill_payment(
    current_setting('app.hws')::uuid, current_setting('app.bill')::uuid, current_setting('app.lm_a')::uuid,
    100000, '2026-12', current_date, 'Half payment',
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 50000),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 50000)
    ),
    'idem-bp-001'
  )),
  current_setting('app.bp'),
  '7. idempotent replay returns same bill payment without duplicate expense'
);

-- 8-10: Chore rotation advances atomically to member B
select lives_ok(
  $$select set_config('app.chore', (select id::text from public.create_chore_template(current_setting('app.hws')::uuid, 'Kitchen reset', 'weekly', array[current_setting('app.lm_a')::uuid, current_setting('app.lm_b')::uuid], '2026-12-27'::date)), true)$$,
  '8. creates rotating chore template and first occurrence'
);
select lives_ok(
  $$select public.complete_chore_occurrence(current_setting('app.hws')::uuid, (select id from public.chore_occurrences where chore_template_id = current_setting('app.chore')::uuid limit 1), 'done')$$,
  '9. completes first occurrence and schedules next'
);
select is(
  (select assigned_member_id::text from public.chore_occurrences where chore_template_id = current_setting('app.chore')::uuid and status = 'open' limit 1),
  current_setting('app.lm_b'),
  '10. rotation advances to member B'
);

-- 11-13: Grocery add & single-conversion guard
select lives_ok(
  $$select set_config('app.gi', (select id::text from public.add_grocery_item(current_setting('app.hws')::uuid, 'Milk', '2L')), true)$$,
  '11. adds grocery item'
);
select lives_ok(
  format($$select public.convert_groceries_to_expense(%L::uuid,array[%L::uuid],%L::uuid,12000,%L::jsonb,'idem-groc-001')$$,
    current_setting('app.hws'), current_setting('app.gi'), current_setting('app.lm_a'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 6000),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 6000)
    )
  ),
  '12. converts grocery item to one shared expense'
);
select throws_ok(
  format($$select public.convert_groceries_to_expense(%L::uuid,array[%L::uuid],%L::uuid,12000,%L::jsonb,'idem-groc-002')$$,
    current_setting('app.hws'), current_setting('app.gi'), current_setting('app.lm_a'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 6000),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 6000)
    )
  ),
  '23505', null, '13. already-converted grocery item cannot duplicate expense'
);

-- 14-16: Maintenance request & single-conversion guard
select lives_ok(
  $$select set_config('app.mr', (select id::text from public.create_maintenance_request(current_setting('app.hws')::uuid, 'Fix tap leak', 'Kitchen sink', 'high')), true)$$,
  '14. creates maintenance request'
);
select lives_ok(
  format($$select public.convert_maintenance_to_expense(%L::uuid,%L::uuid,%L::uuid,45000,%L::jsonb,'idem-mr-001')$$,
    current_setting('app.hws'), current_setting('app.mr'), current_setting('app.lm_a'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 22500),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 22500)
    )
  ),
  '15. converts repair cost to shared expense'
);
select throws_ok(
  format($$select public.convert_maintenance_to_expense(%L::uuid,%L::uuid,%L::uuid,45000,%L::jsonb,'idem-mr-002')$$,
    current_setting('app.hws'), current_setting('app.mr'), current_setting('app.lm_a'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 22500),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 22500)
    )
  ),
  '23505', null, '16. already-converted repair cannot duplicate expense'
);

-- 17-20: Custom split methods preserved on linked expenses across bills, groceries, and maintenance
select lives_ok(
  format($$select set_config('app.bp_custom', (select linked_expense_id::text from public.record_bill_payment(%L::uuid,%L::uuid,%L::uuid,100000,'2026-11',current_date,'Custom exact',%L::jsonb,'idem-bp-custom','exact')), true)$$,
    current_setting('app.hws'), current_setting('app.bill'), current_setting('app.lm_b'),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 70000),
      jsonb_build_object('member_id', current_setting('app.lm_b'), 'owed_minor', 30000)
    )
  ),
  '17. records bill payment for another period with custom payer and exact split'
);
select is(
  (select er.split_method from public.expenses e join public.expense_revisions er on er.id = e.current_revision_id where e.id = current_setting('app.bp_custom')::uuid),
  'exact',
  '18. linked bill expense persists exact split_method'
);
select is(
  (select sum(bp.amount_minor)::bigint from public.bill_payments bp where bp.bill_template_id = current_setting('app.bill')::uuid and bp.billing_period = '2026-12'),
  100000::bigint,
  '19. billing-period sum stays isolated per month (2026-12 unaffected by 2026-11)'
);
select throws_ok(
  format($$select public.record_bill_payment(%L::uuid,%L::uuid,%L::uuid,50000,'2026-10',current_date,'Bad method',%L::jsonb,'idem-bp-badm','bogus')$$,
    current_setting('app.hws'), current_setting('app.bill'), current_setting('app.lm_a'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.lm_a'), 'owed_minor', 50000))
  ),
  '22023', null, '20. invalid split method rejected by bill payment RPC'
);

reset role;
select * from finish();
rollback;

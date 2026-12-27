-- Local/CI synthetic pgTAP tests for Phase 3.5 guests, mixed splits, due dates, and manual guest settlements.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'owner-g@example.invalid'),
  ('40000000-0000-4000-8000-000000000002', 'member-g@example.invalid'),
  ('40000000-0000-4000-8000-000000000003', 'outsider-g@example.invalid');

insert into public.profiles (id, display_name) values
  ('40000000-0000-4000-8000-000000000001', 'Owner G'),
  ('40000000-0000-4000-8000-000000000002', 'Member G'),
  ('40000000-0000-4000-8000-000000000003', 'Outsider G');

set local role authenticated;
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
select set_config('app.gws', (select id::text from public.create_workspace('Goa Trip', 'trip', null, 'Asia/Kolkata')), true);
select set_config('app.gm_a', (select id::text from public.workspace_members where workspace_id = current_setting('app.gws')::uuid and user_id = '40000000-0000-4000-8000-000000000001'), true);
select * from public.create_workspace_invitation(current_setting('app.gws')::uuid, repeat('5', 64), repeat('6', 64), 'GOA1', null, 48, 5);

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('5', 64), 'token');
select set_config('app.gm_b', (select id::text from public.workspace_members where workspace_id = current_setting('app.gws')::uuid and user_id = '40000000-0000-4000-8000-000000000002'), true);

-- 1-3: Guest creation, duplicate case-insensitive rejection, outsider denied
select lives_ok(
  $$select set_config('app.guest', (select id::text from public.add_workspace_guest(current_setting('app.gws')::uuid, 'Rahul')), true)$$,
  '1. member adds guest without email or invite'
);
select is((select participant_kind from public.workspace_members where id = current_setting('app.guest')::uuid), 'guest', '2. guest participant_kind set correctly');
select throws_ok(
  $$select public.add_workspace_guest(current_setting('app.gws')::uuid, 'rahul')$$,
  '23505', null, '3. duplicate case-insensitive active guest name rejected'
);

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select public.add_workspace_guest(current_setting('app.gws')::uuid, 'Sneaky')$$,
  '42501', null, '4. outsider cannot add guest'
);

-- 5-7: Mixed member + guest expense with optional due_on date
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
select lives_ok(
  format($$select set_config('app.gexp', (select expense_id::text from public.create_expense(%L::uuid,'Cab fare','Travel',9000,current_date,null,'equal',%L::jsonb,%L::jsonb,'idem-gexp-001','2026-12-30'::date)), true)$$,
    current_setting('app.gws'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.gm_a'), 'paid_minor', 9000)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.gm_a'), 'owed_minor', 3000),
      jsonb_build_object('member_id', current_setting('app.gm_b'), 'owed_minor', 3000),
      jsonb_build_object('member_id', current_setting('app.guest'), 'owed_minor', 3000)
    )
  ),
  '5. creates mixed member and guest expense with due_on'
);
select is(
  (select due_on from public.expense_revisions r join public.expenses e on e.current_revision_id = r.id where e.id = current_setting('app.gexp')::uuid),
  '2026-12-30'::date,
  '6. due_on persisted on effective revision'
);

-- Revision skips guest approval while still requiring registered member B
select lives_ok(
  format($$select set_config('app.grev', (select revision_id::text from public.propose_expense_revision(%L::uuid,%L::uuid,'Cab fare','Travel',9000,current_date,'Toll','equal',%L::jsonb,%L::jsonb,'2026-12-31'::date)), true)$$,
    current_setting('app.gws'),
    current_setting('app.gexp'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.gm_a'), 'paid_minor', 9000)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.gm_a'), 'owed_minor', 3000),
      jsonb_build_object('member_id', current_setting('app.gm_b'), 'owed_minor', 3000),
      jsonb_build_object('member_id', current_setting('app.guest'), 'owed_minor', 3000)
    )
  ),
  '7. proposes revision including guest'
);
select is(
  (select count(*) from public.expense_revision_approvals where revision_id = current_setting('app.grev')::uuid and member_id = current_setting('app.guest')::uuid),
  0::bigint,
  '8. guest excluded from blocking approval rows'
);

-- 9-12: Manual guest settlement vs bilateral registered protection
select throws_ok(
  $$select public.record_guest_settlement(current_setting('app.gws')::uuid, current_setting('app.gm_b')::uuid, current_setting('app.gm_a')::uuid, 3000, 'upi', current_date, null, 'idem-bypass-1')$$,
  '42501', null, '9. cannot bypass bilateral confirmation between registered members'
);
select lives_ok(
  $$select set_config('app.gs', (select id::text from public.record_guest_settlement(current_setting('app.gws')::uuid, current_setting('app.guest')::uuid, current_setting('app.gm_a')::uuid, 1500, 'cash', current_date, 'Partial cash', 'idem-gs-001')), true)$$,
  '10. records partial manual guest repayment'
);
select is((select status from public.settlements where id = current_setting('app.gs')::uuid), 'recorded_manual', '11. guest settlement marked recorded_manual');
select is((select id::text from public.record_guest_settlement(current_setting('app.gws')::uuid, current_setting('app.guest')::uuid, current_setting('app.gm_a')::uuid, 1500, 'cash', current_date, 'Partial cash', 'idem-gs-001')), current_setting('app.gs'), '12. duplicate guest settlement idempotent');

-- 13-16: Rename & archive guest preserving history; member cannot archive
select lives_ok(
  $$select public.rename_workspace_guest(current_setting('app.gws')::uuid, current_setting('app.guest')::uuid, 'Rahul S.')$$,
  '13. owner renames guest without changing id'
);
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.archive_workspace_guest(current_setting('app.gws')::uuid, current_setting('app.guest')::uuid, true)$$,
  '42501', null, '14. ordinary member cannot archive guest'
);
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
select is((select status from public.archive_workspace_guest(current_setting('app.gws')::uuid, current_setting('app.guest')::uuid, true)), 'archived', '15. owner archives guest');
select is((select count(*) from public.expense_splits where member_id = current_setting('app.guest')::uuid), 2::bigint, '16. archived guest historical splits preserved');

reset role;
select * from finish();
rollback;

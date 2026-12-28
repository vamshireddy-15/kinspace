-- Local/CI synthetic pgTAP tests for Phase 7 Privacy, Preferences & Safe Account Deletion
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

insert into auth.users (id, email) values
  ('90000000-0000-4000-8000-000000000001', 'del-owner@example.invalid'),
  ('90000000-0000-4000-8000-000000000002', 'del-member@example.invalid');
insert into public.profiles (id, display_name) values
  ('90000000-0000-4000-8000-000000000001', 'Del Owner'),
  ('90000000-0000-4000-8000-000000000002', 'Del Member');

set local role authenticated;
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000001';
select set_config('app.dws', (select id::text from public.create_workspace('Privacy Flat', 'household', null, 'Asia/Kolkata')), true);
select set_config('app.dm_a', (select id::text from public.workspace_members where workspace_id = current_setting('app.dws')::uuid and user_id = '90000000-0000-4000-8000-000000000001'), true);
select * from public.create_workspace_invitation(current_setting('app.dws')::uuid, repeat('3', 64), repeat('4', 64), 'PR01', null, 48, 5);

-- Add shared expense involving member B after join
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('3', 64), 'token');
select set_config('app.dm_b', (select id::text from public.workspace_members where workspace_id = current_setting('app.dws')::uuid and user_id = '90000000-0000-4000-8000-000000000002'), true);
select lives_ok(
  $$update public.profiles set preferred_timezone = 'UTC' where id = '90000000-0000-4000-8000-000000000002'$$,
  '1. user updates own preferred_timezone'
);
select lives_ok(
  $$select public.send_workspace_message(current_setting('app.dws')::uuid, 'Hey roommates!', 'nonce-del-0001', null)$$,
  '2. member sends message before deletion'
);

-- Create shared expense (member B owes 50000 paise)
select public.create_expense(
  current_setting('app.dws')::uuid, 'Utilities', 'Utilities', 100000, current_date, null, 'equal',
  jsonb_build_array(jsonb_build_object('member_id', current_setting('app.dm_a'), 'paid_minor', 100000)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('app.dm_a'), 'owed_minor', 50000),
    jsonb_build_object('member_id', current_setting('app.dm_b'), 'owed_minor', 50000)
  ),
  'idem-del-exp-01', null
);

-- 3: Owner blocked from deleting while owning active workspace
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000001';
select is((select can_delete from public.get_account_deletion_check()), false, '3. owner cannot delete while owning active workspace');
select throws_ok(
  $$select public.delete_my_account('DELETE MY ACCOUNT', null)$$,
  'P0001', null, '4. owner delete_my_account blocked by ownership guard'
);

-- 5: Wrong confirmation phrase rejected
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.delete_my_account('nope', null)$$,
  '22023', null, '5. wrong confirmation phrase rejected'
);

-- 6: Pending IOU blocks deletion
select set_config('app.diou', (select id::text from public.create_iou_request('lent', 50000, 'Book', null, null, repeat('7', 64), 'idem-del-iou-01')), true);
select is((select open_ious_count from public.get_account_deletion_check()), 1::bigint, '6. open IOU blocks deletion readiness');
select throws_ok(
  $$select public.delete_my_account('DELETE MY ACCOUNT', null)$$,
  'P0001', null, '7. delete_my_account rejected with open IOU'
);

-- Cancel pending IOU so member B can cleanly delete
select public.cancel_or_reject_iou(current_setting('app.diou')::uuid, 'cancel');

-- 8-12: Successful member deletion anonymizes PII, rotates channel, preserves financial splits
select is((select can_delete from public.get_account_deletion_check()), true, '8. member B eligible for deletion after clearing obligations');
select lives_ok(
  $$select public.delete_my_account('DELETE MY ACCOUNT', 'Testing deletion flow')$$,
  '9. delete_my_account completes safely'
);
select is(
  (select display_name from public.profiles where id = '90000000-0000-4000-8000-000000000002'),
  'Deleted User',
  '10. profile anonymized to Deleted User'
);
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000001';
select is(
  (select realtime_version from public.workspaces where id = current_setting('app.dws')::uuid),
  2,
  '11. deleting active member rotated workspace realtime_version'
);
select is(
  (select sum(owed_minor)::bigint from public.expense_splits where member_id = current_setting('app.dm_b')::uuid),
  50000::bigint,
  '12. shared financial split preserved intact under anonymized member'
);

reset role;
select * from finish();
rollback;

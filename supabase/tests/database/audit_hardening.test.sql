begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Synthetic test accounts
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, created_at, updated_at)
values
  ('a1000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'lender-audit@example.test', '{"provider":"google"}'::jsonb, now(), now()),
  ('a1000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'borrower-audit@example.test', '{"provider":"google"}'::jsonb, now(), now()),
  ('a1000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'deleted-audit@example.test', '{"provider":"google"}'::jsonb, now(), now());

insert into public.profiles (id, display_name)
values
  ('a1000000-0000-4000-8000-000000000001', 'Lender Audit'),
  ('a1000000-0000-4000-8000-000000000002', 'Borrower Audit'),
  ('a1000000-0000-4000-8000-000000000003', 'Leaving Audit');

-- 1. Double-pending IOU overpayment guard
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config(
  'app.audit_iou',
  (select id::text from public.create_iou_request(
    'lent', 10000, 'Audit Loan', null, null,
    repeat('a', 64), 'audit-iou-key-0001'
  )),
  true
);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok(
  $$select * from public.claim_and_accept_iou(repeat('a', 64))$$,
  '1. borrower accepts IOU'
);
select set_config(
  'app.rep1',
  (select id::text from public.record_iou_repayment(
    current_setting('app.audit_iou')::uuid, 7000, 'upi', current_date, 'First', 'audit-rep-key-0001'
  )),
  true
);
select set_config(
  'app.rep2',
  (select id::text from public.record_iou_repayment(
    current_setting('app.audit_iou')::uuid, 7000, 'upi', current_date, 'Second', 'audit-rep-key-0002'
  )),
  true
);

select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select lives_ok(
  format('select * from public.respond_iou_repayment(%L::uuid, ''confirm'')', current_setting('app.rep1')),
  '2. first 70 INR repayment confirms cleanly'
);
select throws_ok(
  format('select * from public.respond_iou_repayment(%L::uuid, ''confirm'')', current_setting('app.rep2')),
  '22023',
  'OVERPAYMENT_REJECTED',
  '3. second pending 70 INR repayment cannot be confirmed past 100 INR principal'
);

-- 2. Deactivated account guards (unexpired JWT scenario)
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select lives_ok(
  $$select public.delete_my_account('DELETE MY ACCOUNT', 'audit test')$$,
  '4. clean account deactivates successfully'
);
select throws_ok(
  $$select * from public.create_workspace('Ghost Flat', 'household', null, 'Asia/Kolkata')$$,
  '42501',
  'ACCOUNT_DEACTIVATED',
  '5. deactivated account cannot create workspace'
);
select throws_ok(
  $$select * from public.redeem_workspace_invitation(repeat('b', 64), 'token')$$,
  '42501',
  'ACCOUNT_DEACTIVATED',
  '6. deactivated account cannot redeem workspace invite'
);
select throws_ok(
  $$select * from public.create_iou_request('lent', 5000, 'Ghost IOU', null, null, repeat('c', 64), 'ghost-iou-key-001')$$,
  '42501',
  'ACCOUNT_DEACTIVATED',
  '7. deactivated account cannot create private IOU'
);
update public.profiles set display_name = 'Renamed Ghost' where id = 'a1000000-0000-4000-8000-000000000003';
select is(
  (select display_name from public.profiles where id = 'a1000000-0000-4000-8000-000000000003'),
  'Deleted User',
  '8. direct profile update cannot rename deactivated profile'
);

select * from finish();
rollback;

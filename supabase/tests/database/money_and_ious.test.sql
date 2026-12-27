-- Local/CI synthetic pgTAP tests for Phase 3 shared money, revisions, settlements, disputes, and private 1-to-1 IOUs.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('30000000-0000-4000-8000-000000000001', 'admin-a@example.invalid'),
  ('30000000-0000-4000-8000-000000000002', 'member-b@example.invalid'),
  ('30000000-0000-4000-8000-000000000003', 'member-c@example.invalid');

insert into public.profiles (id, display_name) values
  ('30000000-0000-4000-8000-000000000001', 'Admin A'),
  ('30000000-0000-4000-8000-000000000002', 'Member B'),
  ('30000000-0000-4000-8000-000000000003', 'Member C');

set local role authenticated;
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
select set_config('app.ws', (select id::text from public.create_workspace('Flat 7A', 'household', null, 'Asia/Kolkata')), true);
select set_config('app.m_a', (select id::text from public.workspace_members where workspace_id = current_setting('app.ws')::uuid and user_id = '30000000-0000-4000-8000-000000000001'), true);
select * from public.create_workspace_invitation(current_setting('app.ws')::uuid, repeat('1', 64), repeat('2', 64), 'AA11', null, 48, 5);

set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('1', 64), 'token');
select set_config('app.m_b', (select id::text from public.workspace_members where workspace_id = current_setting('app.ws')::uuid and user_id = '30000000-0000-4000-8000-000000000002'), true);

set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000003';
select * from public.redeem_workspace_invitation(repeat('1', 64), 'token');
select set_config('app.m_c', (select id::text from public.workspace_members where workspace_id = current_setting('app.ws')::uuid and user_id = '30000000-0000-4000-8000-000000000003'), true);

-- 1-4: RLS & anon denial
select ok((select relrowsecurity from pg_class where oid = 'public.expenses'::regclass), '1. expenses RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.settlements'::regclass), '2. settlements RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.ious'::regclass), '3. ious RLS enabled');
select ok(not has_table_privilege('anon', 'public.ious', 'SELECT'), '4. anon cannot select ious');

-- 5-8: Expense creation, sum check, idempotency, direct DML denied
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
select throws_ok(
  format($$select * from public.create_expense(%L::uuid,'Bad sum','Food',1000,current_date,null,'equal',%L::jsonb,%L::jsonb,'idem-bad-1')$$,
    current_setting('app.ws'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.m_a'), 'paid_minor', 1000)),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.m_a'), 'owed_minor', 900))
  ),
  '22023', null, '5. split sum mismatch rejected'
);

select lives_ok(
  format($$select set_config('app.exp', (select expense_id::text from public.create_expense(%L::uuid,'Groceries','Food',1000,current_date,null,'equal',%L::jsonb,%L::jsonb,'idem-exp-001')), true)$$,
    current_setting('app.ws'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.m_a'), 'paid_minor', 1000)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.m_a'), 'owed_minor', 500),
      jsonb_build_object('member_id', current_setting('app.m_b'), 'owed_minor', 500)
    )
  ),
  '6. creates expense with exact payers and splits'
);

select is(
  (select expense_id::text from public.create_expense(
    current_setting('app.ws')::uuid, 'Groceries', 'Food', 1000, current_date, null, 'equal',
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.m_a'), 'paid_minor', 1000)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.m_a'), 'owed_minor', 500),
      jsonb_build_object('member_id', current_setting('app.m_b'), 'owed_minor', 500)
    ),
    'idem-exp-001'
  )),
  current_setting('app.exp'),
  '7. idempotent replay returns same expense without duplication'
);

select throws_ok(
  $$insert into public.expenses (workspace_id, idempotency_key, created_by) values (current_setting('app.ws')::uuid, 'bypass-123', '30000000-0000-4000-8000-000000000001')$$,
  '42501', null, '8. direct expenses insert denied'
);

-- 9-11: Revision approval keeps prior effective until affected member approves
select lives_ok(
  format($$select set_config('app.rev2', (select revision_id::text from public.propose_expense_revision(%L::uuid,%L::uuid,'Groceries','Food',1200,current_date,'Updated','equal',%L::jsonb,%L::jsonb)), true)$$,
    current_setting('app.ws'),
    current_setting('app.exp'),
    jsonb_build_array(jsonb_build_object('member_id', current_setting('app.m_a'), 'paid_minor', 1200)),
    jsonb_build_array(
      jsonb_build_object('member_id', current_setting('app.m_a'), 'owed_minor', 600),
      jsonb_build_object('member_id', current_setting('app.m_b'), 'owed_minor', 600)
    )
  ),
  '9. proposes revision requiring member B approval'
);
select is((select total_minor from public.expense_revisions r join public.expenses e on e.current_revision_id = r.id where e.id = current_setting('app.exp')::uuid), 1000::bigint, '10. original effective revision preserved until approval');

set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
select is(public.respond_expense_revision(current_setting('app.ws')::uuid, current_setting('app.rev2')::uuid, 'approved'), 'effective', '11. affected member approval promotes revision');

-- 12-14: Settlement recipient-only confirmation
select lives_ok(
  $$select set_config('app.settle', (select id::text from public.record_settlement(current_setting('app.ws')::uuid, current_setting('app.m_a')::uuid, 600, 'upi', current_date, null, 'idem-settle-1')), true)$$,
  '12. member B records pending settlement'
);
select throws_ok(
  $$select public.respond_settlement(current_setting('app.ws')::uuid, current_setting('app.settle')::uuid, 'confirm')$$,
  '42501', null, '13. sender cannot self-confirm settlement'
);
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
select is((select status from public.respond_settlement(current_setting('app.ws')::uuid, current_setting('app.settle')::uuid, 'confirm')), 'confirmed', '14. recipient confirms settlement');

-- 15-16: Disputes
select lives_ok(
  $$select set_config('app.disp', (select id::text from public.open_expense_dispute(current_setting('app.ws')::uuid, current_setting('app.exp')::uuid, 'Check milk price')), true)$$,
  '15. member opens dispute'
);
select is((select status from public.resolve_expense_dispute(current_setting('app.ws')::uuid, current_setting('app.disp')::uuid, 'Verified receipt')), 'resolved', '16. admin resolves dispute');

-- 17-24: Private 1-to-1 IOUs — workspace ADMIN (user 1) MUST get ZERO access!
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select set_config('app.iou', (select id::text from public.create_iou_request('lent', 150000, 'Concert ticket', null, null, repeat('9', 64), 'idem-iou-001')), true)$$,
  '17. member B creates private IOU request'
);
select throws_ok(
  $$select invite_token_hash from public.ious$$,
  '42501', null, '18. invite_token_hash column not selectable'
);
select throws_ok(
  $$select * from public.claim_and_accept_iou(repeat('9', 64))$$,
  '22023', null, '19. self-IOU claim rejected'
);

set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000003';
select is((select status from public.claim_and_accept_iou(repeat('9', 64))), 'active', '20. member C claims and accepts private IOU');

-- Admin A of the SAME shared flat CANNOT see or mutate B<->C private IOU
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
select is((select count(*) from public.ious), 0::bigint, '21. workspace owner/admin sees zero rows of others private IOU');

-- Borrower C records full repayment; cannot self-confirm; lender B confirms and settles IOU
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000003';
select lives_ok(
  $$select set_config('app.rep', (select id::text from public.record_iou_repayment(current_setting('app.iou')::uuid, 150000, 'upi', current_date, null, 'idem-rep-001')), true)$$,
  '22. borrower records repayment'
);
select throws_ok(
  $$select public.respond_iou_repayment(current_setting('app.rep')::uuid, 'confirm')$$,
  '42501', null, '23. borrower cannot self-confirm repayment'
);
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
select is((select status from public.respond_iou_repayment(current_setting('app.rep')::uuid, 'confirm')), 'confirmed', '24. lender confirms repayment');

reset role;
select * from finish();
rollback;

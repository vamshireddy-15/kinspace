-- Local/CI synthetic pgTAP tests for Phase 3.6 secure guest account claiming.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

insert into auth.users (id, email) values
  ('70000000-0000-4000-8000-000000000001', 'claim-owner@example.invalid'),
  ('70000000-0000-4000-8000-000000000002', 'claim-new@example.invalid'),
  ('70000000-0000-4000-8000-000000000003', 'claim-member@example.invalid');
insert into public.profiles (id, display_name) values
  ('70000000-0000-4000-8000-000000000001', 'Owner C'),
  ('70000000-0000-4000-8000-000000000002', 'Rahul Real'),
  ('70000000-0000-4000-8000-000000000003', 'Existing C');

set local role authenticated;
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000001';
select set_config('app.cws', (select id::text from public.create_workspace('Coorg Trip', 'trip', null, 'Asia/Kolkata')), true);
select set_config('app.cm_owner', (select id::text from public.workspace_members where workspace_id = current_setting('app.cws')::uuid and user_id = '70000000-0000-4000-8000-000000000001'), true);
select set_config('app.cguest', (select id::text from public.add_workspace_guest(current_setting('app.cws')::uuid, 'Rahul Guest')), true);
select * from public.create_workspace_invitation(current_setting('app.cws')::uuid, repeat('b', 64), repeat('c', 64), 'CL01', null, 48, 5);

-- Add historical expense including guest BEFORE claiming
select public.create_expense(
  current_setting('app.cws')::uuid, 'Homestay', 'Accommodation', 200000, current_date, null, 'equal',
  jsonb_build_array(jsonb_build_object('member_id', current_setting('app.cm_owner'), 'paid_minor', 200000)),
  jsonb_build_array(
    jsonb_build_object('member_id', current_setting('app.cm_owner'), 'owed_minor', 100000),
    jsonb_build_object('member_id', current_setting('app.cguest'), 'owed_minor', 100000)
  ),
  'idem-claim-exp-01', null
);

set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000003';
select * from public.redeem_workspace_invitation(repeat('b', 64), 'token');

-- 1-3: RLS, anon denied, token_hash excluded from SELECT
select ok((select relrowsecurity from pg_class where oid = 'public.guest_claim_invitations'::regclass), '1. guest_claim_invitations RLS enabled');
select ok(not has_table_privilege('anon', 'public.guest_claim_invitations', 'SELECT'), '2. anon denied guest_claim_invitations');
select ok(not has_column_privilege('authenticated', 'public.guest_claim_invitations', 'token_hash', 'SELECT'), '3. token_hash excluded from authenticated SELECT');

-- 4: Non-admin cannot create claim invitation
select throws_ok(
  $$select public.create_guest_claim_invitation(current_setting('app.cws')::uuid, current_setting('app.cguest')::uuid, repeat('d', 64), 48)$$,
  '42501', null, '4. regular member cannot create guest claim token'
);

-- 5-6: Owner creates claim invitation; preview returns historical expense count
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select set_config('app.claim_id', (select id::text from public.create_guest_claim_invitation(current_setting('app.cws')::uuid, current_setting('app.cguest')::uuid, repeat('e', 64), 48)), true)$$,
  '5. owner creates single-use guest claim invitation'
);
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000002';
select is(
  (select expense_count from public.preview_guest_claim(repeat('e', 64))),
  1::bigint,
  '6. claimant preview accurately reports 1 historical expense'
);

-- 7: Existing workspace member cannot claim a guest (prevents duplicate balances)
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.accept_guest_claim(repeat('e', 64))$$,
  '23505', null, '7. existing workspace member blocked from claiming guest'
);

-- 8-11: New authenticated user claims guest, preserves UUID + historical splits, replays blocked
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000002';
select is(
  (select member_id::text from public.accept_guest_claim(repeat('e', 64))),
  current_setting('app.cguest'),
  '8. claim preserves exact guest member UUID'
);
select is(
  (select participant_kind || ':' || role from public.workspace_members where id = current_setting('app.cguest')::uuid),
  'member:member',
  '9. guest promoted cleanly to registered member role'
);
select is(
  (select sum(owed_minor)::bigint from public.expense_splits where member_id = current_setting('app.cguest')::uuid),
  100000::bigint,
  '10. historical expense split balance preserved without duplication'
);
select throws_ok(
  $$select * from public.accept_guest_claim(repeat('e', 64))$$,
  'P0002', null, '11. used claim token cannot be replayed'
);

-- 12: Revoked claim token rejected
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000001';
select set_config('app.cguest2', (select id::text from public.add_workspace_guest(current_setting('app.cws')::uuid, 'Temp Guest')), true);
select set_config('app.claim2', (select id::text from public.create_guest_claim_invitation(current_setting('app.cws')::uuid, current_setting('app.cguest2')::uuid, repeat('f', 64), 48)), true);
select public.revoke_guest_claim_invitation(current_setting('app.cws')::uuid, current_setting('app.claim2')::uuid);
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select * from public.preview_guest_claim(repeat('f', 64))$$,
  'P0002', null, '12. revoked claim token rejected'
);

reset role;
select * from finish();
rollback;

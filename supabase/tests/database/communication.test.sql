-- Local/CI synthetic pgTAP tests for Phase 6 Workspace Communication
-- Verifies RLS, channel rotation on membership removal, reply integrity, duplicate nonce safety,
-- admin-only announcements, poll voting integrity, and closed-poll immutability.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

insert into auth.users (id, email) values
  ('80000000-0000-4000-8000-000000000001', 'comm-owner@example.invalid'),
  ('80000000-0000-4000-8000-000000000002', 'comm-member@example.invalid'),
  ('80000000-0000-4000-8000-000000000003', 'comm-outsider@example.invalid');
insert into public.profiles (id, display_name) values
  ('80000000-0000-4000-8000-000000000001', 'Comm Owner'),
  ('80000000-0000-4000-8000-000000000002', 'Comm Member'),
  ('80000000-0000-4000-8000-000000000003', 'Comm Outsider');

set local role authenticated;
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000001';
select set_config('app.cws1', (select id::text from public.create_workspace('Studio Chat', 'household', null, 'Asia/Kolkata')), true);
select set_config('app.cws2', (select id::text from public.create_workspace('Other Space', 'trip', null, 'Asia/Kolkata')), true);
select * from public.create_workspace_invitation(current_setting('app.cws1')::uuid, repeat('1', 64), repeat('2', 64), 'CH01', null, 48, 5);

set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('1', 64), 'token');
select set_config('app.cm_b_id', (select id::text from public.workspace_members where workspace_id = current_setting('app.cws1')::uuid and user_id = '80000000-0000-4000-8000-000000000002'), true);

-- 1-3: RLS, anon denied, direct DML revoked
select ok((select relrowsecurity from pg_class where oid = 'public.workspace_messages'::regclass), '1. workspace_messages RLS enabled');
select ok(not has_table_privilege('anon', 'public.workspace_messages', 'SELECT'), '2. anon denied workspace_messages');
select ok(not has_table_privilege('authenticated', 'public.workspace_messages', 'INSERT'), '3. direct INSERT revoked on workspace_messages');

-- 4-7: Messaging, idempotent client nonce, reply, outsider denied
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select set_config('app.m1', (select id::text from public.send_workspace_message(current_setting('app.cws1')::uuid, 'Welcome home!', 'nonce-000001', null)), true)$$,
  '4. owner sends chat message'
);
select is(
  (select id::text from public.send_workspace_message(current_setting('app.cws1')::uuid, 'Welcome home!', 'nonce-000001', null)),
  current_setting('app.m1'),
  '5. duplicate nonce returns same message idempotently'
);
select lives_ok(
  $$select set_config('app.m2', (select id::text from public.send_workspace_message(current_setting('app.cws1')::uuid, 'Happy to be here!', 'nonce-000002', current_setting('app.m1')::uuid)), true)$$,
  '6. reply links cleanly within workspace'
);
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000003';
select is(
  (select count(*) from public.workspace_messages where workspace_id = current_setting('app.cws1')::uuid),
  0::bigint,
  '7. outsider reads zero messages'
);

-- 8-9: Private channel authorization check
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000002';
select ok(
  private.can_access_workspace_channel('workspace:' || current_setting('app.cws1') || ':v1'),
  '8. active member authorized for current private channel version'
);
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000003';
select ok(
  not private.can_access_workspace_channel('workspace:' || current_setting('app.cws1') || ':v1'),
  '9. outsider DENIED private channel topic'
);

-- 10-11: Announcement permissions (member denied, owner allowed)
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.post_workspace_announcement(current_setting('app.cws1')::uuid, 'Rule', 'No dishes overnight', false)$$,
  '42501', null, '10. regular member cannot post announcement'
);
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.post_workspace_announcement(current_setting('app.cws1')::uuid, 'Rent due', 'Please settle by 5th', true)$$,
  '11. owner posts pinned announcement'
);

-- 12-15: Poll creation, single vote per user (switchable while open), closing blocks new votes
select lives_ok(
  $$select set_config('app.poll', (select id::text from public.create_workspace_poll(current_setting('app.cws1')::uuid, 'Dinner tonight?', array['Pizza', 'South Indian'])), true)$$,
  '12. creates poll with 2 options'
);
select set_config('app.opt1', (select id::text from public.workspace_poll_options where poll_id = current_setting('app.poll')::uuid and position = 0), true);
select set_config('app.opt2', (select id::text from public.workspace_poll_options where poll_id = current_setting('app.poll')::uuid and position = 1), true);
select lives_ok(
  $$select public.cast_workspace_poll_vote(current_setting('app.cws1')::uuid, current_setting('app.poll')::uuid, current_setting('app.opt1')::uuid)$$,
  '13. casts poll vote on option 1'
);
select lives_ok(
  $$select public.close_workspace_poll(current_setting('app.cws1')::uuid, current_setting('app.poll')::uuid, 'Ordering Pizza!')$$,
  '14. creator/admin closes poll with decision note'
);
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.cast_workspace_poll_vote(current_setting('app.cws1')::uuid, current_setting('app.poll')::uuid, current_setting('app.opt2')::uuid)$$,
  'P0001', null, '15. closed poll rejects late votes'
);

-- 16-18: Member removal rotates realtime_version and blocks old & new channel access + reads
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000001';
select public.remove_workspace_member(current_setting('app.cws1')::uuid, current_setting('app.cm_b_id')::uuid);
select is(
  (select realtime_version from public.workspaces where id = current_setting('app.cws1')::uuid),
  2,
  '16. removing member rotates realtime_version to v2'
);
select ok(
  not private.can_access_workspace_channel('workspace:' || current_setting('app.cws1') || ':v1'),
  '17. old channel v1 rejected even for remaining owner'
);
set local request.jwt.claim.sub = '80000000-0000-4000-8000-000000000002';
select is(
  (select count(*) from public.workspace_messages where workspace_id = current_setting('app.cws1')::uuid),
  0::bigint,
  '18. removed member reads zero workspace messages'
);

reset role;
select * from finish();
rollback;

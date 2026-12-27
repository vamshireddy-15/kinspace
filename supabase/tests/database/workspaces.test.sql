-- Local/CI synthetic pgTAP tests for Phase 2.3 workspaces, invitations, roles, and RLS.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(32);

insert into auth.users (id, email) values
  ('20000000-0000-4000-8000-000000000001', 'owner@example.invalid'),
  ('20000000-0000-4000-8000-000000000002', 'member@example.invalid'),
  ('20000000-0000-4000-8000-000000000003', 'outsider@example.invalid'),
  ('20000000-0000-4000-8000-000000000004', 'removed@example.invalid');

insert into public.profiles (id, display_name) values
  ('20000000-0000-4000-8000-000000000001', 'Owner One'),
  ('20000000-0000-4000-8000-000000000002', 'Member Two'),
  ('20000000-0000-4000-8000-000000000003', 'Outsider Three'),
  ('20000000-0000-4000-8000-000000000004', 'Removed Four');

-- 1-5: RLS enabled & anon denied
select ok((select relrowsecurity from pg_class where oid = 'public.workspaces'::regclass), '1. workspaces RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.workspace_members'::regclass), '2. workspace_members RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.workspace_invitations'::regclass), '3. workspace_invitations RLS enabled');
select ok(not has_table_privilege('anon', 'public.workspaces', 'SELECT'), '4. anon cannot select workspaces');
select ok(not has_function_privilege('anon', 'public.create_workspace(text, text, text, text)', 'EXECUTE'), '5. anon cannot execute create_workspace');

-- 6-11: Owner creates workspace & invitation safely
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';

select lives_ok(
  $$select set_config('app.ws_id', (select id::text from public.create_workspace('Flat 4B', 'household', 'Indiranagar roommates', 'Asia/Kolkata')), true)$$,
  '6. owner creates household workspace'
);
select is((select count(*) from public.workspaces), 1::bigint, '7. owner sees created workspace');
select is((select role from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000001'), 'owner', '8. creator becomes owner');
select throws_ok(
  $$insert into public.workspace_members (workspace_id, user_id, role) values (current_setting('app.ws_id')::uuid, '20000000-0000-4000-8000-000000000003', 'admin')$$,
  '42501', null, '9. direct workspace_members insert denied'
);
select lives_ok(
  $$select set_config('app.inv_id', (select id::text from public.create_workspace_invitation(
    current_setting('app.ws_id')::uuid,
    repeat('a', 64),
    repeat('b', 64),
    '7K3M',
    'Roommates link',
    168,
    5
  )), true)$$,
  '10. owner creates invitation'
);
select throws_ok(
  $$select token_hash from public.workspace_invitations$$,
  '42501', null, '11. token_hash column not selectable even by owner'
);

-- 12-16: Outsider isolation using REAL workspace UUID
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000003';
select is((select count(*) from public.workspaces), 0::bigint, '12. outsider cannot see workspace');
select is((select count(*) from public.workspace_members), 0::bigint, '13. outsider cannot see members');
select is((select count(*) from public.workspace_invitations), 0::bigint, '14. outsider cannot see invitations');
select throws_ok(
  $$select public.update_workspace(current_setting('app.ws_id')::uuid, 'Hacked', null, null)$$,
  '42501', null, '15. outsider cannot update workspace'
);
select throws_ok(
  $$select public.set_workspace_status(current_setting('app.ws_id')::uuid, 'archived')$$,
  '42501', null, '16. outsider cannot archive workspace'
);

-- 17-21: Member joins via short code digest, duplicate rejected, escalation denied
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select * from public.redeem_workspace_invitation(repeat('b', 64), 'code')$$,
  '17. member joins via short code'
);
select is((select count(*) from public.workspaces), 1::bigint, '18. joined member now sees workspace');
select throws_ok(
  $$select * from public.redeem_workspace_invitation(repeat('b', 64), 'code')$$,
  '23505', null, '19. duplicate active membership rejected'
);
select throws_ok(
  $$select * from public.update_member_role(
    current_setting('app.ws_id')::uuid,
    (select id from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000002'),
    'admin'
  )$$,
  '42501', null, '20. member cannot escalate own role'
);
select throws_ok(
  $$select * from public.create_workspace_invitation(
    current_setting('app.ws_id')::uuid,
    repeat('c', 64), repeat('d', 64), '9Z2P', null, 24, 1
  )$$,
  '42501', null, '21. member cannot create invitation'
);

-- 22-25: Sole owner leave block & atomic ownership transfer
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.leave_workspace(current_setting('app.ws_id')::uuid)$$,
  'P0001', null, '22. sole owner cannot leave without transferring ownership'
);
select lives_ok(
  $$select public.transfer_workspace_ownership(
    current_setting('app.ws_id')::uuid,
    (select id from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000002')
  )$$,
  '23. owner transfers ownership atomically'
);
select is((select role from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000002'), 'owner', '24. target becomes owner');
select is((select role from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000001'), 'admin', '25. former owner becomes admin');

-- 26: Admin cannot archive workspace
select throws_ok(
  $$select public.set_workspace_status(current_setting('app.ws_id')::uuid, 'archived')$$,
  '42501', null, '26. admin cannot archive workspace'
);

-- 27-28: Removed member joins, gets removed, cannot rejoin with valid invite
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select lives_ok(
  $$select * from public.redeem_workspace_invitation(repeat('a', 64), 'token')$$,
  '27. fourth user joins via token'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.remove_workspace_member(
    current_setting('app.ws_id')::uuid,
    (select id from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000004')
  )$$,
  '28. owner removes member'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000004';
select throws_ok(
  $$select * from public.redeem_workspace_invitation(repeat('a', 64), 'token')$$,
  '42501', null, '29. removed member cannot rejoin with valid invite'
);

-- 30-32: Revoke invite, archive/restore workspace, admin cannot remove owner
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select public.revoke_workspace_invitation(current_setting('app.inv_id')::uuid)$$,
  '30. new owner revokes invitation'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000003';
select throws_ok(
  $$select * from public.redeem_workspace_invitation(repeat('a', 64), 'token')$$,
  'P0002', null, '31. outsider cannot redeem revoked invitation'
);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
select throws_ok(
  $$select public.remove_workspace_member(
    current_setting('app.ws_id')::uuid,
    (select id from public.workspace_members where user_id = '20000000-0000-4000-8000-000000000002')
  )$$,
  '42501', null, '32. admin cannot remove owner'
);

reset role;
select * from finish();
rollback;

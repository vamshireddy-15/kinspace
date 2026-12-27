-- Local/CI synthetic pgTAP tests for Phase 5 Group Travel
-- Verifies trip-only isolation, destination voting, organizer decisions, itinerary ordering,
-- personal vs group checklists, and STRICT owner-only personal travel expense privacy (even from workspace owner/admin).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('60000000-0000-4000-8000-000000000001', 'trip-owner@example.invalid'),
  ('60000000-0000-4000-8000-000000000002', 'trip-member@example.invalid'),
  ('60000000-0000-4000-8000-000000000003', 'trip-outsider@example.invalid');
insert into public.profiles (id, display_name) values
  ('60000000-0000-4000-8000-000000000001', 'Trip Owner'),
  ('60000000-0000-4000-8000-000000000002', 'Trip Member'),
  ('60000000-0000-4000-8000-000000000003', 'Trip Outsider');

set local role authenticated;
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select set_config('app.tws', (select id::text from public.create_workspace('Pondicherry Weekend', 'trip', null, 'Asia/Kolkata')), true);
select set_config('app.hws', (select id::text from public.create_workspace('Flat 4B', 'household', null, 'Asia/Kolkata')), true);
select * from public.create_workspace_invitation(current_setting('app.tws')::uuid, repeat('9', 64), repeat('a', 64), 'TR01', null, 48, 5);

set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000002';
select * from public.redeem_workspace_invitation(repeat('9', 64), 'token');

-- 1-4: RLS, anon denial, direct DML revoked, household rejection
select ok((select relrowsecurity from pg_class where oid = 'public.personal_trip_expenses'::regclass), '1. personal_trip_expenses RLS enabled');
select ok(not has_table_privilege('anon', 'public.personal_trip_expenses', 'SELECT'), '2. anon denied personal_trip_expenses');
select ok(not has_table_privilege('authenticated', 'public.trip_places', 'INSERT'), '3. direct INSERT revoked on trip_places');
select throws_ok(
  $$select public.add_trip_place(current_setting('app.hws')::uuid, 'Beach', 'Pondy', 'sight', null, null, null)$$,
  '42501', null, '4. household workspace cannot add trip place'
);

-- 5-7: Trip details & budget (owner/admin only)
select throws_ok(
  $$select public.upsert_trip_details(current_setting('app.tws')::uuid, 'Chennai', array['Pondicherry'], '2026-12-28'::date, '2026-12-30'::date, 'planning', 2000000, '{}'::jsonb)$$,
  '42501', null, '5. regular member cannot update trip details/budget'
);

set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select public.upsert_trip_details(current_setting('app.tws')::uuid, 'Chennai', array['Pondicherry', 'Auroville'], '2026-12-28'::date, '2026-12-30'::date, 'upcoming', 2000000, '{"Transport":500000,"Accommodation":900000}'::jsonb)$$,
  '6. owner sets trip destinations, dates, lifecycle, and budget'
);
select throws_ok(
  $$select public.upsert_trip_details(current_setting('app.tws')::uuid, 'Chennai', array['Pondicherry'], '2026-12-30'::date, '2026-12-28'::date, 'upcoming', 100000, '{}'::jsonb)$$,
  '22023', null, '7. end_date before start_date rejected'
);

-- 8-12: Place board, URL safety, unique toggle vote, organizer-only status decision
select throws_ok(
  $$select public.add_trip_place(current_setting('app.tws')::uuid, 'Bad link', null, 'sight', 'javascript:alert(1)', null, null)$$,
  '22023', null, '8. unsafe non-http(s) place link rejected'
);
select lives_ok(
  $$select set_config('app.place', (select id::text from public.add_trip_place(current_setting('app.tws')::uuid, 'Promenade Beach', 'Pondicherry', 'sight', 'https://example.invalid/promenade', 'Sunrise walk', 0)), true)$$,
  '9. owner adds place suggestion'
);
select is(public.toggle_trip_place_vote(current_setting('app.tws')::uuid, current_setting('app.place')::uuid), true, '10. owner votes for place');
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000002';
select is(public.toggle_trip_place_vote(current_setting('app.tws')::uuid, current_setting('app.place')::uuid), true, '11. member votes for place (2 total)');
select throws_ok(
  $$select public.set_trip_place_status(current_setting('app.tws')::uuid, current_setting('app.place')::uuid, 'selected')$$,
  '42501', null, '12. member cannot finalize place status'
);

-- 13-16: Itinerary day, items, and atomic reorder
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select lives_ok(
  $$select set_config('app.day1', (select id::text from public.add_trip_itinerary_day(current_setting('app.tws')::uuid, 1, '2026-12-28'::date, 'Pondicherry', 'Arrival & White Town')), true)$$,
  '13. creates itinerary day 1'
);
select lives_ok(
  $$select set_config('app.item1', (select id::text from public.add_trip_itinerary_item(current_setting('app.tws')::uuid, current_setting('app.day1')::uuid, current_setting('app.place')::uuid, 'Coffee stop', '09:00'::time, '10:00'::time, null, null)), true)$$,
  '14. adds itinerary item 1'
);
select lives_ok(
  $$select set_config('app.item2', (select id::text from public.add_trip_itinerary_item(current_setting('app.tws')::uuid, current_setting('app.day1')::uuid, null, 'Rock Beach walk', '10:30'::time, '12:00'::time, null, null)), true)$$,
  '15. adds itinerary item 2'
);
select lives_ok(
  $$select public.reorder_trip_itinerary_item(current_setting('app.tws')::uuid, current_setting('app.item2')::uuid, 'up')$$,
  '16. reorders itinerary item 2 above item 1'
);

-- 17-19: Group vs strictly owner-only personal packing checklists
select lives_ok(
  $$select public.add_trip_checklist_item(current_setting('app.tws')::uuid, 'First aid kit', 'group', 'Safety', null)$$,
  '17. adds group checklist item'
);
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select set_config('app.pchk', (select id::text from public.add_trip_checklist_item(current_setting('app.tws')::uuid, 'Personal charger', 'personal', 'Tech', null)), true)$$,
  '18. member adds personal packing item'
);
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select is(
  (select count(*) from public.trip_checklist_items where id = current_setting('app.pchk')::uuid),
  0::bigint,
  '19. workspace owner CANNOT see member personal packing item'
);

-- 20-24: STRICT owner-only personal travel expenses (even workspace owner DENIED)
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000002';
select lives_ok(
  $$select set_config('app.pexp', (select id::text from public.add_personal_trip_expense(current_setting('app.tws')::uuid, 'Private souvenir', 'Shopping', 150000, current_date, 'Gift for family')), true)$$,
  '20. member records owner-only personal expense'
);
select is(
  (select count(*) from public.personal_trip_expenses where id = current_setting('app.pexp')::uuid),
  1::bigint,
  '21. member reads own personal expense'
);
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select is(
  (select count(*) from public.personal_trip_expenses where id = current_setting('app.pexp')::uuid),
  0::bigint,
  '22. workspace OWNER gets zero rows for member personal expense'
);
select throws_ok(
  $$select public.delete_personal_trip_expense(current_setting('app.tws')::uuid, current_setting('app.pexp')::uuid)$$,
  'P0002', null, '23. workspace OWNER cannot delete member personal expense'
);
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000003';
select is(
  (select count(*) from public.trip_places where workspace_id = current_setting('app.tws')::uuid),
  0::bigint,
  '24. outsider cannot read trip places'
);

reset role;
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

insert into auth.users (id,email) values
 ('c0000000-0000-4000-8000-000000000001','gallery-owner@example.invalid'),
 ('c0000000-0000-4000-8000-000000000002','gallery-member@example.invalid'),
 ('c0000000-0000-4000-8000-000000000003','gallery-outsider@example.invalid');
insert into public.profiles (id,display_name)
select id,'Gallery Tester' from auth.users where id::text like 'c0000000-0000-4000-8000-00000000000%';
insert into public.workspaces (id,name,type,created_by) values
 ('c1000000-0000-4000-8000-000000000001','Test trip','trip','c0000000-0000-4000-8000-000000000001'),
 ('c1000000-0000-4000-8000-000000000002','Test home','household','c0000000-0000-4000-8000-000000000001');
insert into public.workspace_members (workspace_id,user_id,role) values
 ('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','owner'),
 ('c1000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002','member'),
 ('c1000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','owner');

select is((select public from storage.buckets where id='trip-photos'),false,'private album');
select is((select file_size_limit from storage.buckets where id='trip-photos'),500000::bigint,'bounded photo size');
select is((select allowed_mime_types from storage.buckets where id='trip-photos'),array['image/webp'],'WebP only');
select ok(not has_function_privilege('anon','public.list_trip_photos(uuid)','execute'),'anonymous listing denied');
set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000001';
select is(public.list_trip_photos('c1000000-0000-4000-8000-000000000001'),'{"can_upload":true,"photos":[]}'::jsonb,'owner empty album');
select ok(private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/12.webp','upload',null),'last slot allowed');
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/13.webp','upload',null),'quota cannot be bypassed with slot 13');
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01/extra.webp','upload',null),'arbitrary path denied');
select ok(private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','delete','c0000000-0000-4000-8000-000000000002'),'owner can moderate');
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000002/01.webp','read',null),'household excluded');
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';
select ok(private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','read',null),'member can read');
select ok(private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','upload',null),'member can contribute');
select ok(private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','delete','c0000000-0000-4000-8000-000000000002'),'member can remove own');
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','delete','c0000000-0000-4000-8000-000000000001'),'member cannot remove another member photo');
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000003';
select throws_ok($$select public.list_trip_photos('c1000000-0000-4000-8000-000000000001')$$,'42501','FORBIDDEN','outsider denied');
reset role;
update public.workspaces set status='archived' where id='c1000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-4000-8000-000000000002';
select is(public.list_trip_photos('c1000000-0000-4000-8000-000000000001'),'{"can_upload":false,"photos":[]}'::jsonb,'archived read only');
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','delete','c0000000-0000-4000-8000-000000000002'),'archived remove denied');
reset role;
update public.workspace_members set status='removed',left_at=now() where user_id='c0000000-0000-4000-8000-000000000002';
set local role authenticated;
select ok(not private.trip_photo_allowed('c1000000-0000-4000-8000-000000000001/01.webp','read',null),'removed member denied');
select throws_ok($$select public.list_trip_photos('c1000000-0000-4000-8000-000000000001')$$,'42501','FORBIDDEN','removed member cannot list');
select * from finish();
rollback;

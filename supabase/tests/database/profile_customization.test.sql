-- Synthetic storage metadata only: no real photo or external Storage API calls.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);
insert into auth.users (id,email) values
 ('a0000000-0000-4000-8000-000000000001','avatar-a@example.invalid'),
 ('a0000000-0000-4000-8000-000000000002','avatar-b@example.invalid');
insert into public.profiles (id,display_name) values
 ('a0000000-0000-4000-8000-000000000001','Avatar A'),
 ('a0000000-0000-4000-8000-000000000002','Avatar B');

select is((select public from storage.buckets where id='profile-avatars'),false,'bucket is private');
select is((select file_size_limit from storage.buckets where id='profile-avatars'),350000::bigint,'bucket caps photo size');
select is((select allowed_mime_types from storage.buckets where id='profile-avatars'),array['image/webp'],'bucket allows only WebP');
set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000001';
select lives_ok($$update public.profiles set bio='Hi there', avatar_color='plum' where id=(select auth.uid())$$,'own customization allowed');
select throws_ok($$update public.profiles set avatar_color='arbitrary' where id=(select auth.uid())$$,'23514',null,'invalid color blocked');
select is(private.can_write_own_avatar('a0000000-0000-4000-8000-000000000001/avatar.webp'),true,'own fixed photo path allowed');
select is(private.can_write_own_avatar('a0000000-0000-4000-8000-000000000002/avatar.webp'),false,'other account path blocked');
select is(private.can_write_own_avatar('a0000000-0000-4000-8000-000000000001/extra.webp'),false,'extra photo path blocked');
reset role;
-- Simulate an existing Storage API object without manipulating real media.
insert into storage.objects (bucket_id,name) values ('profile-avatars','a0000000-0000-4000-8000-000000000001/avatar.webp');
set local role authenticated;
select is((select count(*) from storage.objects where bucket_id='profile-avatars'),1::bigint,'owner can read photo metadata');
set local request.jwt.claim.sub = 'a0000000-0000-4000-8000-000000000002';
select is((select count(*) from storage.objects where bucket_id='profile-avatars'),0::bigint,'other account cannot read photo metadata');
reset role;
select throws_ok($$update public.profiles set deleted_at=now() where id='a0000000-0000-4000-8000-000000000001'$$,'P0001','PROFILE_AVATAR_REMOVE_REQUIRED','deactivation blocks while photo exists');
update public.profiles set deleted_at=now(), bio='sensitive', avatar_color='plum' where id='a0000000-0000-4000-8000-000000000002';
select is((select bio || ':' || avatar_color from public.profiles where id='a0000000-0000-4000-8000-000000000002'),':forest','deactivation clears customization');
select * from finish();
rollback;

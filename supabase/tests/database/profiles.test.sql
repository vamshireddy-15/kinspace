-- Local-only synthetic SQL fixtures. Claims below exercise RLS; they are NOT OAuth sign-ins.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

insert into auth.users (id, email) values
 ('10000000-0000-4000-8000-000000000001', 'fixture-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000002', 'fixture-b@example.invalid');

select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'RLS enabled');
select ok(not has_table_privilege('anon', 'public.profiles', 'SELECT'), 'anon has no read grant');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
select lives_ok($$insert into public.profiles (id, display_name) values ('10000000-0000-4000-8000-000000000001', 'Fixture A')$$, 'A creates own profile');
select throws_ok($$insert into public.profiles (id, display_name) values ('10000000-0000-4000-8000-000000000002', 'Impersonated')$$, '42501', null, 'A cannot create B profile');
select is((select count(*) from public.profiles), 1::bigint, 'A can read own row');
select lives_ok($$update public.profiles set display_name = 'Updated A' where id = '10000000-0000-4000-8000-000000000001'$$, 'A can update own label');
select throws_ok($$update public.profiles set id = '10000000-0000-4000-8000-000000000002' where id = '10000000-0000-4000-8000-000000000001'$$, '42501', null, 'identity is not writable');
select throws_ok($$update public.profiles set display_name = '' where id = '10000000-0000-4000-8000-000000000001'$$, '23514', null, 'blank display name denied');
select throws_ok($$delete from public.profiles where id = '10000000-0000-4000-8000-000000000001'$$, '42501', null, 'ordinary deletion denied');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*) from public.profiles), 0::bigint, 'B cannot read A');
select lives_ok($$insert into public.profiles (id, display_name) values ('10000000-0000-4000-8000-000000000002', 'Fixture B')$$, 'B creates own profile');
with changed as (
  update public.profiles set display_name = 'Tampered'
  where id = '10000000-0000-4000-8000-000000000001' returning id
)
select is((select count(*) from changed), 0::bigint, 'B cannot update A');
reset role;
select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users (id,email) values
 ('b0000000-0000-4000-8000-000000000001','cover-owner@example.invalid'),
 ('b0000000-0000-4000-8000-000000000002','cover-member@example.invalid'),
 ('b0000000-0000-4000-8000-000000000003','cover-outsider@example.invalid'),
 ('b0000000-0000-4000-8000-000000000004','cover-admin@example.invalid');
insert into public.profiles (id,display_name)
select id,'Cover Tester' from auth.users where id::text like 'b0000000-0000-4000-8000-00000000000%';
insert into public.workspaces (id,name,type,created_by) values
 ('b1000000-0000-4000-8000-000000000001','Test home','household','b0000000-0000-4000-8000-000000000001');
insert into public.workspace_members (workspace_id,user_id,role) values
 ('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','owner'),
 ('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002','member'),
 ('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004','admin');

select is((select public from storage.buckets where id='workspace-covers'),false,'private bucket');
select is((select file_size_limit from storage.buckets where id='workspace-covers'),750000::bigint,'bounded size');
select is((select allowed_mime_types from storage.buckets where id='workspace-covers'),array['image/webp'],'WebP only');
select ok(not has_function_privilege('anon','public.set_workspace_accent(uuid,text)','execute'),'anon denied accent RPC');
select ok(not has_column_privilege('authenticated','public.workspaces','accent_color','update'),'no direct workspace accent mutation');
set local role authenticated;
set local request.jwt.claim.sub = 'b0000000-0000-4000-8000-000000000001';
select ok(private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',true),'owner may write');
select ok(not private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/other.webp',true),'arbitrary path denied');
select is(public.set_workspace_accent('b1000000-0000-4000-8000-000000000001','ocean'),'ocean','owner accent change');
select throws_ok($$select public.set_workspace_accent('b1000000-0000-4000-8000-000000000001','arbitrary')$$,'22023','INVALID_ACCENT','invalid accent denied');
set local request.jwt.claim.sub = 'b0000000-0000-4000-8000-000000000002';
select ok(private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',false),'member can read');
select ok(not private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',true),'member cannot write');
select throws_ok($$select public.set_workspace_accent('b1000000-0000-4000-8000-000000000001','clay')$$,'42501','FORBIDDEN','member cannot change accent');
set local request.jwt.claim.sub = 'b0000000-0000-4000-8000-000000000003';
select ok(not private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',false),'outsider cannot read');
set local request.jwt.claim.sub = 'b0000000-0000-4000-8000-000000000004';
select ok(private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',true),'admin can write');
reset role;
update public.workspaces set status='archived' where id='b1000000-0000-4000-8000-000000000001';
set local role authenticated;
select ok(private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',false) and not private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',true),'archived readable only');
reset role;
update public.workspace_members set status='removed', left_at=now() where user_id='b0000000-0000-4000-8000-000000000004';
set local role authenticated;
select ok(not private.workspace_cover_allowed('b1000000-0000-4000-8000-000000000001/cover.webp',false),'removed member immediately denied new reads');
select * from finish();
rollback;

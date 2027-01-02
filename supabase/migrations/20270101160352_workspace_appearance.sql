-- Workspace appearance: bounded, revocable member-only covers and an accent palette.
alter table public.workspaces add column accent_color text not null default 'forest'
  check (accent_color in ('forest', 'clay', 'plum', 'ocean', 'gold'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-covers', 'workspace-covers', false, 750000, array['image/webp']);

-- Only canonical UUID/cover.webp paths may be addressed. No caller-supplied user ID.
create function private.workspace_cover_allowed(p_name text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or p_name is null or p_write is null or
    p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/cover[.]webp$'
  then return false; end if;
  v_id := split_part(p_name, '/', 1)::uuid;
  return exists (
    select 1 from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id
    join public.profiles p on p.id = m.user_id
    where m.workspace_id = v_id and m.user_id = v_uid
      and m.status = 'active' and m.participant_kind = 'member' and p.deleted_at is null
      and (not p_write or (w.status = 'active' and m.role in ('owner', 'admin')))
  );
end;
$$;
revoke all on function private.workspace_cover_allowed(text, boolean) from public, anon, authenticated;
grant execute on function private.workspace_cover_allowed(text, boolean) to authenticated;

-- Operation-aware policies deny signed read/upload URLs and copy/move operations.
-- The Storage API checks SELECT as well as INSERT/UPDATE for upsert and DELETE.
create policy workspace_cover_read on storage.objects for select to authenticated
using (bucket_id = 'workspace-covers'
  and storage.allow_any_operation(array['object.list','object.get_authenticated','object.upload','object.delete_many'])
  and private.workspace_cover_allowed(name, false));
create policy workspace_cover_insert on storage.objects for insert to authenticated
with check (bucket_id = 'workspace-covers' and storage.allow_only_operation('object.upload')
  and private.workspace_cover_allowed(name, true));
create policy workspace_cover_update on storage.objects for update to authenticated
using (bucket_id = 'workspace-covers' and storage.allow_only_operation('object.upload')
  and private.workspace_cover_allowed(name, true))
with check (bucket_id = 'workspace-covers' and storage.allow_only_operation('object.upload')
  and private.workspace_cover_allowed(name, true));
create policy workspace_cover_delete on storage.objects for delete to authenticated
using (bucket_id = 'workspace-covers' and storage.allow_only_operation('object.delete_many')
  and private.workspace_cover_allowed(name, true));

-- Do not grant direct workspace UPDATE. Only this narrow RPC can change the accent.
create function public.set_workspace_accent(p_workspace_id uuid, p_accent_color text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if p_accent_color is null or p_accent_color not in ('forest','clay','plum','ocean','gold') then
    raise exception 'INVALID_ACCENT' using errcode = '22023';
  end if;
  if not private.workspace_cover_allowed(p_workspace_id::text || '/cover.webp', true) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform 1 from public.workspaces where id=p_workspace_id and status='active' for update;
  if not found or not private.workspace_cover_allowed(p_workspace_id::text || '/cover.webp', true) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  update public.workspaces set accent_color=p_accent_color, updated_at=now() where id=p_workspace_id;
  return p_accent_color;
end;
$$;
revoke all on function public.set_workspace_accent(uuid,text) from public, anon, authenticated;
grant execute on function public.set_workspace_accent(uuid,text) to authenticated;

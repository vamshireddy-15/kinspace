-- Private, bounded trip gallery. Twelve fixed slots make the quota enforceable
-- even when clients bypass the Worker or upload concurrently.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-photos', 'trip-photos', false, 500000, array['image/webp']);

create function private.trip_photo_allowed(p_name text, p_action text, p_owner text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_workspace uuid;
begin
  if v_uid is null or p_name is null or p_action is null or
    p_action not in ('read','upload','delete') or
    p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(0[1-9]|1[0-2])[.]webp$'
  then return false; end if;
  v_workspace := split_part(p_name,'/',1)::uuid;
  return exists (
    select 1 from public.workspace_members m
    join public.workspaces w on w.id=m.workspace_id
    join public.profiles p on p.id=m.user_id
    where m.workspace_id=v_workspace and m.user_id=v_uid
      and m.status='active' and m.participant_kind='member' and p.deleted_at is null
      and w.type='trip'
      and (p_action='read' or (w.status='active' and
        (p_action='upload' or (p_action='delete' and
          (p_owner=v_uid::text or m.role in ('owner','admin'))))))
  );
end;
$$;
revoke all on function private.trip_photo_allowed(text,text,text) from public, anon, authenticated;
grant execute on function private.trip_photo_allowed(text,text,text) to authenticated;

-- No UPDATE policy: no upsert, overwrite, copy/move or signed URL creation.
create policy trip_photos_read on storage.objects for select to authenticated
using (bucket_id='trip-photos'
  and storage.allow_any_operation(array['object.list','object.get_authenticated','object.upload','object.delete_many'])
  and private.trip_photo_allowed(name,'read',null));
create policy trip_photos_insert on storage.objects for insert to authenticated
with check (bucket_id='trip-photos' and storage.allow_only_operation('object.upload')
  and owner_id=(select auth.uid()::text) and private.trip_photo_allowed(name,'upload',null));
create policy trip_photos_delete on storage.objects for delete to authenticated
using (bucket_id='trip-photos' and storage.allow_only_operation('object.delete_many')
  and private.trip_photo_allowed(name,'delete',owner_id));

-- Metadata only; do not expose uploader IDs, filenames or arbitrary object metadata.
create function public.list_trip_photos(p_workspace_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_path text := p_workspace_id::text || '/01.webp';
  v_photos jsonb;
begin
  if not private.trip_photo_allowed(v_path,'read',null) then
    raise exception 'FORBIDDEN' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'slot', split_part(o.name,'/',2), 'created_at', o.created_at,
    'can_delete', private.trip_photo_allowed(o.name,'delete',o.owner_id)
  ) order by o.created_at desc, o.id), '[]'::jsonb)
  into v_photos from storage.objects o
  where o.bucket_id='trip-photos' and o.name like p_workspace_id::text || '/%'
    and private.trip_photo_allowed(o.name,'read',null);
  return jsonb_build_object('can_upload',private.trip_photo_allowed(v_path,'upload',null),'photos',v_photos);
end;
$$;
revoke all on function public.list_trip_photos(uuid) from public, anon, authenticated;
grant execute on function public.list_trip_photos(uuid) to authenticated;

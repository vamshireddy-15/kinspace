-- Private profile settings and a single owner-only photo. No public image URLs.
alter table public.profiles
  add column bio text not null default '' check (char_length(bio) <= 160 and bio = btrim(bio)),
  add column avatar_color text not null default 'forest'
    check (avatar_color in ('forest', 'clay', 'plum', 'ocean', 'gold'));

grant update (bio, avatar_color) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', false, 350000, array['image/webp']);

-- Serialize storage writes with account deactivation via the profile row.
create function private.can_write_own_avatar(p_name text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or p_name <> v_uid::text || '/avatar.webp' then return false; end if;
  perform 1 from public.profiles where id = v_uid and deleted_at is null for update;
  return found;
end;
$$;
revoke all on function private.can_write_own_avatar(text) from public, anon, authenticated;
grant execute on function private.can_write_own_avatar(text) to authenticated;

create policy avatar_read_own on storage.objects for select to authenticated
using (bucket_id = 'profile-avatars' and name = (select auth.uid())::text || '/avatar.webp'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.deleted_at is null));
create policy avatar_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'profile-avatars' and private.can_write_own_avatar(name));
create policy avatar_update_own on storage.objects for update to authenticated
using (bucket_id = 'profile-avatars' and name = (select auth.uid())::text || '/avatar.webp'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.deleted_at is null))
with check (bucket_id = 'profile-avatars' and private.can_write_own_avatar(name));
create policy avatar_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'profile-avatars' and name = (select auth.uid())::text || '/avatar.webp'
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.deleted_at is null));

-- Storage files must be removed through the Storage API (not SQL DELETE).
-- Do not allow deactivation to leave an inaccessible photo behind.
create function private.clean_profile_customization_on_deactivation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    if exists (select 1 from storage.objects o where o.bucket_id = 'profile-avatars'
      and o.name = old.id::text || '/avatar.webp') then
      raise exception 'PROFILE_AVATAR_REMOVE_REQUIRED' using errcode = 'P0001';
    end if;
    new.bio := '';
    new.avatar_color := 'forest';
  end if;
  return new;
end;
$$;
revoke all on function private.clean_profile_customization_on_deactivation() from public, anon, authenticated;
create trigger profile_customization_deactivate before update of deleted_at on public.profiles
for each row execute function private.clean_profile_customization_on_deactivation();

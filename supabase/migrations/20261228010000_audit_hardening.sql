-- Pre-release security & financial integrity hardening
-- 1) Prevent double-pending IOU repayment overpayment inside respond_iou_repayment.
-- 2) Block deactivated profiles (deleted_at is not null) from entry-point RPCs
--    and direct profile updates even if an already-issued JWT has not expired yet.

-- 1. Active-account assertion helper (private schema only) -------------------

create or replace function private.assert_active_account(p_uid uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = p_uid and p.deleted_at is not null
  ) then
    raise exception 'ACCOUNT_DEACTIVATED' using errcode = '42501';
  end if;
end;
$$;

revoke all on function private.assert_active_account(uuid) from public, anon, authenticated;

-- 2. Tighten direct profile UPDATE RLS against deactivated rows --------------

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id and deleted_at is null)
  with check ((select auth.uid()) = id and deleted_at is null);

-- 3. Fix concurrent / double-pending overpayment in respond_iou_repayment ----

create or replace function public.respond_iou_repayment(
  p_repayment_id uuid,
  p_action text
)
returns public.iou_repayments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rep public.iou_repayments;
  v_iou public.ious;
  v_confirmed_sum bigint;
  v_updated public.iou_repayments;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  if p_action not in ('confirm', 'reject', 'cancel') then raise exception 'INVALID_ACTION' using errcode = '22023'; end if;

  select * into v_rep from public.iou_repayments r where r.id = p_repayment_id for update;
  if v_rep.id is null or v_uid not in (v_rep.payer_id, v_rep.recipient_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_rep.status <> 'pending' then raise exception 'REPAYMENT_NOT_PENDING' using errcode = 'P0001'; end if;

  -- Only RECIPIENT (lender) confirms/rejects; only PAYER (borrower) cancels.
  if p_action in ('confirm', 'reject') and v_rep.recipient_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_action = 'cancel' and v_rep.payer_id <> v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_iou from public.ious i where i.id = v_rep.iou_id for update;

  -- Re-check confirmed total under the locked IOU row so two pending repayments
  -- can never both be confirmed past principal_minor.
  if p_action = 'confirm' then
    select coalesce(sum(r.amount_minor), 0) into v_confirmed_sum
    from public.iou_repayments r
    where r.iou_id = v_rep.iou_id and r.status = 'confirmed';
    if v_confirmed_sum + v_rep.amount_minor > v_iou.principal_minor then
      raise exception 'OVERPAYMENT_REJECTED' using errcode = '22023';
    end if;
  end if;

  update public.iou_repayments
  set status = case p_action
      when 'confirm' then 'confirmed'
      when 'reject' then 'rejected'
      else 'cancelled'
    end,
    responded_at = now()
  where id = v_rep.id
  returning * into v_updated;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (v_rep.iou_id, v_uid, case p_action
    when 'confirm' then 'repayment_confirmed'
    when 'reject' then 'repayment_rejected'
    else 'repayment_cancelled'
  end);

  if p_action = 'confirm' then
    if v_confirmed_sum + v_rep.amount_minor >= v_iou.principal_minor then
      update public.ious set status = 'settled', updated_at = now() where id = v_iou.id;
      insert into public.iou_events (iou_id, actor_id, event_type) values (v_iou.id, v_uid, 'settled');
    end if;
  end if;

  return v_updated;
end;
$$;

-- 4. Guard entry-point RPCs against deactivated accounts ---------------------

create or replace function public.create_workspace(
  p_name text,
  p_type text,
  p_description text default null,
  p_timezone text default 'Asia/Kolkata'
)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_tz text := coalesce(nullif(btrim(coalesce(p_timezone, '')), ''), 'Asia/Kolkata');
  v_label text;
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  perform private.assert_active_account(v_uid);
  if p_type not in ('household', 'trip') then
    raise exception 'INVALID_WORKSPACE_TYPE' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'INVALID_WORKSPACE_NAME' using errcode = '22023';
  end if;
  if v_desc is not null and char_length(v_desc) > 240 then
    raise exception 'INVALID_WORKSPACE_DESCRIPTION' using errcode = '22023';
  end if;
  if char_length(v_tz) > 64 then
    raise exception 'INVALID_TIMEZONE' using errcode = '22023';
  end if;

  select p.display_name into v_label from public.profiles p where p.id = v_uid;

  insert into public.workspaces (name, type, description, timezone, created_by)
  values (v_name, p_type, v_desc, v_tz, v_uid)
  returning * into v_ws;

  insert into public.workspace_members (workspace_id, user_id, role, status, display_name_snapshot)
  values (v_ws.id, v_uid, 'owner', 'active', v_label);

  return v_ws;
end;
$$;

create or replace function public.redeem_workspace_invitation(
  p_hash text,
  p_mode text
)
returns table (
  workspace_id uuid,
  workspace_name text,
  workspace_type text,
  role text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.workspace_invitations;
  v_ws public.workspaces;
  v_existing public.workspace_members;
  v_label text;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  perform private.assert_active_account(v_uid);
  if p_mode not in ('token', 'code') or char_length(coalesce(p_hash, '')) <> 64 then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  if p_mode = 'token' then
    select * into v_inv
    from public.workspace_invitations wi
    where wi.token_hash = p_hash
    for update;
  else
    select * into v_inv
    from public.workspace_invitations wi
    where wi.code_hash = p_hash
    for update;
  end if;

  if v_inv.id is null or v_inv.revoked_at is not null or v_inv.expires_at <= now() or v_inv.uses_count >= v_inv.max_uses then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  select * into v_ws from public.workspaces w where w.id = v_inv.workspace_id;
  if v_ws.id is null or v_ws.status <> 'active' then
    raise exception 'INVALID_INVITE' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.workspace_members wm
  where wm.workspace_id = v_inv.workspace_id and wm.user_id = v_uid;

  if v_existing.id is not null and v_existing.status = 'active' then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;
  if v_existing.id is not null and v_existing.status = 'removed' then
    raise exception 'MEMBER_REMOVED' using errcode = '42501';
  end if;

  select p.display_name into v_label from public.profiles p where p.id = v_uid;

  if v_existing.id is not null and v_existing.status = 'left' then
    update public.workspace_members
    set status = 'active',
        role = 'member',
        display_name_snapshot = v_label,
        joined_at = now(),
        left_at = null
    where id = v_existing.id;
  else
    insert into public.workspace_members (workspace_id, user_id, role, status, display_name_snapshot)
    values (v_inv.workspace_id, v_uid, 'member', 'active', v_label);
  end if;

  update public.workspace_invitations
  set uses_count = uses_count + 1
  where id = v_inv.id;

  return query select v_ws.id, v_ws.name, v_ws.type, 'member'::text;
end;
$$;

create or replace function public.accept_guest_claim(p_token_hash text)
returns table (workspace_id uuid, workspace_name text, member_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claim public.guest_claim_invitations;
  v_guest public.workspace_members;
  v_ws public.workspaces;
  v_display text;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  perform private.assert_active_account(v_uid);
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_claim
  from public.guest_claim_invitations c
  where c.token_hash = p_token_hash
  for update;
  if v_claim.id is null or v_claim.used_at is not null or v_claim.revoked_at is not null or v_claim.expires_at <= now() then
    raise exception 'INVALID_CLAIM' using errcode = 'P0002';
  end if;

  select * into v_ws from public.workspaces w where w.id = v_claim.workspace_id and w.status = 'active';
  if v_ws.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_claim.workspace_id and wm.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;

  select * into v_guest
  from public.workspace_members wm
  where wm.id = v_claim.guest_member_id
    and wm.workspace_id = v_claim.workspace_id
    and wm.participant_kind = 'guest'
    and wm.status = 'active'
  for update;
  if v_guest.id is null then raise exception 'INVALID_CLAIM' using errcode = 'P0002'; end if;

  select coalesce(nullif(btrim(p.display_name), ''), v_guest.display_name_snapshot)
    into v_display
  from public.profiles p where p.id = v_uid;

  update public.workspace_members
  set user_id = v_uid,
      participant_kind = 'member',
      role = 'member',
      display_name_snapshot = coalesce(v_display, v_guest.display_name_snapshot)
  where id = v_guest.id;

  update public.guest_claim_invitations
  set used_at = now(), claimed_by = v_uid
  where id = v_claim.id;

  update public.guest_claim_invitations gci
  set revoked_at = now()
  where gci.workspace_id = v_claim.workspace_id
    and gci.guest_member_id = v_guest.id
    and gci.id <> v_claim.id
    and gci.used_at is null
    and gci.revoked_at is null;

  return query select v_ws.id, v_ws.name, v_guest.id;
end;
$$;

create or replace function public.create_iou_request(
  p_direction text,
  p_principal_minor bigint,
  p_title text,
  p_note text,
  p_due_on date,
  p_invite_token_hash text,
  p_idempotency_key text
)
returns table (
  id uuid, lender_id uuid, borrower_id uuid, created_by uuid,
  principal_minor bigint, currency text, title text, note text,
  due_on date, status text, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.ious;
  v_row public.ious;
  v_title text := btrim(coalesce(p_title, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_key text := btrim(coalesce(p_idempotency_key, ''));
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  perform private.assert_active_account(v_uid);
  if p_direction not in ('lent', 'borrowed') then raise exception 'INVALID_DIRECTION' using errcode = '22023'; end if;
  if p_principal_minor is null or p_principal_minor <= 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if char_length(v_title) < 2 or char_length(v_title) > 100 then raise exception 'INVALID_TITLE' using errcode = '22023'; end if;
  if char_length(coalesce(p_invite_token_hash, '')) <> 64 then raise exception 'INVALID_DIGEST' using errcode = '22023'; end if;
  if char_length(v_key) < 8 or char_length(v_key) > 100 then raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023'; end if;

  select * into v_existing from public.ious where public.ious.created_by = v_uid and public.ious.idempotency_key = v_key;
  if v_existing.id is not null then
    return query select v_existing.id, v_existing.lender_id, v_existing.borrower_id, v_existing.created_by,
      v_existing.principal_minor, v_existing.currency, v_existing.title, v_existing.note,
      v_existing.due_on, v_existing.status, v_existing.created_at;
    return;
  end if;

  insert into public.ious (
    lender_id, borrower_id, created_by, principal_minor, title, note, due_on, invite_token_hash, idempotency_key
  )
  values (
    case when p_direction = 'lent' then v_uid else null end,
    case when p_direction = 'borrowed' then v_uid else null end,
    v_uid, p_principal_minor, v_title, v_note, p_due_on, p_invite_token_hash, v_key
  )
  returning * into v_row;

  insert into public.iou_events (iou_id, actor_id, event_type, note)
  values (v_row.id, v_uid, 'requested', p_direction);

  return query select v_row.id, v_row.lender_id, v_row.borrower_id, v_row.created_by,
    v_row.principal_minor, v_row.currency, v_row.title, v_row.note,
    v_row.due_on, v_row.status, v_row.created_at;
end;
$$;

create or replace function public.claim_and_accept_iou(p_token_hash text)
returns table (id uuid, title text, principal_minor bigint, status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_iou public.ious;
begin
  if v_uid is null then raise exception 'UNAUTHORIZED' using errcode = '28000'; end if;
  perform private.assert_active_account(v_uid);
  if char_length(coalesce(p_token_hash, '')) <> 64 then raise exception 'INVALID_INVITE' using errcode = 'P0002'; end if;

  select * into v_iou
  from public.ious i
  where i.invite_token_hash = p_token_hash and i.status = 'pending'
  for update;

  if v_iou.id is null then raise exception 'INVALID_INVITE' using errcode = 'P0002'; end if;
  if v_iou.created_by = v_uid then raise exception 'SELF_IOU_FORBIDDEN' using errcode = '22023'; end if;

  update public.ious
  set lender_id = coalesce(lender_id, v_uid),
      borrower_id = coalesce(borrower_id, v_uid),
      status = 'active',
      invite_token_hash = null,
      updated_at = now()
  where public.ious.id = v_iou.id;

  insert into public.iou_events (iou_id, actor_id, event_type)
  values (v_iou.id, v_uid, 'accepted');

  return query select v_iou.id, v_iou.title, v_iou.principal_minor, 'active'::text;
end;
$$;

revoke all on function public.respond_iou_repayment(uuid, text) from public, anon;
revoke all on function public.create_workspace(text, text, text, text) from public, anon;
revoke all on function public.redeem_workspace_invitation(text, text) from public, anon;
revoke all on function public.accept_guest_claim(text) from public, anon;
revoke all on function public.create_iou_request(text, bigint, text, text, date, text, text) from public, anon;
revoke all on function public.claim_and_accept_iou(text) from public, anon;

grant execute on function public.respond_iou_repayment(uuid, text) to authenticated;
grant execute on function public.create_workspace(text, text, text, text) to authenticated;
grant execute on function public.redeem_workspace_invitation(text, text) to authenticated;
grant execute on function public.accept_guest_claim(text) to authenticated;
grant execute on function public.create_iou_request(text, bigint, text, text, date, text, text) to authenticated;
grant execute on function public.claim_and_accept_iou(text) to authenticated;

import { Hono } from 'hono';
import { formatPaiseToInr, parsePaiseString } from '../../others/shared/financial/money';
import {
  deleteAccountSchema,
  displayNameSchema,
  profileSchema,
} from '../../others/shared/schemas/identity';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const identity = new Hono<{ Bindings: WorkerBindings }>();

/** Prevent CSV spreadsheet formula injection (Excel/Sheets/Calc). */
function safeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatInrPlain(minor: unknown): string {
  try {
    return formatPaiseToInr(parsePaiseString(String(minor ?? '0')));
  } catch {
    return '₹0';
  }
}

identity.on(['GET', 'POST', 'PATCH'], '/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const { client, user } = auth;

  const columns = 'id,display_name,preferred_timezone,bio,avatar_color,deleted_at,created_at';
  let created = false;
  if (c.req.method === 'POST') {
    const result = await client
      .from('profiles')
      .upsert({ id: user.id }, { onConflict: 'id', ignoreDuplicates: true })
      .select(columns)
      .maybeSingle();
    if (result.error) {
      return apiFail(c, 503, 'PROFILE_UNAVAILABLE', 'Could not prepare your profile.');
    }
    created = result.data !== null;
  } else if (c.req.method === 'PATCH') {
    if (!c.req.header('Content-Type')?.startsWith('application/json')) {
      return apiFail(c, 400, 'INVALID_PROFILE', 'Use valid profile settings.');
    }
    const body: unknown = await c.req.json().catch(() => null);
    const input = displayNameSchema.safeParse(body);
    if (!input.success) {
      return apiFail(c, 400, 'INVALID_PROFILE', 'Use a display name of 1–60 characters.');
    }
    const updatePayload: Record<string, string> = {};
    if (input.data.display_name !== undefined) {
      updatePayload.display_name = input.data.display_name;
    }
    if (input.data.preferred_timezone !== undefined) {
      updatePayload.preferred_timezone = input.data.preferred_timezone;
    }
    if (input.data.bio !== undefined) updatePayload.bio = input.data.bio;
    if (input.data.avatar_color !== undefined) updatePayload.avatar_color = input.data.avatar_color;
    const result = await client
      .from('profiles')
      .update(updatePayload)
      .eq('id', user.id)
      .is('deleted_at', null)
      .select(columns)
      .maybeSingle();
    if (result.error) {
      return apiFail(c, 503, 'PROFILE_UNAVAILABLE', 'Could not save your profile.');
    }
    if (!result.data) return apiFail(c, 404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  }

  const result = await client.from('profiles').select(columns).eq('id', user.id).maybeSingle();
  if (result.error) {
    return apiFail(c, 503, 'PROFILE_UNAVAILABLE', 'Could not load your profile.');
  }
  if (!result.data) return apiFail(c, 404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  const profile = profileSchema.safeParse(result.data);
  if (!profile.success) {
    return apiFail(c, 503, 'PROFILE_UNAVAILABLE', 'Could not load your profile.');
  }
  return c.json({ data: profile.data, created });
});

// GET /api/me/export?format=json|csv — strictly caller-scoped personal data export
identity.get('/export', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const { client, user } = auth;
  const format = c.req.query('format') === 'csv' ? 'csv' : 'json';
  const dateStamp = new Date().toISOString().slice(0, 10);

  const [
    profileRes,
    membershipsRes,
    workspacesRes,
    personalExpRes,
    personalChkRes,
    iousRes,
    msgsRes,
  ] = await Promise.all([
    client
      .from('profiles')
      .select('id,display_name,preferred_timezone,bio,avatar_color,deleted_at,created_at')
      .eq('id', user.id)
      .maybeSingle(),
    client
      .from('workspace_members')
      .select(
        'id,workspace_id,role,status,participant_kind,display_name_snapshot,joined_at,left_at',
      )
      .eq('user_id', user.id),
    client.from('workspaces').select('id,name,type,status,currency,timezone'),
    client
      .from('personal_trip_expenses')
      .select('id,workspace_id,title,category,amount_minor,currency,spent_on,note,created_at')
      .eq('owner_user_id', user.id)
      .order('spent_on', { ascending: false }),
    client
      .from('trip_checklist_items')
      .select('id,workspace_id,title,category,done,created_at')
      .eq('owner_user_id', user.id)
      .eq('scope', 'personal'),
    client
      .from('ious')
      .select(
        'id,lender_id,borrower_id,principal_minor,currency,title,note,due_on,status,created_at',
      )
      .order('created_at', { ascending: false }),
    client
      .from('workspace_messages')
      .select('id,workspace_id,body,reply_to_id,created_at')
      .eq('sender_id', user.id)
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  if (
    profileRes.error ||
    membershipsRes.error ||
    workspacesRes.error ||
    personalExpRes.error ||
    personalChkRes.error ||
    iousRes.error ||
    msgsRes.error
  ) {
    return apiFail(c, 503, 'EXPORT_UNAVAILABLE', 'Could not prepare your data export.');
  }

  const wsNames = new Map((workspacesRes.data ?? []).map((w) => [String(w.id), String(w.name)]));
  const personalExpenses = (personalExpRes.data ?? []).map((row) => ({
    ...row,
    workspace_name: wsNames.get(String(row.workspace_id)) ?? null,
    amount_minor: String(row.amount_minor),
  }));
  const privateIous = (iousRes.data ?? []).map((row) => ({
    ...row,
    principal_minor: String(row.principal_minor),
  }));

  if (format === 'csv') {
    const header = ['Type', 'Date', 'Scope', 'Title', 'Category', 'Amount (INR)', 'Status', 'Note'];
    const rows: unknown[][] = [];
    for (const p of personalExpenses) {
      rows.push([
        'Personal travel expense',
        p.spent_on,
        p.workspace_name ?? p.workspace_id,
        p.title,
        p.category,
        formatInrPlain(p.amount_minor),
        'owner-only',
        p.note ?? '',
      ]);
    }
    for (const iou of privateIous) {
      const role = iou.lender_id === user.id ? 'lender' : 'borrower';
      rows.push([
        'Private IOU',
        String(iou.created_at).slice(0, 10),
        `1-to-1 (${role})`,
        iou.title,
        'IOU',
        formatInrPlain(iou.principal_minor),
        iou.status,
        iou.note ?? '',
      ]);
    }
    const csv = [header, ...rows].map((r) => r.map(safeCsvCell).join(',')).join('\r\n');
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="kinspace-export-${dateStamp}.csv"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  const payload = {
    exported_at: new Date().toISOString(),
    profile: profileRes.data,
    memberships: (membershipsRes.data ?? []).map((m) => ({
      ...m,
      workspace_name: wsNames.get(String(m.workspace_id)) ?? null,
    })),
    personal_trip_expenses: personalExpenses,
    personal_checklist_items: personalChkRes.data ?? [],
    private_ious: privateIous,
    messages_sent: msgsRes.data ?? [],
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="kinspace-export-${dateStamp}.json"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

// GET /api/me/deletion-check — live ownership & financial obligation blockers
identity.get('/deletion-check', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;

  const res = await auth.client.rpc('get_account_deletion_check');
  if (res.error || !Array.isArray(res.data) || res.data.length === 0) {
    return apiFail(c, 503, 'CHECK_UNAVAILABLE', 'Could not verify account deletion status.');
  }
  const row = res.data[0] as Record<string, unknown>;
  return c.json({
    data: {
      owned_workspaces_count: Number(row.owned_workspaces_count),
      open_ious_count: Number(row.open_ious_count),
      pending_settlements_count: Number(row.pending_settlements_count),
      pending_approvals_count: Number(row.pending_approvals_count),
      can_delete: Boolean(row.can_delete),
    },
  });
});

// POST /api/me/delete — safe anonymization & deactivation with obligation checks
identity.post('/delete', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  if (!c.req.header('Content-Type')?.startsWith('application/json')) {
    return apiFail(c, 400, 'CONFIRMATION_REQUIRED', 'Type DELETE MY ACCOUNT to confirm.');
  }
  const body: unknown = await c.req.json().catch(() => null);
  const input = deleteAccountSchema.safeParse(body);
  if (!input.success) {
    return apiFail(c, 400, 'CONFIRMATION_REQUIRED', 'Type DELETE MY ACCOUNT exactly to confirm.');
  }

  const res = await auth.client.rpc('delete_my_account', {
    p_confirm_phrase: input.data.confirm_phrase,
    p_reason: input.data.reason ?? null,
  });
  if (res.error) {
    if (res.error.code === '28000' || res.error.message?.includes('REAUTH_REQUIRED')) {
      return apiFail(
        c,
        401,
        'REAUTH_REQUIRED',
        'Please sign in with Google again before deleting your account.',
      );
    }
    if (res.error.message?.includes('PROFILE_AVATAR_REMOVE_REQUIRED')) {
      return apiFail(
        c,
        409,
        'PROFILE_AVATAR_REMOVE_REQUIRED',
        'Remove your profile photo before deactivating your account.',
      );
    }
    if (res.error.message?.includes('OWNERSHIP_TRANSFER_REQUIRED')) {
      return apiFail(
        c,
        409,
        'OWNERSHIP_TRANSFER_REQUIRED',
        'Transfer ownership or archive active workspaces you own first.',
      );
    }
    if (res.error.message?.includes('IOU_OBLIGATION_OPEN')) {
      return apiFail(
        c,
        409,
        'IOU_OBLIGATION_OPEN',
        'Resolve or cancel pending/active private IOUs before deleting your account.',
      );
    }
    if (res.error.message?.includes('PENDING_SETTLEMENT_OPEN')) {
      return apiFail(
        c,
        409,
        'PENDING_SETTLEMENT_OPEN',
        'Confirm, reject, or cancel pending settlements first.',
      );
    }
    if (res.error.message?.includes('PENDING_APPROVAL_OPEN')) {
      return apiFail(
        c,
        409,
        'PENDING_APPROVAL_OPEN',
        'Respond to pending expense revision approvals first.',
      );
    }
    return apiFail(c, 503, 'DELETE_UNAVAILABLE', 'Could not deactivate your account right now.');
  }

  return c.json({ data: { deleted_at: String(res.data) } });
});

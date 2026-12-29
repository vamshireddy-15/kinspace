import { Hono } from 'hono';
import { z } from 'zod';
import { parsePaiseString, serializePaise } from '../../others/shared/financial/money';
import {
  claimIouSchema,
  createIouSchema,
  iouActionSchema,
  recordRepaymentSchema,
  respondRepaymentSchema,
} from '../../others/shared/schemas/ious';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const ious = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();

function generateInviteToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

function mapIouError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 503;
  code: string;
  message: string;
} {
  switch (error.code) {
    case '42501':
      return {
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only the authorized participant can perform this action.',
      };
    case 'P0002':
      return {
        status: 404,
        code: 'INVALID_INVITE',
        message: 'This private IOU invite is invalid, expired, or already used.',
      };
    case 'P0001':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'This IOU cannot be modified in its current state.',
      };
    case '22023':
      if (error.message?.includes('SELF_IOU_FORBIDDEN')) {
        return {
          status: 400,
          code: 'SELF_IOU',
          message: 'You cannot accept your own IOU request.',
        };
      }
      if (error.message?.includes('OVERPAYMENT_REJECTED')) {
        return {
          status: 400,
          code: 'OVERPAYMENT',
          message: 'Repayment exceeds the remaining balance on this IOU.',
        };
      }
      return { status: 400, code: 'INVALID_INPUT', message: 'Check the IOU details and amount.' };
    default:
      return {
        status: 503,
        code: 'IOU_UNAVAILABLE',
        message: 'Private IOUs are temporarily unavailable.',
      };
  }
}

// GET /api/ious — strictly caller's own 1-to-1 IOUs (never leaks invite_token_hash or others' rows)
ious.get('/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const uid = auth.user.id;

  const iouRes = await auth.client
    .from('ious')
    .select(
      'id,lender_id,borrower_id,created_by,principal_minor,currency,title,note,due_on,status,created_at',
    )
    .order('created_at', { ascending: false });
  if (iouRes.error) return apiFail(c, 503, 'IOU_UNAVAILABLE', 'Could not load private IOUs.');

  const rows = iouRes.data ?? [];
  if (rows.length === 0) return c.json({ data: [] });

  const ids = rows.map((r) => String(r.id));
  const [repRes, evtRes] = await Promise.all([
    auth.client
      .from('iou_repayments')
      .select('id,iou_id,payer_id,recipient_id,amount_minor,method,paid_on,note,status,created_at')
      .in('iou_id', ids)
      .order('created_at', { ascending: false }),
    auth.client
      .from('iou_events')
      .select('id,iou_id,actor_id,event_type,note,created_at')
      .in('iou_id', ids)
      .order('created_at', { ascending: false }),
  ]);
  if (repRes.error || evtRes.error) {
    return apiFail(c, 503, 'IOU_UNAVAILABLE', 'Could not load private IOU history.');
  }

  const data = rows.map((row) => {
    const id = String(row.id);
    const repayments = (repRes.data ?? [])
      .filter((r) => String(r.iou_id) === id)
      .map((r) => ({ ...r, amount_minor: String(r.amount_minor) }));
    const confirmedRepaid = repayments
      .filter((r) => r.status === 'confirmed')
      .reduce((acc, r) => acc + parsePaiseString(r.amount_minor), 0n);
    const principal = parsePaiseString(String(row.principal_minor));
    const remaining = principal > confirmedRepaid ? principal - confirmedRepaid : 0n;

    return {
      ...row,
      principal_minor: serializePaise(principal),
      confirmed_repaid_minor: serializePaise(confirmedRepaid),
      remaining_minor: serializePaise(remaining),
      caller_role: String(row.lender_id) === uid ? 'lender' : 'borrower',
      repayments,
      events: (evtRes.data ?? []).filter((e) => String(e.iou_id) === id),
    };
  });

  return c.json({ data });
});

// POST /api/ious — create private IOU request + return one-time invite link (never stores raw token)
ious.post('/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = createIouSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_IOU', 'Check the amount, direction, and title.');
  }

  const rawToken = generateInviteToken();
  const tokenHash = await sha256Hex(rawToken);
  const res = await auth.client.rpc('create_iou_request', {
    p_direction: input.data.direction,
    p_principal_minor: input.data.principal_minor,
    p_title: input.data.title,
    p_note: input.data.note ?? null,
    p_due_on: input.data.due_on ?? null,
    p_invite_token_hash: tokenHash,
    p_idempotency_key: input.data.idempotency_key,
  });
  if (res.error) {
    const mapped = mapIouError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = (Array.isArray(res.data) ? res.data[0] : res.data) as Record<string, unknown>;
  return c.json(
    {
      data: {
        ...row,
        principal_minor: String(row.principal_minor),
        invite_path: `/ious/invite/${rawToken}`,
      },
    },
    201,
  );
});

// POST /api/ious/claim — authenticated counterparty claims & accepts private IOU invite
ious.post('/claim', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = claimIouSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_INVITE', 'Invalid private IOU invite.');

  const tokenHash = await sha256Hex(input.data.token);
  const res = await auth.client.rpc('claim_and_accept_iou', { p_token_hash: tokenHash });
  if (res.error) {
    const mapped = mapIouError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = (Array.isArray(res.data) ? res.data[0] : res.data) as Record<string, unknown>;
  return c.json({ data: { ...row, principal_minor: String(row.principal_minor) } });
});

// POST /api/ious/:id/respond — cancel (creator) or reject (participant) pending IOU
ious.post('/:id/respond', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'IOU not found.');
  const input = iouActionSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ACTION', 'Choose cancel or reject.');

  const res = await auth.client.rpc('cancel_or_reject_iou', {
    p_iou_id: id.data,
    p_action: input.data.action,
  });
  if (res.error) {
    const mapped = mapIouError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { status: res.data } });
});

// POST /api/ious/:id/repayments — borrower records external repayment
ious.post('/:id/repayments', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'IOU not found.');
  const input = recordRepaymentSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_REPAYMENT', 'Check repayment amount.');

  const res = await auth.client.rpc('record_iou_repayment', {
    p_iou_id: id.data,
    p_amount_minor: input.data.amount_minor,
    p_method: input.data.method,
    p_paid_on: input.data.paid_on ?? null,
    p_note: input.data.note ?? null,
    p_idempotency_key: input.data.idempotency_key,
  });
  if (res.error) {
    const mapped = mapIouError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, amount_minor: String(row.amount_minor) } }, 201);
});

// POST /api/ious/repayments/:repaymentId/respond — lender confirms/rejects; borrower cancels
ious.post('/repayments/:repaymentId/respond', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const rId = uuidParam.safeParse(c.req.param('repaymentId'));
  if (!rId.success) return apiFail(c, 404, 'NOT_FOUND', 'Repayment not found.');
  const input = respondRepaymentSchema.safeParse(await readJson(c.req.raw));
  if (!input.success)
    return apiFail(c, 400, 'INVALID_ACTION', 'Choose confirm, reject, or cancel.');

  const res = await auth.client.rpc('respond_iou_repayment', {
    p_repayment_id: rId.data,
    p_action: input.data.action,
  });
  if (res.error) {
    const mapped = mapIouError(res.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = res.data as Record<string, unknown>;
  return c.json({ data: { ...row, amount_minor: String(row.amount_minor) } });
});

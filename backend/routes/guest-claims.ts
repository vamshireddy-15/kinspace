import { Hono } from 'hono';
import { z } from 'zod';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const guestClaims = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();
const tokenBodySchema = z.object({ token: z.string().trim().min(20).max(120) }).strict();
const createClaimSchema = z
  .object({ expires_hours: z.number().int().min(1).max(336).default(72) })
  .strict();

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return {};
  return req.json().catch(() => undefined);
}

// Owner/admin generates single-use expiring claim link for an active guest
guestClaims.post('/:id/guests/:guestId/claim-link', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const guestId = uuidParam.safeParse(c.req.param('guestId'));
  if (!wsId.success || !guestId.success) return apiFail(c, 404, 'NOT_FOUND', 'Guest not found.');
  const input = createClaimSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_INPUT', 'Check expiry hours.');

  const rawToken = generateToken();
  const tokenHash = await sha256Hex(rawToken);

  const res = await auth.client.rpc('create_guest_claim_invitation', {
    p_workspace_id: wsId.data,
    p_guest_member_id: guestId.data,
    p_token_hash: tokenHash,
    p_expires_hours: input.data.expires_hours,
  });
  if (res.error) {
    if (res.error.code === '42501') {
      return apiFail(c, 403, 'FORBIDDEN', 'Only owners or admins can create claim links.');
    }
    if (res.error.code === 'P0002') {
      return apiFail(c, 404, 'NOT_FOUND', 'Active guest not found.');
    }
    return apiFail(c, 503, 'CLAIM_UNAVAILABLE', 'Could not create guest claim link.');
  }
  const row = res.data as { id: string; expires_at: string };
  return c.json(
    {
      data: {
        claim_id: row.id,
        expires_at: row.expires_at,
        claim_path: `/claim-guest/${rawToken}`,
      },
    },
    201,
  );
});

// Privacy-safe preview for authenticated claimant ONLY
guestClaims.post('/claim-guest/preview', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = tokenBodySchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CLAIM', 'Invalid claim link.');

  const tokenHash = await sha256Hex(input.data.token);
  const res = await auth.client.rpc('preview_guest_claim', { p_token_hash: tokenHash });
  if (res.error || !Array.isArray(res.data) || res.data.length === 0) {
    return apiFail(c, 404, 'INVALID_CLAIM', 'This claim link is invalid, expired, or used.');
  }
  const row = res.data[0] as Record<string, unknown>;
  return c.json({
    data: {
      workspace_name: String(row.workspace_name),
      workspace_type: row.workspace_type === 'trip' ? 'trip' : 'household',
      guest_display_name: String(row.guest_display_name),
      expense_count: Number(row.expense_count),
      settlement_count: Number(row.settlement_count),
      expires_at: String(row.expires_at),
    },
  });
});

// Consent-based atomic transition from guest -> registered member
guestClaims.post('/claim-guest/accept', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = tokenBodySchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_CLAIM', 'Invalid claim link.');

  const tokenHash = await sha256Hex(input.data.token);
  const res = await auth.client.rpc('accept_guest_claim', { p_token_hash: tokenHash });
  if (res.error) {
    if (res.error.code === '23505') {
      return apiFail(
        c,
        409,
        'ALREADY_MEMBER',
        'Your account already belongs to this workspace, so you cannot claim a guest record here.',
      );
    }
    return apiFail(c, 404, 'INVALID_CLAIM', 'This claim link is invalid, expired, or used.');
  }
  const row = (Array.isArray(res.data) ? res.data[0] : res.data) as {
    workspace_id: string;
    workspace_name: string;
    member_id: string;
  };
  return c.json({ data: row });
});

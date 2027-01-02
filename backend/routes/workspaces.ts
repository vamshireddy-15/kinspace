import { Hono } from 'hono';
import { z } from 'zod';
import {
  JOIN_CODE_ALPHABET,
  createInvitationSchema,
  createWorkspaceSchema,
  formatJoinCode,
  guestNameSchema,
  joinResultSchema,
  joinWorkspaceSchema,
  normalizeJoinCode,
  transferOwnershipSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  workspaceInvitationSchema,
  workspaceMemberSchema,
  workspaceSchema,
  workspaceSummarySchema,
} from '../../others/shared/schemas/workspaces';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const workspaces = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateInviteToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

function generateJoinCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) {
    code += JOIN_CODE_ALPHABET[byte % JOIN_CODE_ALPHABET.length] ?? '2';
  }
  return code;
}

async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function mapRpcError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 503;
  code: string;
  message: string;
} {
  switch (error.code) {
    case '42501':
      if (error.message?.includes('MEMBER_REMOVED')) {
        return {
          status: 403,
          code: 'MEMBER_REMOVED',
          message: 'A removed member cannot rejoin with an invite link.',
        };
      }
      return {
        status: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission for this action.',
      };
    case '23505':
      return {
        status: 409,
        code: 'ALREADY_MEMBER',
        message: 'You are already a member of this workspace.',
      };
    case 'P0002':
      if (error.message?.includes('INVALID_INVITE')) {
        return {
          status: 404,
          code: 'INVALID_INVITE',
          message: 'This invite link or code is invalid, expired, or revoked.',
        };
      }
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.' };
    case 'P0001':
      if (error.message?.includes('OWNER_MUST_TRANSFER')) {
        return {
          status: 409,
          code: 'OWNER_MUST_TRANSFER',
          message: 'Transfer ownership to another member before leaving.',
        };
      }
      return {
        status: 409,
        code: 'WORKSPACE_ARCHIVED',
        message: 'Restore this archived workspace before making changes.',
      };
    case '22023':
      return { status: 400, code: 'INVALID_INPUT', message: 'Check your details and try again.' };
    default:
      return {
        status: 503,
        code: 'WORKSPACE_UNAVAILABLE',
        message: 'Workspace service is temporarily unavailable.',
      };
  }
}

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

// GET /api/workspaces — list caller's active & archived workspaces with role + member count
workspaces.get('/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const { client, user } = auth;

  const memberships = await client
    .from('workspace_members')
    .select('workspace_id,role')
    .eq('user_id', user.id)
    .eq('status', 'active');
  if (memberships.error) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not load your workspaces.');
  }

  const rows = memberships.data ?? [];
  if (rows.length === 0) return c.json({ data: [] });

  const ids = rows.map((m) => String(m.workspace_id));
  const roleById = new Map(rows.map((m) => [String(m.workspace_id), String(m.role)]));

  const [wsResult, countResult] = await Promise.all([
    client
      .from('workspaces')
      .select(
        'id,name,type,description,currency,timezone,status,created_by,created_at,updated_at,accent_color',
      )
      .in('id', ids)
      .order('updated_at', { ascending: false }),
    client
      .from('workspace_members')
      .select('workspace_id')
      .in('workspace_id', ids)
      .eq('status', 'active'),
  ]);

  if (wsResult.error || countResult.error) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not load your workspaces.');
  }

  const counts = new Map<string, number>();
  for (const row of countResult.data ?? []) {
    const wid = String(row.workspace_id);
    counts.set(wid, (counts.get(wid) ?? 0) + 1);
  }

  const data = (wsResult.data ?? [])
    .map((ws) =>
      workspaceSummarySchema.safeParse({
        ...ws,
        role: roleById.get(String(ws.id)),
        member_count: counts.get(String(ws.id)) ?? 1,
      }),
    )
    .filter((p) => p.success)
    .map((p) => p.data);

  return c.json({ data });
});

// POST /api/workspaces — create workspace atomically (caller becomes owner)
workspaces.post('/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = createWorkspaceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_WORKSPACE', 'Enter a valid workspace name and type.');
  }

  const result = await auth.client.rpc('create_workspace', {
    p_name: input.data.name,
    p_type: input.data.type,
    p_description: input.data.description ?? null,
    p_timezone: input.data.timezone,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const ws = workspaceSchema.safeParse(result.data);
  if (!ws.success) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not read created workspace.');
  }
  return c.json({ data: { ...ws.data, role: 'owner', member_count: 1 } }, 201);
});

// POST /api/workspaces/join — redeem shareable link token OR 8-char join code (must precede /:id)
workspaces.post('/join', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const input = joinWorkspaceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_INVITE', 'Paste a valid invite link or 8-character code.');
  }

  let mode: 'token' | 'code';
  let secret: string;
  if ('token' in input.data) {
    mode = 'token';
    secret = input.data.token;
  } else {
    const normalized = normalizeJoinCode(input.data.code);
    if (!normalized) {
      return apiFail(c, 400, 'INVALID_INVITE', 'Join codes are 8 characters (letters/numbers).');
    }
    mode = 'code';
    secret = normalized;
  }

  const digest = await sha256Hex(secret);
  const result = await auth.client.rpc('redeem_workspace_invitation', {
    p_hash: digest,
    p_mode: mode,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }

  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  const parsed = joinResultSchema.safeParse(row);
  if (!parsed.success) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not confirm membership.');
  }
  return c.json({ data: parsed.data });
});

// GET /api/workspaces/:id — safe 404 for non-members (no enumeration)
workspaces.get('/:id', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const [wsResult, membersResult] = await Promise.all([
    auth.client
      .from('workspaces')
      .select(
        'id,name,type,description,currency,timezone,status,created_by,created_at,updated_at,accent_color',
      )
      .eq('id', id.data)
      .maybeSingle(),
    auth.client
      .from('workspace_members')
      .select(
        'id,workspace_id,user_id,role,status,participant_kind,display_name_snapshot,joined_at,left_at',
      )
      .eq('workspace_id', id.data)
      .in('status', ['active', 'archived'])
      .order('joined_at', { ascending: true }),
  ]);

  if (wsResult.error || membersResult.error) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not load workspace.');
  }
  if (!wsResult.data) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const members = (membersResult.data ?? [])
    .map((m) => workspaceMemberSchema.safeParse(m))
    .filter((p) => p.success)
    .map((p) => p.data);
  const caller = members.find((m) => m.user_id === auth.user.id && m.status === 'active');
  if (!caller) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const activeCount = members.filter((m) => m.status === 'active').length;

  const ws = workspaceSchema.safeParse(wsResult.data);
  if (!ws.success) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not load workspace.');
  }
  return c.json({
    data: {
      workspace: { ...ws.data, role: caller.role, member_count: activeCount },
      caller_member_id: caller.id,
      members,
    },
  });
});

// PATCH /api/workspaces/:id — owner/admin update name, description, timezone
workspaces.patch('/:id', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = updateWorkspaceSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_WORKSPACE', 'Check your workspace settings and try again.');
  }

  const result = await auth.client.rpc('update_workspace', {
    p_workspace_id: id.data,
    p_name: input.data.name,
    p_description: input.data.description ?? null,
    p_timezone: input.data.timezone,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: result.data });
});

// POST /api/workspaces/:id/archive & /restore — owner only
for (const action of ['archive', 'restore'] as const) {
  workspaces.post(`/:id/${action}`, async (c) => {
    const auth = await requireVerifiedUser(c);
    if (auth instanceof Response) return auth;
    const id = uuidParam.safeParse(c.req.param('id'));
    if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

    const result = await auth.client.rpc('set_workspace_status', {
      p_workspace_id: id.data,
      p_status: action === 'archive' ? 'archived' : 'active',
    });
    if (result.error) {
      const mapped = mapRpcError(result.error);
      return apiFail(c, mapped.status, mapped.code, mapped.message);
    }
    return c.json({ data: result.data });
  });
}

// GET /api/workspaces/:id/invitations — owner/admin only (never exposes hashes)
workspaces.get('/:id/invitations', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const result = await auth.client
    .from('workspace_invitations')
    .select('id,workspace_id,code_hint,label,max_uses,uses_count,expires_at,revoked_at,created_at')
    .eq('workspace_id', id.data)
    .order('created_at', { ascending: false });
  if (result.error) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not load invitations.');
  }
  const data = (result.data ?? [])
    .map((row) => workspaceInvitationSchema.safeParse(row))
    .filter((p) => p.success)
    .map((p) => p.data);
  return c.json({ data });
});

// POST /api/workspaces/:id/invitations — generates raw token & code once; stores SHA-256 digests only
workspaces.post('/:id/invitations', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = createInvitationSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_INVITE', 'Check expiry and max uses and try again.');
  }

  const rawToken = generateInviteToken();
  const rawCode = generateJoinCode();
  const [tokenHash, codeHash] = await Promise.all([sha256Hex(rawToken), sha256Hex(rawCode)]);
  const codeHint = `••••-${rawCode.slice(4)}`;

  const result = await auth.client.rpc('create_workspace_invitation', {
    p_workspace_id: id.data,
    p_token_hash: tokenHash,
    p_code_hash: codeHash,
    p_code_hint: codeHint,
    p_label: input.data.label ?? null,
    p_expires_in_hours: input.data.expires_in_hours,
    p_max_uses: input.data.max_uses,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  const parsed = workspaceInvitationSchema.safeParse(row);
  if (!parsed.success) {
    return apiFail(c, 503, 'WORKSPACE_UNAVAILABLE', 'Could not create invitation.');
  }
  return c.json(
    {
      data: {
        ...parsed.data,
        token: rawToken,
        code: formatJoinCode(rawCode),
        invite_path: `/join/${rawToken}`,
      },
    },
    201,
  );
});

// DELETE /api/workspaces/:id/invitations/:inviteId — owner/admin revoke
workspaces.delete('/:id/invitations/:inviteId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const inviteId = uuidParam.safeParse(c.req.param('inviteId'));
  if (!inviteId.success) return apiFail(c, 404, 'NOT_FOUND', 'Invitation not found.');

  const result = await auth.client.rpc('revoke_workspace_invitation', {
    p_invitation_id: inviteId.data,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { revoked: true } });
});

// PATCH /api/workspaces/:id/members/:memberId — owner changes member/admin role
workspaces.patch('/:id/members/:memberId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  const memberId = uuidParam.safeParse(c.req.param('memberId'));
  if (!id.success || !memberId.success) return apiFail(c, 404, 'NOT_FOUND', 'Member not found.');
  const input = updateMemberRoleSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_ROLE', 'Choose either admin or member.');
  }

  const result = await auth.client.rpc('update_member_role', {
    p_workspace_id: id.data,
    p_member_id: memberId.data,
    p_role: input.data.role,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: result.data });
});

// POST /api/workspaces/:id/transfer-ownership — owner transfers atomically
workspaces.post('/:id/transfer-ownership', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = transferOwnershipSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_TARGET', 'Select an active member to receive ownership.');
  }

  const result = await auth.client.rpc('transfer_workspace_ownership', {
    p_workspace_id: id.data,
    p_new_owner_member_id: input.data.new_owner_member_id,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { transferred: true } });
});

// DELETE /api/workspaces/:id/members/:memberId — owner/admin remove member
workspaces.delete('/:id/members/:memberId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  const memberId = uuidParam.safeParse(c.req.param('memberId'));
  if (!id.success || !memberId.success) return apiFail(c, 404, 'NOT_FOUND', 'Member not found.');

  const result = await auth.client.rpc('remove_workspace_member', {
    p_workspace_id: id.data,
    p_member_id: memberId.data,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { removed: true } });
});

// POST /api/workspaces/:id/guests — authorized member adds guest participant (no email/login)
workspaces.post('/:id/guests', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = guestNameSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_GUEST_NAME', 'Enter a guest name of 1–60 characters.');
  }

  const result = await auth.client.rpc('add_workspace_guest', {
    p_workspace_id: id.data,
    p_display_name: input.data.display_name,
  });
  if (result.error) {
    if (result.error.code === '23505') {
      return apiFail(
        c,
        409,
        'DUPLICATE_GUEST_NAME',
        'An active guest with that name already exists in this workspace.',
      );
    }
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: result.data }, 201);
});

// PATCH /api/workspaces/:id/guests/:guestId — rename guest without changing ID or history
workspaces.patch('/:id/guests/:guestId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  const guestId = uuidParam.safeParse(c.req.param('guestId'));
  if (!id.success || !guestId.success) return apiFail(c, 404, 'NOT_FOUND', 'Guest not found.');
  const input = guestNameSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) {
    return apiFail(c, 400, 'INVALID_GUEST_NAME', 'Enter a guest name of 1–60 characters.');
  }

  const result = await auth.client.rpc('rename_workspace_guest', {
    p_workspace_id: id.data,
    p_guest_member_id: guestId.data,
    p_display_name: input.data.display_name,
  });
  if (result.error) {
    if (result.error.code === '23505') {
      return apiFail(
        c,
        409,
        'DUPLICATE_GUEST_NAME',
        'An active guest with that name already exists.',
      );
    }
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: result.data });
});

// POST /api/workspaces/:id/guests/:guestId/archive & /restore — admin/owner preserves history
for (const action of ['archive', 'restore'] as const) {
  workspaces.post(`/:id/guests/:guestId/${action}`, async (c) => {
    const auth = await requireVerifiedUser(c);
    if (auth instanceof Response) return auth;
    const id = uuidParam.safeParse(c.req.param('id'));
    const guestId = uuidParam.safeParse(c.req.param('guestId'));
    if (!id.success || !guestId.success) return apiFail(c, 404, 'NOT_FOUND', 'Guest not found.');

    const result = await auth.client.rpc('archive_workspace_guest', {
      p_workspace_id: id.data,
      p_guest_member_id: guestId.data,
      p_archived: action === 'archive',
    });
    if (result.error) {
      if (result.error.code === '23505') {
        return apiFail(
          c,
          409,
          'DUPLICATE_GUEST_NAME',
          'Another active guest already uses that name.',
        );
      }
      const mapped = mapRpcError(result.error);
      return apiFail(c, mapped.status, mapped.code, mapped.message);
    }
    return c.json({ data: result.data });
  });
}

// POST /api/workspaces/:id/leave — non-owner active member leaves workspace
workspaces.post('/:id/leave', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const id = uuidParam.safeParse(c.req.param('id'));
  if (!id.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const result = await auth.client.rpc('leave_workspace', {
    p_workspace_id: id.data,
  });
  if (result.error) {
    const mapped = mapRpcError(result.error);
    return apiFail(c, mapped.status, mapped.code, mapped.message);
  }
  return c.json({ data: { left: true } });
});

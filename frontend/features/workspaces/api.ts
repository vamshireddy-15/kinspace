import { z } from 'zod';
import {
  createdInvitationSchema,
  joinResultSchema,
  workspaceInvitationSchema,
  workspaceMemberSchema,
  workspaceSummarySchema,
  type CreatedInvitation,
  type JoinResult,
  type WorkspaceInvitation,
  type WorkspaceMember,
  type WorkspaceSummary,
  type WorkspaceType,
} from '../../../others/shared/schemas/workspaces';

export class WorkspaceApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

async function apiRequest<T>(
  token: string,
  path: string,
  init?: RequestInit,
  schema?: z.ZodType<T>,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: 'no-store',
    signal: init?.signal ?? AbortSignal.timeout(12000),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsedErr = errorEnvelopeSchema.safeParse(payload);
    throw new WorkspaceApiError(
      response.status,
      parsedErr.success ? parsedErr.data.error.code : 'REQUEST_FAILED',
      parsedErr.success ? parsedErr.data.error.message : 'Something went wrong. Please try again.',
    );
  }
  if (!schema) return payload as T;
  return schema.parse(payload);
}

const listWorkspacesEnvelope = z.object({ data: z.array(workspaceSummarySchema) });
const workspaceSummaryEnvelope = z.object({ data: workspaceSummarySchema });
const workspaceDetailEnvelope = z.object({
  data: z.object({
    workspace: workspaceSummarySchema,
    caller_member_id: z.uuid(),
    members: z.array(workspaceMemberSchema),
  }),
});
const invitationsEnvelope = z.object({ data: z.array(workspaceInvitationSchema) });
const createdInvitationEnvelope = z.object({ data: createdInvitationSchema });
const joinEnvelope = z.object({ data: joinResultSchema });

export type WorkspaceDetail = {
  workspace: WorkspaceSummary;
  caller_member_id: string;
  members: WorkspaceMember[];
};

export async function listWorkspaces(token: string): Promise<WorkspaceSummary[]> {
  return (await apiRequest(token, '/api/workspaces', undefined, listWorkspacesEnvelope)).data;
}

export async function createWorkspace(
  token: string,
  input: { name: string; type: WorkspaceType; description?: string | null; timezone: string },
): Promise<WorkspaceSummary> {
  return (
    await apiRequest(
      token,
      '/api/workspaces',
      { method: 'POST', body: JSON.stringify(input) },
      workspaceSummaryEnvelope,
    )
  ).data;
}

export async function getWorkspaceDetail(token: string, id: string): Promise<WorkspaceDetail> {
  return (await apiRequest(token, `/api/workspaces/${id}`, undefined, workspaceDetailEnvelope))
    .data;
}

export async function updateWorkspace(
  token: string,
  id: string,
  input: { name: string; description: string | null; timezone: string },
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function setWorkspaceArchived(
  token: string,
  id: string,
  archived: boolean,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${id}/${archived ? 'archive' : 'restore'}`, {
    method: 'POST',
  });
}

export async function listInvitations(token: string, id: string): Promise<WorkspaceInvitation[]> {
  return (
    await apiRequest(token, `/api/workspaces/${id}/invitations`, undefined, invitationsEnvelope)
  ).data;
}

export async function createInvitation(
  token: string,
  id: string,
  input: { label?: string | null; expires_in_hours: number; max_uses: number },
): Promise<CreatedInvitation> {
  return (
    await apiRequest(
      token,
      `/api/workspaces/${id}/invitations`,
      { method: 'POST', body: JSON.stringify(input) },
      createdInvitationEnvelope,
    )
  ).data;
}

export async function revokeInvitation(
  token: string,
  workspaceId: string,
  inviteId: string,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/invitations/${inviteId}`, {
    method: 'DELETE',
  });
}

export async function joinWorkspace(
  token: string,
  input: { token: string } | { code: string },
): Promise<JoinResult> {
  return (
    await apiRequest(
      token,
      '/api/workspaces/join',
      { method: 'POST', body: JSON.stringify(input) },
      joinEnvelope,
    )
  ).data;
}

export async function updateMemberRole(
  token: string,
  workspaceId: string,
  memberId: string,
  role: 'admin' | 'member',
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/members/${memberId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function transferOwnership(
  token: string,
  workspaceId: string,
  newOwnerMemberId: string,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/transfer-ownership`, {
    method: 'POST',
    body: JSON.stringify({ new_owner_member_id: newOwnerMemberId }),
  });
}

export async function removeMember(
  token: string,
  workspaceId: string,
  memberId: string,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/members/${memberId}`, {
    method: 'DELETE',
  });
}

export async function leaveWorkspace(token: string, workspaceId: string): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/leave`, {
    method: 'POST',
  });
}

export async function addGuest(
  token: string,
  workspaceId: string,
  displayName: string,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/guests`, {
    method: 'POST',
    body: JSON.stringify({ display_name: displayName }),
  });
}

export async function renameGuest(
  token: string,
  workspaceId: string,
  guestId: string,
  displayName: string,
): Promise<void> {
  await apiRequest(token, `/api/workspaces/${workspaceId}/guests/${guestId}`, {
    method: 'PATCH',
    body: JSON.stringify({ display_name: displayName }),
  });
}

export async function setGuestArchived(
  token: string,
  workspaceId: string,
  guestId: string,
  archived: boolean,
): Promise<void> {
  await apiRequest(
    token,
    `/api/workspaces/${workspaceId}/guests/${guestId}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST' },
  );
}

/** Accept either a raw 8-char code or a full/relative /join/:token invite link. */
export function parseJoinInput(raw: string): { token: string } | { code: string } {
  const trimmed = raw.trim();
  const pathMatch = /(?:^|\/)join\/([A-Za-z0-9_-]{32,128})(?:[?#].*)?$/.exec(trimmed);
  if (pathMatch?.[1]) return { token: pathMatch[1] };
  return { code: trimmed };
}

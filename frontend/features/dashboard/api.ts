import { z } from 'zod';
import {
  dashboardSnapshotSchema,
  guestClaimPreviewSchema,
  type DashboardSnapshot,
  type GuestClaimPreview,
} from '../../../others/shared/schemas/dashboard';
import { WorkspaceApiError } from '../workspaces/api';

const errSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

async function req<T>(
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
    const parsed = errSchema.safeParse(payload);
    throw new WorkspaceApiError(
      response.status,
      parsed.success ? parsed.data.error.code : 'REQUEST_FAILED',
      parsed.success ? parsed.data.error.message : 'Something went wrong. Please try again.',
    );
  }
  return schema ? schema.parse(payload) : (payload as T);
}

const dashEnv = z.object({ data: dashboardSnapshotSchema });
const claimPreviewEnv = z.object({ data: guestClaimPreviewSchema });
const createClaimEnv = z.object({
  data: z.object({
    claim_id: z.uuid(),
    expires_at: z.string(),
    claim_path: z.string(),
  }),
});
const acceptClaimEnv = z.object({
  data: z.object({
    workspace_id: z.uuid(),
    workspace_name: z.string(),
    member_id: z.uuid(),
  }),
});

export async function getDashboard(token: string): Promise<DashboardSnapshot> {
  return (await req(token, '/api/dashboard', undefined, dashEnv)).data;
}

export async function createGuestClaimLink(
  token: string,
  workspaceId: string,
  guestId: string,
  expiresHours = 72,
): Promise<{ claim_id: string; expires_at: string; claim_path: string }> {
  return (
    await req(
      token,
      `/api/workspaces/${workspaceId}/guests/${guestId}/claim-link`,
      { method: 'POST', body: JSON.stringify({ expires_hours: expiresHours }) },
      createClaimEnv,
    )
  ).data;
}

export async function previewGuestClaim(
  token: string,
  claimToken: string,
): Promise<GuestClaimPreview> {
  return (
    await req(
      token,
      '/api/workspaces/claim-guest/preview',
      { method: 'POST', body: JSON.stringify({ token: claimToken }) },
      claimPreviewEnv,
    )
  ).data;
}

export async function acceptGuestClaim(
  token: string,
  claimToken: string,
): Promise<{ workspace_id: string; workspace_name: string; member_id: string }> {
  return (
    await req(
      token,
      '/api/workspaces/claim-guest/accept',
      { method: 'POST', body: JSON.stringify({ token: claimToken }) },
      acceptClaimEnv,
    )
  ).data;
}

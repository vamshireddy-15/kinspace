import { z } from 'zod';
import {
  chatMessageSchema,
  communicationSnapshotSchema,
  type ChatMessage,
  type CommunicationSnapshot,
} from '../../../others/shared/schemas/communication';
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

const snapEnv = z.object({ data: communicationSnapshotSchema });
const msgEnv = z.object({ data: chatMessageSchema });

export async function getCommunicationSnapshot(
  token: string,
  wsId: string,
  before?: string | null,
): Promise<CommunicationSnapshot> {
  const q = before ? `?before=${encodeURIComponent(before)}` : '';
  return (await req(token, `/api/workspaces/${wsId}/chat${q}`, undefined, snapEnv)).data;
}

export async function sendMessage(
  token: string,
  wsId: string,
  input: { body: string; client_nonce: string; reply_to_id?: string | null },
): Promise<ChatMessage> {
  return (
    await req(
      token,
      `/api/workspaces/${wsId}/chat/messages`,
      { method: 'POST', body: JSON.stringify(input) },
      msgEnv,
    )
  ).data;
}

export async function markChatRead(token: string, wsId: string): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/chat/read`, { method: 'POST' });
}

export async function postAnnouncement(
  token: string,
  wsId: string,
  input: { title: string; body: string; pinned: boolean },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/announcements`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteAnnouncement(
  token: string,
  wsId: string,
  annId: string,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/announcements/${annId}`, { method: 'DELETE' });
}

export async function createPoll(
  token: string,
  wsId: string,
  input: { question: string; options: string[] },
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/polls`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function votePoll(
  token: string,
  wsId: string,
  pollId: string,
  optionId: string,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/polls/${pollId}/vote`, {
    method: 'POST',
    body: JSON.stringify({ option_id: optionId }),
  });
}

export async function closePoll(
  token: string,
  wsId: string,
  pollId: string,
  decisionNote?: string | null,
): Promise<void> {
  await req(token, `/api/workspaces/${wsId}/polls/${pollId}/close`, {
    method: 'POST',
    body: JSON.stringify({ decision_note: decisionNote ?? null }),
  });
}

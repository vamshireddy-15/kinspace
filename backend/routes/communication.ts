import { Hono } from 'hono';
import { z } from 'zod';
import {
  closePollSchema,
  createPollSchema,
  postAnnouncementSchema,
  sendMessageSchema,
  votePollSchema,
} from '../../others/shared/schemas/communication';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const communication = new Hono<{ Bindings: WorkerBindings }>();

const uuidParam = z.uuid();
const PAGE_SIZE = 40;

async function readJson(req: Request): Promise<unknown> {
  if (!req.headers.get('Content-Type')?.startsWith('application/json')) return undefined;
  return req.json().catch(() => undefined);
}

function mapCommError(error: { code?: string; message?: string }): {
  status: 400 | 403 | 404 | 409 | 429 | 503;
  code: string;
  message: string;
} {
  if (error.message?.includes('RATE_LIMITED')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'You are sending messages too quickly. Pause a few seconds and try again.',
    };
  }
  switch (error.code) {
    case '42501':
      return { status: 403, code: 'FORBIDDEN', message: 'You are not allowed to do that.' };
    case 'P0002':
      return { status: 404, code: 'NOT_FOUND', message: 'Record not found.' };
    case 'P0001':
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'This poll is already closed.',
      };
    case '22023':
      return { status: 400, code: 'INVALID_INPUT', message: 'Check the details and try again.' };
    default:
      return {
        status: 503,
        code: 'COMM_UNAVAILABLE',
        message: 'Communication service is temporarily unavailable.',
      };
  }
}

// GET /api/workspaces/:id/chat?before=<ISO timestamp>
communication.get('/:id/chat', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const before = c.req.query('before');
  let msgQuery = auth.client
    .from('workspace_messages')
    .select('id,workspace_id,sender_id,sender_name_snapshot,reply_to_id,body,created_at')
    .eq('workspace_id', wsId.data)
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE + 1);

  if (before && !Number.isNaN(Date.parse(before))) {
    msgQuery = msgQuery.lt('created_at', before);
  }

  const [wsRes, msgRes, readRes, annRes, pollRes, optRes, voteRes] = await Promise.all([
    auth.client.from('workspaces').select('id,realtime_version').eq('id', wsId.data).maybeSingle(),
    msgQuery,
    auth.client
      .from('workspace_read_state')
      .select('last_read_at')
      .eq('workspace_id', wsId.data)
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    auth.client
      .from('workspace_announcements')
      .select('id,author_id,author_name_snapshot,title,body,pinned,created_at')
      .eq('workspace_id', wsId.data)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(20),
    auth.client
      .from('workspace_polls')
      .select('id,created_by,created_by_name,question,status,decision_note,closed_at,created_at')
      .eq('workspace_id', wsId.data)
      .order('created_at', { ascending: false })
      .limit(25),
    auth.client
      .from('workspace_poll_options')
      .select('id,poll_id,label,position')
      .eq('workspace_id', wsId.data)
      .order('position', { ascending: true }),
    auth.client
      .from('workspace_poll_votes')
      .select('poll_id,option_id,user_id')
      .eq('workspace_id', wsId.data),
  ]);

  if (
    wsRes.error ||
    msgRes.error ||
    annRes.error ||
    pollRes.error ||
    optRes.error ||
    voteRes.error
  ) {
    return apiFail(c, 503, 'COMM_UNAVAILABLE', 'Could not load workspace chat.');
  }
  if (!wsRes.data) {
    return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  }

  const rawMsgs = msgRes.data ?? [];
  const hasMore = rawMsgs.length > PAGE_SIZE;
  const pageDesc = hasMore ? rawMsgs.slice(0, PAGE_SIZE) : rawMsgs;
  const nextCursor = hasMore ? String(pageDesc.at(-1)?.created_at ?? '') || null : null;
  // Return oldest-first for natural reading order inside the chat stream
  const messages = [...pageDesc].reverse();

  const lastReadAt = readRes.data?.last_read_at ? Date.parse(String(readRes.data.last_read_at)) : 0;
  const unreadCount = rawMsgs.filter(
    (m) => m.sender_id !== auth.user.id && Date.parse(String(m.created_at)) > lastReadAt,
  ).length;

  const optsByPoll = new Map<string, { id: string; label: string; position: number }[]>();
  for (const o of optRes.data ?? []) {
    const pid = String(o.poll_id);
    const list = optsByPoll.get(pid) ?? [];
    list.push({ id: String(o.id), label: String(o.label), position: Number(o.position) });
    optsByPoll.set(pid, list);
  }
  const voteCountsByOpt = new Map<string, number>();
  const callerOptByPoll = new Map<string, string>();
  const totalVotesByPoll = new Map<string, number>();
  for (const v of voteRes.data ?? []) {
    const pid = String(v.poll_id);
    const oid = String(v.option_id);
    voteCountsByOpt.set(oid, (voteCountsByOpt.get(oid) ?? 0) + 1);
    totalVotesByPoll.set(pid, (totalVotesByPoll.get(pid) ?? 0) + 1);
    if (v.user_id === auth.user.id) callerOptByPoll.set(pid, oid);
  }

  const polls = (pollRes.data ?? []).map((p) => {
    const pid = String(p.id);
    const opts = (optsByPoll.get(pid) ?? []).map((o) => ({
      ...o,
      vote_count: voteCountsByOpt.get(o.id) ?? 0,
    }));
    return {
      id: pid,
      created_by: String(p.created_by),
      created_by_name: String(p.created_by_name),
      question: String(p.question),
      status: p.status === 'closed' ? 'closed' : 'open',
      decision_note: p.decision_note ? String(p.decision_note) : null,
      closed_at: p.closed_at ? String(p.closed_at) : null,
      created_at: String(p.created_at),
      total_votes: totalVotesByPoll.get(pid) ?? 0,
      caller_option_id: callerOptByPoll.get(pid) ?? null,
      options: opts,
    };
  });

  const rtVer = Number(wsRes.data.realtime_version ?? 1);
  return c.json({
    data: {
      realtime_version: rtVer,
      channel_topic: `workspace:${wsId.data}:v${rtVer}`,
      messages,
      has_more: hasMore,
      next_cursor: nextCursor,
      unread_count: unreadCount,
      announcements: annRes.data ?? [],
      polls,
    },
  });
});

communication.post('/:id/chat/messages', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = sendMessageSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_MESSAGE', 'Enter a message (1–1000 chars).');

  const res = await auth.client.rpc('send_workspace_message', {
    p_workspace_id: wsId.data,
    p_body: input.data.body,
    p_client_nonce: input.data.client_nonce,
    p_reply_to_id: input.data.reply_to_id ?? null,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

communication.post('/:id/chat/read', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');

  const res = await auth.client.rpc('mark_workspace_messages_read', {
    p_workspace_id: wsId.data,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { last_read_at: String(res.data) } });
});

communication.post('/:id/announcements', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = postAnnouncementSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_ANNOUNCEMENT', 'Check title and message.');

  const res = await auth.client.rpc('post_workspace_announcement', {
    p_workspace_id: wsId.data,
    p_title: input.data.title,
    p_body: input.data.body,
    p_pinned: input.data.pinned,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

communication.delete('/:id/announcements/:annId', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const annId = uuidParam.safeParse(c.req.param('annId'));
  if (!wsId.success || !annId.success) return apiFail(c, 404, 'NOT_FOUND', 'Not found.');

  const res = await auth.client.rpc('delete_workspace_announcement', {
    p_workspace_id: wsId.data,
    p_announcement_id: annId.data,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { deleted: true } });
});

communication.post('/:id/polls', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  if (!wsId.success) return apiFail(c, 404, 'NOT_FOUND', 'Workspace not found.');
  const input = createPollSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_POLL', 'Add a question and 2–8 options.');

  const res = await auth.client.rpc('create_workspace_poll', {
    p_workspace_id: wsId.data,
    p_question: input.data.question,
    p_options: input.data.options,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data }, 201);
});

communication.post('/:id/polls/:pollId/vote', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const pollId = uuidParam.safeParse(c.req.param('pollId'));
  if (!wsId.success || !pollId.success) return apiFail(c, 404, 'NOT_FOUND', 'Poll not found.');
  const input = votePollSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_VOTE', 'Pick a valid option.');

  const res = await auth.client.rpc('cast_workspace_poll_vote', {
    p_workspace_id: wsId.data,
    p_poll_id: pollId.data,
    p_option_id: input.data.option_id,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: { voted: true } });
});

communication.post('/:id/polls/:pollId/close', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const wsId = uuidParam.safeParse(c.req.param('id'));
  const pollId = uuidParam.safeParse(c.req.param('pollId'));
  if (!wsId.success || !pollId.success) return apiFail(c, 404, 'NOT_FOUND', 'Poll not found.');
  const input = closePollSchema.safeParse(await readJson(c.req.raw));
  if (!input.success) return apiFail(c, 400, 'INVALID_INPUT', 'Check decision note.');

  const res = await auth.client.rpc('close_workspace_poll', {
    p_workspace_id: wsId.data,
    p_poll_id: pollId.data,
    p_decision_note: input.data.decision_note ?? null,
  });
  if (res.error) {
    const m = mapCommError(res.error);
    return apiFail(c, m.status, m.code, m.message);
  }
  return c.json({ data: res.data });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../../backend/index';

const env = {
  APP_ENV: 'test',
  SUPABASE_URL: 'https://synthetic.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};
const headers = { Authorization: 'Bearer synthetic.jwt.test', 'Content-Type': 'application/json' };
const userId = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const wsId = '20000000-0000-4000-8000-000000000050';
const msgId = '30000000-0000-4000-8000-000000000001';
const pollId = '40000000-0000-4000-8000-000000000001';
const opt1 = '50000000-0000-4000-8000-000000000001';

afterEach(() => vi.restoreAllMocks());

function mockAuth(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (url.pathname === '/auth/v1/user') {
      return Response.json({
        id: userId,
        app_metadata: { provider: 'google' },
        user_metadata: {},
        aud: 'authenticated',
        created_at: '2026-12-27T00:00:00Z',
        is_anonymous: false,
      });
    }
    return handler(url, init);
  });
}

describe('Workspace Communication API (synthetic upstream)', () => {
  it('blocks unauthenticated access to workspace chat', async () => {
    const r = await app.request(`/api/workspaces/${wsId}/chat`, undefined, env);
    expect(r.status).toBe(401);
  });

  it('returns private versioned channel topic, unread count, and poll tallies', async () => {
    mockAuth((url) => {
      switch (url.pathname) {
        case '/rest/v1/workspaces':
          return Response.json({ id: wsId, realtime_version: 3 });
        case '/rest/v1/workspace_messages':
          return Response.json([
            {
              id: msgId,
              workspace_id: wsId,
              sender_id: otherId,
              sender_name_snapshot: 'Aditi',
              reply_to_id: null,
              body: 'Groceries arriving at 6pm!',
              created_at: '2026-12-27T10:00:00Z',
            },
          ]);
        case '/rest/v1/workspace_read_state':
          return Response.json({ last_read_at: '2026-12-27T09:00:00Z' });
        case '/rest/v1/workspace_announcements':
          return Response.json([]);
        case '/rest/v1/workspace_polls':
          return Response.json([
            {
              id: pollId,
              created_by: userId,
              created_by_name: 'Vamshi',
              question: 'Dinner?',
              status: 'open',
              decision_note: null,
              closed_at: null,
              created_at: '2026-12-27T09:30:00Z',
            },
          ]);
        case '/rest/v1/workspace_poll_options':
          return Response.json([{ id: opt1, poll_id: pollId, label: 'Dosa', position: 0 }]);
        case '/rest/v1/workspace_poll_votes':
          return Response.json([{ poll_id: pollId, option_id: opt1, user_id: userId }]);
        default:
          return Response.json([]);
      }
    });

    const r = await app.request(`/api/workspaces/${wsId}/chat`, { headers }, env);
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      data: {
        channel_topic: string;
        unread_count: number;
        polls: { total_votes: number; caller_option_id: string | null }[];
      };
    };
    expect(body.data.channel_topic).toBe(`workspace:${wsId}:v3`);
    expect(body.data.unread_count).toBe(1);
    expect(body.data.polls[0]?.total_votes).toBe(1);
    expect(body.data.polls[0]?.caller_option_id).toBe(opt1);
  });

  it('maps DB rate limit to 429 and member announcement denial to 403', async () => {
    mockAuth((url) => {
      if (url.pathname === '/rest/v1/rpc/send_workspace_message') {
        return Response.json({ code: 'P0001', message: 'RATE_LIMITED' }, { status: 400 });
      }
      if (url.pathname === '/rest/v1/rpc/post_workspace_announcement') {
        return Response.json({ code: '42501', message: 'FORBIDDEN' }, { status: 403 });
      }
      return Response.json({}, { status: 404 });
    });

    const rl = await app.request(
      `/api/workspaces/${wsId}/chat/messages`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: 'Spam check', client_nonce: 'nonce-rl-0001' }),
      },
      env,
    );
    expect(rl.status).toBe(429);

    const ann = await app.request(
      `/api/workspaces/${wsId}/announcements`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Rule', body: 'Member post attempt' }),
      },
      env,
    );
    expect(ann.status).toBe(403);
  });
});

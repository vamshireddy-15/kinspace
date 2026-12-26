import { createClient } from '@supabase/supabase-js';
import { Hono } from 'hono';
import { authConfigSchema, displayNameSchema, profileSchema } from '../../shared/schemas/identity';
import type { WorkerBindings } from '../utils/env';

export const identity = new Hono<{ Bindings: WorkerBindings }>();

identity.on(['GET', 'POST', 'PATCH'], '/', async (c) => {
  const fail = (status: 400 | 401 | 403 | 404 | 503, code: string, message: string) =>
    c.json({ error: { code, message } }, status);

  const token = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
  if (!token || token.length > 8192) return fail(401, 'UNAUTHORIZED', 'Sign in to continue.');

  const config = authConfigSchema.safeParse({
    url: c.env.SUPABASE_URL,
    key: c.env.SUPABASE_PUBLISHABLE_KEY,
  });
  if (!config.success) return fail(503, 'AUTH_UNAVAILABLE', 'Sign-in is unavailable.');
  const client = createClient(config.data.url, config.data.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: 'Bearer ' + token } },
  });
  const {
    data: { user },
    error,
  } = await client.auth.getUser(token);
  if (error) {
    return error.status === 401 || error.status === 403 || error.status === 400
      ? fail(401, 'UNAUTHORIZED', 'Sign in again to continue.')
      : fail(503, 'AUTH_UNAVAILABLE', 'Could not verify your session.');
  }
  if (!user || user.is_anonymous || user.app_metadata.provider !== 'google') {
    return fail(403, 'FORBIDDEN', 'Google sign-in is required.');
  }

  const columns = 'id,display_name,created_at';
  let created = false;
  if (c.req.method === 'POST') {
    const result = await client
      .from('profiles')
      .upsert(
        { id: user.id },
        {
          onConflict: 'id',
          ignoreDuplicates: true,
        },
      )
      .select(columns)
      .maybeSingle();
    if (result.error) return fail(503, 'PROFILE_UNAVAILABLE', 'Could not prepare your profile.');
    created = result.data !== null;
  } else if (c.req.method === 'PATCH') {
    if (!c.req.header('Content-Type')?.startsWith('application/json'))
      return fail(400, 'INVALID_PROFILE', 'Use a valid display name.');
    const body: unknown = await c.req.json().catch(() => null);
    const input = displayNameSchema.safeParse(body);
    if (!input.success)
      return fail(400, 'INVALID_PROFILE', 'Use a display name of 1–60 characters.');
    const result = await client
      .from('profiles')
      .update(input.data)
      .eq('id', user.id)
      .select(columns)
      .maybeSingle();
    if (result.error) return fail(503, 'PROFILE_UNAVAILABLE', 'Could not save your profile.');
    if (!result.data) return fail(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  }

  const result = await client.from('profiles').select(columns).eq('id', user.id).maybeSingle();
  if (result.error) return fail(503, 'PROFILE_UNAVAILABLE', 'Could not load your profile.');
  if (!result.data) return fail(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  const profile = profileSchema.safeParse(result.data);
  if (!profile.success) return fail(503, 'PROFILE_UNAVAILABLE', 'Could not load your profile.');
  return c.json({ data: profile.data, created });
});

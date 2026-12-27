import { Hono } from 'hono';
import { displayNameSchema, profileSchema } from '../../shared/schemas/identity';
import { apiFail, requireGoogleUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const identity = new Hono<{ Bindings: WorkerBindings }>();

identity.on(['GET', 'POST', 'PATCH'], '/', async (c) => {
  const auth = await requireGoogleUser(c);
  if (auth instanceof Response) return auth;
  const { client, user } = auth;

  const columns = 'id,display_name,created_at';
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
      return apiFail(c, 400, 'INVALID_PROFILE', 'Use a valid display name.');
    }
    const body: unknown = await c.req.json().catch(() => null);
    const input = displayNameSchema.safeParse(body);
    if (!input.success) {
      return apiFail(c, 400, 'INVALID_PROFILE', 'Use a display name of 1–60 characters.');
    }
    const result = await client
      .from('profiles')
      .update(input.data)
      .eq('id', user.id)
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

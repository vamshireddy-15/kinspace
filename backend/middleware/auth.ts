import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Context } from 'hono';
import { authConfigSchema } from '../../others/shared/schemas/identity';
import type { WorkerBindings } from '../utils/env';

export type VerifiedAuth = {
  client: SupabaseClient;
  user: User;
  token: string;
};

export type ApiFailStatus = 400 | 401 | 403 | 404 | 409 | 429 | 503;

export function apiFail(
  c: Context<{ Bindings: WorkerBindings }>,
  status: ApiFailStatus,
  code: string,
  message: string,
) {
  return c.json({ error: { code, message } }, status);
}

export async function requireVerifiedUser(
  c: Context<{ Bindings: WorkerBindings }>,
): Promise<VerifiedAuth | Response> {
  const token = /^Bearer ([A-Za-z0-9._-]+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
  if (!token || token.length > 8192) {
    return apiFail(c, 401, 'UNAUTHORIZED', 'Sign in to continue.');
  }

  const config = authConfigSchema.safeParse({
    url: c.env.SUPABASE_URL,
    key: c.env.SUPABASE_PUBLISHABLE_KEY,
  });
  if (!config.success) {
    return apiFail(c, 503, 'AUTH_UNAVAILABLE', 'Sign-in is unavailable.');
  }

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
      ? apiFail(c, 401, 'UNAUTHORIZED', 'Sign in again to continue.')
      : apiFail(c, 503, 'AUTH_UNAVAILABLE', 'Could not verify your session.');
  }
  const provider = user?.app_metadata.provider;
  if (
    !user ||
    user.is_anonymous ||
    (provider !== 'google' && provider !== 'email') ||
    (provider === 'email' && !user.email_confirmed_at)
  ) {
    return apiFail(c, 403, 'FORBIDDEN', 'A verified Google or email account is required.');
  }

  return { client, user, token };
}

import { createClient } from '@supabase/supabase-js';
import {
  authConfigSchema,
  availableAuthMethods,
  unavailableAuthMethods,
  profileResponseSchema,
  resolveAuthCallback,
} from '../../../others/shared/schemas/identity';

const parsed = authConfigSchema.safeParse({
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});
export const authConfig = parsed.success ? parsed.data : null;
export const authCallbackUrl = resolveAuthCallback(
  typeof import.meta.env.VITE_APP_ORIGIN === 'string' ? import.meta.env.VITE_APP_ORIGIN : undefined,
);

// Supabase owns the PKCE verifier, access and refresh tokens. Strip Google provider tokens
// from persisted session data; Kinspace never calls Google APIs.
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  removeItem: (key: string) => localStorage.removeItem(key),
  setItem: (key: string, value: string) => {
    let item: unknown;
    try {
      item = JSON.parse(value);
    } catch {
      item = null;
    }
    if (item && typeof item === 'object' && 'access_token' in item) {
      Reflect.deleteProperty(item, 'provider_token');
      Reflect.deleteProperty(item, 'provider_refresh_token');
      localStorage.setItem(key, JSON.stringify(item));
    } else {
      // The PKCE verifier is not necessarily JSON.
      localStorage.setItem(key, value);
    }
  },
};

export const supabase = authConfig
  ? createClient(authConfig.url, authConfig.key, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
        storage,
      },
    })
  : null;

export async function fetchAuthMethods(signal: AbortSignal) {
  if (!authConfig || !authCallbackUrl || location.origin !== new URL(authCallbackUrl).origin)
    return unavailableAuthMethods;
  const r = await fetch(authConfig.url + '/auth/v1/settings', {
    headers: { apikey: authConfig.key },
    signal,
    cache: 'no-store',
  });
  if (!r.ok) return unavailableAuthMethods;
  return availableAuthMethods(await r.json());
}

export async function profileRequest(
  token: string,
  method: 'POST' | 'PATCH',
  patch?: string | { display_name?: string; preferred_timezone?: string },
) {
  const payload = typeof patch === 'string' ? { display_name: patch } : patch;
  const response = await fetch('/api/me', {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(method === 'PATCH' ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(method === 'PATCH' ? { body: JSON.stringify(payload) } : {}),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw new Error(response.status === 401 || response.status === 403 ? 'session' : 'profile');
  return profileResponseSchema.parse(await response.json());
}

// Share only an in-flight bootstrap for the same token (StrictMode / route remount).
let bootstrap: { token: string; promise: ReturnType<typeof profileRequest> } | null = null;
export function bootstrapProfile(token: string) {
  if (bootstrap?.token === token) return bootstrap.promise;
  const promise = profileRequest(token, 'POST');
  bootstrap = { token, promise };
  void promise
    .finally(() => {
      if (bootstrap?.promise === promise) bootstrap = null;
    })
    .catch(() => {});
  return promise;
}

type ExchangeResult = { userId: string; recovery: boolean } | null;
let exchange: { code: string; promise: Promise<ExchangeResult> } | null = null;
export function exchangeOnce(code: string): Promise<ExchangeResult> {
  if (!supabase) return Promise.resolve(null);
  if (exchange?.code === code) return exchange.promise;
  let recoveryUserId: string | undefined;
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recoveryUserId = session?.user.id;
  });
  const promise = supabase.auth
    .exchangeCodeForSession(code)
    .then(
      ({ data, error }) =>
        !error && data.session
          ? { userId: data.session.user.id, recovery: recoveryUserId === data.session.user.id }
          : null,
      () => null,
    )
    .finally(() => subscription.unsubscribe());
  exchange = { code, promise };
  return promise;
}

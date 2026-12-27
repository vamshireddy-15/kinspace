import { describe, expect, it } from 'vitest';
import {
  authConfigSchema,
  googleOnly,
  developmentCallback,
  resolveAuthCallback,
} from '../../shared/schemas/identity';

describe('Auth configuration', () => {
  it('accepts only HTTPS Supabase URL and publishable key', () => {
    const config = { url: 'https://synthetic.supabase.co', key: 'sb_publishable_test' };
    expect(authConfigSchema.safeParse(config).success).toBe(true);
    expect(authConfigSchema.safeParse({ ...config, key: 'sb_secret_test' }).success).toBe(false);
    expect(
      authConfigSchema.safeParse({ ...config, url: 'https://synthetic.supabase.co.example.com' })
        .success,
    ).toBe(false);
    expect(
      authConfigSchema.safeParse({ ...config, url: 'http://synthetic.supabase.co' }).success,
    ).toBe(false);
  });
  it('requires Google exclusively and signup enabled', () => {
    const settings = {
      external: { google: true, email: false, phone: false, anonymous: false },
      disable_signup: false,
    };
    expect(googleOnly(settings)).toBe(true);
    expect(googleOnly({ ...settings, external: { ...settings.external, github: true } })).toBe(
      false,
    );
    expect(googleOnly({ ...settings, external: { ...settings.external, email: true } })).toBe(
      false,
    );
    expect(googleOnly({ ...settings, passkeys_enabled: true })).toBe(false);
    expect(googleOnly({ ...settings, disable_signup: true })).toBe(false);
    expect(googleOnly({})).toBe(false);
  });
  it('resolves strict development and HTTPS preview callbacks', () => {
    expect(developmentCallback).toBe('http://127.0.0.1:5173/auth/callback');
    expect(resolveAuthCallback()).toBe('http://127.0.0.1:5173/auth/callback');
    expect(resolveAuthCallback('http://127.0.0.1:5173')).toBe(
      'http://127.0.0.1:5173/auth/callback',
    );
    expect(resolveAuthCallback('https://kinspace-preview.example.workers.dev')).toBe(
      'https://kinspace-preview.example.workers.dev/auth/callback',
    );
    expect(resolveAuthCallback('http://kinspace-preview.example.workers.dev')).toBeNull();
    expect(resolveAuthCallback('https://kinspace-preview.example.workers.dev/extra')).toBeNull();
    expect(resolveAuthCallback('https://kinspace-preview.example.workers.dev/')).toBeNull();
    expect(resolveAuthCallback('https://*.workers.dev')).toBeNull();
  });
});

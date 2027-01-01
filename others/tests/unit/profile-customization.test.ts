import { describe, expect, it } from 'vitest';
import { avatarMaxBytes, isWebp } from '../../shared/schemas/avatar';
import { displayNameSchema } from '../../shared/schemas/identity';
import app from '../../../backend/index';

describe('Profile customization input', () => {
  it('allows a short bio and known avatar color, including clearing the bio', () => {
    expect(displayNameSchema.parse({ bio: ' Hi ', avatar_color: 'clay' })).toEqual({
      bio: 'Hi',
      avatar_color: 'clay',
    });
    expect(displayNameSchema.safeParse({ bio: '' }).success).toBe(true);
    expect(displayNameSchema.safeParse({ bio: 'x'.repeat(161) }).success).toBe(false);
    expect(displayNameSchema.safeParse({ avatar_color: 'unknown' }).success).toBe(false);
    expect(displayNameSchema.safeParse({ avatar_url: 'https://example.com' }).success).toBe(false);
  });

  it('rejects non-WebP, truncated or oversized containers', () => {
    const data = new Uint8Array(24);
    data.set(new TextEncoder().encode('RIFF'), 0);
    new DataView(data.buffer).setUint32(4, 16, true);
    data.set(new TextEncoder().encode('WEBPVP8 '), 8);
    expect(isWebp(data.buffer)).toBe(true);
    expect(isWebp(new ArrayBuffer(avatarMaxBytes + 1))).toBe(false);
    expect(isWebp(data.buffer.slice(0, 20))).toBe(false);
    data[8] = 0;
    expect(isWebp(data.buffer)).toBe(false);
  });

  it.each(['GET', 'PUT', 'DELETE'])('requires auth on %s avatar', async (method) => {
    const response = await app.request('/api/me/avatar', { method }, { APP_ENV: 'test' });
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

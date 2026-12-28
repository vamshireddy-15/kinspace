import { describe, expect, it } from 'vitest';
import app from '../../../backend/index';

const env = { APP_ENV: 'test' };

describe('Worker API', () => {
  it('reports only API availability', async () => {
    const response = await app.request('/api/health', undefined, env);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: 'ok', service: 'kinspace-api' });
  });
  it('returns safe JSON for invalid configuration', async () => {
    const response = await app.request('/api/health', undefined, {
      APP_ENV: 'secret-invalid-value',
    });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secret-invalid-value');
  });
  it.each(['/api', '/api/unknown', '/api/unknown/nested'])(
    'returns JSON 404 for %s',
    async (path) => {
      const response = await app.request(path, undefined, env);
      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
    },
  );
});

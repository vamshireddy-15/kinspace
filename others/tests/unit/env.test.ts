import { describe, expect, it } from 'vitest';
import { workerEnvSchema } from '../../../backend/utils/env';

describe('Worker environment', () => {
  it('accepts configured environments', () => {
    expect(workerEnvSchema.safeParse({ APP_ENV: 'test' }).success).toBe(true);
  });
  it('rejects missing or invalid environments', () => {
    expect(workerEnvSchema.safeParse({}).success).toBe(false);
    expect(workerEnvSchema.safeParse({ APP_ENV: 'other' }).success).toBe(false);
  });
});

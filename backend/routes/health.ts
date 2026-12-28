import { Hono } from 'hono';
import { healthSchema } from '../../others/shared/schemas/health';
import { workerEnvSchema, type WorkerBindings } from '../utils/env';

export const health = new Hono<{ Bindings: WorkerBindings }>();

health.get('/', (c) => {
  if (!workerEnvSchema.safeParse(c.env).success) {
    return c.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'Service configuration is unavailable.' } },
      503,
    );
  }
  return c.json(healthSchema.parse({ status: 'ok', service: 'kinspace-api' }));
});

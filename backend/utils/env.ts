import { z } from 'zod';

export const workerEnvSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'production']),
});

export type WorkerBindings = {
  APP_ENV: string;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
};

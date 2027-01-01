import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: {
        configPath: fileURLToPath(new URL('../../backend/wrangler.jsonc', import.meta.url)),
      },
    }),
  ],
  test: { include: ['others/tests/unit/**/*.test.ts', 'others/tests/integration/**/*.test.ts'] },
});

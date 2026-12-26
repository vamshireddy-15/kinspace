import { defineConfig } from '@playwright/test';
import config from './playwright.config';

// Windows fallback: the developer owns the dev-server lifecycle in a separate terminal.
// Exactly the same test cases, browser projects and real Worker URL as CI.
export default defineConfig({ ...config, webServer: [], workers: 2 });

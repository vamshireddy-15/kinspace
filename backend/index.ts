import { Hono } from 'hono';
import { avatar } from './routes/avatar';
import { communication } from './routes/communication';
import { dashboard } from './routes/dashboard';
import { guestClaims } from './routes/guest-claims';
import { health } from './routes/health';
import { identity } from './routes/identity';
import { ious } from './routes/ious';
import { living } from './routes/living';
import { money } from './routes/money';
import { travel } from './routes/travel';
import { tripPhotos } from './routes/trip-photos';
import { workspaces } from './routes/workspaces';
import { workspaceAppearance } from './routes/workspace-appearance';
import type { WorkerBindings } from './utils/env';

const app = new Hono<{ Bindings: WorkerBindings }>();

app.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
});
app.route('/api/health', health);
app.route('/api/me/avatar', avatar);
app.route('/api/me', identity);
app.route('/api/dashboard', dashboard);
app.route('/api/workspaces', guestClaims);
app.route('/api/workspaces', communication);
app.route('/api/workspaces', living);
app.route('/api/workspaces', travel);
app.route('/api/workspaces', tripPhotos);
app.route('/api/workspaces', money);
app.route('/api/workspaces', workspaceAppearance);
app.route('/api/workspaces', workspaces);
app.route('/api/ious', ious);
app.notFound((c) => c.json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } }, 404));
app.onError((_error, c) =>
  c.json({ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } }, 500),
);

export default app;

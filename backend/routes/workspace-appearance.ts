import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  coverMaxBytes,
  isWorkspaceCover,
  workspaceAccentInputSchema,
} from '../../others/shared/schemas/workspace-appearance';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const workspaceAppearance = new Hono<{ Bindings: WorkerBindings }>();
type AppContext = Context<{ Bindings: WorkerBindings }>;

async function access(c: AppContext, write: boolean) {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;
  const parsed = z.uuid().safeParse(c.req.param('id'));
  if (!parsed.success) return apiFail(c, 400, 'INVALID_WORKSPACE', 'Invalid workspace.');
  const id = parsed.data.toLowerCase();
  const [member, workspace, profile] = await Promise.all([
    auth.client
      .from('workspace_members')
      .select('role,status,participant_kind')
      .eq('workspace_id', id)
      .eq('user_id', auth.user.id)
      .eq('status', 'active')
      .maybeSingle(),
    auth.client.from('workspaces').select('status').eq('id', id).maybeSingle(),
    auth.client.from('profiles').select('deleted_at').eq('id', auth.user.id).maybeSingle(),
  ]);
  if (member.error || workspace.error || profile.error)
    return apiFail(c, 503, 'APPEARANCE_UNAVAILABLE', 'Could not check workspace access.');
  if (
    !member.data ||
    member.data.status !== 'active' ||
    member.data.participant_kind !== 'member' ||
    !workspace.data ||
    !profile.data ||
    profile.data.deleted_at
  )
    return apiFail(c, 403, 'FORBIDDEN', 'Workspace membership required.');
  if (write && !['owner', 'admin'].includes(member.data.role))
    return apiFail(c, 403, 'FORBIDDEN', 'Only workspace owners and admins can change appearance.');
  if (write && workspace.data.status !== 'active')
    return apiFail(
      c,
      409,
      'WORKSPACE_ARCHIVED',
      'Restore the workspace before editing its appearance.',
    );
  return { ...auth, id };
}

workspaceAppearance.on(
  ['GET', 'PUT', 'DELETE'],
  '/:id/cover',
  bodyLimit({
    maxSize: coverMaxBytes,
    onError: (c) =>
      c.json(
        { error: { code: 'COVER_TOO_LARGE', message: 'Cover exceeds the upload limit.' } },
        413,
      ),
  }),
  async (c) => {
    const auth = await access(c, c.req.method !== 'GET');
    if (auth instanceof Response) return auth;
    const bucket = auth.client.storage.from('workspace-covers');
    const path = auth.id + '/cover.webp';
    if (c.req.method === 'PUT') {
      const data =
        c.req.header('Content-Type') === 'image/webp'
          ? await c.req.arrayBuffer().catch(() => null)
          : null;
      if (!data || !isWorkspaceCover(data))
        return apiFail(c, 400, 'INVALID_COVER', 'Choose a valid WebP image.');
      const result = await bucket.upload(path, data, {
        upsert: true,
        contentType: 'image/webp',
        cacheControl: '0',
      });
      if (result.error) return apiFail(c, 503, 'COVER_UNAVAILABLE', 'Could not save the cover.');
      return c.body(null, 204);
    }
    if (c.req.method === 'DELETE') {
      const result = await bucket.remove([path]);
      if (result.error) return apiFail(c, 503, 'COVER_UNAVAILABLE', 'Could not remove the cover.');
      return c.body(null, 204);
    }
    const list = await bucket.list(auth.id, { search: 'cover.webp', limit: 1 });
    if (list.error) return apiFail(c, 503, 'COVER_UNAVAILABLE', 'Could not load the cover.');
    if (!list.data.some((item) => item.name === 'cover.webp')) return c.body(null, 404);
    const result = await bucket.download(path);
    if (result.error || !result.data || result.data.size > coverMaxBytes)
      return apiFail(c, 503, 'COVER_UNAVAILABLE', 'Could not load the cover.');
    const data = await result.data.arrayBuffer();
    if (!isWorkspaceCover(data))
      return apiFail(c, 503, 'COVER_UNAVAILABLE', 'Could not load the cover.');
    return c.body(data, 200, { 'Content-Type': 'image/webp' });
  },
);

workspaceAppearance.patch('/:id/appearance', bodyLimit({ maxSize: 2048 }), async (c) => {
  const auth = await access(c, true);
  if (auth instanceof Response) return auth;
  const input = workspaceAccentInputSchema.safeParse(
    c.req.header('Content-Type')?.startsWith('application/json')
      ? await c.req.json().catch(() => null)
      : null,
  );
  if (!input.success) return apiFail(c, 400, 'INVALID_ACCENT', 'Choose a supported accent color.');
  const result = await auth.client.rpc('set_workspace_accent', {
    p_workspace_id: auth.id,
    p_accent_color: input.data.accent_color,
  });
  if (result.error)
    return result.error.code === '42501'
      ? apiFail(c, 403, 'FORBIDDEN', 'Workspace editing is no longer permitted.')
      : apiFail(c, 503, 'APPEARANCE_UNAVAILABLE', 'Could not save the accent.');
  return c.json({ data: { accent_color: input.data.accent_color } });
});

import type { WorkspaceType } from '../../others/shared/schemas/workspaces';

/** A neutral, locally hosted cover until a workspace chooses its own photo. */
export function defaultWorkspaceCover(type: WorkspaceType): string {
  return type === 'household' ? '/images/covers/living.webp' : '/images/covers/travel.webp';
}

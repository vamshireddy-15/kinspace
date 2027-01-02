import { useEffect, useState } from 'react';
import type { WorkspaceType } from '../../../others/shared/schemas/workspaces';
import { defaultWorkspaceCover } from '@/lib/workspace-cover';

type CoverState = {
  token: string;
  id: string;
  url: string | null;
  error: boolean;
  revision: number;
};

export function useWorkspaceCover(token: string, id: string, type: WorkspaceType) {
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<CoverState | null>(null);
  useEffect(() => {
    if (!token || !id) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const response = await fetch('/api/workspaces/' + id + '/cover', {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok && response.status !== 404) throw new Error('Cover unavailable');
        const blob = response.ok ? await response.blob() : null;
        if (controller.signal.aborted) return;
        if (blob) {
          const bitmap = await createImageBitmap(blob);
          bitmap.close();
          if (controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
        }
        setLoaded({ token, id, url: objectUrl, error: false, revision });
      } catch {
        if (!controller.signal.aborted) setLoaded({ token, id, url: null, error: true, revision });
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, id, revision]);

  const current =
    loaded?.token === token && loaded.id === id && loaded.revision === revision ? loaded : null;
  return {
    src: current?.url ?? defaultWorkspaceCover(type),
    hasCustom: Boolean(current?.url),
    loading: Boolean(token && id && !current),
    error: Boolean(current?.error),
    refresh: () => setRevision((n) => n + 1),
  };
}

export function WorkspaceCoverImage({
  token,
  id,
  type,
}: {
  token: string;
  id: string;
  type: WorkspaceType;
}) {
  const cover = useWorkspaceCover(token, id, type);
  return (
    <img
      src={cover.src}
      alt=""
      width={1440}
      height={960}
      loading="lazy"
      onError={(e) => {
        if (
          e.currentTarget.src !== new URL(defaultWorkspaceCover(type), window.location.origin).href
        )
          e.currentTarget.src = defaultWorkspaceCover(type);
      }}
    />
  );
}

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { avatarColors } from '../../../others/shared/schemas/avatar';
import {
  coverWidth,
  coverHeight,
  coverMaxBytes,
  type WorkspaceAccent,
} from '../../../others/shared/schemas/workspace-appearance';
import { Button } from '@/components/ui/button';
import { Card, CardHeading } from '@/components/ui/card';
import { prepareWebpPhoto } from '@/lib/prepare-photo';
import type { useWorkspaceCover } from './WorkspaceCover';
import './appearance.css';

export function WorkspaceAppearanceEditor({
  token,
  id,
  accent,
  cover,
  archived,
  onAccentSaved,
}: {
  token: string;
  id: string;
  accent: WorkspaceAccent;
  cover: ReturnType<typeof useWorkspaceCover>;
  archived: boolean;
  onAccentSaved: (color: WorkspaceAccent) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [color, setColor] = useState(accent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const endpoint = '/api/workspaces/' + id;
  const blocked = busy || archived;
  useEffect(() => {
    if (!draft) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(draft);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [draft]);

  async function choose(file: File) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      setDraft(await prepareWebpPhoto(file, coverWidth, coverHeight, coverMaxBytes));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read this image.');
    } finally {
      setBusy(false);
    }
  }

  async function mutate(method: 'PUT' | 'DELETE' | 'PATCH') {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(endpoint + (method === 'PATCH' ? '/appearance' : '/cover'), {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(method === 'PUT'
            ? { 'Content-Type': 'image/webp' }
            : method === 'PATCH'
              ? { 'Content-Type': 'application/json' }
              : {}),
        },
        body:
          method === 'PUT'
            ? draft
            : method === 'PATCH'
              ? JSON.stringify({ accent_color: color })
              : null,
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(payload?.error?.message ?? 'Could not update appearance. Try again.');
      }
      if (method === 'PATCH') {
        onAccentSaved(color);
        setMessage('Accent saved.');
      } else {
        setDraft(null);
        cover.refresh();
        setMessage(method === 'PUT' ? 'Cover saved.' : 'Default cover restored.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update appearance.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeading>Workspace appearance</CardHeading>
      <p className="kit-caption">
        Choose a photo and a color for this space. Only current members can view custom covers.
      </p>
      <div className="ws-appearance-preview" data-accent={color}>
        <img src={preview ?? cover.src} alt="Workspace cover preview" width={1440} height={960} />
      </div>
      <div className="ws-appearance-actions">
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file && !blocked) void choose(file);
          }}
        />
        {draft ? (
          <>
            <Button disabled={blocked} onClick={() => void mutate('PUT')}>
              Save cover
            </Button>
            <Button variant="outline" disabled={blocked} onClick={() => setDraft(null)}>
              Cancel preview
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={blocked || cover.loading}
              onClick={() => input.current?.click()}
            >
              <ImagePlus size={16} /> {cover.hasCustom ? 'Replace cover' : 'Choose cover'}
            </Button>
            {(cover.hasCustom || cover.error) && (
              <Button
                variant="outline"
                disabled={blocked || cover.loading}
                onClick={() => void mutate('DELETE')}
              >
                <Trash2 size={16} /> Restore default
              </Button>
            )}
          </>
        )}
      </div>
      <p className="kit-caption">
        {draft
          ? 'Preview — save to share with members.'
          : 'JPEG, PNG or WebP · Center-cropped to a landscape image.'}
      </p>
      {cover.error && (
        <p className="kit-caption">
          Custom cover unavailable. Showing the default.{' '}
          <button type="button" className="underline" onClick={cover.refresh}>
            Retry
          </button>
        </p>
      )}
      <fieldset className="ws-accent-picker" disabled={blocked}>
        <legend>Workspace accent</legend>
        <div className="ws-accent-options">
          {avatarColors.map((option) => (
            <label key={option} className="ws-accent-option" data-accent={option}>
              <input
                type="radio"
                name="workspace-accent"
                value={option}
                checked={color === option}
                onChange={() => setColor(option)}
              />
              <span className="ws-accent-swatch" aria-hidden="true" />
              <span>{option[0]?.toUpperCase() + option.slice(1)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <Button
          variant="outline"
          disabled={blocked || color === accent}
          onClick={() => void mutate('PATCH')}
        >
          Save accent
        </Button>
      </div>
      {archived && <p className="kit-caption">Restore the workspace to edit its appearance.</p>}
      {busy && (
        <p className="kit-caption" role="status">
          Updating appearance…
        </p>
      )}
      {error && (
        <p className="ws-inline-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="kit-caption" role="status">
          {message}
        </p>
      )}
    </Card>
  );
}

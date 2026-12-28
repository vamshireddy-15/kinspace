import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Layers3 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { healthSchema } from '../../others/shared/schemas/health';
import { Brand } from '@/components/layout/Brand';
import { ThemeControl } from '@/components/layout/ThemeControl';
import { PageEnter } from '@/components/motion/primitives';
import { BrandLoader } from '@/components/ui/brand-loader';

export function FoundationLayout() {
  return (
    <div className="foundation-shell">
      <header className="site-header">
        <div className="layout-container site-header-inner">
          <Brand />
          <div className="site-header-actions">
            <ThemeControl id="foundation-theme-pill" />
          </div>
        </div>
      </header>
      <main className="foundation-main layout-container">
        <PageEnter>
          <Outlet />
        </PageEnter>
      </main>
    </div>
  );
}

export function FoundationHome() {
  return (
    <section className="foundation-panel" aria-labelledby="foundation-heading">
      <p className="foundation-eyebrow">
        <Layers3 size={14} aria-hidden="true" /> Developer diagnostics
      </p>
      <h1 id="foundation-heading">Engineering foundation</h1>
      <p>Kinspace is under development. Workspace features have not been configured.</p>
      <div className="foundation-actions">
        <Link className="primary-link" to="/foundation/status">
          Check API availability <ArrowRight size={17} aria-hidden="true" />
        </Link>
        <Link className="secondary-link" to="/foundation/ui">
          View UI kit
        </Link>
      </div>
    </section>
  );
}

type HealthState = 'checking' | 'available' | 'unavailable';

export function FoundationStatus() {
  const [state, setState] = useState<HealthState>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort('timeout'), 8000);
    void fetch('/api/health', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('API unavailable');
        healthSchema.parse(await response.json());
        if (active && !controller.signal.aborted) setState('available');
      })
      .catch(() => {
        if (active) setState('unavailable');
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  return (
    <section className="foundation-panel" aria-labelledby="status-heading">
      <p className="foundation-eyebrow">Worker health check</p>
      <h1 id="status-heading">API availability</h1>
      <div className={`foundation-status-card is-${state}`}>
        <span className="foundation-status-icon" aria-hidden="true">
          {state === 'checking' ? (
            <BrandLoader variant="compact" />
          ) : state === 'available' ? (
            <CircleCheck size={22} />
          ) : (
            <CircleAlert size={22} />
          )}
        </span>
        <p role="status">
          {state === 'checking'
            ? 'Checking the Worker API…'
            : state === 'available'
              ? 'Worker API responded successfully.'
              : 'The Worker API did not respond successfully.'}
        </p>
      </div>
      <p>This endpoint checks API availability only.</p>
      <div className="foundation-actions">
        <button
          className="primary-link"
          type="button"
          disabled={state === 'checking'}
          onClick={() => {
            setState('checking');
            setAttempt((value) => value + 1);
          }}
        >
          Check again
        </button>
        <Link className="secondary-link" to="/foundation">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to foundation
        </Link>
      </div>
    </section>
  );
}

export function NotFound() {
  return (
    <section className="foundation-panel">
      <p className="foundation-eyebrow">404</p>
      <h1>Page not found</h1>
      <p>That link doesn’t lead anywhere in Kinspace yet. Let’s head back to solid ground.</p>
      <div className="foundation-actions">
        <Link className="primary-link" to="/">
          Back to Kinspace
        </Link>
        <Link className="secondary-link" to="/foundation">
          Back to foundation
        </Link>
      </div>
    </section>
  );
}

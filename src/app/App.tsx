import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { healthSchema } from '../../shared/schemas/health';

export function FoundationLayout() {
  return (
    <div className="foundation-shell">
      <header className="foundation-header">
        <Link to="/" aria-label="Kinspace home">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcSet="/kinspace-logo-dark.svg" />
            <img className="brand-logo" src="/kinspace-logo.svg" alt="Kinspace" />
          </picture>
        </Link>
      </header>
      <main className="foundation-main">
        <Outlet />
      </main>
    </div>
  );
}

export function FoundationHome() {
  return (
    <section className="foundation-card" aria-labelledby="foundation-heading">
      <h1 id="foundation-heading">Engineering foundation</h1>
      <p>
        Kinspace is under development. Product features and external services have not been
        configured.
      </p>
      <Link className="primary-link" to="/foundation/status">
        Check API availability
      </Link>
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
    <section className="foundation-card" aria-labelledby="status-heading">
      <h1 id="status-heading">API availability</h1>
      <p role="status">
        {state === 'checking'
          ? 'Checking the Worker API…'
          : state === 'available'
            ? 'Worker API responded successfully.'
            : 'The Worker API did not respond successfully.'}
      </p>
      <p>Database, Google sign-in and external services are not configured.</p>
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
      <Link className="secondary-link" to="/">
        Back to foundation
      </Link>
    </section>
  );
}

export function NotFound() {
  return (
    <section className="foundation-card">
      <h1>Page not found</h1>
      <Link className="secondary-link" to="/">
        Back to foundation
      </Link>
    </section>
  );
}

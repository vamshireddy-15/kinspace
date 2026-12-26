import type { ComponentType, ReactNode } from 'react';
import { NavLink, Link, Outlet } from 'react-router';
import { Brand } from './Brand';
import { ThemeControl } from './ThemeControl';

export type NavigationItem = {
  to: string;
  label: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  end?: boolean;
};

export function AppShell({
  context,
  items,
  children,
}: {
  context: string;
  items: readonly NavigationItem[];
  children?: ReactNode;
}) {
  function navigation(label: string) {
    return (
      <nav className="app-nav" aria-label={label}>
        {items.map(({ to, label: itemLabel, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end ?? true}
            className={({ isActive }) => (isActive ? 'app-nav-link is-active' : 'app-nav-link')}
          >
            <Icon size={21} aria-hidden={true} />
            <span>{itemLabel}</span>
          </NavLink>
        ))}
      </nav>
    );
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#app-main">
        Skip to content
      </a>
      <aside className="app-sidebar">
        <Brand />
        <p className="app-context">{context}</p>
        {navigation('Sidebar navigation')}
        <Link className="app-return" to="/">
          Back to Kinspace
        </Link>
      </aside>
      <header className="app-topbar">
        <div className="app-mobile-brand">
          <Brand />
        </div>
        <span className="app-topbar-context">{context}</span>
        <ThemeControl />
      </header>
      <main id="app-main" className="app-main" tabIndex={-1}>
        {children ?? <Outlet />}
      </main>
      <div className="app-mobile-nav">{navigation('Bottom navigation')}</div>
    </div>
  );
}

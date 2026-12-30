import { m, useReducedMotion } from 'motion/react';
import type { ComponentType, ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { springSnappy } from '@/lib/motion';
import { Brand } from './Brand';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import { QuickJump } from './QuickJump';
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
  sidebarExtra,
  children,
}: {
  context: string;
  items: readonly NavigationItem[];
  sidebarExtra?: ReactNode | undefined;
  children?: ReactNode;
}) {
  const { pathname } = useLocation();
  const reduced = useReducedMotion();

  function navigation(label: string, layoutPrefix: string) {
    return (
      <nav className="app-nav" aria-label={label}>
        {items.map(({ to, label: itemLabel, icon: Icon, end }) => {
          const active = end === false ? pathname.startsWith(to) : pathname === to;
          return (
            <NavLink
              key={to}
              to={to}
              end={end ?? true}
              className={active ? 'app-nav-link is-active' : 'app-nav-link'}
            >
              {active && (
                <m.span
                  layoutId={`${layoutPrefix}-active`}
                  className="app-nav-indicator"
                  transition={reduced ? { duration: 0 } : springSnappy}
                  aria-hidden="true"
                />
              )}
              <Icon size={20} aria-hidden={true} />
              <span>{itemLabel}</span>
            </NavLink>
          );
        })}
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
        {navigation('Sidebar navigation', 'sidebar')}
        {sidebarExtra}
        <Link className="app-return" to="/">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Kinspace
        </Link>
      </aside>
      <header className="app-topbar">
        <div className="app-mobile-brand">
          <Brand />
        </div>
        <span className="app-topbar-context">{context}</span>
        <div className="app-topbar-actions">
          {items.length > 0 && <QuickJump items={items} />}
          <ThemeControl id="app-theme-pill" />
        </div>
      </header>
      <main id="app-main" className="app-main" tabIndex={-1}>
        <NetworkStatusBanner />
        {children ?? <Outlet />}
      </main>
      <div className="app-mobile-nav">{navigation('Bottom navigation', 'mobile')}</div>
    </div>
  );
}

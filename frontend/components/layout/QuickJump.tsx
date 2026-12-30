import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowUpRight, Check, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import type { NavigationItem } from './AppShell';

/** Only searches the navigation available in this shell, never private records. */
export function QuickJump({ items }: { items: readonly NavigationItem[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const results = items.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setQuery('');
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      if (event.altKey || event.shiftKey || event.repeat || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable="true"]')
      )
        return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={changeOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button
          variant="outline"
          className="quick-jump-trigger"
          aria-label="Quick navigation"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Search size={18} aria-hidden="true" />
          <span className="quick-jump-trigger-label">Jump to</span>
          <kbd className="quick-jump-shortcut" aria-hidden="true">
            Ctrl K
          </kbd>
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ui-dialog-overlay" />
        <DialogPrimitive.Content
          className="ui-dialog-content"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
        >
          <span className="ui-sheet-handle" aria-hidden="true" />
          <div className="ui-dialog-header">
            <div>
              <DialogPrimitive.Title className="ui-card-heading">
                Jump to a page
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="ui-dialog-description">
                Find a page in your current space.
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close quick navigation">
                <X size={20} aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <form
            className="quick-jump-search"
            onSubmit={(event) => {
              event.preventDefault();
              if (results[0]) {
                changeOpen(false);
                void navigate(results[0].to);
              }
            }}
          >
            <Search size={19} aria-hidden="true" />
            <Input
              ref={input}
              type="search"
              aria-label="Search pages"
              placeholder="Search pages…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </form>
          <nav aria-label="Quick navigation results">
            <ul className="quick-jump-list">
              {results.map(({ to, label, icon: Icon, end }) => {
                const active = end === false ? pathname.startsWith(to) : pathname === to;
                return (
                  <li key={to}>
                    <Link
                      to={to}
                      aria-current={active ? 'page' : undefined}
                      className="quick-jump-link"
                      onClick={() => changeOpen(false)}
                    >
                      <Icon size={20} aria-hidden={true} />
                      <span>{label}</span>
                      {active ? (
                        <Check size={18} aria-hidden="true" />
                      ) : (
                        <ArrowUpRight size={17} aria-hidden="true" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {results.length === 0 && (
              <p className="quick-jump-empty" role="status">
                No matching pages. Try another search.
              </p>
            )}
          </nav>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { m, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { easeEditorial } from '@/lib/motion';
import { Brand } from './Brand';
import { ThemeControl } from './ThemeControl';

export type HeaderLink = { label: string; href: string };

export function SiteHeader({
  links = [],
  showSignIn = true,
  showProgress = false,
}: {
  links?: readonly HeaderLink[];
  showSignIn?: boolean;
  showProgress?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentSection, setCurrentSection] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 280, damping: 32, restDelta: 0.001 });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const sections = links.filter((item) => item.href.startsWith('#'));
    if (!sections.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const threshold = (headerRef.current?.offsetHeight ?? 76) + 32;
      let active: string | null = null;
      for (const { href } of sections) {
        const section = document.getElementById(href.slice(1));
        if (section && section.getBoundingClientRect().top <= threshold) active = href;
      }
      setCurrentSection(active);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [links]);

  return (
    <header ref={headerRef} className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="layout-container site-header-inner">
        <Brand />
        {links.length > 0 && (
          <nav aria-label="Main navigation" className="site-nav">
            {links.map((item) =>
              item.href.startsWith('#') ? (
                <a
                  key={item.href}
                  href={item.href}
                  className="site-nav-link"
                  aria-current={currentSection === item.href ? 'location' : undefined}
                >
                  {item.label}
                </a>
              ) : (
                <Link key={item.href} to={item.href} className="site-nav-link">
                  {item.label}
                </Link>
              ),
            )}
          </nav>
        )}
        <div className="site-header-actions">
          <div className="desktop-theme">
            <ThemeControl id="header-theme-pill" />
          </div>
          {showSignIn && (
            <Button asChild variant="outline" className="desktop-signin">
              <Link to="/sign-in">
                Sign in{' '}
                <ArrowUpRight
                  size={16}
                  aria-hidden="true"
                  className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </Link>
            </Button>
          )}
          <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <DialogPrimitive.Trigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="mobile-menu-trigger"
                aria-label="Open navigation menu"
              >
                <Menu size={20} aria-hidden="true" />
              </Button>
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="drawer-overlay" />
              <DialogPrimitive.Content className="drawer-content">
                <div className="drawer-header">
                  <Brand />
                  <DialogPrimitive.Close asChild>
                    <Button variant="ghost" size="icon" aria-label="Close navigation menu">
                      <X size={20} aria-hidden="true" />
                    </Button>
                  </DialogPrimitive.Close>
                </div>
                <DialogPrimitive.Title className="sr-only">Navigation menu</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">
                  Browse Kinspace pages and choose your color theme.
                </DialogPrimitive.Description>
                <nav className="drawer-nav" aria-label="Mobile navigation">
                  {links.map((item, idx) => (
                    <m.div
                      key={item.href}
                      initial={reduced ? false : { opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: reduced ? 0 : 0.24,
                        delay: reduced ? 0 : idx * 0.05,
                        ease: easeEditorial,
                      }}
                    >
                      {item.href.startsWith('#') ? (
                        <a
                          href={item.href}
                          className="drawer-link"
                          aria-current={currentSection === item.href ? 'location' : undefined}
                          onClick={() => setMenuOpen(false)}
                        >
                          {item.label}
                        </a>
                      ) : (
                        <Link
                          to={item.href}
                          className="drawer-link"
                          onClick={() => setMenuOpen(false)}
                        >
                          {item.label}
                        </Link>
                      )}
                    </m.div>
                  ))}
                  <Link to="/foundation" className="drawer-link" onClick={() => setMenuOpen(false)}>
                    Engineering foundation
                  </Link>
                </nav>
                <div className="drawer-footer">
                  <span className="drawer-label">Appearance</span>
                  <ThemeControl id="drawer-theme-pill" />
                  {showSignIn && (
                    <Button asChild size="large" className="w-full">
                      <Link to="/sign-in" onClick={() => setMenuOpen(false)}>
                        Sign in <ArrowUpRight size={18} aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </div>
      </div>
      {showProgress && !reduced && (
        <m.div className="scroll-progress-bar" style={{ scaleX: progress }} aria-hidden="true" />
      )}
    </header>
  );
}

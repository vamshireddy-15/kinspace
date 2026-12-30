import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  House,
  LockKeyhole,
  MapPin,
  ReceiptText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Brand } from '@/components/layout/Brand';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { PageEnter, ParallaxMedia, ScrollReveal } from '@/components/motion/primitives';
import { Button } from '@/components/ui/button';
import { easeEditorial } from '@/lib/motion';
import { BrandSpark, ChevronDiamond, HeroUnderline, RouteBridge } from './EditorialMarks';
import { HeroCollage } from './HeroCollage';
import { ProductShowcase, type SpaceKey } from './ProductShowcase';

const headerLinks = [
  { label: 'Spaces', href: '#spaces' },
  { label: 'Live preview', href: '#preview' },
  { label: 'Privacy', href: '#privacy' },
  { label: 'FAQ', href: '#faq' },
] as const;

const ribbonItems = [
  'Shared flats',
  'Weekend trips',
  'Fair chore rotations',
  'Private 1-to-1 IOUs',
  'External payments only',
] as const;

const faq = [
  [
    'Is Kinspace available to use yet?',
    'Kinspace is in early access. Google and email sign-in, shared workspaces, expense splitting, Shared Living tools, Group Travel planning, private workspace chat, Private IOUs, and account export/deactivation are implemented against an isolated preview database. The interactive walkthrough on this page uses sample local data only.',
  ],
  [
    'Can I pay someone through Kinspace?',
    'No. Kinspace is designed to track shared expenses and real payments made outside the app. It does not move or hold anyone’s money.',
  ],
  [
    'Who can see a private IOU?',
    'Every private IOU is strictly restricted to the two participating accounts by PostgreSQL Row-Level Security. A household or trip administrator cannot read or modify another person’s private IOU records.',
  ],
  [
    'Does Kinspace keep my household and trip balances separate?',
    'Yes. Every apartment, trip, and private IOU is isolated by design so shared living costs never bleed into a vacation budget or a one-to-one loan.',
  ],
] as const;

const trustPoints = [
  {
    icon: Users,
    title: 'Isolated spaces',
    detail: 'Household, trip, and private IOU scopes never overlap or merge totals.',
  },
  {
    icon: ReceiptText,
    title: 'External payments only',
    detail: 'Track real UPI, cash, or bank transfers with recipient confirmation.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified identity & RLS',
    detail: 'Supabase Auth and Postgres row-level security protect every record.',
  },
] as const;

export function Landing() {
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [selectedSpace, setSelectedSpace] = useState<SpaceKey>('living');
  const reduced = useReducedMotion();

  return (
    <div id="top" className="marketing-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <SiteHeader links={headerLinks} showProgress />

      <PageEnter>
        <main id="main" tabIndex={-1}>
          {/* ART-DIRECTED HERO */}
          <div className="hero-band">
            <div className="hero-env-bg" aria-hidden="true">
              <img
                className="hero-env-photo"
                src="/images/hero/hero-flat.webp"
                srcSet="/images/hero/hero-flat-sm.webp 768w, /images/hero/hero-flat.webp 1248w"
                sizes="100vw"
                alt=""
                width={1248}
                height={832}
                fetchPriority="high"
              />
              <div className="hero-env-scrim" />
            </div>
            <div className="hero-texture" aria-hidden="true" />
            <section className="hero layout-container" aria-labelledby="hero-title">
              <div className="hero-copy">
                <m.p
                  className="hero-eyebrow"
                  initial={reduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduced ? 0 : 0.4, ease: easeEditorial }}
                >
                  <BrandSpark className="hero-spark" />
                  Early-access preview · Illustrative walkthroughs
                </m.p>

                <h1 id="hero-title" className="hero-display">
                  <m.span
                    className="hero-line"
                    initial={reduced ? false : { opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: reduced ? 0 : 0.48,
                      delay: reduced ? 0 : 0.06,
                      ease: easeEditorial,
                    }}
                  >
                    Life, better{' '}
                  </m.span>
                  <m.span
                    className="hero-highlight-wrap"
                    initial={reduced ? false : { opacity: 0, y: 22 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: reduced ? 0 : 0.52,
                      delay: reduced ? 0 : 0.14,
                      ease: easeEditorial,
                    }}
                  >
                    <em>
                      <m.span
                        className="hero-marker"
                        aria-hidden="true"
                        initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{
                          duration: reduced ? 0 : 0.58,
                          delay: reduced ? 0 : 0.28,
                          ease: easeEditorial,
                        }}
                      />
                      <span className="hero-em-text">together.</span>
                    </em>
                    <HeroUnderline />
                  </m.span>
                </h1>

                <m.p
                  className="hero-description"
                  initial={reduced ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduced ? 0 : 0.48,
                    delay: reduced ? 0 : 0.22,
                    ease: easeEditorial,
                  }}
                >
                  Roommates, road trips, and the money in between. One warm, calm space to plan
                  together and keep every share fair.
                </m.p>

                <m.div
                  className="hero-actions"
                  initial={reduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduced ? 0 : 0.45,
                    delay: reduced ? 0 : 0.3,
                    ease: easeEditorial,
                  }}
                >
                  <Button asChild size="large">
                    <a href="#spaces">
                      Explore Kinspace{' '}
                      <ArrowRight
                        size={19}
                        aria-hidden="true"
                        className="transition-transform duration-150 group-hover:translate-x-1"
                      />
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="large">
                    <a href="#preview">
                      Try the preview <ArrowDown size={17} aria-hidden="true" />
                    </a>
                  </Button>
                </m.div>
              </div>

              <HeroCollage />
            </section>
          </div>

          {/* EDITORIAL SECTION TRANSITION RIBBON (static, high-contrast, calm) */}
          <div className="editorial-ribbon" aria-hidden="true">
            <div className="layout-container editorial-ribbon-inner">
              {ribbonItems.map((item, idx) => (
                <span key={item} className="ribbon-item">
                  {idx > 0 && <ChevronDiamond />}
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="layout-container">
            {/* EDITORIAL BENTO */}
            <section id="spaces" className="spaces-section" aria-labelledby="spaces-title">
              <ScrollReveal className="section-intro">
                <div>
                  <p className="section-eyebrow">Built for real groups</p>
                  <h2 id="spaces-title">A space for every kind of together.</h2>
                </div>
                <p className="section-lead">
                  Keep household rhythm, weekend itineraries, and personal IOUs cleanly separated.
                </p>
              </ScrollReveal>

              <div className="editorial-grid">
                <ScrollReveal className="editorial-feature" delay={0.04}>
                  <ParallaxMedia className="editorial-media" offset={16}>
                    <img
                      src="/images/features/group-travel.webp"
                      alt="Three college friends walking down a sunlit heritage street in White Town, Pondicherry"
                      width={1248}
                      height={832}
                      loading="lazy"
                      style={{ objectPosition: 'center 42%' }}
                    />
                  </ParallaxMedia>
                  <div className="editorial-copy">
                    <span className="editorial-tag tag-travel">
                      <MapPin size={15} aria-hidden="true" /> Group travel
                    </span>
                    <h3>Plan the trip without losing the spark.</h3>
                    <p>
                      Collect café pins, vote on stops, organize days, and separate shared trip
                      costs from your own personal spending.
                    </p>
                    <ul className="editorial-list">
                      <li>
                        <Check size={16} aria-hidden="true" /> Destination board & group votes
                      </li>
                      <li>
                        <Check size={16} aria-hidden="true" /> Day-by-day itinerary timeline
                      </li>
                      <li>
                        <Check size={16} aria-hidden="true" /> Owner-only personal expenses
                      </li>
                    </ul>
                    <a
                      href="#preview"
                      className="feature-demo-link"
                      onClick={() => setSelectedSpace('travel')}
                    >
                      Try travel demo <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </ScrollReveal>

                <ScrollReveal className="editorial-tile editorial-house" delay={0.1}>
                  <div className="editorial-tile-photo">
                    <img
                      src="/images/features/shared-living.webp"
                      alt="Two roommates unpacking vegetables and groceries onto a kitchen counter"
                      width={1248}
                      height={832}
                      loading="lazy"
                      style={{ objectPosition: 'center 20%' }}
                    />
                  </div>
                  <div className="editorial-tile-body">
                    <span className="editorial-tag tag-terracotta">
                      <House size={15} aria-hidden="true" /> Shared living
                    </span>
                    <h3>Run the flat without another awkward text.</h3>
                    <p>
                      Recurring rent, electricity, chore rotations, and shared grocery runs in one
                      calm home base.
                    </p>
                    <a
                      href="#preview"
                      className="feature-demo-link"
                      onClick={() => setSelectedSpace('living')}
                    >
                      Try living demo <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </ScrollReveal>

                <ScrollReveal className="editorial-tile editorial-iou" delay={0.16}>
                  <div className="editorial-iou-media">
                    <img
                      src="/images/features/private-iou.webp"
                      alt="Two friends casually reviewing a paper café bill together at a wooden table"
                      width={1248}
                      height={832}
                      loading="lazy"
                      style={{ objectPosition: 'center 24%' }}
                    />
                    <div className="iou-privacy-bar" aria-hidden="true">
                      <span className="iou-lock-chip">
                        <LockKeyhole size={15} strokeWidth={2.2} />
                        Only 2 people
                      </span>
                      <div className="iou-art-pair">
                        <span>You</span>
                        <span className="iou-art-line" />
                        <span>Friend</span>
                      </div>
                    </div>
                  </div>
                  <div className="editorial-tile-body">
                    <span className="editorial-tag tag-iou">Private IOUs</span>
                    <h3>Just between the two of you.</h3>
                    <p>
                      Confirm opening balances and repayments bilaterally. Never visible to
                      household or trip admins.
                    </p>
                    <a
                      href="#preview"
                      className="feature-demo-link"
                      onClick={() => setSelectedSpace('iou')}
                    >
                      Try private IOU demo <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </ScrollReveal>
              </div>
            </section>

            <RouteBridge />

            {/* PLAYABLE PREVIEW */}
            <section
              id="preview"
              className="product-showcase"
              aria-labelledby="preview-title"
              tabIndex={-1}
            >
              <ScrollReveal className="showcase-head">
                <div>
                  <p className="section-eyebrow">Interactive walkthrough</p>
                  <h2 id="preview-title">Try how Kinspace thinks.</h2>
                </div>
                <p>
                  Split sample bills, rank trip spots, or switch to a group admin view inside a
                  private IOU. Everything here stays strictly local.
                </p>
              </ScrollReveal>
              <ScrollReveal delay={0.08}>
                <ProductShowcase selected={selectedSpace} onSelect={setSelectedSpace} />
              </ScrollReveal>
            </section>

            {/* TRUST & PRIVACY */}
            <section id="privacy" className="trust-section" aria-labelledby="privacy-title">
              <ScrollReveal className="trust-media-wrap">
                <ParallaxMedia className="trust-photo-frame" offset={18}>
                  <img
                    src="/images/auth/balcony.webp"
                    alt="Two friends smiling over chai on a sunny balcony filled with plants"
                    width={1248}
                    height={832}
                    loading="lazy"
                  />
                </ParallaxMedia>
              </ScrollReveal>
              <ScrollReveal className="trust-copy" delay={0.08}>
                <p className="trust-eyebrow">Privacy by design</p>
                <h2 id="privacy-title">Shared doesn’t mean everyone sees everything.</h2>
                <div className="trust-points">
                  {trustPoints.map(({ icon: Icon, title, detail }) => (
                    <div className="trust-point" key={title}>
                      <span className="trust-point-icon" aria-hidden="true">
                        <Icon size={20} strokeWidth={1.8} />
                      </span>
                      <div>
                        <strong>{title}</strong>
                        <p>{detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollReveal>
            </section>

            {/* FAQ */}
            <section id="faq" className="faq-section" aria-labelledby="faq-title">
              <ScrollReveal>
                <p className="section-eyebrow">Honest answers</p>
                <h2 id="faq-title">Good questions.</h2>
              </ScrollReveal>
              <div className="faq-list">
                {faq.map(([question, answer]) => {
                  const isOpen = openFaq === question;
                  return (
                    <div className={`faq-item${isOpen ? ' is-open' : ''}`} key={question}>
                      <button
                        type="button"
                        className="faq-trigger"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : question)}
                      >
                        <span>{question}</span>
                        <m.span
                          className="faq-chevron"
                          aria-hidden="true"
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={{ duration: reduced ? 0 : 0.22, ease: easeEditorial }}
                        >
                          <ChevronDown size={20} />
                        </m.span>
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <m.div
                            key="content"
                            initial={reduced ? false : { height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                            transition={{ duration: reduced ? 0 : 0.26, ease: easeEditorial }}
                            style={{ overflow: 'hidden' }}
                          >
                            <p className="faq-answer">{answer}</p>
                          </m.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* CLOSING INVITATION */}
            <ScrollReveal className="closing-cta">
              <div>
                <h2>Ready to see the account flow?</h2>
                <p>
                  Early-access preview: Google and email sign-in, shared workspaces, expenses,
                  household tools, trip planning, chat, and private IOUs run against an isolated
                  preview database when configured.
                </p>
              </div>
              <div className="closing-cta-actions">
                <Button asChild size="large" variant="accent">
                  <Link to="/sign-in">
                    Open sign-in{' '}
                    <ArrowUpRight
                      size={18}
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </Link>
                </Button>
                <Button asChild size="large" variant="outline">
                  <Link to="/foundation/ui">Explore UI kit</Link>
                </Button>
              </div>
            </ScrollReveal>
          </div>
        </main>
      </PageEnter>

      <footer className="marketing-footer layout-container">
        <Brand />
        <div className="footer-links">
          <a className="footer-top-link" href="#top">
            Back to top <ArrowUp size={15} aria-hidden="true" />
          </a>
          <a href="#spaces">Spaces</a>
          <a href="#preview">Preview</a>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/foundation/ui">UI kit</Link>
          <Link to="/foundation">
            Engineering foundation <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </footer>
    </div>
  );
}

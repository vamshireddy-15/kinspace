import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  House,
  ListChecks,
  LockKeyhole,
  MapPin,
  ReceiptText,
  ShoppingBasket,
  Users,
  ArrowDown,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { Brand } from '@/components/layout/Brand';
import { ThemeControl } from '@/components/layout/ThemeControl';
import { Button } from '@/components/ui/button';

const spaces = [
  {
    key: 'living',
    label: 'Living',
    title: 'The apartment',
    eyebrow: 'Shared living',
    description: 'Keep the household running without another group chat.',
    icon: House,
    rows: [
      { icon: ReceiptText, title: 'Shared bills', detail: 'Rent, Wi-Fi and utilities' },
      { icon: ListChecks, title: 'Chores', detail: 'A fair rotation for everyone' },
      { icon: ShoppingBasket, title: 'Groceries', detail: 'One list for the whole home' },
    ],
  },
  {
    key: 'travel',
    label: 'Travel',
    title: 'The next getaway',
    eyebrow: 'Group travel',
    description: 'Make the trip happen, from the first idea to the last expense.',
    icon: MapPin,
    rows: [
      { icon: MapPin, title: 'Destination board', detail: 'Places, ideas and group votes' },
      { icon: CalendarDays, title: 'Itinerary', detail: 'Keep the day-by-day plan together' },
      {
        icon: ReceiptText,
        title: 'Trip expenses',
        detail: 'Shared costs, separate from personal spending',
      },
    ],
  },
  {
    key: 'iou',
    label: 'Private IOUs',
    title: 'Between us',
    eyebrow: 'Private IOUs',
    description: 'Keep one-to-one obligations clear, separate from your spaces.',
    icon: LockKeyhole,
    rows: [
      { icon: Users, title: 'Two people only', detail: 'Private to the participants' },
      { icon: ReceiptText, title: 'Record an IOU', detail: 'Agree on the amount and context' },
      { icon: Check, title: 'Confirm repayment', detail: 'Record real external payments' },
    ],
  },
] as const;

type SpaceKey = (typeof spaces)[number]['key'];

function ProductPreview() {
  const [selected, setSelected] = useState<SpaceKey>('living');
  const space = spaces.find((item) => item.key === selected) ?? spaces[0];
  const reduceMotion = useReducedMotion();
  return (
    <div className="preview-stage">
      <div className="preview-window">
        <div className="preview-top">
          <span className="preview-brand">
            <img src="/kinspace-favicon.svg" alt="" /> your spaces
          </span>
          <span className="preview-label">Illustrative preview · no live data</span>
        </div>
        <div className="preview-tabs" role="group" aria-label="Explore workspace types">
          {spaces.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={selected === key}
              onClick={() => setSelected(key)}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <motion.div
          className={`preview-content preview-${selected}`}
          key={selected}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
        >
          <div className="preview-cover">
            <div>
              <span>{space.eyebrow}</span>
              <h3>{space.title}</h3>
            </div>
            <space.icon size={40} strokeWidth={1.3} aria-hidden="true" />
          </div>
          <p className="preview-description">{space.description}</p>
          <div className="preview-rows">
            {space.rows.map(({ icon: Icon, title, detail }) => (
              <div className="preview-row" key={title}>
                <span className="preview-row-icon">
                  <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <div>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

const faq = [
  [
    'Is Kinspace available to use yet?',
    'Kinspace is currently in development. This website demonstrates its design and planned functionality; account creation and live workspaces are not available yet.',
  ],
  [
    'Can I pay someone through Kinspace?',
    'No. Kinspace is designed to track shared expenses and real payments made outside the app. It will not move or hold anyone’s money.',
  ],
  [
    'Who can see a private IOU?',
    'The planned IOU feature is private to the two participating accounts. A household or trip administrator will not be able to access their private records.',
  ],
] as const;

export function Landing() {
  return (
    <div className="marketing-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="marketing-header layout-container">
        <Brand />
        <nav aria-label="Main navigation" className="marketing-nav">
          <a href="#spaces">What you can do</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="header-actions">
          <ThemeControl />
          <Button asChild variant="outline">
            <Link to="/sign-in">
              Sign in <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>
      <main id="main" className="layout-container" tabIndex={-1}>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              Life, better <em>together.</em>
            </h1>
            <p className="hero-description">
              Roommates, road trips, and everything you share. One place to plan, organize and keep
              the money side fair.
            </p>
            <div className="hero-actions">
              <Button asChild size="large">
                <a href="#spaces">
                  Explore Kinspace <ArrowRight size={20} aria-hidden="true" />
                </a>
              </Button>
              <Button asChild variant="outline" size="large">
                <a href="#preview">
                  See how it works <ArrowDown size={18} aria-hidden="true" />
                </a>
              </Button>
            </div>
            <p className="development-note">In development · Product preview</p>
          </div>
          <div className="hero-visual">
            <img
              className="hero-photo"
              src="/images/living.webp"
              alt="Friends preparing a meal together in a sunlit apartment"
              width={1440}
              height={960}
              fetchPriority="high"
            />
          </div>
        </section>
        <section id="spaces" className="spaces-section" aria-labelledby="spaces-title">
          <div className="section-intro">
            <h2 id="spaces-title">A space for every kind of together.</h2>
          </div>
          <div className="space-grid">
            {spaces.map(({ key, eyebrow, icon: Icon, description, rows }) => (
              <article className={`space-card space-${key}`} key={key}>
                {key !== 'iou' && (
                  <div className="space-card-photo">
                    <img
                      src={`/images/${key}.webp`}
                      alt=""
                      width={1440}
                      height={960}
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="space-card-body">
                  <div className="space-card-icon">
                    <Icon size={29} strokeWidth={1.7} aria-hidden="true" />
                  </div>
                  <h3>{eyebrow}</h3>
                  <p>{description}</p>
                  <ul>
                    {rows.map(({ title }) => (
                      <li key={title}>
                        <Check size={17} aria-hidden="true" />
                        {title}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="preview" className="product-showcase" aria-labelledby="preview-title">
          <div className="showcase-copy">
            <h2 id="preview-title">One app. Your kind of together.</h2>
            <p>
              Switch between a shared home, a getaway, and private IOUs to explore how Kinspace will
              organize each one.
            </p>
          </div>
          <ProductPreview />
        </section>
        <section className="trust-section">
          <div>
            <LockKeyhole size={30} strokeWidth={1.6} aria-hidden="true" />
            <h2>Shared doesn’t mean everyone sees everything.</h2>
          </div>
          <p>
            Your household, trips and private IOUs are designed as distinct spaces. Kinspace will
            record external payments, not move money.
          </p>
        </section>
        <section id="faq" className="faq-section" aria-labelledby="faq-title">
          <h2 id="faq-title">Good questions.</h2>
          <div>
            {faq.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={20} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="marketing-footer layout-container">
        <Brand />
        <Link to="/foundation">
          Engineering foundation <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </footer>
    </div>
  );
}

export function SignInPreview() {
  return (
    <div className="marketing-shell">
      <header className="marketing-header layout-container">
        <Brand />
        <ThemeControl />
      </header>
      <main className="sign-in-shell layout-container">
        <section className="foundation-card">
          <div className="space-card-icon">
            <Users size={30} aria-hidden="true" />
          </div>
          <h1>Make room for your people.</h1>
          <p>
            Account creation and Google sign-in will be available when authentication is
            implemented. Nothing has been connected yet.
          </p>
          <Button disabled>Google sign-in unavailable</Button>
          <Button asChild variant="ghost">
            <Link to="/">Back to Kinspace</Link>
          </Button>
        </section>
      </main>
    </div>
  );
}

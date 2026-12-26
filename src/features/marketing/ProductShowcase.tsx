import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  Check,
  Eye,
  Heart,
  House,
  LockKeyhole,
  MapPin,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { easeEditorial, springGentle, springSnappy } from '@/lib/motion';

const tabs = [
  { key: 'living', label: 'Living', icon: House },
  { key: 'travel', label: 'Travel', icon: MapPin },
  { key: 'iou', label: 'Private IOUs', icon: LockKeyhole },
] as const;

type SpaceKey = (typeof tabs)[number]['key'];

const roommates = [
  { name: 'Anika', weight: 3 },
  { name: 'Dev', weight: 3 },
  { name: 'Kabir', weight: 2 },
  { name: 'Riya', weight: 2 },
] as const;

const sampleBills = [
  { id: 'rent', label: 'Apartment rent', paise: 2400000 },
  { id: 'elec', label: 'Electricity', paise: 248000 },
  { id: 'wifi', label: 'Fiber Wi-Fi', paise: 119900 },
] as const;

const initialChores = [
  { id: 'groceries', label: 'Refill vegetables & milk', done: true },
  { id: 'dishes', label: 'Evening kitchen reset', done: false },
  { id: 'trash', label: 'Segregate dry waste', done: false },
];

function formatInr(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Deterministic integer-paise split with remainder distributed cleanly. */
function splitPaise(total: number, weights: readonly number[]): number[] {
  const sumWeights = weights.reduce((acc, w) => acc + w, 0);
  const raw = weights.map((w) => (total * w) / sumWeights);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = total - floored.reduce((acc, v) => acc + v, 0);
  const order = raw
    .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);
  for (const item of order) {
    if (remainder <= 0) break;
    floored[item.idx] = (floored[item.idx] ?? 0) + 1;
    remainder -= 1;
  }
  return floored;
}

function LivingDemo() {
  const reduced = useReducedMotion();
  const [selectedBills, setSelectedBills] = useState<string[]>(['rent', 'elec', 'wifi']);
  const [mode, setMode] = useState<'equal' | 'weighted'>('equal');
  const [chores, setChores] = useState(initialChores);

  const totalPaise = sampleBills
    .filter((b) => selectedBills.includes(b.id))
    .reduce((acc, b) => acc + b.paise, 0);
  const weights = mode === 'equal' ? roommates.map(() => 1) : roommates.map((r) => r.weight);
  const shares = splitPaise(totalPaise, weights);
  const completedCount = chores.filter((c) => c.done).length;

  return (
    <div className="demo-body demo-living">
      <div className="demo-banner demo-banner-living">
        <div>
          <span className="demo-eyebrow">Shared living · Example flat</span>
          <h3>The apartment</h3>
        </div>
        <div className="demo-total tabular-nums">
          <span>Selected total</span>
          <strong>{formatInr(totalPaise)}</strong>
        </div>
      </div>

      <div className="demo-split-grid">
        <div className="demo-panel">
          <div className="demo-panel-head">
            <strong>Toggle bills</strong>
            <div className="mini-segmented" role="group" aria-label="Split method">
              {(['equal', 'weighted'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={() => setMode(option)}
                >
                  {mode === option && (
                    <motion.span
                      layoutId="split-mode-pill"
                      className="mini-pill"
                      transition={reduced ? { duration: 0 } : springSnappy}
                      aria-hidden="true"
                    />
                  )}
                  <span className="mini-label">{option === 'equal' ? 'Equal' : 'Room size'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="bill-chips" role="group" aria-label="Include sample bills">
            {sampleBills.map((bill) => {
              const active = selectedBills.includes(bill.id);
              return (
                <button
                  key={bill.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? 'bill-chip is-on' : 'bill-chip'}
                  onClick={() =>
                    setSelectedBills((current) =>
                      current.includes(bill.id)
                        ? current.filter((id) => id !== bill.id)
                        : [...current, bill.id],
                    )
                  }
                >
                  <span>{bill.label}</span>
                  <strong className="tabular-nums">{formatInr(bill.paise)}</strong>
                </button>
              );
            })}
          </div>

          <div className="share-list">
            {roommates.map((person, i) => (
              <div className="share-row" key={person.name}>
                <span>
                  <span className={`demo-dot dot-${i}`} aria-hidden="true" />
                  {person.name}
                  {mode === 'weighted' && (
                    <small className="share-meta">
                      {person.weight === 3 ? 'Larger room' : 'Standard'}
                    </small>
                  )}
                </span>
                <motion.strong
                  key={`${mode}-${totalPaise}-${person.name}`}
                  className="tabular-nums"
                  initial={reduced ? false : { opacity: 0.4, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduced ? 0 : 0.18 }}
                >
                  {formatInr(shares[i] ?? 0)}
                </motion.strong>
              </div>
            ))}
          </div>
        </div>

        <div className="demo-panel">
          <div className="demo-panel-head">
            <strong>Weekly chores</strong>
            <span className="demo-progress-badge tabular-nums">
              {completedCount}/{chores.length} done
            </span>
          </div>
          <div className="demo-progress-track" aria-hidden="true">
            <motion.div
              className="demo-progress-fill"
              animate={{ width: `${(completedCount / chores.length) * 100}%` }}
              transition={reduced ? { duration: 0 } : springGentle}
            />
          </div>
          <ul className="demo-chore-list">
            {chores.map((chore) => (
              <li key={chore.id}>
                <label className={chore.done ? 'is-done' : undefined}>
                  <input
                    type="checkbox"
                    checked={chore.done}
                    onChange={() =>
                      setChores((current) =>
                        current.map((item) =>
                          item.id === chore.id ? { ...item, done: !item.done } : item,
                        ),
                      )
                    }
                  />
                  <motion.span
                    className="demo-check"
                    aria-hidden="true"
                    animate={reduced ? { scale: 1 } : { scale: chore.done ? [1, 1.2, 1] : 1 }}
                    transition={reduced ? { duration: 0 } : springSnappy}
                  >
                    {chore.done && <Check size={13} strokeWidth={3} />}
                  </motion.span>
                  <span>{chore.label}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="demo-footnote">Exact integer-paise math preview — no real bill created.</p>
        </div>
      </div>
    </div>
  );
}

const initialPlaces = [
  { id: 'promenade', title: 'Promenade sunrise walk', slot: '6:30 AM · Free', votes: 3 },
  { id: 'cafe', title: 'White Town courtyard café', slot: '10:00 AM · ~₹450 each', votes: 2 },
  { id: 'cycle', title: 'Heritage lane cycle ride', slot: '4:30 PM · ~₹250 each', votes: 1 },
];

const days = [
  {
    key: 'sat',
    label: 'Day 1 · Sat',
    items: [
      { time: '11:30', title: 'Check into stay & drop bags' },
      { time: '13:00', title: 'Lunch near Rock Beach' },
      { time: '17:00', title: 'Golden-hour walk & photos' },
    ],
  },
  {
    key: 'sun',
    label: 'Day 2 · Sun',
    items: [
      { time: '07:00', title: 'Filter coffee & bakery run' },
      { time: '10:30', title: 'Browse local ceramics studio' },
      { time: '15:30', title: 'Settle shared cab & start back' },
    ],
  },
] as const;

function TravelDemo() {
  const reduced = useReducedMotion();
  const [votedIds, setVotedIds] = useState<string[]>(['promenade']);
  const [dayKey, setDayKey] = useState<'sat' | 'sun'>('sat');

  const ranked = [...initialPlaces]
    .map((p) => ({
      ...p,
      count: p.votes + (votedIds.includes(p.id) ? 1 : 0),
      liked: votedIds.includes(p.id),
    }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

  const day = days.find((d) => d.key === dayKey) ?? days[0];

  return (
    <div className="demo-body demo-travel">
      <div className="demo-banner demo-banner-travel">
        <div>
          <span className="demo-eyebrow">Group travel · Weekend escape</span>
          <h3>The next getaway</h3>
        </div>
        <div className="demo-total tabular-nums">
          <span>Pondicherry</span>
          <strong>2 days · 4 friends</strong>
        </div>
      </div>

      <div className="demo-split-grid">
        <div className="demo-panel">
          <div className="demo-panel-head">
            <strong>Vote on spots</strong>
            <span className="demo-hint">Tap to re-rank</span>
          </div>
          <div className="vote-list">
            {ranked.map((place, index) => (
              <motion.button
                layout={!reduced}
                transition={springGentle}
                key={place.id}
                type="button"
                aria-pressed={place.liked}
                className={place.liked ? 'vote-card is-liked' : 'vote-card'}
                onClick={() =>
                  setVotedIds((current) =>
                    current.includes(place.id)
                      ? current.filter((id) => id !== place.id)
                      : [...current, place.id],
                  )
                }
              >
                <span className="vote-rank tabular-nums">#{index + 1}</span>
                <span className="vote-copy">
                  <strong>{place.title}</strong>
                  <small>{place.slot}</small>
                </span>
                <span className="vote-count tabular-nums">
                  <Heart
                    size={15}
                    aria-hidden="true"
                    fill={place.liked ? 'currentColor' : 'none'}
                  />
                  {place.count}
                </span>
              </motion.button>
            ))}
          </div>
        </div>

        <div className="demo-panel">
          <div className="demo-panel-head">
            <strong>
              <CalendarDays size={16} aria-hidden="true" /> Itinerary
            </strong>
            <div className="mini-segmented" role="group" aria-label="Choose trip day">
              {days.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  aria-pressed={dayKey === d.key}
                  onClick={() => setDayKey(d.key)}
                >
                  {dayKey === d.key && (
                    <motion.span
                      layoutId="trip-day-pill"
                      className="mini-pill"
                      transition={reduced ? { duration: 0 } : springSnappy}
                      aria-hidden="true"
                    />
                  )}
                  <span className="mini-label">{d.label}</span>
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.ul
              key={day.key}
              className="itinerary-list"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: reduced ? 0 : 0.2, ease: easeEditorial }}
            >
              {day.items.map((item) => (
                <li key={item.time}>
                  <span className="itinerary-time tabular-nums">{item.time}</span>
                  <span className="itinerary-dot" aria-hidden="true" />
                  <span>{item.title}</span>
                </li>
              ))}
            </motion.ul>
          </AnimatePresence>
          <p className="demo-footnote">Shared spots & private trip notes stay neatly separated.</p>
        </div>
      </div>
    </div>
  );
}

type Viewer = 'you' | 'friend' | 'admin';
type IouStage = 'pending' | 'accepted' | 'repaid';

function IouDemo() {
  const reduced = useReducedMotion();
  const [viewer, setViewer] = useState<Viewer>('you');
  const [stage, setStage] = useState<IouStage>('pending');

  const viewers: { key: Viewer; label: string }[] = [
    { key: 'you', label: 'You' },
    { key: 'friend', label: 'Friend' },
    { key: 'admin', label: 'Group admin' },
  ];

  return (
    <div className="demo-body demo-iou">
      <div className="demo-banner demo-banner-iou">
        <div>
          <span className="demo-eyebrow">Private IOUs · Strictly 2 people</span>
          <h3>Between us</h3>
        </div>
        <div className="demo-total tabular-nums">
          <span>Demo amount</span>
          <strong>{stage === 'repaid' ? '₹0 open' : '₹1,500'}</strong>
        </div>
      </div>

      <div className="iou-viewer-bar">
        <span className="iou-viewer-label">
          <Eye size={16} aria-hidden="true" /> View as
        </span>
        <div className="mini-segmented" role="group" aria-label="Preview viewer perspective">
          {viewers.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={viewer === item.key}
              onClick={() => setViewer(item.key)}
            >
              {viewer === item.key && (
                <motion.span
                  layoutId="iou-viewer-pill"
                  className="mini-pill"
                  transition={reduced ? { duration: 0 } : springSnappy}
                  aria-hidden="true"
                />
              )}
              <span className="mini-label">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {viewer === 'admin' ? (
          <motion.div
            key="denied"
            className="iou-denied"
            role="status"
            initial={reduced ? false : { opacity: 0, x: -6 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, x: [0, -6, 6, -3, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.36, ease: easeEditorial }}
          >
            <span className="iou-denied-icon" aria-hidden="true">
              <ShieldAlert size={26} />
            </span>
            <div>
              <strong>Access restricted</strong>
              <p>
                Even an owner or admin of a shared household or trip cannot view, search, or infer
                your private one-to-one IOUs.
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key={viewer}
            className="demo-panel iou-card"
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: easeEditorial }}
          >
            <div className="iou-card-top">
              <div>
                <strong>Concert tickets · Mumbai</strong>
                <small>
                  {viewer === 'you'
                    ? 'You paid ₹1,500 · Awaiting confirmation from your friend'
                    : 'Your friend recorded ₹1,500 paid for your ticket'}
                </small>
              </div>
              <span className={`iou-stage-pill stage-${stage}`}>
                {stage === 'pending'
                  ? 'Pending'
                  : stage === 'accepted'
                    ? 'Accepted'
                    : 'Repaid · confirmed'}
              </span>
            </div>

            <div className="iou-steps" aria-label="Illustrative IOU lifecycle">
              <span className="is-active">1. Request sent</span>
              <span className={stage !== 'pending' ? 'is-active' : undefined}>2. Peer accepts</span>
              <span className={stage === 'repaid' ? 'is-active' : undefined}>
                3. Recipient confirms
              </span>
            </div>

            <div className="iou-actions">
              {stage === 'pending' && (
                <button
                  type="button"
                  className="demo-action-btn"
                  onClick={() => setStage('accepted')}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Simulate peer accept
                </button>
              )}
              {stage === 'accepted' && (
                <button
                  type="button"
                  className="demo-action-btn"
                  onClick={() => setStage('repaid')}
                >
                  <Check size={15} aria-hidden="true" />
                  Simulate repayment confirm
                </button>
              )}
              {stage !== 'pending' && (
                <button
                  type="button"
                  className="demo-reset-btn"
                  onClick={() => setStage('pending')}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Reset demo
                </button>
              )}
            </div>
            <p className="demo-footnote">
              <Users size={13} aria-hidden="true" /> Only external payments are recorded — never
              processed inside Kinspace.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ProductShowcase() {
  const [selected, setSelected] = useState<SpaceKey>('living');
  const reduced = useReducedMotion();

  return (
    <div className="preview-stage">
      <div className="preview-window">
        <div className="preview-top">
          <span className="preview-brand">
            <img src="/kinspace-favicon.svg" alt="" width={28} height={28} />
            your spaces
          </span>
          <span className="preview-label">Illustrative preview · no live data</span>
        </div>

        <div className="preview-tabs" role="group" aria-label="Explore workspace types">
          {tabs.map(({ key, label, icon: Icon }) => {
            const active = selected === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(key)}
                className={active ? 'preview-tab is-active' : 'preview-tab'}
              >
                {active && (
                  <motion.span
                    layoutId="preview-active-tab"
                    className="preview-tab-indicator"
                    transition={reduced ? { duration: 0 } : springSnappy}
                    aria-hidden="true"
                  />
                )}
                <Icon size={17} aria-hidden="true" className="preview-tab-icon" />
                <span className="preview-tab-text">{label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={selected}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.22, ease: easeEditorial }}
          >
            {selected === 'living' ? (
              <LivingDemo />
            ) : selected === 'travel' ? (
              <TravelDemo />
            ) : (
              <IouDemo />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

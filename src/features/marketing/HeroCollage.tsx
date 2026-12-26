import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { Check, MapPin, ReceiptText } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { easeEditorial, springGentle } from '@/lib/motion';

export function HeroCollage() {
  const reduced = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const [finePointer, setFinePointer] = useState(false);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 120, damping: 20, mass: 0.4 });
  const my = useSpring(rawY, { stiffness: 120, damping: 20, mass: 0.4 });

  // Subtle multi-layer cursor depth (fine pointer desktop only)
  const bgX = useTransform(mx, [-1, 1], [-10, 10]);
  const bgY = useTransform(my, [-1, 1], [-8, 8]);
  const mainX = useTransform(mx, [-1, 1], [6, -6]);
  const mainY = useTransform(my, [-1, 1], [5, -5]);
  const polaroidX = useTransform(mx, [-1, 1], [14, -14]);
  const polaroidY = useTransform(my, [-1, 1], [11, -11]);
  const chipX = useTransform(mx, [-1, 1], [20, -20]);
  const chipY = useTransform(my, [-1, 1], [14, -14]);

  useEffect(() => {
    setFinePointer(window.matchMedia('(pointer: fine)').matches);
  }, []);

  const interactiveDepth = finePointer && !reduced;

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!interactiveDepth || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, nx)));
    rawY.set(Math.max(-1, Math.min(1, ny)));
  }

  function handlePointerLeave() {
    rawX.set(0);
    rawY.set(0);
  }

  return (
    <div
      ref={stageRef}
      className="collage-stage"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Element 1: Organic rounded-square shape derived from the Kinspace K mark */}
      <motion.div
        className="collage-backdrop"
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0, scale: 0.9, rotate: -6 }}
        animate={{ opacity: 1, scale: 1, rotate: -4 }}
        transition={{ duration: reduced ? 0 : 0.7, ease: easeEditorial }}
        {...(interactiveDepth ? { style: { x: bgX, y: bgY } } : {})}
      >
        <svg viewBox="0 0 240 240" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect
            x="8"
            y="8"
            width="224"
            height="224"
            rx="56"
            fill="var(--color-accent)"
            fillOpacity="0.48"
          />
          <path
            d="M156 54L104 120L156 186"
            stroke="var(--color-forest)"
            strokeOpacity="0.16"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>

      {/* Element 2: Primary tilted flatshare editorial photograph */}
      <motion.figure
        className="collage-photo-primary"
        initial={reduced ? false : { opacity: 0, y: 24, rotate: -3.5 }}
        animate={{ opacity: 1, y: 0, rotate: -1.8 }}
        transition={{
          duration: reduced ? 0 : 0.65,
          delay: reduced ? 0 : 0.08,
          ease: easeEditorial,
        }}
        {...(interactiveDepth ? { style: { x: mainX, y: mainY } } : {})}
      >
        <div className="collage-primary-frame">
          <img
            className="hero-photo"
            src="/images/living.webp"
            alt="Friends preparing a meal together in a sunlit apartment"
            width={1440}
            height={960}
            fetchPriority="high"
          />
        </div>
        <figcaption className="collage-tape-label">Flat 4B · Sunday lunch</figcaption>
      </motion.figure>

      {/* Element 3: Overlapping travel planning polaroid */}
      <motion.figure
        className="collage-polaroid"
        initial={reduced ? false : { opacity: 0, y: 30, rotate: 8, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, rotate: 4.5, scale: 1 }}
        transition={{
          duration: reduced ? 0 : 0.72,
          delay: reduced ? 0 : 0.22,
          ease: easeEditorial,
        }}
        {...(reduced ? {} : { whileHover: { rotate: 2, y: -4, scale: 1.02 } })}
        {...(interactiveDepth ? { style: { x: polaroidX, y: polaroidY } } : {})}
      >
        <div className="collage-polaroid-img">
          <img
            src="/images/cafe.webp"
            alt=""
            width={1248}
            height={832}
            fetchPriority="high"
            style={{ objectPosition: 'center 25%' }}
          />
        </div>
        <figcaption>Pondicherry · trip planning</figcaption>
      </motion.figure>

      {/* Element 4: Animated dashed travel route linking the flat to the trip */}
      <motion.svg
        className="collage-route"
        viewBox="0 0 260 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        {...(interactiveDepth ? { style: { x: polaroidX, y: polaroidY } } : {})}
      >
        <defs>
          <mask id="hero-route-mask">
            <motion.path
              d="M28 24C108 -6 176 40 228 122"
              stroke="#FFFFFF"
              strokeWidth="8"
              strokeLinecap="round"
              initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{
                duration: reduced ? 0 : 1.05,
                delay: reduced ? 0 : 0.45,
                ease: easeEditorial,
              }}
            />
          </mask>
        </defs>
        <path
          d="M28 24C108 -6 176 40 228 122"
          stroke="var(--color-terracotta)"
          strokeWidth="2.8"
          strokeDasharray="7 8"
          strokeLinecap="round"
          mask="url(#hero-route-mask)"
        />
        <motion.circle
          cx="28"
          cy="24"
          r="6.5"
          fill="var(--color-forest)"
          stroke="var(--color-surface)"
          strokeWidth="3"
          initial={reduced ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : 0.42 }}
        />
        <motion.circle
          cx="228"
          cy="122"
          r="6.5"
          fill="var(--color-terracotta)"
          stroke="var(--color-surface)"
          strokeWidth="3"
          initial={reduced ? false : { scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : 1.25 }}
        />
      </motion.svg>

      {/* Element 5: 3 miniature floating product previews */}
      <motion.a
        href="#preview"
        className="collage-chip chip-split"
        aria-label="Try the interactive expense split preview"
        initial={reduced ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.5, delay: reduced ? 0 : 0.36, ease: easeEditorial }}
        {...(reduced ? {} : { whileHover: { y: -4 } })}
        {...(interactiveDepth ? { style: { x: chipX, y: chipY } } : {})}
      >
        <span className="chip-icon tone-pear" aria-hidden="true">
          <ReceiptText size={16} />
        </span>
        <span>
          <strong className="tabular-nums">₹2,480 ÷ 4 = ₹620</strong>
          <small>Electricity split · example</small>
        </span>
      </motion.a>

      <motion.a
        href="#preview"
        className="collage-chip chip-chore"
        aria-label="Explore shared living preview"
        initial={reduced ? false : { opacity: 0, y: -12, rotate: -2 }}
        animate={{ opacity: 1, y: 0, rotate: 2 }}
        transition={{
          duration: reduced ? 0 : 0.52,
          delay: reduced ? 0 : 0.46,
          ease: easeEditorial,
        }}
        {...(reduced ? {} : { whileHover: { y: -4, rotate: 0 } })}
        {...(interactiveDepth ? { style: { x: chipX, y: chipY } } : {})}
      >
        <span className="chip-check" aria-hidden="true">
          <Check size={12} strokeWidth={3} />
        </span>
        <span>
          <strong>Groceries done</strong>
          <small>Wi-Fi bill · Fri</small>
        </span>
      </motion.a>

      <motion.a
        href="#spaces"
        className="collage-chip chip-pin"
        aria-label="Explore group travel planning"
        initial={reduced ? false : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ ...springGentle, delay: reduced ? 0 : 0.56 }}
        {...(reduced ? {} : { whileHover: { y: -3 } })}
        {...(interactiveDepth ? { style: { x: chipX, y: chipY } } : {})}
      >
        <MapPin size={15} aria-hidden="true" />
        <span>Sunrise walk · 6:30 AM</span>
      </motion.a>
    </div>
  );
}

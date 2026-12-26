import { motion, useReducedMotion } from 'motion/react';
import { easeEditorial } from '@/lib/motion';

/**
 * Hand-drawn terracotta double-stroke flourish tucked beneath the hero highlight word.
 */
export function HeroUnderline() {
  const reduced = useReducedMotion();
  return (
    <svg
      className="hero-underline-svg"
      viewBox="0 0 260 22"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <motion.path
        d="M4 13C56 4 152 3 254 11"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
        initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{
          duration: reduced ? 0 : 0.72,
          delay: reduced ? 0 : 0.42,
          ease: easeEditorial,
        }}
      />
      <motion.path
        d="M28 19C96 14 176 13 232 17"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.55"
        initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{
          duration: reduced ? 0 : 0.56,
          delay: reduced ? 0 : 0.58,
          ease: easeEditorial,
        }}
      />
    </svg>
  );
}

/**
 * Subtle hand-drawn K-chevron sparkle near the eyebrow/headline.
 */
export function BrandSpark({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      initial={reduced ? false : { opacity: 0, scale: 0.7, rotate: -12 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : 0.25, ease: easeEditorial }}
    >
      <path
        d="M12 2.5V21.5M2.5 12H21.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="var(--color-accent)" />
    </motion.svg>
  );
}

/**
 * Minimal organic dashed connector guiding the eye from editorial bento into the playable preview.
 */
export function RouteBridge() {
  const reduced = useReducedMotion();
  return (
    <div className="route-bridge" aria-hidden="true">
      <svg viewBox="0 0 360 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <mask id="bridge-route-mask">
            <motion.path
              d="M10 12C88 64 252 6 350 56"
              stroke="#FFFFFF"
              strokeWidth="8"
              strokeLinecap="round"
              initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: reduced ? 0 : 0.9, ease: easeEditorial }}
            />
          </mask>
        </defs>
        <path
          d="M10 12C88 64 252 6 350 56"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeDasharray="6 7"
          strokeLinecap="round"
          mask="url(#bridge-route-mask)"
        />
        <circle cx="10" cy="12" r="5" fill="var(--color-forest)" />
        <circle cx="350" cy="56" r="5" fill="var(--color-terracotta)" />
      </svg>
    </div>
  );
}

/**
 * Tiny geometric K-diamond separator used in the static editorial ribbon.
 */
export function ChevronDiamond() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M6 1L11 6L6 11L1 6L6 1Z" fill="currentColor" />
    </svg>
  );
}

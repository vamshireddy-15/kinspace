import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

type LoaderProps = {
  variant?: 'full' | 'inline' | 'compact';
  label?: string;
  detail?: string;
  className?: string;
};

/**
 * Signature Kinspace loader derived directly from the original K mark geometry:
 * vertical anchor pillar (M28 27V69) + converging chevron (M68 27L45 48L68 69).
 * Always reflects real async state — never add artificial wait delays.
 */
export function BrandMarkAnimated({
  size = 56,
  loop = true,
  className,
}: {
  size?: number;
  loop?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <div className={cn('ks-mark-wrap', className)} style={{ width: size, height: size }}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 96 96"
        width={size}
        height={size}
        aria-hidden="true"
        className="ks-mark-svg"
      >
        <rect width="96" height="96" rx="23" className="ks-mark-bg" />
        <motion.path
          d="M28 27V69"
          fill="none"
          className="ks-mark-stem"
          strokeWidth="11"
          strokeLinecap="round"
          initial={reduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
          animate={
            reduced
              ? { pathLength: 1, opacity: 1 }
              : loop
                ? { pathLength: [0, 1, 1, 0], opacity: [0.5, 1, 1, 0.5] }
                : { pathLength: 1, opacity: 1 }
          }
          transition={
            reduced
              ? { duration: 0 }
              : {
                  duration: loop ? 1.85 : 0.55,
                  repeat: loop ? Infinity : 0,
                  repeatDelay: 0.2,
                  ease: [0.22, 1, 0.36, 1],
                  ...(loop ? { times: [0, 0.32, 0.78, 1] } : {}),
                }
          }
        />
        <motion.path
          d="M68 27L45 48L68 69"
          fill="none"
          className="ks-mark-chevron"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.3 }}
          animate={
            reduced
              ? { pathLength: 1, opacity: 1 }
              : loop
                ? { pathLength: [0, 0, 1, 1, 0], opacity: [0.3, 0.4, 1, 1, 0.3] }
                : { pathLength: 1, opacity: 1 }
          }
          transition={
            reduced
              ? { duration: 0 }
              : {
                  duration: loop ? 1.85 : 0.65,
                  delay: loop ? 0 : 0.14,
                  repeat: loop ? Infinity : 0,
                  repeatDelay: 0.2,
                  ease: [0.22, 1, 0.36, 1],
                  ...(loop ? { times: [0, 0.12, 0.48, 0.78, 1] } : {}),
                }
          }
        />
      </svg>
    </div>
  );
}

export function BrandLoader({
  variant = 'full',
  label = 'Loading Kinspace…',
  detail,
  className,
}: LoaderProps) {
  if (variant === 'compact') {
    return (
      <span className={cn('ks-loader-compact', className)} aria-hidden="true">
        <BrandMarkAnimated size={18} loop />
      </span>
    );
  }
  if (variant === 'inline') {
    return (
      <div className={cn('ks-loader-inline', className)} role="status" aria-live="polite">
        <BrandMarkAnimated size={28} loop />
        <div>
          <span className="ks-loader-label">{label}</span>
          {detail && <span className="ks-loader-detail">{detail}</span>}
        </div>
      </div>
    );
  }
  return (
    <div className={cn('ks-loader-full', className)} role="status" aria-live="polite">
      <div className="ks-loader-card">
        <BrandMarkAnimated size={64} loop />
        <p className="ks-loader-title">{label}</p>
        {detail && <p className="ks-loader-detail">{detail}</p>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn('ks-skeleton', className)} aria-hidden="true" />;
}

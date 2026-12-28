import type { Transition } from 'motion/react';

export const easeEditorial = [0.22, 1, 0.36, 1] as const;
export const easeExit = [0.4, 0, 1, 1] as const;

export const springSnappy: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.7,
};

export const springGentle: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 28,
  mass: 0.9,
};

export const pageTransition: Transition = {
  duration: 0.28,
  ease: easeEditorial,
};

export const revealViewport = {
  once: true,
  amount: 'some',
} as const;

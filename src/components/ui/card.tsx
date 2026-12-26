import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('ui-card', className)} {...props} />;
}

export function CardHeading({ className, ...props }: ComponentProps<'h2'>) {
  return <h2 className={cn('ui-card-heading', className)} {...props} />;
}

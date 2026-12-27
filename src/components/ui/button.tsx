import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { BrandLoader } from './brand-loader';

const buttonVariants = cva(
  'group inline-flex min-h-[45px] cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold select-none transition-[background-color,color,border-color,transform,box-shadow] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground shadow-[var(--shadow-sm)] hover:-translate-y-px hover:brightness-110 hover:shadow-[var(--shadow-md)]',
        outline:
          'border border-control-outline bg-surface text-foreground hover:-translate-y-px hover:bg-muted',
        ghost: 'text-foreground hover:bg-muted',
        accent:
          'bg-accent text-accent-foreground shadow-[var(--shadow-sm)] hover:-translate-y-px hover:brightness-95',
        terracotta:
          'bg-[var(--color-terracotta)] text-white shadow-[var(--shadow-sm)] hover:-translate-y-px hover:brightness-110',
      },
      size: { default: '', icon: 'size-11 px-0', large: 'min-h-13 px-7 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

export function Button({
  asChild = false,
  loading = false,
  variant,
  size,
  className,
  type = 'button',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      className={cn(buttonVariants({ variant, size, className }))}
      aria-busy={loading || undefined}
      {...(!asChild ? { type, disabled: disabled || loading } : {})}
      {...props}
    >
      {loading && !asChild ? (
        <>
          <BrandLoader variant="compact" />
          <span>{children}</span>
        </>
      ) : (
        children
      )}
    </Component>
  );
}

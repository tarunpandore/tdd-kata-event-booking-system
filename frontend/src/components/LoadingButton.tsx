import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  pending?: boolean;
  pendingLabel?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<LoadingButtonProps['variant']>, string> = {
  primary:
    'bg-brand-600 text-white hover:bg-brand-700 active:scale-[0.99] disabled:bg-ink-100 disabled:text-ink-300',
  secondary:
    'border border-line bg-card text-ink-900 hover:bg-paper active:scale-[0.99] disabled:text-ink-300',
  danger:
    'bg-danger-600 text-white hover:bg-danger-600/90 active:scale-[0.99] disabled:bg-ink-100 disabled:text-ink-300',
  ghost:
    'text-ink-700 hover:bg-ink-100/70 disabled:text-ink-300',
};

export function LoadingButton({
  pending = false,
  pendingLabel,
  variant = 'primary',
  disabled,
  children,
  className = '',
  type = 'button',
  ...rest
}: LoadingButtonProps) {
  const isDisabled = Boolean(disabled || pending);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={pending}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] px-4 py-2.5 text-sm font-semibold transition-all duration-150 ease-out cursor-pointer disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  );
}

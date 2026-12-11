import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type BannerVariant = 'error' | 'warning' | 'info' | 'success';

interface BannerProps {
  variant: BannerVariant;
  children: ReactNode;
  className?: string;
}

const STYLES: Record<BannerVariant, string> = {
  error: 'border-danger-600/30 bg-danger-600/5 text-danger-600',
  warning: 'border-warning-600/30 bg-warning-600/5 text-warning-600',
  info: 'border-brand-600/25 bg-brand-50 text-brand-700',
  success: 'border-success-600/30 bg-success-600/5 text-success-600',
};

const ICONS: Record<BannerVariant, typeof Info> = {
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2,
};

export function Banner({ variant, children, className = '' }: BannerProps) {
  const Icon = ICONS[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-sm ${STYLES[variant]} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="flex-1 text-ink-900">{children}</div>
    </div>
  );
}

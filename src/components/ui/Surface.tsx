import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ToastMessage } from '../../context/AppContext';

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-[#FFFFFF] border border-[#E6DDD3] rounded-lg ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6DDD3]">
      <div className="space-y-1">
        <h1 className="text-[28px] sm:text-[32px] leading-tight font-semibold tracking-tight text-[#1F191C]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#5F5358] max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-[#7A3B48] text-white hover:bg-[#5F2C37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A3B48] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md bg-[#FFFFFF] text-[#1F191C] border border-[#D6C9BC] hover:bg-[#F2EDE6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A3B48] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md bg-[#FCEEEE] text-[#9B2C2C] border border-[#EBCACA] hover:bg-[#F7DFDF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B2C2C] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-[#5F5358]">{label}</span>
      {children}
      {hint && !error && <span className="block text-xs text-[#7E7176]">{hint}</span>}
      {error && <span className="block text-xs text-[#9B2C2C]">{error}</span>}
    </label>
  );
}

export const inputClass =
  'w-full px-3 py-2 text-sm rounded-md bg-[#FFFFFF] border border-[#D6C9BC] text-[#1F191C] placeholder:text-[#968A8E] focus:outline-none focus:border-[#7A3B48] focus:ring-2 focus:ring-[#7A3B48]/15 disabled:bg-[#F2EDE6] disabled:text-[#7E7176]';

export function StaffAvatar({
  src,
  name,
  initials,
  size = 'md',
}: {
  src?: string;
  name: string;
  initials: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const dims =
    size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-base' : 'w-10 h-10 text-xs';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dims} rounded-full object-cover object-top shrink-0 border border-[#E6DDD3] bg-[#F2EDE6]`}
      />
    );
  }
  return (
    <div
      aria-label={name}
      className={`${dims} rounded-full bg-[#F2EDE6] text-[#5F5358] font-medium flex items-center justify-center shrink-0 border border-[#E6DDD3]`}
    >
      {initials}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F191C]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bp-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-[#FFFFFF] border border-[#E6DDD3] rounded-lg shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E6DDD3] shrink-0">
          <div>
            <h2 id="bp-modal-title" className="text-2xl font-semibold text-[#1F191C] leading-tight">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-[#5F5358] mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-[#5F5358] hover:text-[#1F191C] hover:bg-[#F2EDE6] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center space-y-3">
      <p className="text-base font-medium text-[#1F191C]">{title}</p>
      <p className="text-sm text-[#5F5358] max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))]"
    >
      {toasts.map((t) => {
        const toneText =
          t.tone === 'error'
            ? 'text-[#9B2C2C]'
            : t.tone === 'success'
            ? 'text-[#2C5E49]'
            : t.tone === 'warning'
            ? 'text-[#8A5312]'
            : 'text-[#1F191C]';
        return (
          <div
            key={t.id}
            className="flex items-start justify-between gap-3 px-4 py-3 bg-[#FFFFFF] border border-[#D6C9BC] rounded-lg shadow-lg"
          >
            <div className="min-w-0">
              <p className={`text-sm font-medium ${toneText}`}>{t.title}</p>
              {t.detail && <p className="text-xs text-[#5F5358] mt-0.5 leading-relaxed">{t.detail}</p>}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 text-[#7E7176] hover:text-[#1F191C] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

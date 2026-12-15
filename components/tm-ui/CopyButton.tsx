'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from './I18nProvider';
import { cn } from '@/lib/utils';

async function writeToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is restricted (e.g. iframe)
  }
  try {
    if (typeof document !== 'undefined') {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    }
  } catch {
    return false;
  }
  return false;
}

export interface CopyButtonProps {
  value: string | number | null | undefined;
  /** Optional field label shown in tooltip & toast, e.g. "SKU", "Số điện thoại" */
  label?: string;
  size?: 'xs' | 'sm';
  /** Keep icon subtle until parent `.group/copy` (or `.group`) is hovered on desktop */
  revealOnHover?: boolean;
  /** Suppress toast notification (still shows Check icon + tooltip feedback) */
  silent?: boolean;
  className?: string;
}

export function CopyButton({
  value,
  label,
  size = 'xs',
  revealOnHover = false,
  silent = false,
  className,
}: CopyButtonProps) {
  const { t } = useI18n();
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const text = value !== undefined && value !== null ? String(value).trim() : '';
  if (!text) return null;

  const tooltipText = copied
    ? t('copyCopiedTooltip')
    : label
      ? `${t('copyFieldPrefix')} ${label}`
      : t('copyTooltip');

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const ok = await writeToClipboard(text);
    if (!ok) {
      toast.error(t('copyFailedToast'));
      return;
    }
    setCopied(true);
    if (!silent) {
      const preview = text.length > 48 ? `${text.slice(0, 45)}…` : text;
      toast.success(label ? `${t('copyCopiedPrefix')} ${label}: ${preview}` : `${t('copyCopiedPrefix')}: ${preview}`);
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={(e) => void handleCopy(e)}
          aria-label={tooltipText}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-md border border-transparent font-normal transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500/50',
            size === 'xs' ? 'h-5 w-5' : 'h-6 w-6',
            copied
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'text-slate-400 hover:border-[var(--tm-hairline-strong)] hover:bg-[var(--tm-surface-subtle)] hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200',
            revealOnHover &&
              !copied &&
              'opacity-65 sm:opacity-0 sm:group-hover/copy:opacity-100 sm:group-hover:opacity-100 focus-visible:opacity-100',
            className
          )}
        >
          {copied ? (
            <Check className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          ) : (
            <Copy className={size === 'xs' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{tooltipText}</TooltipContent>
    </Tooltip>
  );
}

export interface CopyableTextProps {
  value: string | number | null | undefined;
  displayValue?: React.ReactNode;
  label?: string;
  mono?: boolean;
  size?: 'xs' | 'sm';
  revealOnHover?: boolean;
  truncate?: boolean;
  fallback?: React.ReactNode;
  className?: string;
  textClassName?: string;
}

export function CopyableText({
  value,
  displayValue,
  label,
  mono = true,
  size = 'xs',
  revealOnHover = false,
  truncate = true,
  fallback = '—',
  className,
  textClassName,
}: CopyableTextProps) {
  const text = value !== undefined && value !== null ? String(value).trim() : '';
  if (!text) {
    return <span className={cn('text-slate-400 dark:text-slate-500', textClassName)}>{fallback}</span>;
  }

  return (
    <span
      className={cn(
        'group/copy inline-flex min-w-0 max-w-full items-center gap-1',
        className
      )}
    >
      <span
        className={cn(
          mono && 'font-mono tabular-nums',
          truncate && 'truncate',
          textClassName
        )}
      >
        {displayValue ?? text}
      </span>
      <CopyButton
        value={text}
        label={label}
        size={size}
        revealOnHover={revealOnHover}
      />
    </span>
  );
}

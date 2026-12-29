'use client';

import * as React from 'react';
import { z } from 'zod';
import { cn } from '@/lib/utils';

const BASE_TEXTAREA_CLASS =
  'flex min-h-[76px] max-h-[260px] w-full resize-y overflow-y-auto rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:placeholder:text-slate-500';

export interface AppTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  showCount?: boolean;
  zodSchema?: z.ZodType<string>;
}

export const AppTextarea = React.forwardRef<HTMLTextAreaElement, AppTextareaProps>(
  (
    {
      className,
      value,
      defaultValue,
      maxLength,
      minLength,
      required,
      showCount = false,
      zodSchema,
      onChange,
      onBlur,
      ...props
    },
    ref
  ) => {
    const shouldShowCount = Boolean(showCount && typeof maxLength === 'number');
    const [internalLen, setInternalLen] = React.useState<number>(() => {
      if (value !== undefined && value !== null) return String(value).length;
      if (defaultValue !== undefined && defaultValue !== null) return String(defaultValue).length;
      return 0;
    });
    const [zodError, setZodError] = React.useState<string>('');

    const currentLen =
      value !== undefined && value !== null ? String(value).length : internalLen;

    const shouldValidate = Boolean(zodSchema || required || minLength || typeof maxLength === 'number');

    const validateValue = React.useCallback(
      (raw: string, checkRequired: boolean) => {
        if (!shouldValidate) return;
        if (zodSchema) {
          const res = zodSchema.safeParse(raw);
          setZodError(res.success ? '' : res.error.issues[0]?.message || 'Invalid value');
          return;
        }
        let schema = z.string();
        if (typeof maxLength === 'number') {
          schema = schema.max(maxLength, `Tối đa ${maxLength} ký tự`);
        }
        if (checkRequired && required) {
          schema = schema.min(1, 'Trường này không được để trống');
        } else if (minLength && raw.length > 0) {
          schema = schema.min(minLength, `Tối thiểu ${minLength} ký tự`);
        }
        const res = schema.safeParse(raw);
        setZodError(res.success ? '' : res.error.issues[0]?.message || 'Giá trị không hợp lệ');
      },
      [maxLength, minLength, required, shouldValidate, zodSchema]
    );

    const textareaEl = (
      <textarea
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        minLength={minLength}
        required={required}
        aria-invalid={Boolean(zodError) || undefined}
        onChange={(e) => {
          if (shouldShowCount) setInternalLen(e.target.value.length);
          if (shouldValidate) validateValue(e.target.value, false);
          onChange?.(e);
        }}
        onBlur={(e) => {
          if (shouldValidate) validateValue(e.target.value, true);
          onBlur?.(e);
        }}
        className={cn(
          BASE_TEXTAREA_CLASS,
          className,
          zodError && '!border-rose-500 focus:!border-rose-500'
        )}
        {...props}
      />
    );

    const showFooter = Boolean(zodError || shouldShowCount);
    if (!showFooter) {
      return textareaEl;
    }

    const effectiveMax = maxLength ?? 0;
    const ratio = effectiveMax > 0 ? currentLen / effectiveMax : 0;

    return (
      <div className="w-full">
        {textareaEl}
        <div className="mt-1 flex items-center justify-between gap-2 px-0.5">
          <span className="truncate text-[10px] text-rose-500">{zodError}</span>
          {shouldShowCount && (
            <span
              className={cn(
                'shrink-0 font-mono text-[10px] tabular-nums',
                zodError || ratio >= 1
                  ? 'text-rose-500'
                  : ratio >= 0.85
                    ? 'text-amber-500'
                    : 'text-slate-400 dark:text-slate-500'
              )}
            >
              {currentLen}/{effectiveMax}
            </span>
          )}
        </div>
      </div>
    );
  }
);
AppTextarea.displayName = 'AppTextarea';

'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';
import { cn } from '@/lib/utils';

const NON_BOX_TYPES = new Set([
  'checkbox',
  'radio',
  'file',
  'hidden',
  'color',
  'range',
]);

const NON_TEXT_TYPES = new Set([
  'checkbox',
  'radio',
  'file',
  'hidden',
  'search',
  'number',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
  'color',
  'range',
]);

const BASE_INPUT_CLASS =
  'flex h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:placeholder:text-slate-500';

export interface AppInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  showCount?: boolean;
  zodSchema?: z.ZodType<string>;
  startAdornment?: React.ReactNode;
  endAdornment?: React.ReactNode;
  wrapperClassName?: string;
}

export const AppInput = React.forwardRef<HTMLInputElement, AppInputProps>(
  (
    {
      className,
      wrapperClassName,
      type = 'text',
      value,
      defaultValue,
      maxLength,
      minLength,
      required,
      showCount = false,
      zodSchema,
      startAdornment,
      endAdornment,
      onChange,
      onBlur,
      ...props
    },
    ref
  ) => {
    const isBoxInput = !NON_BOX_TYPES.has(type) && !className?.includes('sr-only');
    const isTextLike = !NON_TEXT_TYPES.has(type);
    const shouldShowCount = Boolean(showCount && isTextLike && typeof maxLength === 'number');

    const [internalLen, setInternalLen] = React.useState<number>(() => {
      if (value !== undefined && value !== null) return String(value).length;
      if (defaultValue !== undefined && defaultValue !== null) return String(defaultValue).length;
      return 0;
    });
    const [zodError, setZodError] = React.useState<string>('');

    const currentLen =
      value !== undefined && value !== null ? String(value).length : internalLen;

    const shouldValidate = Boolean(
      isTextLike &&
        (zodSchema || required || minLength || typeof maxLength === 'number' || type === 'email')
    );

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
        if (type === 'email' && raw.trim().length > 0) {
          schema = schema.email('Email không hợp lệ');
        }

        const res = schema.safeParse(raw);
        setZodError(res.success ? '' : res.error.issues[0]?.message || 'Giá trị không hợp lệ');
      },
      [maxLength, minLength, required, shouldValidate, type, zodSchema]
    );

    const hasAdornments = Boolean(startAdornment || endAdornment);
    const { outerMarginClasses, innerClasses } = React.useMemo(() => {
      if (!hasAdornments || !className) {
        return { outerMarginClasses: '', innerClasses: className };
      }
      const margins: string[] = [];
      const rest: string[] = [];
      for (const token of className.split(/\s+/).filter(Boolean)) {
        if (/^-?m[trblxy]?-/.test(token)) {
          margins.push(token);
        } else {
          rest.push(token);
        }
      }
      return { outerMarginClasses: margins.join(' '), innerClasses: rest.join(' ') };
    }, [className, hasAdornments]);

    const inputClasses = cn(
      isBoxInput && BASE_INPUT_CLASS,
      innerClasses,
      startAdornment && 'pl-9',
      endAdornment && 'pr-9',
      zodError && '!border-rose-500 focus:!border-rose-500'
    );

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (shouldShowCount) setInternalLen(e.target.value.length);
      if (shouldValidate) validateValue(e.target.value, false);
      onChange?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      if (shouldValidate) validateValue(e.target.value, true);
      onBlur?.(e);
    };

    const inputEl = (
      <input
        ref={ref}
        type={type}
        value={value}
        defaultValue={defaultValue}
        maxLength={maxLength}
        minLength={minLength}
        required={required}
        aria-invalid={Boolean(zodError) || undefined}
        onChange={handleChange}
        onBlur={handleBlur}
        className={inputClasses}
        {...props}
      />
    );

    const showFooter = Boolean(zodError || shouldShowCount);

    if (!hasAdornments && !showFooter) {
      return inputEl;
    }

    const inputWithAdornments = hasAdornments ? (
      <div
        className={cn(
          'relative flex w-full items-center',
          !showFooter && outerMarginClasses,
          !showFooter && wrapperClassName
        )}
      >
        {startAdornment && (
          <div className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center text-slate-400">
            {startAdornment}
          </div>
        )}
        {inputEl}
        {endAdornment && (
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
            {endAdornment}
          </div>
        )}
      </div>
    ) : (
      inputEl
    );

    if (!showFooter) {
      return inputWithAdornments;
    }

    const effectiveMax = maxLength ?? 0;
    const ratio = effectiveMax > 0 ? currentLen / effectiveMax : 0;

    return (
      <div className={cn('w-full', outerMarginClasses, wrapperClassName)}>
        {inputWithAdornments}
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
AppInput.displayName = 'AppInput';

export type AppPasswordInputProps = Omit<AppInputProps, 'type' | 'endAdornment'>;

export const AppPasswordInput = React.forwardRef<HTMLInputElement, AppPasswordInputProps>(
  ({ className, ...props }, ref) => {
    const [revealed, setRevealed] = React.useState(false);

    return (
      <AppInput
        ref={ref}
        type={revealed ? 'text' : 'password'}
        className={className}
        endAdornment={
          <button
            type="button"
            tabIndex={-1}
            aria-label={revealed ? 'Hide value' : 'Show value'}
            onClick={() => setRevealed((prev) => !prev)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-600 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        }
        {...props}
      />
    );
  }
);
AppPasswordInput.displayName = 'AppPasswordInput';

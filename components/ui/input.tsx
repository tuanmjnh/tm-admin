'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { z } from 'zod';
import { cn } from '@/lib/utils';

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

export interface AppInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  showCount?: boolean;
  zodSchema?: z.ZodType<string>;
  endAdornment?: React.ReactNode;
}

export const AppInput = React.forwardRef<HTMLInputElement, AppInputProps>(
  (
    {
      className,
      type = 'text',
      value,
      defaultValue,
      maxLength,
      minLength,
      required,
      showCount,
      zodSchema,
      endAdornment,
      onChange,
      onBlur,
      ...props
    },
    ref
  ) => {
    const isTextLike = !NON_TEXT_TYPES.has(type);
    const shouldShowCount = showCount ?? isTextLike;
    const effectiveMax = maxLength ?? (type === 'password' ? 128 : type === 'tel' ? 32 : 160);

    const [internalLen, setInternalLen] = React.useState<number>(() => {
      if (value !== undefined && value !== null) return String(value).length;
      if (defaultValue !== undefined && defaultValue !== null) return String(defaultValue).length;
      return 0;
    });
    const [zodError, setZodError] = React.useState<string>('');

    const currentLen =
      value !== undefined && value !== null ? String(value).length : internalLen;

    const validateValue = React.useCallback(
      (raw: string, checkRequired: boolean) => {
        if (!isTextLike) return;
        if (zodSchema) {
          const res = zodSchema.safeParse(raw);
          setZodError(res.success ? '' : res.error.issues[0]?.message || 'Invalid value');
          return;
        }

        let schema = z.string().max(effectiveMax, `Tối đa ${effectiveMax} ký tự`);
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
      [effectiveMax, isTextLike, minLength, required, type, zodSchema]
    );

    if (!shouldShowCount) {
      if (!endAdornment) {
        return (
          <input
            ref={ref}
            type={type}
            value={value}
            defaultValue={defaultValue}
            maxLength={maxLength}
            minLength={minLength}
            required={required}
            onChange={onChange}
            onBlur={onBlur}
            className={className}
            {...props}
          />
        );
      }
      return (
        <div className="relative flex w-full items-center">
          <input
            ref={ref}
            type={type}
            value={value}
            defaultValue={defaultValue}
            maxLength={maxLength}
            minLength={minLength}
            required={required}
            onChange={onChange}
            onBlur={onBlur}
            className={cn(className, 'pr-10')}
            {...props}
          />
          <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
            {endAdornment}
          </div>
        </div>
      );
    }

    const ratio = effectiveMax > 0 ? currentLen / effectiveMax : 0;

    return (
      <div className="w-full">
        <div className="relative flex w-full items-center">
          <input
            ref={ref}
            type={type}
            value={value}
            defaultValue={defaultValue}
            maxLength={effectiveMax}
            minLength={minLength}
            required={required}
            aria-invalid={Boolean(zodError) || undefined}
            onChange={(e) => {
              setInternalLen(e.target.value.length);
              validateValue(e.target.value, false);
              onChange?.(e);
            }}
            onBlur={(e) => {
              validateValue(e.target.value, true);
              onBlur?.(e);
            }}
            className={cn(
              className,
              endAdornment && 'pr-10',
              zodError && '!border-rose-500 focus:!border-rose-500'
            )}
            {...props}
          />
          {endAdornment && (
            <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
              {endAdornment}
            </div>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 px-0.5">
          <span className="truncate text-[10px] text-rose-500">{zodError}</span>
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

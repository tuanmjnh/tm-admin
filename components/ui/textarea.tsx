'use client';

import * as React from 'react';
import { z } from 'zod';
import { cn } from '@/lib/utils';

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
      maxLength = 2000,
      minLength,
      required,
      showCount = true,
      zodSchema,
      onChange,
      onBlur,
      ...props
    },
    ref
  ) => {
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
        if (zodSchema) {
          const res = zodSchema.safeParse(raw);
          setZodError(res.success ? '' : res.error.issues[0]?.message || 'Invalid value');
          return;
        }
        let schema = z.string().max(maxLength, `Tối đa ${maxLength} ký tự`);
        if (checkRequired && required) {
          schema = schema.min(1, 'Trường này không được để trống');
        } else if (minLength && raw.length > 0) {
          schema = schema.min(minLength, `Tối thiểu ${minLength} ký tự`);
        }
        const res = schema.safeParse(raw);
        setZodError(res.success ? '' : res.error.issues[0]?.message || 'Giá trị không hợp lệ');
      },
      [maxLength, minLength, required, zodSchema]
    );

    const ratio = maxLength > 0 ? currentLen / maxLength : 0;

    return (
      <div className="w-full">
        <textarea
          ref={ref}
          value={value}
          defaultValue={defaultValue}
          maxLength={maxLength}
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
            zodError && '!border-rose-500 focus:!border-rose-500'
          )}
          {...props}
        />
        {showCount && (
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
              {currentLen}/{maxLength}
            </span>
          </div>
        )}
      </div>
    );
  }
);
AppTextarea.displayName = 'AppTextarea';

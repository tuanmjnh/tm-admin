'use client';

import React from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import type { ContentLanguage } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  RadixDropdownMenu,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useI18n } from './I18nProvider';

export interface EditLocaleDropdownProps {
  value: string;
  languages: ContentLanguage[];
  onChange: (code: string) => void;
  filledMap?: Record<string, boolean>;
  side?: 'top' | 'bottom';
  align?: 'start' | 'end';
  className?: string;
}

export function EditLocaleDropdown({
  value,
  languages,
  onChange,
  filledMap,
  side = 'bottom',
  align = 'end',
  className,
}: EditLocaleDropdownProps) {
  const { t } = useI18n();
  const activeLang = languages.find((l) => l.code === value);
  const label = t('editContentLocaleLabel');
  const currentCode = (activeLang?.code ?? value).toUpperCase();
  const hasFilledMap = Boolean(filledMap);
  const currentFilled = filledMap ? Boolean(filledMap[value]) : false;

  return (
    <RadixDropdownMenu>
      <RadixDropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${label}: ${activeLang?.nativeName ?? currentCode}`}
          title={label}
          className={cn(
            'h-7 shrink-0 gap-1 rounded-md px-2 font-mono text-[11px] font-normal uppercase',
            className
          )}
        >
          <Globe className="h-3.5 w-3.5 opacity-75" />
          <span>{currentCode}</span>
          {hasFilledMap && (
            <span
              aria-hidden="true"
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                currentFilled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
              )}
            />
          )}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </RadixDropdownMenuTrigger>
      <RadixDropdownMenuContent side={side} align={align} className="min-w-[10.5rem]">
        {languages.map((lang) => {
          const isActive = lang.code === value;
          const isFilled = filledMap ? Boolean(filledMap[lang.code]) : false;
          return (
            <RadixDropdownMenuItem
              key={lang.code}
              onSelect={() => onChange(lang.code)}
              className={cn(
                'justify-between font-normal',
                isActive && 'bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-6 shrink-0 font-mono text-[11px] uppercase">
                  {lang.code}
                </span>
                <span className="truncate">{lang.nativeName || lang.name}</span>
              </span>
              <span className="ml-2 flex shrink-0 items-center gap-1.5">
                {hasFilledMap && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      isFilled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                    )}
                  />
                )}
                {isActive && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300" />}
              </span>
            </RadixDropdownMenuItem>
          );
        })}
      </RadixDropdownMenuContent>
    </RadixDropdownMenu>
  );
}

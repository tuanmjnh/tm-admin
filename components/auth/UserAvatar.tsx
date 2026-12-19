'use client';

import React from 'react';
import { User } from 'lucide-react';
import { getInitials } from '@/lib/profileValidation';
import { cn } from '@/lib/utils';
import { SmartImage } from '@/components/tm-ui/SmartImage';

export interface UserAvatarProps {
  src?: string | null;
  displayName?: string | null;
  email?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  zoomable?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-10 w-10 text-xs',
  xl: 'h-16 w-16 text-base',
};

/**
 * Reusable circular user avatar powered by SmartImage (URL sanitization,
 * responsive preset, graceful fallback) with display-name initials fallback.
 */
export function UserAvatar({
  src,
  displayName,
  email,
  size = 'md',
  zoomable = false,
  className,
}: UserAvatarProps) {
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const initials = getInitials(displayName, email);
  const alt = (displayName || email || 'Avatar').trim();

  if (cleanSrc) {
    return (
      <div
        className={cn(
          'relative shrink-0 overflow-hidden rounded-full border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]',
          SIZE_CLASSES[size],
          className
        )}
      >
        <SmartImage
          src={cleanSrc}
          alt={alt}
          preset="thumb"
          fit="cover"
          zoomable={zoomable}
          showZoomHint={false}
          containerClassName="h-full w-full"
          fallbackIcon={
            initials ? (
              <span className="font-display font-medium text-indigo-600 dark:text-indigo-300">
                {initials}
              </span>
            ) : (
              <User className="h-1/2 w-1/2 text-slate-400" />
            )
          }
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-indigo-500/15 font-display font-medium text-indigo-600 dark:text-indigo-300',
        SIZE_CLASSES[size],
        className
      )}
    >
      {initials || <User className="h-1/2 w-1/2" />}
    </div>
  );
}

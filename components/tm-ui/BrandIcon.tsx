'use client';

import React from 'react';
import { useBrand } from './BrandProvider';

export type BrandIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CONFIG: Record<
  BrandIconSize,
  { px: number; boxClass: string; radiusClass: string }
> = {
  xs: { px: 20, boxClass: 'h-5 w-5', radiusClass: 'rounded-[5px]' },
  sm: { px: 24, boxClass: 'h-6 w-6', radiusClass: 'rounded-[6px]' },
  md: { px: 32, boxClass: 'h-8 w-8', radiusClass: 'rounded-[8px]' },
  lg: { px: 44, boxClass: 'h-11 w-11', radiusClass: 'rounded-[11px]' },
  xl: { px: 72, boxClass: 'h-[72px] w-[72px]', radiusClass: 'rounded-[18px]' },
};

interface BrandIconProps {
  size?: BrandIconSize;
  glow?: boolean;
  src?: string;
  alt?: string;
  className?: string;
}

export function BrandIcon({
  size = 'sm',
  glow = false,
  src,
  alt,
  className = '',
}: BrandIconProps) {
  const { brand, assets } = useBrand();
  const cfg = SIZE_CONFIG[size];
  const resolvedSrc = src || assets.logo;
  const resolvedAlt = alt || brand.shortName || brand.name;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-slate-900 ring-1 ring-white/15 ${cfg.boxClass} ${cfg.radiusClass} ${
        glow ? 'shadow-[0_0_30px_rgba(79,70,229,0.38)]' : 'shadow-sm'
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolvedSrc}
        alt={resolvedAlt}
        width={cfg.px}
        height={cfg.px}
        decoding="async"
        fetchPriority={size === 'xl' || size === 'lg' ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        className="h-full w-full object-contain select-none"
      />
    </span>
  );
}

'use client';

import * as React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export const RadixDropdownMenu = DropdownMenuPrimitive.Root;
export const RadixDropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export const RadixDropdownMenuContent = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'glass-panel surface-solid z-50 min-w-[11rem] overflow-hidden p-1.5 shadow-xl outline-none',
        className
      )}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
));
RadixDropdownMenuContent.displayName = DropdownMenuPrimitive.Content.displayName;

export const RadixDropdownMenuItem = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    danger?: boolean;
  }
>(({ className, danger, ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(
      'flex h-8 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium outline-none select-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40',
      danger
        ? 'text-rose-600 focus:bg-rose-50 dark:text-rose-400 dark:focus:bg-rose-500/12'
        : 'text-slate-700 focus:bg-[var(--tm-surface-subtle)] focus:text-slate-900 dark:text-slate-200 dark:focus:text-white',
      className
    )}
    {...props}
  />
));
RadixDropdownMenuItem.displayName = DropdownMenuPrimitive.Item.displayName;

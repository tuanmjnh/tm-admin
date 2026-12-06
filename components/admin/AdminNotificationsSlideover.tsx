'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { Button } from '@/components/ui/button';
import type { NotificationItem } from './types';

interface AdminNotificationsSlideoverProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onToggleRead: (item: NotificationItem) => void;
  onViewAll: () => void;
}

export function AdminNotificationsSlideover({
  open,
  onClose,
  notifications,
  unreadCount,
  onMarkAllRead,
  onToggleRead,
  onViewAll,
}: AdminNotificationsSlideoverProps) {
  const { t } = useI18n();

  return (
    <ResponsiveSlideover
      open={open}
      onClose={onClose}
      title={t('notificationsTitle')}
      description={
        unreadCount > 0
          ? `${unreadCount} ${t('notiUnreadOnly').toLowerCase()}`
          : t('notificationsSubtitle')
      }
      size="sm"
      footer={
        <>
          {unreadCount > 0 && (
            <Button variant="outline" size="md" onClick={onMarkAllRead}>
              {t('actionMarkAllRead')}
            </Button>
          )}
          <Button size="md" onClick={onViewAll}>
            {t('viewAll')}
          </Button>
        </>
      }
    >
      {notifications.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          {t('notiEmpty')}
        </div>
      ) : (
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {notifications.slice(0, 8).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggleRead(item)}
              className="flex w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                  item.read
                    ? 'bg-slate-300 dark:bg-slate-700'
                    : item.severity === 'warning'
                      ? 'bg-amber-500'
                      : item.severity === 'success'
                        ? 'bg-emerald-500'
                        : 'bg-indigo-500'
                )}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'text-xs font-medium',
                    item.read
                      ? 'text-slate-600 dark:text-slate-400'
                      : 'text-slate-900 dark:text-slate-100'
                  )}
                >
                  {item.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {item.message}
                </p>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                  {item.actor} · {item.createdAt}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </ResponsiveSlideover>
  );
}

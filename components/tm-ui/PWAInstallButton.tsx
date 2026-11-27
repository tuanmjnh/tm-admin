'use client';

import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useI18n } from './I18nProvider';
import { useOnlineStatus, usePWAInstall } from './usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { locale } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>
          {locale === 'vi'
            ? 'Đang chạy ở chế độ ứng dụng cài đặt (Standalone)'
            : 'Running as installed standalone app'}
        </span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{locale === 'vi' ? 'Cài đặt ứng dụng TM-Admin' : 'Install TM-Admin App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white/80 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>{locale === 'vi' ? 'Hướng dẫn cài đặt trên iPhone / iPad' : 'Install on iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/10 dark:bg-[#11151f]">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {locale === 'vi' ? 'Cài đặt trên iPhone / iPad' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Share className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span>
                    {locale === 'vi'
                      ? '1. Chạm biểu tượng Chia sẻ (Share) trên thanh công cụ Safari.'
                      : '1. Tap the Share button in the Safari toolbar.'}
                  </span>
                </li>
                <li>
                  {locale === 'vi'
                    ? '2. Cuộn xuống và chọn "Thêm vào Màn hình chính" (Add to Home Screen).'
                    : '2. Scroll down and select "Add to Home Screen".'}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[38px] w-full rounded-lg bg-slate-100 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15"
              >
                {locale === 'vi' ? 'Đã hiểu' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (compact) return null;

  return (
    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
      {locale === 'vi'
        ? 'Mở TM-Admin trực tiếp trên Chrome, Edge hoặc Safari (iOS) để cài đặt biểu tượng ứng dụng lên màn hình chính.'
        : 'Open TM-Admin in Chrome, Edge, or Safari (iOS) to install the desktop or mobile shortcut.'}
    </p>
  );
}

export function OfflineIndicator() {
  const { locale } = useI18n();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>
        {locale === 'vi'
          ? 'Đang ngoại tuyến — Một số thay đổi cần kết nối mạng để đồng bộ.'
          : 'Offline mode — Reconnect to sync changes with the server.'}
      </span>
    </div>
  );
}

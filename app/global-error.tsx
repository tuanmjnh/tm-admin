'use client';

import React, { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

function getPreferredLang(): 'vi' | 'en' {
  try {
    const saved =
      window.localStorage.getItem('tm_admin_locale') ||
      window.localStorage.getItem('tm_locale');
    if (saved === 'vi' || saved === 'en') return saved;
    if (navigator.language?.toLowerCase().startsWith('vi')) return 'vi';
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return 'en';
}

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const lang = useSyncExternalStore<'vi' | 'en'>(
    noopSubscribe,
    getPreferredLang,
    () => 'en'
  );
  const isVi = lang === 'vi';

  return (
    <html lang={lang} className="dark">
      <body className="flex min-h-dvh items-center justify-center bg-[#0b101d] p-6 font-sans text-slate-100 antialiased">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111827] p-6 shadow-sm">
          <h1 className="text-sm font-medium text-white">
            {isVi ? 'Không thể tải phiên làm việc' : 'Unable to load workspace'}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            {isVi
              ? 'Kết nối trình duyệt hoặc gói giao diện vừa bị gián đoạn. Vui lòng thử lại hoặc tải lại trang để tiếp tục.'
              : 'Your browser connection or UI bundle was interrupted. Please try again or reload the page to continue.'}
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-8 items-center rounded-md border border-white/15 px-3 text-xs font-normal text-slate-200 hover:bg-white/10"
            >
              {isVi ? 'Tải lại trang' : 'Reload page'}
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex h-8 items-center rounded-md bg-indigo-600 px-3 text-xs font-normal text-white hover:bg-indigo-500"
            >
              {isVi ? 'Thử lại' : 'Try again'}
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}

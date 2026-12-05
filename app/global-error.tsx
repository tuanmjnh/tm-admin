'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="vi" className="dark">
      <body className="flex min-h-dvh items-center justify-center bg-[#0b101d] p-6 font-sans text-slate-100 antialiased">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#111827] p-6 shadow-sm">
          <h1 className="text-sm font-medium text-white">Không thể tải phiên làm việc</h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            Kết nối trình duyệt hoặc gói giao diện vừa bị gián đoạn. Vui lòng thử lại hoặc tải lại
            trang để tiếp tục.
          </p>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-8 items-center rounded-md border border-white/15 px-3 text-xs font-normal text-slate-200 hover:bg-white/10"
            >
              Tải lại trang
            </button>
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex h-8 items-center rounded-md bg-indigo-600 px-3 text-xs font-normal text-white hover:bg-indigo-500"
            >
              Thử lại
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}

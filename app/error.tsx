'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error digest for debugging without exposing internal stack traces in UI
    console.error('[TM-Admin ErrorBoundary]', error?.digest || error?.message);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--tm-surface-canvas,#0b101d)] p-6 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-md rounded-xl border border-[var(--tm-hairline,rgba(148,163,184,0.2))] bg-[var(--tm-surface-card,#111827)] p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-amber-500">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-medium text-slate-900 dark:text-white">
              Đã xảy ra lỗi hiển thị tạm thời
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Một thành phần trên màn hình gặp sự cố kết nối hoặc tải dữ liệu. Dữ liệu trên máy chủ
              vẫn an toàn — bấm thử lại để khôi phục ngay.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
            className="h-8 rounded-md font-normal"
          >
            Tải lại trang
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => reset()}
            className="h-8 rounded-md font-normal"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử lại</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

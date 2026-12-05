'use client';

import React from 'react';

export function ViewLoadingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1600px] animate-pulse space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-5 w-44 rounded-md bg-[var(--tm-surface-subtle)]" />
          <div className="h-3.5 w-64 rounded-md bg-[var(--tm-surface-subtle)]/70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-24 rounded-md bg-[var(--tm-surface-subtle)]" />
          <div className="h-8 w-28 rounded-md bg-[var(--tm-surface-subtle)]" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-24 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-4"
          >
            <div className="h-3 w-20 rounded bg-[var(--tm-surface-subtle)]" />
            <div className="mt-4 h-6 w-28 rounded bg-[var(--tm-surface-subtle)]" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-4">
        <div className="space-y-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-11 rounded-lg bg-[var(--tm-surface-subtle)]/60"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

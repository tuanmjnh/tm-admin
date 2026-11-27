'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BrandIcon } from './BrandIcon';
import { useBrand } from './BrandProvider';
import { useI18n } from './I18nProvider';

interface AppLoadingScreenProps {
  variant?: 'splash' | 'module';
  phase?: 'bundle' | 'workspace';
  label?: string;
}

const SYNC_MODULES = [
  { labelVi: 'Thương mại & POS', labelEn: 'Commerce & POS', color: 'bg-indigo-500', widths: ['38%', '76%', '54%'], delay: 0 },
  { labelVi: 'Kho vận & Chuỗi cung ứng', labelEn: 'Inventory & Supply', color: 'bg-cyan-400', widths: ['58%', '32%', '68%'], delay: 0.16 },
  { labelVi: 'CMS & Thương hiệu', labelEn: 'CMS & Branding', color: 'bg-violet-400', widths: ['72%', '46%', '62%'], delay: 0.32 },
];

export function AppLoadingScreen({
  variant = 'splash',
  phase = 'bundle',
  label,
}: AppLoadingScreenProps) {
  const { brand } = useBrand();
  const { locale } = useI18n();
  const [stepIndex, setStepIndex] = useState(phase === 'bundle' ? 0 : 1);

  const steps =
    locale === 'vi'
      ? [
          'Đang khởi tạo không gian quản trị...',
          'Đang đồng bộ nhận diện thương hiệu & phân quyền...',
          'Đang chuẩn bị dữ liệu vận hành...',
        ]
      : [
          'Initializing admin workspace...',
          'Syncing tenant brand & permissions...',
          'Preparing operational modules...',
        ];

  useEffect(() => {
    if (variant !== 'splash') return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % steps.length);
    }, 900);
    return () => window.clearInterval(timer);
  }, [variant, steps.length]);

  if (variant === 'module') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-4 px-6"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="flex flex-col items-center gap-3.5"
        >
          <div className="relative flex items-center justify-center">
            <motion.span
              aria-hidden="true"
              animate={{ rotate: 360 }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
              className="absolute -inset-2 rounded-[14px] border border-transparent border-t-indigo-500/80 border-r-cyan-400/40"
            />
            <BrandIcon size="md" glow />
          </div>

          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {label || (locale === 'vi' ? 'Đang tải phân hệ...' : 'Loading module...')}
            </span>
            <div className="h-[3px] w-36 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <motion.div
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-600 via-cyan-400 to-indigo-500"
                animate={{ x: ['-100%', '220%'] }}
                transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#0b1120] text-slate-100"
    >
      {/* Precision grid & brand key light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 40%, ${brand.primaryColor}33, transparent 54%), linear-gradient(to right, rgba(148, 163, 184, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.05) 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex w-full max-w-sm flex-col items-center px-6 text-center"
      >
        {/* Dual Orbital Rings + Floating Brand Icon */}
        <div className="relative mb-6 flex items-center justify-center">
          <motion.div
            aria-hidden="true"
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            className="absolute -inset-3.5 rounded-[26px] border border-indigo-500/20 border-t-cyan-400/85"
          />
          <motion.div
            aria-hidden="true"
            animate={{ rotate: -360 }}
            transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
            className="absolute -inset-5 rounded-[30px] border border-dashed border-indigo-400/15 border-b-indigo-400/50"
          />
          <motion.div
            aria-hidden="true"
            animate={{ scale: [1, 1.12, 1], opacity: [0.22, 0.48, 0.22] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -inset-6 rounded-[32px] bg-indigo-500/25 blur-2xl"
          />
          <motion.div
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <BrandIcon size="xl" glow />
          </motion.div>
        </div>

        {/* Brand Title & Tagline */}
        <h1 className="font-display text-xl font-bold tracking-tight text-white">
          {brand.name}
        </h1>
        <p className="mt-1.5 text-xs text-slate-400">{brand.tagline}</p>

        {/* Animated Multi-Module Sync Card */}
        <div
          aria-hidden="true"
          className="mt-7 w-full max-w-[280px] space-y-2.5 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-3.5 shadow-2xl backdrop-blur-md"
        >
          {SYNC_MODULES.map((mod, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-medium text-slate-400">
                <span>{locale === 'vi' ? mod.labelVi : mod.labelEn}</span>
                <motion.span
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.4, delay: mod.delay, repeat: Infinity }}
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                />
              </div>
              <div className="relative flex h-1.5 w-full items-center overflow-hidden rounded-full bg-slate-950/90">
                <motion.span
                  className={`h-full rounded-full ${mod.color}`}
                  animate={{
                    width: mod.widths,
                    opacity: [0.6, 1, 0.7],
                  }}
                  transition={{
                    duration: 1.8,
                    delay: mod.delay,
                    repeat: Infinity,
                    repeatType: 'mirror',
                    ease: 'easeInOut',
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Smooth Progress Rail */}
        <div className="mt-5 w-full max-w-[280px]">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-800">
            <motion.div
              className="h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-600 via-cyan-400 to-indigo-500"
              animate={{ x: ['-100%', '260%'] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
            />
          </div>

          <div className="mt-3 flex items-center justify-center gap-2 text-[11px] font-medium text-slate-400">
            <motion.span
              key={stepIndex}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              {label || steps[stepIndex]}
            </motion.span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

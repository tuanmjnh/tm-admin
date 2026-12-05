'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  checkSystemHealth,
  disposeAll,
  downloadChromeLocalModels,
  generateText,
  type ChromeAIAvailability,
  type ChromeAIDownloadProgress,
  type SystemHealthReport,
} from '@tuanmjnh/tm-chrome-ai';
import { getPreferChromeLocalAI, setPreferChromeLocalAI } from '@/lib/hybridAi';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

interface ChromeLocalAiCardProps {
  showToast: (msg: string) => void;
}

function toneForOverall(status: SystemHealthReport['overallStatus'] | null): StatusTone {
  if (status === 'READY') return 'success';
  if (status === 'NEEDS_DOWNLOAD') return 'warning';
  if (status === 'DOWNLOADING') return 'info';
  return 'neutral';
}

function toneForAvailability(avail: ChromeAIAvailability): StatusTone {
  if (avail === 'available') return 'success';
  if (avail === 'downloadable') return 'warning';
  if (avail === 'downloading') return 'info';
  return 'neutral';
}

export function ChromeLocalAiCard({ showToast }: ChromeLocalAiCardProps) {
  const { locale, t } = useI18n();
  const [report, setReport] = useState<SystemHealthReport | null>(null);
  const [checking, setChecking] = useState(true);
  const [preferLocal, setPreferLocal] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<ChromeAIDownloadProgress | null>(null);
  const [testing, setTesting] = useState(false);

  const runHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const next = await checkSystemHealth();
      setReport(next);
    } catch {
      setReport(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const storedPref = getPreferChromeLocalAI();
      if (!cancelled) setPreferLocal(storedPref);
      try {
        const next = await checkSystemHealth();
        if (!cancelled) setReport(next);
      } catch {
        if (!cancelled) setReport(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
      disposeAll();
    };
  }, []);

  const handleTogglePrefer = (checked: boolean) => {
    setPreferLocal(checked);
    setPreferChromeLocalAI(checked);
  };

  const handleDownloadModels = async () => {
    setDownloading(true);
    setDownloadProgress(null);
    try {
      await downloadChromeLocalModels({
        includeVietnameseTranslators: true,
        onProgress: (p) => setDownloadProgress(p),
      });
      await runHealthCheck();
      showToast(t('chromeAiToastDownloadDone'));
    } catch {
      showToast(t('chromeAiToastDownloadErr'));
      await runHealthCheck();
    } finally {
      setDownloading(false);
    }
  };

  const handleLocalTest = async () => {
    setTesting(true);
    try {
      const prompt =
        locale === 'vi'
          ? 'Trả lời ngắn gọn trong 1 câu: Chrome Built-in AI đã sẵn sàng.'
          : 'Reply in one short sentence: Chrome Built-in AI is ready.';
      const res = await generateText(prompt, {
        outputLanguage: locale === 'vi' ? 'vi' : 'en',
        temperature: 0.2,
      });
      if (res.content.trim()) {
        showToast(`${t('chromeAiToastTestOk')}: ${res.content.trim().slice(0, 90)}`);
      } else {
        showToast(t('chromeAiToastTestOk'));
      }
    } catch {
      showToast(t('chromeAiToastTestErr'));
    } finally {
      setTesting(false);
    }
  };

  const availabilityLabel = (avail: ChromeAIAvailability): string => {
    if (avail === 'available') return t('chromeAiStateAvailable');
    if (avail === 'downloadable') return t('chromeAiStateDownloadable');
    if (avail === 'downloading') return t('chromeAiStateDownloading');
    return t('chromeAiStateUnavailable');
  };

  const overallLabel = (() => {
    const st = report?.overallStatus;
    if (st === 'READY') return t('chromeAiStatusReady');
    if (st === 'NEEDS_DOWNLOAD') return t('chromeAiStatusNeedsDownload');
    if (st === 'DOWNLOADING') return t('chromeAiStatusDownloading');
    return t('chromeAiStatusUnsupported');
  })();

  const components: Array<{ id: string; label: string; availability: ChromeAIAvailability }> =
    report
      ? [
          {
            id: 'lm',
            label: t('chromeAiCompLanguageModel'),
            availability: report.tasks['language-model']?.availability ?? 'unavailable',
          },
          {
            id: 'vi-en',
            label: t('chromeAiCompViToEn'),
            availability: report.translatorPairs.viToEn,
          },
          {
            id: 'en-vi',
            label: t('chromeAiCompEnToVi'),
            availability: report.translatorPairs.enToVi,
          },
          {
            id: 'sum',
            label: t('chromeAiCompSummarizer'),
            availability: report.tasks.summarizer?.availability ?? 'unavailable',
          },
          {
            id: 'proof',
            label: t('chromeAiCompProofreader'),
            availability: report.tasks.proofreader?.availability ?? 'unavailable',
          },
        ]
      : [];

  return (
    <BentoCard span={12} spanSm={6}>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-indigo-600 dark:text-indigo-400">
              <Cpu className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-medium text-slate-900 dark:text-white">
                  {t('chromeAiTitle')}
                </h3>
                <StatusBadge
                  label={checking ? '...' : overallLabel}
                  tone={checking ? 'neutral' : toneForOverall(report?.overallStatus ?? null)}
                  dot
                />
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {t('chromeAiSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 px-2.5 py-1.5">
              <span className="text-[11px] text-slate-700 dark:text-slate-300" title={t('chromeAiPreferHint')}>
                {t('chromeAiPreferToggle')}
              </span>
              <Switch checked={preferLocal} onCheckedChange={handleTogglePrefer} />
            </div>

            {report?.overallStatus === 'NEEDS_DOWNLOAD' && (
              <Button
                type="button"
                size="sm"
                disabled={downloading}
                onClick={() => void handleDownloadModels()}
                className="h-8 rounded-md font-normal"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{downloading ? t('chromeAiDownloadingBtn') : t('chromeAiDownloadBtn')}</span>
              </Button>
            )}

            {report?.overallStatus === 'READY' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={testing}
                onClick={() => void handleLocalTest()}
                className="h-8 rounded-md font-normal"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{testing ? t('chromeAiTestingBtn') : t('chromeAiTestBtn')}</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={checking || downloading}
              onClick={() => void runHealthCheck()}
              className="h-8 rounded-md font-normal"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{t('chromeAiRecheckBtn')}</span>
            </Button>
          </div>
        </div>

        {downloading && downloadProgress && (
          <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-700 dark:text-slate-300">{downloadProgress.label}</span>
              <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {Math.round(downloadProgress.overallPercent)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
                style={{ width: `${Math.min(100, Math.max(2, downloadProgress.overallPercent))}%` }}
              />
            </div>
          </div>
        )}

        {report && report.browserSupported ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {components.map((comp) => (
              <div
                key={comp.id}
                className="flex flex-col justify-between gap-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-2.5 py-2"
              >
                <span className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                  {comp.label}
                </span>
                <StatusBadge
                  label={availabilityLabel(comp.availability)}
                  tone={toneForAvailability(comp.availability)}
                  className="w-fit text-[10px]"
                />
              </div>
            ))}
          </div>
        ) : (
          !checking && (
            <p className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
              {t('chromeAiFallbackNote')}
            </p>
          )
        )}
      </div>
    </BentoCard>
  );
}

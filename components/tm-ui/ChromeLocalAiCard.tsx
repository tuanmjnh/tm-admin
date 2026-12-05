'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  disposeAll,
  downloadChromeLocalModels,
  downloadModelById,
  generateText,
  getAllModelsStatus,
  type AllModelsStatusReport,
  type ChromeAIAvailability,
  type ChromeAIDownloadProgress,
  type ChromeAITaskType,
  type ChromeLocalOverallStatus,
  type ModelStatusEntry,
} from '@tuanmjnh/tm-chrome-ai';
import {
  formatChromeAiError,
  getPreferChromeLocalAI,
  setPreferChromeLocalAI,
} from '@/lib/hybridAi';
import type { MessageKey } from '@/lib/i18n/messages';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface ChromeLocalAiCardProps {
  showToast: (msg: string) => void;
}

const MODEL_LABEL_KEY: Record<ChromeAITaskType, MessageKey> = {
  'language-model': 'chromeAiCompLanguageModel',
  translator: 'chromeAiCompTranslator',
  'language-detector': 'chromeAiCompLanguageDetector',
  summarizer: 'chromeAiCompSummarizer',
  writer: 'chromeAiCompWriter',
  rewriter: 'chromeAiCompRewriter',
  proofreader: 'chromeAiCompProofreader',
};

const MODEL_NOTE_KEY: Record<ChromeAITaskType, MessageKey> = {
  'language-model': 'chromeAiNoteLanguageModel',
  translator: 'chromeAiNoteTranslator',
  'language-detector': 'chromeAiNoteLanguageDetector',
  summarizer: 'chromeAiNoteSummarizer',
  writer: 'chromeAiNoteWriter',
  rewriter: 'chromeAiNoteRewriter',
  proofreader: 'chromeAiNoteProofreader',
};

function toneForOverall(status: ChromeLocalOverallStatus | null): StatusTone {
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
  const [report, setReport] = useState<AllModelsStatusReport | null>(null);
  const [checking, setChecking] = useState(true);
  const [preferLocal, setPreferLocal] = useState(true);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<ChromeAIDownloadProgress | null>(null);
  const [downloadingModelId, setDownloadingModelId] = useState<ChromeAITaskType | null>(null);
  const [singleModelPercent, setSingleModelPercent] = useState<number>(0);
  const [testing, setTesting] = useState(false);

  const runHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const next = await getAllModelsStatus();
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
        const next = await getAllModelsStatus();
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
    setDownloadingAll(true);
    setDownloadProgress(null);
    try {
      await downloadChromeLocalModels({
        includeVietnameseTranslators: true,
        onProgress: (p) => setDownloadProgress(p),
      });
      await runHealthCheck();
      showToast(t('chromeAiToastDownloadDone'));
    } catch (err) {
      showToast(formatChromeAiError(err, t));
      await runHealthCheck();
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadSingleModel = async (model: ModelStatusEntry) => {
    if (downloadingAll || downloadingModelId) return;
    setDownloadingModelId(model.id);
    setSingleModelPercent(0);
    try {
      if (model.id === 'translator') {
        await downloadModelById(
          'translator',
          { sourceLanguage: 'vi', targetLanguage: 'en' },
          (percent) => setSingleModelPercent(Math.round(percent / 2))
        );
        await downloadModelById(
          'translator',
          { sourceLanguage: 'en', targetLanguage: 'vi' },
          (percent) => setSingleModelPercent(50 + Math.round(percent / 2))
        );
      } else {
        await downloadModelById(model.id, undefined, (percent) =>
          setSingleModelPercent(Math.round(percent))
        );
      }
      await runHealthCheck();
      showToast(`${t('chromeAiDownloadOneDone')}: ${t(MODEL_LABEL_KEY[model.id])}`);
    } catch (err) {
      showToast(formatChromeAiError(err, t));
      await runHealthCheck();
    } finally {
      setDownloadingModelId(null);
      setSingleModelPercent(0);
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
    } catch (err) {
      showToast(formatChromeAiError(err, t));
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

  const browserSupported = Boolean(report?.models.some((m) => m.supported));
  const canRunPromptTest = Boolean(report?.byId['language-model']?.ready);
  const busy = downloadingAll || Boolean(downloadingModelId);

  return (
    <TooltipProvider delayDuration={180}>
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
                <span
                  className="text-[11px] text-slate-700 dark:text-slate-300"
                  title={t('chromeAiPreferHint')}
                >
                  {t('chromeAiPreferToggle')}
                </span>
                <Switch checked={preferLocal} onCheckedChange={handleTogglePrefer} />
              </div>

              {report?.overallStatus === 'NEEDS_DOWNLOAD' && (
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleDownloadModels()}
                  className="h-8 rounded-md font-normal"
                >
                  {downloadingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {downloadingAll ? t('chromeAiDownloadingBtn') : t('chromeAiDownloadBtn')}
                  </span>
                </Button>
              )}

              {canRunPromptTest && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing || busy}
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
                disabled={checking || busy}
                onClick={() => void runHealthCheck()}
                className="h-8 rounded-md font-normal"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>{t('chromeAiRecheckBtn')}</span>
              </Button>
            </div>
          </div>

          {downloadingAll && downloadProgress && (
            <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-700 dark:text-slate-300">
                  {downloadProgress.label}
                </span>
                <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                  {Math.round(downloadProgress.overallPercent)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
                  style={{
                    width: `${Math.min(100, Math.max(2, downloadProgress.overallPercent))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {report && browserSupported ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {report.models.map((model) => {
                  const isThisDownloading = downloadingModelId === model.id;
                  const noteText = t(MODEL_NOTE_KEY[model.id]) || model.purpose;
                  const categoryLabel =
                    model.modelCategory === 'foundation'
                      ? t('chromeAiCatFoundation')
                      : t('chromeAiCatSmallExpert');

                  return (
                    <div
                      key={model.id}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                                {t(MODEL_LABEL_KEY[model.id])}
                              </span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button
                                    type="button"
                                    aria-label={t(MODEL_LABEL_KEY[model.id])}
                                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                  >
                                    <Info className="h-3 w-3" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-[11px] leading-relaxed">
                                  <p>{noteText}</p>
                                  <p className="mt-1 font-mono text-[10px] opacity-80">
                                    {model.internalModelName} · {model.estimatedSize}
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </div>
                            <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {model.internalModelName} · {model.estimatedSize}
                            </p>
                          </div>
                          <span className="shrink-0 rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                            {categoryLabel}
                          </span>
                        </div>

                        <p className="line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                          {noteText}
                        </p>

                        {model.id === 'translator' && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              VI→EN: {availabilityLabel(report.translatorPairs.viToEn)}
                            </span>
                            <span className="rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              EN→VI: {availabilityLabel(report.translatorPairs.enToVi)}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge
                            label={availabilityLabel(model.status)}
                            tone={toneForAvailability(model.status)}
                            className="w-fit text-[10px]"
                          />
                          {model.needsDownload && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => void handleDownloadSingleModel(model)}
                              className="h-7 rounded-md px-2 text-[11px] font-normal"
                            >
                              {isThisDownloading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Download className="h-3 w-3" />
                              )}
                              <span>
                                {isThisDownloading
                                  ? `${singleModelPercent}%`
                                  : t('chromeAiDownloadOneBtn')}
                              </span>
                            </Button>
                          )}
                        </div>

                        {isThisDownloading && (
                          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
                              style={{ width: `${Math.min(100, Math.max(4, singleModelPercent))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {report.systemModels.length > 0 && (
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <Lock className="h-3 w-3 text-slate-400" />
                    <span>{t('chromeAiSystemModelsTitle')}</span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {report.systemModels.map((sys) => (
                      <div
                        key={sys.id}
                        className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400"
                      >
                        <span className="font-mono text-[10px] text-slate-700 dark:text-slate-200">
                          {sys.internalModelName} ({sys.estimatedSize})
                        </span>
                        <span>—</span>
                        <span>
                          {sys.id === 'gemma4_cpu_model'
                            ? t('chromeAiNoteGemma4System')
                            : sys.purpose}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
    </TooltipProvider>
  );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { invalidateClientApiCache } from '@/lib/clientApiCache';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import type {
  DataEntityTarget,
  DataFormatKey,
  DataImportMode,
  DataImportPreview,
  DataImportResult,
} from './types';
import { DATA_FORMAT_OPTIONS } from './types';

interface ImportDataModalProps {
  open: boolean;
  entity: DataEntityTarget | null;
  onClose: () => void;
  onImported?: () => void;
  showToast: (message: string) => void;
}

const MAX_FILE_BYTES = 8_000_000;
const BINARY_FORMATS: ReadonlySet<DataFormatKey> = new Set(['xlsx', 'zip']);

function detectFormat(fileName: string, text: string): DataFormatKey {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.tsv') || lower.endsWith('.tab')) return 'tsv';
  if (lower.endsWith('.jsonl') || lower.endsWith('.ndjson')) return 'jsonl';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.xml')) return 'xml';
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xlsx';
  if (lower.endsWith('.zip')) return 'zip';
  if (lower.endsWith('.csv')) return 'csv';
  const trimmed = text.trimStart();
  if (trimmed.startsWith('<?xml') || trimmed.startsWith('<')) return 'xml';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  return 'csv';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function cellText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function ImportDataModal({
  open,
  entity,
  onClose,
  onImported,
  showToast,
}: ImportDataModalProps) {
  const { locale, t } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState('');
  const [text, setText] = useState('');
  const [format, setFormat] = useState<DataFormatKey>('csv');
  const [mode, setMode] = useState<DataImportMode>('skip');
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [preview, setPreview] = useState<DataImportPreview | null>(null);
  const [result, setResult] = useState<DataImportResult | null>(null);
  const [error, setError] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFileName('');
    setText('');
    setFormat('csv');
    setMode('skip');
    setSelectedSheet('');
    setPreview(null);
    setResult(null);
    setError('');
    setLoadingPreview(false);
    setCommitting(false);
    if (fileRef.current) fileRef.current.value = '';
  }, [open, entity?.key]);

  const resetPreview = useCallback(() => {
    setSelectedSheet('');
    setPreview(null);
    setResult(null);
    setError('');
  }, []);

  const readFile = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      showToast(t('dataFileTooLarge'));
      return;
    }
    try {
      const extensionHint = detectFormat(file.name, '');
      if (BINARY_FORMATS.has(extensionHint)) {
        setFileName(file.name);
        setText(arrayBufferToBase64(await file.arrayBuffer()));
        setFormat(extensionHint);
      } else {
        const content = await file.text();
        setFileName(file.name);
        setText(content);
        setFormat(detectFormat(file.name, content));
      }
      resetPreview();
    } catch {
      showToast(t('dataReadFailed'));
    }
  };

  const handlePreview = async (sheetOverride?: string) => {
    if (!entity || loadingPreview) return;
    if (!text.trim()) {
      setError(t('dataImportNoData'));
      return;
    }
    const targetSheet = sheetOverride !== undefined ? sheetOverride : selectedSheet;
    setLoadingPreview(true);
    setError('');
    setResult(null);
    try {
      const res = await apiFetch('/api/data/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: entity.key,
          format,
          text,
          ...(targetSheet ? { sheetName: targetSheet } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPreview(null);
        setError(data?.error || t('dataRequestFailed'));
        return;
      }
      const nextPreview = data as DataImportPreview;
      setPreview(nextPreview);
      if (nextPreview.activeSheet) {
        setSelectedSheet(nextPreview.activeSheet);
      }
    } catch {
      setPreview(null);
      setError(t('dataRequestFailed'));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    if (!entity || committing) return;
    if (!text.trim()) {
      setError(t('dataImportNoData'));
      return;
    }
    setCommitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/data/import/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: entity.key,
          format,
          text,
          mode,
          ...(selectedSheet ? { sheetName: selectedSheet } : {}),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || t('dataRequestFailed'));
        return;
      }
      const committed = data as DataImportResult;
      setResult(committed);
      setPreview(committed);
      invalidateClientApiCache(`/api/${entity.key}`);
      onImported?.();
      if (committed.failed > 0) {
        showToast(t('dataImportPartialToast'));
      } else {
        showToast(t('dataImportSuccessToast'));
      }
    } catch {
      setError(t('dataRequestFailed'));
    } finally {
      setCommitting(false);
    }
  };

  const pickLocalized = (value: { vi: string; en: string }) =>
    locale === 'en' ? value.en : value.vi;

  const isBinaryFormat = BINARY_FORMATS.has(format);

  const footer = (
    <div className="flex w-full items-center justify-end gap-2">
      <Button variant="outline" size="md" onClick={onClose}>
        {result ? t('dataClose') : t('cancel')}
      </Button>
      {!result && (
        <>
          <Button
            variant="outline"
            size="md"
            disabled={loadingPreview || committing || !text.trim()}
            onClick={() => void handlePreview()}
          >
            {loadingPreview ? t('dataImportPreviewing') : t('dataImportPreview')}
          </Button>
          <Button
            size="md"
            disabled={committing || !preview || preview.validRows === 0}
            onClick={() => void handleCommit()}
          >
            {committing ? t('dataImportCommitting') : t('dataImportCommit')}
          </Button>
        </>
      )}
    </div>
  );

  return (
    <ResponsiveSlideover
      open={open}
      onClose={onClose}
      title={t('dataImportTitle')}
      description={entity ? pickLocalized(entity.title) : t('dataImportDesc')}
      icon={Upload}
      size="md"
      footer={footer}
    >
      <div className="space-y-4 px-4 py-4 sm:px-6">
        <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 px-3 py-2 text-[11px] text-indigo-700 dark:text-indigo-300">
          {t('dataImportLimitHint')}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="data-import-format">
              {t('dataImportFormat')}
            </label>
            <AppSelect
              value={format}
              onValueChange={(value) => {
                setFormat(value as DataFormatKey);
                resetPreview();
              }}
              aria-label={t('dataImportFormat')}
            >
              {DATA_FORMAT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </AppSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="data-import-mode">
              {t('dataImportMode')}
            </label>
            <AppSelect
              value={mode}
              onValueChange={(value) => {
                setMode(value as DataImportMode);
                setResult(null);
              }}
              aria-label={t('dataImportMode')}
              disabled={Boolean(result)}
            >
              <option value="skip">{t('dataImportModeSkip')}</option>
              <option value="update">{t('dataImportModeUpdate')}</option>
              <option value="fail">{t('dataImportModeFail')}</option>
            </AppSelect>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('dataImportFile')}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
            >
              <FileUp className="h-4 w-4" />
              {t('dataImportChooseFile')}
            </button>
            {fileName && (
              <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {fileName}
              </span>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.tab,.json,.jsonl,.ndjson,.xml,.xlsx,.zip,text/csv,application/json,application/xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="data-import-text">
            {t('dataImportPaste')}
          </label>
          {isBinaryFormat ? (
            <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-6 text-center text-[11px] text-slate-500 dark:text-slate-400">
              {t('dataImportBinaryHint')}
            </div>
          ) : (
            <textarea
              id="data-import-text"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                resetPreview();
              }}
              rows={9}
              spellCheck={false}
              maxLength={8_000_000}
              className="w-full rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface)] px-3 py-2 font-mono text-[11px] text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 dark:text-slate-100"
              placeholder={t('dataImportPastePlaceholder')}
            />
          )}
        </div>

        {preview && (
          <div className="space-y-3 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
            {format === 'xlsx' && preview.sheets && preview.sheets.length > 1 && !result && (
              <div className="space-y-1.5 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-2.5">
                <label className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  {t('dataImportSheetSelectLabel')} ({preview.sheets.length} sheets)
                </label>
                <AppSelect
                  value={selectedSheet || preview.activeSheet || ''}
                  onValueChange={(val) => {
                    setSelectedSheet(val);
                    void handlePreview(val);
                  }}
                  disabled={loadingPreview || committing}
                >
                  <option value="__all__">
                    {t('dataImportSheetAllOption')} ({preview.sheets.reduce((s, x) => s + x.rowCount, 0)})
                  </option>
                  {preview.sheets.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name} ({s.rowCount})
                    </option>
                  ))}
                </AppSelect>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={`${t('dataImportRows')}: ${preview.totalRows}`}
                tone="neutral"
              />
              <StatusBadge
                label={`${t('dataImportValid')}: ${preview.validRows}`}
                tone="success"
              />
              <StatusBadge
                label={`${t('dataImportInvalid')}: ${preview.invalidRows}`}
                tone={preview.invalidRows > 0 ? 'warning' : 'neutral'}
              />
              {result && (
                <>
                  <StatusBadge label={`${t('dataImportCreated')}: ${result.created}`} tone="success" />
                  <StatusBadge label={`${t('dataImportUpdated')}: ${result.updated}`} tone="accent" />
                  <StatusBadge label={`${t('dataImportSkipped')}: ${result.skipped}`} tone="neutral" />
                  <StatusBadge
                    label={`${t('dataImportFailed')}: ${result.failed}`}
                    tone={result.failed > 0 ? 'danger' : 'neutral'}
                  />
                </>
              )}
            </div>

            {result && (
              <div
                className={cn(
                  'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                  result.failed > 0
                    ? 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                )}
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{t('dataImportResult')}</span>
              </div>
            )}

            {preview.errors.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t('dataImportErrorsTitle')}
                </div>
                <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-amber-500/20 bg-amber-500/5 p-2">
                  {preview.errors.slice(0, 20).map((issue, index) => (
                    <li
                      key={`${issue.sheet ?? ''}-${issue.row}-${index}`}
                      className="flex gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-700 dark:text-amber-300">
                        {issue.sheet ? `${issue.sheet} #${issue.row}` : `#${issue.row}`}
                      </span>
                      <span>{issue.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {entity && entity.fields.length > 0 && preview.sample.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t('dataImportSampleTitle')}
                </div>
                <div className="overflow-x-auto rounded-lg border border-[var(--tm-hairline)]">
                  <table className="w-full min-w-[420px] border-collapse text-[11px]">
                    <thead className="bg-[var(--tm-surface)]">
                      <tr>
                        {entity.fields.map((field) => (
                          <th
                            key={field.key}
                            className="whitespace-nowrap border-b border-[var(--tm-hairline)] px-2 py-1.5 text-left font-semibold text-slate-600 dark:text-slate-300"
                          >
                            {pickLocalized(field.label)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.sample.map((row, index) => (
                        <tr key={index} className="odd:bg-[var(--tm-surface-subtle)]">
                          {entity.fields.map((field) => (
                            <td
                              key={field.key}
                              className="max-w-[180px] truncate border-b border-[var(--tm-hairline)] px-2 py-1.5 text-slate-700 dark:text-slate-300"
                            >
                              {cellText(row[field.key]) || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {entity && entity.fields.length > 0 && (
          <div className="rounded-lg border border-[var(--tm-hairline)] px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {t('dataImportFields')}:{' '}
            </span>
            {entity.fields
              .map((field) => `${pickLocalized(field.label)} (${field.key})`)
              .join(' · ')}
          </div>
        )}
      </div>
    </ResponsiveSlideover>
  );
}

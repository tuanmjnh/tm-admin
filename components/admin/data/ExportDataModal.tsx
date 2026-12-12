'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileDown } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadDataFile } from '@/lib/csvExport';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import type { DataEntitySummary, DataExportResponse, DataFormatKey } from './types';
import { DATA_FORMAT_OPTIONS } from './types';

interface ExportDataModalProps {
  open: boolean;
  entity: DataEntitySummary | null;
  onClose: () => void;
  showToast: (message: string) => void;
}

export function ExportDataModal({ open, entity, onClose, showToast }: ExportDataModalProps) {
  const { locale, t } = useI18n();
  const [format, setFormat] = useState<DataFormatKey>('csv');
  const [loading, setLoading] = useState(false);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormat('csv');
    setLoading(false);
    setTemplateLoading(false);
    setError('');
  }, [open, entity?.key]);

  const pickLocalized = (value: { vi: string; en: string }) =>
    locale === 'en' ? value.en : value.vi;

  const handleExport = async () => {
    if (!entity || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/data/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: entity.key, format }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.content) {
        setError(data?.error || t('dataRequestFailed'));
        return;
      }
      const payload = data as DataExportResponse;
      downloadDataFile(payload.fileName, payload.content, payload.mimeType, payload.encoding);
      showToast(t('dataExportSuccess'));
      onClose();
    } catch {
      setError(t('dataRequestFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleTemplate = async () => {
    if (!entity || templateLoading) return;
    setTemplateLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ entity: entity.key, format });
      const res = await apiFetch(`/api/data/template?${params.toString()}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.content) {
        setError(data?.error || t('dataRequestFailed'));
        return;
      }
      downloadDataFile(
        data.fileName as string,
        data.content as string,
        data.mimeType as string,
        (data.encoding as 'utf8' | 'base64' | undefined) ?? 'utf8'
      );
      showToast(t('dataExportTemplateDownloaded'));
    } catch {
      setError(t('dataRequestFailed'));
    } finally {
      setTemplateLoading(false);
    }
  };

  return (
    <ResponsiveSlideover
      open={open}
      onClose={onClose}
      title={t('dataExportTitle')}
      description={entity ? pickLocalized(entity.title) : t('dataExportDesc')}
      icon={Download}
      size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="md"
            disabled={templateLoading || loading}
            onClick={() => void handleTemplate()}
          >
            <FileDown className="mr-1.5 h-3.5 w-3.5" />
            {templateLoading ? t('dataExportTemplateLoading') : t('dataExportTemplate')}
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="md" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button size="md" disabled={loading} onClick={() => void handleExport()}>
              {loading ? t('dataExporting') : t('dataExportDownload')}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 px-4 py-4 sm:px-6">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            className="text-xs font-medium text-slate-700 dark:text-slate-300"
            htmlFor="data-export-format"
          >
            {t('dataExportFormat')}
          </label>
          <AppSelect
            value={format}
            onValueChange={(value) => setFormat(value as DataFormatKey)}
            aria-label={t('dataExportFormat')}
          >
            {DATA_FORMAT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label} — {option.hint}
              </option>
            ))}
          </AppSelect>
        </div>

        {entity && (
          <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="font-medium text-slate-700 dark:text-slate-300">
              {pickLocalized(entity.description)}
            </div>
            <div className="mt-1.5">
              {t('dataImportFields')}:{' '}
              {entity.fields.map((field) => field.key).join(' · ')}
            </div>
          </div>
        )}
      </div>
    </ResponsiveSlideover>
  );
}

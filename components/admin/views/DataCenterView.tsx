'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Download, FileJson, RefreshCw, Upload } from 'lucide-react';
import { fetchJsonCached } from '@/lib/clientApiCache';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { GridList } from '@/components/tm-ui/GridList';
import { Page } from '@/components/tm-ui/Page';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type { DataEntitySummary } from '@/components/admin/data/types';
import { ImportDataModal } from '@/components/admin/data/ImportDataModal';
import { ExportDataModal } from '@/components/admin/data/ExportDataModal';

interface DataCenterViewProps {
  showToast: (message: string) => void;
}

interface EntityRow extends DataEntitySummary {
  id: string;
}

export function DataCenterView({ showToast }: DataCenterViewProps) {
  const { locale, t } = useI18n();
  const [entities, setEntities] = useState<EntityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [importEntity, setImportEntity] = useState<DataEntitySummary | null>(null);
  const [exportEntity, setExportEntity] = useState<DataEntitySummary | null>(null);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const data = await fetchJsonCached<{ entities?: DataEntitySummary[] }>(
          '/api/data/entities',
          60_000,
          { force }
        );
        setEntities((data?.entities ?? []).map((entity) => ({ ...entity, id: entity.key })));
      } catch {
        showToast(t('dataLoadFailed'));
      } finally {
        setLoading(false);
      }
    },
    [showToast, t]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const pickLocalized = useCallback(
    (value: { vi: string; en: string }) => (locale === 'en' ? value.en : value.vi),
    [locale]
  );

  const sorted = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...entities].sort(
      (a, b) => pickLocalized(a.title).localeCompare(pickLocalized(b.title)) * dir
    );
  }, [entities, pickLocalized, sortDir]);

  const columns: GridColumn<EntityRow>[] = [
    {
      key: 'title',
      label: t('dataColEntity'),
      sortable: true,
      render: (item) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
              {pickLocalized(item.title)}
            </span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.key}
          </div>
        </div>
      ),
    },
    {
      key: 'fields',
      label: t('dataColFields'),
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {item.fields.slice(0, 5).map((field) => (
            <span
              key={field.key}
              className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300"
            >
              {field.key}
            </span>
          ))}
          {item.fields.length > 5 && (
            <span className="px-1 text-[10px] text-slate-500">+{item.fields.length - 5}</span>
          )}
        </div>
      ),
    },
    {
      key: 'formats',
      label: t('dataColFormats'),
      widthClass: 'w-48',
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {item.formats.map((format) => (
            <StatusBadge key={format} label={format.toUpperCase()} tone="accent" />
          ))}
        </div>
      ),
    },
  ];

  const pageActions: PageAction[] = [
    {
      id: 'refresh',
      label: t('actionRefresh'),
      icon: RefreshCw,
      onSelect: () => void load(true),
    },
  ];

  return (
    <>
      <Page
        title={t('dataTitle')}
        subtitle={t('dataSubtitle')}
        actions={pageActions}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        totalCount={sorted.length}
        loading={loading}
        fill
        footerLeft={
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {sorted.length} / {entities.length}
          </span>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex shrink-0 items-start gap-2.5 rounded-xl border border-indigo-500/20 bg-indigo-500/5 px-3 py-2.5 text-[11px] text-indigo-700 dark:text-indigo-300">
            <FileJson className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">{t('dataHintTitle')}</div>
              <div className="mt-0.5 text-indigo-600/90 dark:text-indigo-300/90">
                {t('dataHintBody')}
              </div>
            </div>
          </div>

          <GridList
            items={sorted}
            columns={columns}
            viewMode={viewMode}
            loading={loading && sorted.length === 0}
            scrollable
            sortKey="title"
            sortDir={sortDir}
            onSort={(key) => {
              if (key === 'title') setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
            }}
            emptyTitle={t('dataEmptyTitle')}
            emptyDescription={t('dataEmptyDesc')}
            rowActions={(item) => [
              {
                id: 'export',
                label: t('dataExportAction'),
                icon: Download,
                onSelect: () => setExportEntity(item),
              },
              {
                id: 'import',
                label: t('dataImportAction'),
                icon: Upload,
                onSelect: () => setImportEntity(item),
              },
            ]}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Database className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {pickLocalized(item.title)}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.key}
                    </div>
                  </div>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>

                <p className="mt-2 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {pickLocalized(item.description)}
                </p>

                <div className="mt-2.5 flex flex-wrap gap-1 border-t border-[var(--tm-hairline)] pt-2.5">
                  {item.fields.slice(0, 4).map((field) => (
                    <span
                      key={field.key}
                      className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300"
                    >
                      {field.key}
                    </span>
                  ))}
                  {item.fields.length > 4 && (
                    <span className="px-1 text-[10px] text-slate-500">
                      +{item.fields.length - 4}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between">
                  <div className="flex flex-wrap gap-1">
                    {item.formats.map((format) => (
                      <StatusBadge key={format} label={format.toUpperCase()} tone="accent" />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setExportEntity(item)}
                      className="rounded-md p-1.5 text-slate-500 transition hover:bg-[var(--tm-surface-subtle)] hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
                      aria-label={t('dataExportAction')}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportEntity(item)}
                      className="rounded-md p-1.5 text-slate-500 transition hover:bg-[var(--tm-surface-subtle)] hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
                      aria-label={t('dataImportAction')}
                    >
                      <Upload className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            )}
          />
        </div>
      </Page>

      <ImportDataModal
        open={Boolean(importEntity)}
        entity={importEntity}
        onClose={() => setImportEntity(null)}
        onImported={() => void load(true)}
        showToast={showToast}
      />

      <ExportDataModal
        open={Boolean(exportEntity)}
        entity={exportEntity}
        onClose={() => setExportEntity(null)}
        showToast={showToast}
      />
    </>
  );
}

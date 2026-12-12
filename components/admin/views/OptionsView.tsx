'use client';

import { apiFetch } from '@/lib/apiClient';
import { fetchJsonCached, invalidateClientApiCache } from '@/lib/clientApiCache';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileJson,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { ImportDataModal } from '@/components/admin/data/ImportDataModal';

type OptionUiType = 'text' | 'color' | 'image' | 'dropdown' | 'radio' | 'checkbox';

interface OptionValue {
  label: string;
  value: string;
  meta: string;
}

interface OptionItem {
  id: string;
  title: string;
  code: string;
  uiType: OptionUiType;
  values: OptionValue[];
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ValueDraft extends OptionValue {
  key: number;
}

interface OptionsViewProps {
  showToast: (msg: string) => void;
}

const UI_TYPE_OPTIONS: OptionUiType[] = ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'];
const HEX_COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;

export function OptionsView({ showToast }: OptionsViewProps) {
  const { t } = useI18n();
  const [items, setItems] = useState<OptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [uiTypeFilter, setUiTypeFilter] = useState<'all' | OptionUiType>('all');
  const [status, setStatus] = useState<'active' | 'trash'>('active');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OptionItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCode, setDraftCode] = useState('');
  const [draftUiType, setDraftUiType] = useState<OptionUiType>('text');
  const [draftValues, setDraftValues] = useState<ValueDraft[]>([]);
  const rowSeq = useRef(0);

  const createRow = useCallback((value?: Partial<OptionValue>): ValueDraft => {
    rowSeq.current += 1;
    return {
      key: rowSeq.current,
      label: value?.label ?? '',
      value: value?.value ?? '',
      meta: value?.meta ?? '',
    };
  }, []);

  const [deleteTarget, setDeleteTarget] = useState<{ item: OptionItem; permanent: boolean } | null>(
    null
  );
  const [restoreTarget, setRestoreTarget] = useState<OptionItem | null>(null);

  const uiTypeLabel = useCallback(
    (uiType: OptionUiType) => {
      if (uiType === 'color') return t('optUiColor');
      if (uiType === 'image') return t('optUiImage');
      if (uiType === 'dropdown') return t('optUiDropdown');
      if (uiType === 'radio') return t('optUiRadio');
      if (uiType === 'checkbox') return t('optUiCheckbox');
      return t('optUiText');
    },
    [t]
  );

  const load = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const data = await fetchJsonCached<{ items?: OptionItem[] }>(
        `/api/options?trash=${status === 'trash' ? 1 : 0}`,
        20_000,
        { force }
      );
      if (Array.isArray(data?.items)) {
        setItems(data.items as OptionItem[]);
      }
    } catch {
      showToast(t('optLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [showToast, t, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (uiTypeFilter !== 'all' && item.uiType !== uiTypeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.values.some(
          (value) =>
            value.label.toLowerCase().includes(q) || value.value.toLowerCase().includes(q)
        )
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortKey === 'code') return a.code.localeCompare(b.code) * dir;
      if (sortKey === 'uiType') return a.uiType.localeCompare(b.uiType) * dir;
      if (sortKey === 'values') return (a.values.length - b.values.length) * dir;
      return a.updatedAt.localeCompare(b.updatedAt) * dir;
    });
  }, [items, search, uiTypeFilter, sortKey, sortDir]);

  const handleSort = (key: string) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'updatedAt' ? 'desc' : 'asc');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setDraftTitle('');
    setDraftCode('');
    setDraftUiType('text');
    setDraftValues([createRow()]);
    setFormOpen(true);
  };

  const openEdit = (item: OptionItem) => {
    setEditing(item);
    setFormError('');
    setDraftTitle(item.title);
    setDraftCode(item.code);
    setDraftUiType(item.uiType);
    setDraftValues(
      item.values.length > 0 ? item.values.map((value) => createRow(value)) : [createRow()]
    );
    setFormOpen(true);
  };

  const updateDraftValue = (key: number, patch: Partial<OptionValue>) => {
    setDraftValues((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const removeDraftValue = (key: number) => {
    setDraftValues((prev) => (prev.length <= 1 ? [createRow()] : prev.filter((row) => row.key !== key)));
  };

  const metaPlaceholder =
    draftUiType === 'color' ? '#FF0000' : draftUiType === 'image' ? 'https://...' : 'meta';

  const handleSave = async () => {
    if (saving) return;
    const title = draftTitle.trim();
    if (!title) {
      setFormError(t('optTitleRequired'));
      return;
    }
    const rows = draftValues.filter(
      (row) => row.label.trim() || row.value.trim() || row.meta.trim()
    );
    if (rows.some((row) => !row.label.trim())) {
      setFormError(t('optValueLabelRequired'));
      return;
    }
    const payload = {
      title,
      code: draftCode.trim(),
      uiType: draftUiType,
      values: rows.map((row) => ({
        label: row.label.trim(),
        value: row.value.trim(),
        meta: row.meta.trim(),
      })),
    };

    setSaving(true);
    setFormError('');
    try {
      const res = await apiFetch(
        editing ? `/api/options/${encodeURIComponent(editing.id)}` : '/api/options',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setFormError(
          res.status === 409 ? t('optCodeExists') : data?.error || t('optSaveFailed')
        );
        return;
      }
      if (editing) {
        setItems((prev) => prev.map((item) => (item.id === editing.id ? data.item : item)));
        showToast(t('optSaved'));
      } else {
        setItems((prev) => [data.item, ...prev]);
        showToast(t('optCreated'));
      }
      invalidateClientApiCache('/api/options');
      setFormOpen(false);
    } catch {
      setFormError(t('optSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { item, permanent } = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await apiFetch(
        `/api/options/${encodeURIComponent(item.id)}${permanent ? '?permanent=true' : ''}`,
        { method: 'DELETE' }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showToast(data?.error || t('optDeleteFailed'));
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      invalidateClientApiCache('/api/options');
      showToast(t('optDeleted'));
    } catch {
      showToast(t('optDeleteFailed'));
    }
  };

  const handleRestore = async (item: OptionItem) => {
    try {
      const res = await apiFetch(`/api/options/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        showToast(data?.error || t('optSaveFailed'));
        return;
      }
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      invalidateClientApiCache('/api/options');
      showToast(t('optRestored'));
    } catch {
      showToast(t('optSaveFailed'));
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-options.csv',
      [t('optColTitle'), t('optColCode'), t('optColUiType'), t('optColValues')],
      filtered.map((item) => [
        item.title,
        item.code,
        uiTypeLabel(item.uiType),
        item.values.map((value) => `${value.label}:${value.value}`).join(' | '),
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-options.json', filtered);
    showToast(t('toastJsonDownloaded'));
  };

  const formatUpdated = (iso: string) => (iso ? iso.slice(0, 10) : '—');

  const columns: GridColumn<OptionItem>[] = [
    {
      key: 'title',
      label: t('optColTitle'),
      sortable: true,
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.title}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.code}
          </div>
        </div>
      ),
    },
    {
      key: 'uiType',
      label: t('optColUiType'),
      widthClass: 'w-32',
      sortable: true,
      render: (item) => <StatusBadge label={uiTypeLabel(item.uiType)} tone="accent" />,
    },
    {
      key: 'values',
      label: t('optColValues'),
      sortable: true,
      render: (item) => (
        <div className="flex max-w-[420px] flex-wrap items-center gap-1">
          {item.values.slice(0, 5).map((value) => (
            <span
              key={value.value}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
            >
              {item.uiType === 'color' && HEX_COLOR.test(value.meta) && (
                <span
                  className="h-2.5 w-2.5 rounded-full border border-black/10"
                  style={{ backgroundColor: value.meta }}
                />
              )}
              {value.label}
            </span>
          ))}
          {item.values.length > 5 && (
            <span className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
              +{item.values.length - 5}
            </span>
          )}
          {item.values.length === 0 && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'updatedAt',
      label: t('optColUpdated'),
      widthClass: 'w-28',
      sortable: true,
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {formatUpdated(item.updatedAt)}
        </span>
      ),
    },
  ];

  const pageActions: PageAction[] = [
    ...(status === 'active'
      ? [
          {
            id: 'create',
            label: t('optCreate'),
            icon: Plus,
            tone: 'primary' as const,
            primary: true,
            onSelect: openCreate,
          },
          {
            id: 'import',
            label: t('dataImportAction'),
            icon: Upload,
            onSelect: () => setImportOpen(true),
          },
        ]
      : []),
    {
      id: 'refresh',
      label: t('actionRefresh'),
      icon: RefreshCw,
      onSelect: () => void load(true),
    },
    {
      id: 'export-csv',
      label: t('actionExportCsv'),
      icon: Download,
      onSelect: handleExportCsv,
    },
    {
      id: 'export-json',
      label: t('actionExportJson'),
      icon: FileJson,
      onSelect: handleExportJson,
    },
  ];

  return (
    <>
      <Page
        title={t('optTitle')}
        subtitle={t('optSubtitle')}
        actions={pageActions}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('optSearchPlaceholder')}
        filters={
          <div className="flex items-center gap-2">
            <AppSelect
              value={status}
              onValueChange={(value) => setStatus(value === 'trash' ? 'trash' : 'active')}
              aria-label={t('optStatusActive')}
              className="h-8 w-32"
            >
              <option value="active">{t('optStatusActive')}</option>
              <option value="trash">{t('optStatusTrash')}</option>
            </AppSelect>
            <AppSelect
              value={uiTypeFilter}
              onValueChange={(value) => setUiTypeFilter(value as 'all' | OptionUiType)}
              aria-label={t('optColUiType')}
              className="h-8 w-40"
            >
              <option value="all">{t('optUiAll')}</option>
              {UI_TYPE_OPTIONS.map((uiType) => (
                <option key={uiType} value={uiType}>
                  {uiTypeLabel(uiType)}
                </option>
              ))}
            </AppSelect>
          </div>
        }
        filterCount={2}
        activeFilterCount={(status === 'trash' ? 1 : 0) + (uiTypeFilter === 'all' ? 0 : 1)}
        onResetFilters={() => {
          setStatus('active');
          setUiTypeFilter('all');
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        totalCount={filtered.length}
        loading={loading}
        footerLeft={
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {filtered.length} / {items.length}
          </span>
        }
        fill
      >
        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          loading={loading && filtered.length === 0}
          scrollable
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          emptyTitle={status === 'trash' ? t('optEmptyTrashTitle') : t('optEmptyTitle')}
          emptyDescription={status === 'trash' ? t('optEmptyTrashDesc') : t('optEmptyDesc')}
          rowActions={(item) =>
            status === 'trash'
              ? [
                  {
                    id: 'restore',
                    label: t('optRestoreBtn'),
                    icon: RotateCcw,
                    onSelect: () => setRestoreTarget(item),
                  },
                  {
                    id: 'delete',
                    label: t('optPermanentBtn'),
                    icon: Trash2,
                    tone: 'danger',
                    onSelect: () => setDeleteTarget({ item, permanent: true }),
                  },
                ]
              : [
                  {
                    id: 'edit',
                    label: t('actionEdit'),
                    icon: Edit3,
                    onSelect: () => openEdit(item),
                  },
                  {
                    id: 'delete',
                    label: t('optTrashBtn'),
                    icon: Trash2,
                    tone: 'danger',
                    onSelect: () => setDeleteTarget({ item, permanent: false }),
                  },
                ]
          }
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.code}
                  </div>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-[var(--tm-hairline)] pt-2.5">
                {item.values.slice(0, 4).map((value) => (
                  <span
                    key={value.value}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    {item.uiType === 'color' && HEX_COLOR.test(value.meta) && (
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/10"
                        style={{ backgroundColor: value.meta }}
                      />
                    )}
                    {value.label}
                  </span>
                ))}
                {item.values.length > 4 && (
                  <span className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
                    +{item.values.length - 4}
                  </span>
                )}
                {item.values.length === 0 && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">—</span>
                )}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <StatusBadge label={uiTypeLabel(item.uiType)} tone="accent" />
                <span className="font-mono tabular-nums">{formatUpdated(item.updatedAt)}</span>
              </div>
            </article>
          )}
        />
      </Page>

      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('optEditTitle') : t('optCreateTitle')}
        description={t('optFormDesc')}
        icon={SlidersHorizontal}
        size="md"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setFormOpen(false)}>
              {t('cancel')}
            </Button>
            <Button size="md" disabled={saving} onClick={() => void handleSave()}>
              {t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 px-4 py-4 sm:px-6">
          {formError && (
            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="opt-title">
              {t('optFieldTitle')}
            </label>
            <AppInput
              id="opt-title"
              value={draftTitle}
              maxLength={100}
              onChange={(e) => {
                setDraftTitle(e.target.value);
                if (!editing) setDraftCode('');
              }}
              placeholder={t('optFieldTitlePlaceholder')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="opt-code">
              {t('optFieldCode')}
            </label>
            <AppInput
              id="opt-code"
              value={draftCode}
              maxLength={50}
              onChange={(e) => setDraftCode(e.target.value)}
              placeholder={t('optFieldCodePlaceholder')}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="opt-ui-type">
              {t('optFieldUiType')}
            </label>
            <AppSelect
              value={draftUiType}
              onValueChange={(value) => setDraftUiType(value as OptionUiType)}
              aria-label={t('optFieldUiType')}
            >
              {UI_TYPE_OPTIONS.map((uiType) => (
                <option key={uiType} value={uiType}>
                  {uiTypeLabel(uiType)}
                </option>
              ))}
            </AppSelect>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('optFieldValues')}
              </label>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDraftValues((prev) => [...prev, createRow()])}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('optAddValue')}
              </Button>
            </div>
            <div className="space-y-2">
              {draftValues.map((row) => (
                <div
                  key={row.key}
                  className="flex items-start gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2"
                >
                  <div className="grid flex-1 gap-2 sm:grid-cols-3">
                    <AppInput
                      value={row.label}
                      maxLength={100}
                      onChange={(e) => updateDraftValue(row.key, { label: e.target.value })}
                      placeholder={t('optValueLabel')}
                      aria-label={t('optValueLabel')}
                    />
                    <AppInput
                      value={row.value}
                      maxLength={100}
                      onChange={(e) => updateDraftValue(row.key, { value: e.target.value })}
                      placeholder={t('optValueCode')}
                      aria-label={t('optValueCode')}
                      className="font-mono"
                    />
                    <AppInput
                      value={row.meta}
                      maxLength={500}
                      onChange={(e) => updateDraftValue(row.key, { meta: e.target.value })}
                      placeholder={metaPlaceholder}
                      aria-label={t('optValueMeta')}
                      className="font-mono"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => removeDraftValue(row.key)}
                    aria-label={t('optRemoveValue')}
                    className="mt-0.5 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('optFieldValuesHint')}</p>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => {
          if (restoreTarget) void handleRestore(restoreTarget);
          setRestoreTarget(null);
        }}
        variant="success"
        icon={RotateCcw}
        title={t('optRestoreTitle')}
        message={t('optRestoreDesc')}
        confirmLabel={t('optRestoreBtn')}
        cancelLabel={t('cancel')}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={deleteTarget?.permanent ? t('optPermanentTitle') : t('optDeleteTitle')}
        message={deleteTarget?.permanent ? t('optPermanentDesc') : t('optDeleteDesc')}
        confirmLabel={deleteTarget?.permanent ? t('optPermanentBtn') : t('optTrashBtn')}
        cancelLabel={t('cancel')}
        danger
      />

      <ImportDataModal
        open={importOpen}
        entity={{
          key: 'options',
          title: { vi: t('optTitle'), en: t('optTitle') },
          fields: [
            { key: 'title', label: { vi: 'Tiêu đề', en: 'Title' } },
            { key: 'code', label: { vi: 'Mã', en: 'Code' } },
            { key: 'uiType', label: { vi: 'Kiểu hiển thị', en: 'UI type' } },
            { key: 'values', label: { vi: 'Giá trị', en: 'Values' } },
          ],
        }}
        onClose={() => setImportOpen(false)}
        onImported={() => void load(true)}
        showToast={showToast}
      />
    </>
  );
}

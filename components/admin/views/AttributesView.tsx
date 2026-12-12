'use client';

import { apiFetch } from '@/lib/apiClient';
import { fetchJsonCached, invalidateClientApiCache } from '@/lib/clientApiCache';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FileJson,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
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
import { AppTextarea } from '@/components/ui/textarea';
import { ImportDataModal } from '@/components/admin/data/ImportDataModal';

type AttributeType = 'item' | 'content' | 'category';

interface AttributeItem {
  id: string;
  title: string;
  slug: string;
  type: AttributeType;
  values: string[];
  sort: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AttributesViewProps {
  showToast: (msg: string) => void;
}

const TYPE_OPTIONS: AttributeType[] = ['item', 'content', 'category'];

export function AttributesView({ showToast }: AttributesViewProps) {
  const { t } = useI18n();
  const [items, setItems] = useState<AttributeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | AttributeType>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState<string>('sort');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AttributeItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSlug, setDraftSlug] = useState('');
  const [draftType, setDraftType] = useState<AttributeType>('item');
  const [draftValues, setDraftValues] = useState('');
  const [draftSort, setDraftSort] = useState('0');

  const [deleteTarget, setDeleteTarget] = useState<AttributeItem | null>(null);

  const typeLabel = useCallback(
    (type: AttributeType) => {
      if (type === 'content') return t('attrTypeContent');
      if (type === 'category') return t('attrTypeCategory');
      return t('attrTypeItem');
    },
    [t]
  );

  const load = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const data = await fetchJsonCached<{ items?: AttributeItem[] }>(
        '/api/attributes',
        20_000,
        { force }
      );
      if (Array.isArray(data?.items)) {
        setItems(data.items as AttributeItem[]);
      }
    } catch {
      showToast(t('attrLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.values.some((value) => value.toLowerCase().includes(q))
      );
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortKey === 'type') return a.type.localeCompare(b.type) * dir;
      if (sortKey === 'values') return (a.values.length - b.values.length) * dir;
      if (sortKey === 'updatedAt') return a.updatedAt.localeCompare(b.updatedAt) * dir;
      return (a.sort - b.sort) * dir;
    });
  }, [items, search, typeFilter, sortKey, sortDir]);

  const handleSort = (key: string) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const canReorder =
    !search.trim() && typeFilter === 'all' && sortKey === 'sort' && sortDir === 'asc';

  const handleReorder = async (next: AttributeItem[]) => {
    const updates = next
      .map((item, index) => ({ item, sort: index + 1 }))
      .filter(({ item, sort }) => item.sort !== sort);
    if (updates.length === 0) return;
    const sortById = new Map(updates.map(({ item, sort }) => [item.id, sort]));
    setItems((prev) =>
      prev.map((item) => {
        const sort = sortById.get(item.id);
        return sort === undefined ? item : { ...item, sort };
      })
    );
    try {
      const results = await Promise.all(
        updates.map(({ item, sort }) =>
          apiFetch(`/api/attributes/${encodeURIComponent(item.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sort }),
          })
        )
      );
      if (results.some((res) => !res.ok)) throw new Error('reorder failed');
      invalidateClientApiCache('/api/attributes');
      showToast(t('attrReordered'));
    } catch {
      showToast(t('attrSaveFailed'));
      void load(true);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setDraftTitle('');
    setDraftSlug('');
    setDraftType(typeFilter === 'all' ? 'item' : typeFilter);
    setDraftValues('');
    setDraftSort('0');
    setFormOpen(true);
  };

  const openEdit = (item: AttributeItem) => {
    setEditing(item);
    setFormError('');
    setDraftTitle(item.title);
    setDraftSlug(item.slug);
    setDraftType(item.type);
    setDraftValues(item.values.join('\n'));
    setDraftSort(String(item.sort));
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (saving) return;
    const title = draftTitle.trim();
    if (!title) {
      setFormError(t('attrTitleRequired'));
      return;
    }
    const values = draftValues
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    const payload = {
      title,
      slug: draftSlug.trim(),
      type: draftType,
      values,
      sort: Math.max(0, Number(draftSort) || 0),
    };

    setSaving(true);
    setFormError('');
    try {
      const res = await apiFetch(
        editing ? `/api/attributes/${encodeURIComponent(editing.id)}` : '/api/attributes',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setFormError(data?.error || t('attrSaveFailed'));
        return;
      }
      if (editing) {
        setItems((prev) => prev.map((item) => (item.id === editing.id ? data.item : item)));
        showToast(t('attrSaved'));
      } else {
        setItems((prev) => [data.item, ...prev]);
        showToast(t('attrCreated'));
      }
      invalidateClientApiCache('/api/attributes');
      setFormOpen(false);
    } catch {
      setFormError(t('attrSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await apiFetch(`/api/attributes/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showToast(data?.error || t('attrDeleteFailed'));
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== target.id));
      invalidateClientApiCache('/api/attributes');
      showToast(t('attrDeleted'));
    } catch {
      showToast(t('attrDeleteFailed'));
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-attributes.csv',
      [t('attrColTitle'), t('attrColSlug'), t('attrColType'), t('attrColValues'), t('attrColSort')],
      filtered.map((item) => [
        item.title,
        item.slug,
        typeLabel(item.type),
        item.values.join(' | '),
        String(item.sort),
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-attributes.json', filtered);
    showToast(t('toastJsonDownloaded'));
  };

  const columns: GridColumn<AttributeItem>[] = [
    {
      key: 'title',
      label: t('attrColTitle'),
      sortable: true,
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.title}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.slug || '—'}
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      label: t('attrColType'),
      widthClass: 'w-28',
      sortable: true,
      render: (item) => <StatusBadge label={typeLabel(item.type)} tone="accent" />,
    },
    {
      key: 'values',
      label: t('attrColValues'),
      sortable: true,
      render: (item) => (
        <div className="flex max-w-[420px] flex-wrap gap-1">
          {item.values.slice(0, 5).map((value) => (
            <span
              key={value}
              className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
            >
              {value}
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
      key: 'sort',
      label: t('attrColSort'),
      widthClass: 'w-20',
      align: 'right',
      sortable: true,
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.sort}
        </span>
      ),
    },
  ];

  const pageActions: PageAction[] = [
    {
      id: 'create',
      label: t('attrCreate'),
      icon: Plus,
      tone: 'primary',
      primary: true,
      onSelect: openCreate,
    },
    {
      id: 'import',
      label: t('dataImportAction'),
      icon: Upload,
      onSelect: () => setImportOpen(true),
    },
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
        title={t('attrTitle')}
        subtitle={t('attrSubtitle')}
        actions={pageActions}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('attrSearchPlaceholder')}
        filters={
          <AppSelect
            value={typeFilter}
            onValueChange={(value) => setTypeFilter(value as 'all' | AttributeType)}
            aria-label={t('attrColType')}
            className="h-8 w-40"
          >
            <option value="all">{t('attrTypeAll')}</option>
            {TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {typeLabel(type)}
              </option>
            ))}
          </AppSelect>
        }
        filterCount={1}
        activeFilterCount={typeFilter === 'all' ? 0 : 1}
        onResetFilters={() => setTypeFilter('all')}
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
          draggable={canReorder}
          onReorder={(next) => void handleReorder(next)}
          emptyTitle={t('attrEmptyTitle')}
          emptyDescription={t('attrEmptyDesc')}
          rowActions={(item) => [
            {
              id: 'edit',
              label: t('actionEdit'),
              icon: Edit3,
              onSelect: () => openEdit(item),
            },
            {
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteTarget(item),
            },
          ]}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.slug || '—'}
                  </div>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1 border-t border-[var(--tm-hairline)] pt-2.5">
                {item.values.slice(0, 4).map((value) => (
                  <span
                    key={value}
                    className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    {value}
                  </span>
                ))}
                {item.values.length > 4 && (
                  <span className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
                    +{item.values.length - 4}
                  </span>
                )}
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <StatusBadge label={typeLabel(item.type)} tone="accent" />
                <span className="font-mono tabular-nums">{item.sort}</span>
              </div>
            </article>
          )}
        />
      </Page>

      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('attrEditTitle') : t('attrCreateTitle')}
        description={t('attrFormDesc')}
        icon={Tag}
        size="sm"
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
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="attr-title">
              {t('attrFieldTitle')}
            </label>
            <AppInput
              id="attr-title"
              value={draftTitle}
              maxLength={120}
              onChange={(e) => {
                setDraftTitle(e.target.value);
                if (!editing) setDraftSlug('');
              }}
              placeholder={t('attrFieldTitlePlaceholder')}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="attr-slug">
              {t('attrFieldSlug')}
            </label>
            <AppInput
              id="attr-slug"
              value={draftSlug}
              maxLength={160}
              onChange={(e) => setDraftSlug(e.target.value)}
              placeholder={t('attrFieldSlugPlaceholder')}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="attr-type">
              {t('attrFieldType')}
            </label>
            <AppSelect
              value={draftType}
              onValueChange={(value) => setDraftType(value as AttributeType)}
              aria-label={t('attrFieldType')}
            >
              {TYPE_OPTIONS.map((type) => (
                <option key={type} value={type}>
                  {typeLabel(type)}
                </option>
              ))}
            </AppSelect>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="attr-values">
              {t('attrFieldValues')}
            </label>
            <AppTextarea
              id="attr-values"
              value={draftValues}
              maxLength={8000}
              onChange={(e) => setDraftValues(e.target.value)}
              placeholder={t('attrFieldValuesPlaceholder')}
              rows={8}
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('attrFieldValuesHint')}</p>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300" htmlFor="attr-sort">
              {t('attrFieldSort')}
            </label>
            <AppInput
              id="attr-sort"
              type="number"
              min={0}
              max={9999}
              value={draftSort}
              onChange={(e) => setDraftSort(e.target.value)}
              className={cn('w-32 font-mono')}
            />
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={t('attrDeleteTitle')}
        message={t('attrDeleteDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        cancelLabel={t('cancel')}
        danger
      />

      <ImportDataModal
        open={importOpen}
        entity={{
          key: 'attributes',
          title: { vi: t('attrTitle'), en: t('attrTitle') },
          fields: [
            { key: 'title', label: { vi: 'Tiêu đề', en: 'Title' } },
            { key: 'slug', label: { vi: 'Slug', en: 'Slug' } },
            { key: 'type', label: { vi: 'Loại', en: 'Type' } },
            { key: 'values', label: { vi: 'Giá trị', en: 'Values' } },
            { key: 'sort', label: { vi: 'Thứ tự', en: 'Sort' } },
          ],
        }}
        onClose={() => setImportOpen(false)}
        onImported={() => void load(true)}
        showToast={showToast}
      />
    </>
  );
}

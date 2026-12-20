'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FileJson,
  FolderTree,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { CHROME_AI_ERROR_KEY_MAP, translateCmsContentHybrid } from '@/lib/hybridAi';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { TreeMenu } from '@/components/tm-ui/TreeMenu';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { slugifyText, type CategoryItem } from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface CategoriesViewProps {
  categories: CategoryItem[];
  setCategories: React.Dispatch<React.SetStateAction<CategoryItem[]>>;
  categoryType: 'product' | 'post';
  dbConnected: boolean;
  loading?: boolean;
  showToast: (msg: string) => void;
}

export function CategoriesView({
  categories,
  setCategories,
  categoryType,
  dbConnected,
  loading = false,
  showToast,
}: CategoriesViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [treeMode, setTreeMode] = useState(true);

  // Slideover state
  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [draftName, setDraftName] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftDescription, setDraftDescription] = useState<LocalizedText>({});
  const [draftThumbnail, setDraftThumbnail] = useState('');
  const [draftParentId, setDraftParentId] = useState<string | null>(null);
  const [draftSortOrder, setDraftSortOrder] = useState<number>(1);
  const [draftActive, setDraftActive] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [isTranslatingCat, setIsTranslatingCat] = useState(false);

  const handleTranslateCategory = async () => {
    if (isTranslatingCat) return;
    const sourceLocale: 'vi' | 'en' = editLocale === 'en' ? 'en' : 'vi';
    const targetLocale: 'vi' | 'en' = sourceLocale === 'vi' ? 'en' : 'vi';
    const sourceName = (draftName[sourceLocale] ?? '').trim();
    if (!sourceName) {
      showToast(t('aiTranslateEmptySource'));
      return;
    }
    setIsTranslatingCat(true);
    try {
      const res = await translateCmsContentHybrid({
        sourceLocale,
        targetLocale,
        title: sourceName,
      });
      if (!res.ok || !res.data?.title) {
        const errMsg =
          res.error ||
          (res.chromeErrorCode ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode]) : '') ||
          t('aiTranslateFailed');
        showToast(errMsg);
        return;
      }
      const translatedName = res.data.title;
      setDraftName((prev) => ({ ...prev, [targetLocale]: translatedName }));
      setDraftSlug((prev) =>
        prev[targetLocale]?.trim()
          ? prev
          : { ...prev, [targetLocale]: slugifyText(translatedName) }
      );
      setEditLocale(targetLocale);
      showToast(`${t('aiTranslateSuccess')} (${res.providerLabel || 'AI'})`);
    } finally {
      setIsTranslatingCat(false);
    }
  };

  const openCreate = (parentId: string | null = null) => {
    const siblings = categories.filter(
      (c) => c.type === categoryType && (c.parentId ?? null) === parentId
    );
    setEditing(null);
    setEditLocale(defaultContentLocale);
    setDraftName({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftDescription({});
    setDraftThumbnail('');
    setDraftParentId(parentId);
    setDraftSortOrder(siblings.length + 1);
    setDraftActive(true);
    setSlideoverOpen(true);
  };

  const openEdit = (item: CategoryItem) => {
    setEditing(item);
    setEditLocale(
      enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale
    );
    setDraftName({ ...item.name });
    setDraftSlug({ ...item.slug });
    setDraftDescription({ ...(item.description ?? {}) });
    setDraftThumbnail(item.thumbnail ?? '');
    setDraftParentId(item.parentId ?? null);
    setDraftSortOrder(item.sortOrder);
    setDraftActive(item.active);
    setSlideoverOpen(true);
  };

  const handleSave = async () => {
    const nextName: LocalizedText = { ...draftName };
    const nextSlug: LocalizedText = { ...draftSlug };
    if (!Object.values(nextName).some((v) => v.trim())) {
      nextName[defaultContentLocale] = t('catNewFallback');
    }
    for (const lang of enabledLanguages) {
      const n = nextName[lang.code]?.trim();
      if (n && !nextSlug[lang.code]?.trim()) {
        nextSlug[lang.code] = slugifyText(n);
      }
    }

    const payload = {
      name: nextName,
      slug: nextSlug,
      description: draftDescription,
      thumbnail: draftThumbnail.trim(),
      type: categoryType,
      parentId: draftParentId,
      sortOrder: editing?.sortOrder ?? draftSortOrder,
      active: draftActive,
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/categories/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setCategories((prev) =>
                prev.map((c) =>
                  c.id === editing.id
                    ? { ...c, ...data.item, itemsCount: data.item.itemsCount ?? c.itemsCount }
                    : c
                )
              );
              showToast(t('toastSavedCategory'));
              setSlideoverOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setCategories((prev) =>
        prev.map((c) => (c.id === editing.id ? { ...c, ...payload } : c))
      );
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setCategories((prev) => [...prev, data.item]);
              showToast(t('toastSavedCategory'));
              setSlideoverOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setCategories((prev) => [
        ...prev,
        { id: `cat-${Date.now()}`, ...payload, itemsCount: 0 },
      ]);
    }

    showToast(t('toastSavedCategory'));
    setSlideoverOpen(false);
  };

  const scopedCategories = useMemo(
    () => categories.filter((c) => c.type === categoryType),
    [categories, categoryType]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedCategories
      .filter((c) => {
        if (!q) return true;
        return (
          Object.values(c.name).some((v) => v.toLowerCase().includes(q)) ||
          Object.values(c.slug).some((v) => v.toLowerCase().includes(q)) ||
          Object.values(c.description ?? {}).some((v) => v.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [scopedCategories, search]);

  const categoryById = useMemo(
    () => new Map(scopedCategories.map((c) => [c.id, c])),
    [scopedCategories]
  );

  const localizedPath = useCallback(
    (item: CategoryItem) => {
      const slug = resolveLocalized(item.slug, locale, defaultContentLocale);
      const seen = new Set<string>();
      const parts: string[] = [];
      let current: CategoryItem | undefined = item;
      while (current && !seen.has(current.id)) {
        seen.add(current.id);
        const part = resolveLocalized(current.slug, locale, defaultContentLocale);
        if (part) parts.unshift(part);
        current = current.parentId ? categoryById.get(current.parentId) : undefined;
      }
      return parts.length > 0 ? parts.join('/') : slug;
    },
    [categoryById, locale, defaultContentLocale]
  );

  const descriptionText = useCallback(
    (item: CategoryItem) =>
      resolveLocalized(item.description ?? {}, locale, defaultContentLocale)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    [locale, defaultContentLocale]
  );

  const childrenCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of scopedCategories) {
      if (!item.parentId) continue;
      map.set(item.parentId, (map.get(item.parentId) ?? 0) + 1);
    }
    return map;
  }, [scopedCategories]);

  const parentOptions = useMemo(() => {
    const blocked = new Set<string>();
    if (editing) {
      blocked.add(editing.id);
      let grew = true;
      while (grew) {
        grew = false;
        for (const item of scopedCategories) {
          if (item.parentId && blocked.has(item.parentId) && !blocked.has(item.id)) {
            blocked.add(item.id);
            grew = true;
          }
        }
      }
    }
    return scopedCategories
      .filter((c) => !blocked.has(c.id))
      .map((c) => ({ id: c.id, label: localizedPath(c) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [editing, scopedCategories, localizedPath]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-cat',
        label: t('actionCreateCategory'),
        icon: Plus,
        primary: true,
        onSelect: () => openCreate(null),
      },
      {
        id: 'export-categories-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-categories.csv',
            [
              t('colCategoryName'),
              t('fieldSlug'),
              t('colCategoryParent'),
              t('categoryDescription'),
              t('colCategoryItems'),
              t('colSortOrder'),
              t('colStatus'),
            ],
            filtered.map((c) => [
              resolveLocalized(c.name, locale, defaultContentLocale),
              localizedPath(c),
              c.parentId
                ? resolveLocalized(
                    categoryById.get(c.parentId)?.name ?? {},
                    locale,
                    defaultContentLocale
                  )
                : t('categoryNoParent'),
              descriptionText(c),
              c.itemsCount ?? 0,
              c.sortOrder,
              c.active ? t('langStateActive') : t('langStateDisabled'),
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-categories-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-categories.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categoryType, locale, filtered, defaultContentLocale, localizedPath, categoryById]
  );

  const columns: GridColumn<CategoryItem>[] = [
    {
      key: 'name',
      label: t('colCategoryName'),
      render: (item) => (
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)]">
            <SmartImage
              src={item.thumbnail}
              alt={resolveLocalized(item.name, locale, defaultContentLocale)}
              preset="xs"
              fit="cover"
              zoomable={Boolean(item.thumbnail)}
              showZoomHint={false}
              containerClassName="h-full w-full"
              fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
            />
          </div>
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900 dark:text-slate-100">
              {resolveLocalized(item.name, locale, defaultContentLocale)}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              /{localizedPath(item)}
            </div>
            {descriptionText(item) && (
              <div className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                {descriptionText(item)}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'parent',
      label: t('colCategoryParent'),
      widthClass: 'w-40',
      render: (item) => (
        <span className="truncate text-xs text-slate-600 dark:text-slate-300">
          {item.parentId
            ? resolveLocalized(
                categoryById.get(item.parentId)?.name ?? {},
                locale,
                defaultContentLocale
              ) || '—'
            : t('categoryNoParent')}
        </span>
      ),
    },
    {
      key: 'items',
      label: t('colCategoryItems'),
      widthClass: 'w-32',
      render: (item) => (
        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {item.itemsCount ?? 0}
          </span>
          <span>{t('catItemsShort')}</span>
          {(childrenCountById.get(item.id) ?? 0) > 0 && (
            <span className="font-mono">· {childrenCountById.get(item.id)}</span>
          )}
        </div>
      ),
    },
    {
      key: 'languages',
      label: t('colLanguages'),
      widthClass: 'w-28',
      render: (item) => (
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {enabledLanguages
            .filter((l) => item.name[l.code]?.trim())
            .map((l) => l.code.toUpperCase())
            .join(' · ')}
        </span>
      ),
    },
    {
      key: 'active',
      label: t('colStatus'),
      widthClass: 'w-28',
      render: (item) => (
        <StatusBadge
          label={item.active ? t('langStateActive') : t('langStateDisabled')}
          tone={item.active ? 'success' : 'neutral'}
          dot
        />
      ),
    },
  ];

  type CategoryTreeNode = CategoryItem & { children: CategoryTreeNode[] } & Record<string, unknown>;

  const categoryTree = useMemo<CategoryTreeNode[]>(() => {
    const map = new Map<string, CategoryTreeNode>();
    for (const item of filtered) {
      map.set(item.id, { ...item, children: [] });
    }
    const roots: CategoryTreeNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }, [filtered]);

  const handleCategoryTreeChange = async (nextTree: CategoryTreeNode[]) => {
    const updates: Array<{ id: string; parentId: string | null; sortOrder: number }> = [];
    const flatten = (nodes: CategoryTreeNode[], parentId: string | null) => {
      nodes.forEach((n, idx) => {
        updates.push({ id: n.id, parentId, sortOrder: idx + 1 });
        if (Array.isArray(n.children) && n.children.length > 0) {
          flatten(n.children, n.id);
        }
      });
    };
    flatten(nextTree, null);

    const updateMap = new Map(updates.map((u) => [u.id, u]));
    setCategories((prev) =>
      prev.map((c) => {
        const u = updateMap.get(c.id);
        return u ? { ...c, parentId: u.parentId, sortOrder: u.sortOrder } : c;
      })
    );

    if (dbConnected) {
      const changed = updates.filter((u) => {
        const orig = categories.find((x) => x.id === u.id);
        return !orig || orig.parentId !== u.parentId || orig.sortOrder !== u.sortOrder;
      });
      await Promise.all(
        changed.map((u) =>
          apiFetch(`/api/categories/${encodeURIComponent(u.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ parentId: u.parentId, sortOrder: u.sortOrder }),
          }).catch(() => null)
        )
      );
      showToast(t('toastSavedCategory'));
    }
  };

  return (
    <Page
      title={
        categoryType === 'product'
          ? t('productCategoriesTitle')
          : t('contentCategoriesTitle')
      }
      subtitle={
        categoryType === 'product'
          ? t('productCategoriesSubtitle')
          : t('contentCategoriesSubtitle')
      }
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      viewMode={viewMode}
      onViewModeChange={(m) => {
        setTreeMode(false);
        setViewMode(m);
      }}
      toolbarRight={
        <button
          type="button"
          onClick={() => setTreeMode((v) => !v)}
          title={t('catTreeTitle')}
          className={cn(
            'btn-glass !h-8',
            treeMode && 'border-indigo-500/40 text-indigo-600 dark:text-indigo-300'
          )}
        >
          <FolderTree className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t('catTreeShort')}</span>
        </button>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {scopedCategories.length} {t('recordsCount')}
        </span>
      }
      loading={loading}
      fill={!treeMode}
    >
      {treeMode ? (
        <BentoCard solid>
          {loading ? (
            <div className="space-y-2.5 py-1">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] px-3 py-2.5',
                    idx % 3 === 1 && 'ml-6',
                    idx % 3 === 2 && 'ml-12'
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="h-7 w-7 shrink-0 animate-pulse rounded-md bg-slate-200 dark:bg-white/10" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="h-3 w-40 max-w-[60%] animate-pulse rounded bg-slate-200 dark:bg-white/10" />
                      <div className="h-2.5 w-24 max-w-[40%] animate-pulse rounded bg-slate-200/70 dark:bg-white/[0.07]" />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="h-3 w-12 animate-pulse rounded bg-slate-200/70 dark:bg-white/[0.07]" />
                    <div className="h-5 w-16 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
          <TreeMenu
            items={categoryTree}
            fieldNames={{ id: 'id', label: 'id', children: 'children' }}
            hideCheckbox
            draggable
            cardClickable
            onNodeClick={openEdit}
            onChange={(nextTree) => void handleCategoryTreeChange(nextTree)}
            actionOptions={(node) => [
              {
                id: 'edit',
                label: t('actionEdit'),
                icon: Edit3,
                onSelect: () => openEdit(node),
              },
              {
                id: 'add-child',
                label: t('categoryAddChild'),
                icon: Plus,
                onSelect: () => openCreate(node.id),
              },
              {
                id: 'toggle',
                label: node.active ? t('langDisable') : t('langEnable'),
                icon: Globe,
                onSelect: () => {
                  const nextActive = !node.active;
                  setCategories((prev) =>
                    prev.map((c) => (c.id === node.id ? { ...c, active: nextActive } : c))
                  );
                  if (dbConnected) {
                    void apiFetch(`/api/categories/${encodeURIComponent(node.id)}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ active: nextActive }),
                    });
                  }
                  showToast(t('toastSavedCategory'));
                },
              },
              {
                id: 'delete',
                label: t('deleteConfirmBtn'),
                icon: Trash2,
                tone: 'danger',
                onSelect: () => setDeleteTarget(node),
              },
            ]}
            renderLabel={(node) => {
              const title = resolveLocalized(node.name, locale, defaultContentLocale);
              const description = descriptionText(node);
              return (
                <div className="flex items-center justify-between gap-2 py-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="h-7 w-7 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)]">
                      <SmartImage
                        src={node.thumbnail}
                        alt={title}
                        preset="xs"
                        fit="cover"
                        showZoomHint={false}
                        containerClassName="h-full w-full"
                        fallbackIcon={<FolderTree className="h-3.5 w-3.5 text-slate-400" />}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {title}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-400">
                        /{localizedPath(node)}
                      </span>
                      {description && (
                        <span className="ml-2 hidden truncate text-[11px] text-slate-400 md:inline">
                          {description}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {(childrenCountById.get(node.id) ?? 0) > 0 && (
                      <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                        {childrenCountById.get(node.id)} {t('catChildrenShort')}
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {node.itemsCount ?? 0} {t('catItemsShort')}
                    </span>
                    <StatusBadge
                      label={node.active ? t('langStateActive') : t('langStateDisabled')}
                      tone={node.active ? 'success' : 'neutral'}
                      dot
                    />
                  </div>
                </div>
              );
            }}
          />
          )}
        </BentoCard>
      ) : (
      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        loading={loading}
        scrollable
        onRowClick={openEdit}
        rowActions={(item) => [
          {
            id: 'edit',
            label: t('actionEdit'),
            icon: Edit3,
            onSelect: () => openEdit(item),
          },
          {
            id: 'add-child',
            label: t('categoryAddChild'),
            icon: Plus,
            onSelect: () => openCreate(item.id),
          },
          {
            id: 'toggle',
            label: item.active ? t('langDisable') : t('langEnable'),
            icon: Globe,
            onSelect: () => {
              const nextActive = !item.active;
              setCategories((prev) =>
                prev.map((c) => (c.id === item.id ? { ...c, active: nextActive } : c))
              );
              if (dbConnected) {
                void apiFetch(`/api/categories/${encodeURIComponent(item.id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ active: nextActive }),
                });
              }
              showToast(t('toastSavedCategory'));
            },
          },
          {
            id: 'delete',
            label: t('deleteConfirmBtn'),
            icon: Trash2,
            tone: 'danger',
            onSelect: () => setDeleteTarget(item),
          },
        ]}
        renderCard={(item, actionsMenu) => {
          const title = resolveLocalized(item.name, locale, defaultContentLocale);
          const description = descriptionText(item);
          const parentName = item.parentId
            ? resolveLocalized(
                categoryById.get(item.parentId)?.name ?? {},
                locale,
                defaultContentLocale
              )
            : '';
          return (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--tm-hairline)]">
                    <SmartImage
                      src={item.thumbnail}
                      alt={title}
                      preset="xs"
                      fit="cover"
                      showZoomHint={false}
                      containerClassName="h-full w-full"
                      fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {title}
                    </h3>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      /{localizedPath(item)}
                    </p>
                    {parentName && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {t('colCategoryParent')}: {parentName}
                      </p>
                    )}
                  </div>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              {description && (
                <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {description}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                <span className="font-mono tabular-nums">
                  {item.itemsCount ?? 0} {t('catItemsShort')}
                  {(childrenCountById.get(item.id) ?? 0) > 0 &&
                    ` · ${childrenCountById.get(item.id)} ${t('catChildrenShort')}`}
                </span>
                <span
                  className={
                    item.active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                  }
                >
                  {item.active ? t('langStateActive') : t('langStateDisabled')}
                </span>
              </div>
            </article>
          );
        }}
      />
      )}

      <ResponsiveSlideover
        open={slideoverOpen}
        onClose={() => setSlideoverOpen(false)}
        title={editing ? t('editCategory') : t('createCategory')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSlideoverOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="btn-glass-primary min-h-[40px] px-4"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-1.5 dark:border-white/10 dark:bg-white/[0.025]">
            <div className="flex flex-wrap items-center gap-1">
              {enabledLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setEditLocale(lang.code)}
                  className={cn(
                    'h-7 rounded-md px-2.5 text-xs font-normal transition-colors',
                    editLocale === lang.code
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/10'
                  )}
                >
                  {lang.nativeName}
                </button>
              ))}
            </div>
            {(editLocale === 'vi' || editLocale === 'en') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isTranslatingCat}
                onClick={() => void handleTranslateCategory()}
                className="border-indigo-200/80 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
              >
                {isTranslatingCat ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {isTranslatingCat
                    ? t('aiTranslating')
                    : editLocale === 'vi'
                      ? t('aiTranslateToEn')
                      : t('aiTranslateToVi')}
                </span>
              </Button>
            )}
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldCategoryName')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftName[editLocale] ?? ''}
              onChange={(e) =>
                setDraftName((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldSlug')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftSlug[editLocale] ?? ''}
              onChange={(e) =>
                setDraftSlug((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder={t('fieldSlugPlaceholder')}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('categoryDescription')} ({editLocale.toUpperCase()})
            </span>
            <AppTextarea
              rows={3}
              value={draftDescription[editLocale] ?? ''}
              onChange={(e) =>
                setDraftDescription((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder={t('categoryDescriptionPlaceholder')}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('categoryThumbnail')}
            </span>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[var(--tm-hairline)]">
                <SmartImage
                  src={draftThumbnail}
                  alt={t('categoryThumbnail')}
                  preset="xs"
                  fit="cover"
                  showZoomHint={false}
                  containerClassName="h-full w-full"
                  fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
                />
              </div>
              <AppInput
                type="url"
                value={draftThumbnail}
                onChange={(e) => setDraftThumbnail(e.target.value)}
                placeholder="https://..."
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{t('categoryThumbnailHint')}</p>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('colCategoryParent')}
            </span>
            <AppSelect
              value={draftParentId ?? ''}
              onChange={(e) => setDraftParentId(e.target.value || null)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="">{t('categoryNoParent')}</option>
              {parentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </AppSelect>
          </label>

          <div className="flex items-center justify-between border-t border-slate-200/70 pt-3.5 dark:border-white/[0.06]">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldActiveState')}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draftActive}
              onClick={() => setDraftActive((v) => !v)}
              className={cn(
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                draftActive ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-white/15'
              )}
            >
              <span
                className={cn(
                  'inline-block h-4 w-4 rounded-full bg-white transition-transform',
                  draftActive ? 'translate-x-6' : 'translate-x-1'
                )}
              />
            </button>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setCategories((prev) => prev.filter((c) => c.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedCategory'));
          setDeleteTarget(null);
        }}
        title={t('deleteCategoryConfirmTitle')}
        message={
          deleteTarget ? resolveLocalized(deleteTarget.name, locale, defaultContentLocale) : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}

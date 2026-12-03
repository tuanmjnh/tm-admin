'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Edit3,
  ExternalLink,
  FileJson,
  FileText,
  FolderPlus,
  FolderTree,
  Layers,
  Link2,
  ListTree,
  Plus,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { TreeMenu } from '@/components/tm-ui/TreeMenu';
import type { PageAction } from '@/components/tm-ui/types';
import { slugifyText, type CategoryItem, type MenuGroupItem, type MenuNavItem, type StaticPageItem } from '../types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface SourcePostLite {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
}

interface MenusViewProps {
  menus: MenuNavItem[];
  setMenus: React.Dispatch<React.SetStateAction<MenuNavItem[]>>;
  staticPages?: StaticPageItem[];
  posts?: SourcePostLite[];
  categories?: CategoryItem[];
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (action: string, summary: string, targetCode?: string) => void;
}

type SourceTab = 'pages' | 'posts' | 'categories' | 'custom';

export function MenusView({
  menus,
  setMenus,
  staticPages = [],
  posts = [],
  categories = [],
  dbConnected,
  showToast,
  onRecordAudit,
}: MenusViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const { isRoot } = useAuth();
  const isVi = locale === 'vi';

  const [menuGroups, setMenuGroups] = useState<MenuGroupItem[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState<string>('');
  const [locationTab, setLocationTab] = useState<MenuNavItem['location']>('header');
  const [search, setSearch] = useState('');
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [groupSearch, setGroupSearch] = useState('');

  // Menu Item Form Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MenuNavItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [draftLocation, setDraftLocation] = useState<MenuNavItem['location']>('header');
  const [draftLabel, setDraftLabel] = useState<LocalizedText>({});
  const [draftHref, setDraftHref] = useState<LocalizedText>({});
  const [draftLinkType, setDraftLinkType] = useState<MenuNavItem['linkType']>('internal');
  const [draftParentId, setDraftParentId] = useState<string>('');
  const [draftSortOrder, setDraftSortOrder] = useState<number>(1);
  const [draftNewTab, setDraftNewTab] = useState<boolean>(false);
  const [draftActive, setDraftActive] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<MenuNavItem | null>(null);

  // Menu Group CRUD Slideover
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<MenuGroupItem | null>(null);
  const [groupTitle, setGroupTitle] = useState<LocalizedText>({});
  const [groupSlug, setGroupSlug] = useState<LocalizedText>({});
  const [groupPosition, setGroupPosition] = useState('header');
  const [groupActive, setGroupActive] = useState(true);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<MenuGroupItem | null>(null);

  // Menu Builder Source Picker Slideover
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceTab, setSourceTab] = useState<SourceTab>('pages');
  const [sourceSearch, setSourceSearch] = useState('');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [customSourceTitle, setCustomSourceTitle] = useState('');
  const [customSourceUrl, setCustomSourceUrl] = useState('/');
  const [addingSources, setAddingSources] = useState(false);

  // Tree Multi-select & Bulk Delete
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  useEffect(() => {
    if (!dbConnected) return;
    let cancelled = false;
    apiFetch('/api/menus')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.menuGroups) && data.menuGroups.length > 0) {
          setMenuGroups(data.menuGroups as MenuGroupItem[]);
          setSelectedMenuId((prev) => prev || data.menuGroups[0].id);
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [dbConnected]);

  const hasMenuGroups = menuGroups.length > 0;
  const activeGroup = useMemo(
    () => menuGroups.find((g) => g.id === selectedMenuId) ?? null,
    [menuGroups, selectedMenuId]
  );

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return menuGroups;
    return menuGroups.filter((g) => {
      const ttl = resolveLocalized(g.title, locale, defaultContentLocale).toLowerCase();
      return ttl.includes(q) || g.position.toLowerCase().includes(q);
    });
  }, [menuGroups, groupSearch, locale, defaultContentLocale]);

  const locationItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menus
      .filter((m) => {
        if (hasMenuGroups && selectedMenuId) {
          if (m.menuId !== selectedMenuId) return false;
        } else if (m.location !== locationTab) {
          return false;
        }
        if (!q) return true;
        const lbl = resolveLocalized(m.label, locale, defaultContentLocale).toLowerCase();
        const href = resolveLocalized(m.href, locale, defaultContentLocale).toLowerCase();
        return lbl.includes(q) || href.includes(q);
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [menus, hasMenuGroups, selectedMenuId, locationTab, search, locale, defaultContentLocale]);

  const topLevelOptions = useMemo(
    () =>
      menus.filter((m) => {
        const sameGroup = hasMenuGroups && selectedMenuId ? m.menuId === selectedMenuId : m.location === draftLocation;
        return sameGroup && !m.parentId && m.id !== editing?.id;
      }),
    [menus, hasMenuGroups, selectedMenuId, draftLocation, editing?.id]
  );

  const openCreate = (parentId = '') => {
    setEditing(null);
    setEditLocale(defaultContentLocale);
    const resolvedLoc: MenuNavItem['location'] =
      activeGroup?.position === 'footer' || activeGroup?.position === 'quick'
        ? activeGroup.position
        : locationTab;
    setDraftLocation(resolvedLoc);
    setDraftLabel({ [defaultContentLocale]: '' });
    setDraftHref({ [defaultContentLocale]: '/' });
    setDraftLinkType('internal');
    setDraftParentId(parentId);
    setDraftSortOrder(locationItems.length + 1);
    setDraftNewTab(false);
    setDraftActive(true);
    setFormOpen(true);
  };

  const openEdit = (item: MenuNavItem) => {
    setEditing(item);
    setEditLocale(defaultContentLocale);
    setDraftLocation(item.location);
    setDraftLabel({ ...item.label });
    setDraftHref({ ...item.href });
    setDraftLinkType(item.linkType);
    setDraftParentId(item.parentId ?? '');
    setDraftSortOrder(item.sortOrder);
    setDraftNewTab(item.openInNewTab);
    setDraftActive(item.active);
    setFormOpen(true);
  };

  const openCreateGroup = () => {
    setEditingGroup(null);
    setGroupTitle({ [defaultContentLocale]: '' });
    setGroupSlug({ [defaultContentLocale]: '' });
    setGroupPosition('header');
    setGroupActive(true);
    setGroupFormOpen(true);
  };

  const openEditGroup = (group: MenuGroupItem) => {
    setEditingGroup(group);
    setGroupTitle({ ...group.title });
    setGroupSlug({ ...group.slug });
    setGroupPosition(group.position);
    setGroupActive(group.active);
    setGroupFormOpen(true);
  };

  const handleSaveGroup = async () => {
    const nextTitle = { ...groupTitle };
    if (!Object.values(nextTitle).some((v) => v.trim())) {
      nextTitle[defaultContentLocale] = isVi ? 'Nhóm menu mới' : 'New menu group';
    }
    const nextSlug = { ...groupSlug };
    for (const lang of enabledLanguages) {
      const ttl = nextTitle[lang.code]?.trim();
      if (ttl && !nextSlug[lang.code]?.trim()) {
        nextSlug[lang.code] = slugifyText(ttl);
      }
    }
    const payload = {
      title: nextTitle,
      slug: nextSlug,
      position: groupPosition.trim() || 'header',
      sort: editingGroup ? editingGroup.sort : menuGroups.length + 1,
      active: groupActive,
    };

    if (editingGroup) {
      if (dbConnected) {
        const res = await apiFetch(`/api/menus/groups/${encodeURIComponent(editingGroup.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setMenuGroups((prev) => prev.map((g) => (g.id === editingGroup.id ? data.item : g)));
            showToast(t('toastSavedMenu'));
            setGroupFormOpen(false);
            return;
          }
        }
      }
      setMenuGroups((prev) =>
        prev.map((g) => (g.id === editingGroup.id ? { ...g, ...payload } : g))
      );
      setGroupFormOpen(false);
      showToast(t('toastSavedMenu'));
      return;
    }

    if (dbConnected) {
      const res = await apiFetch('/api/menus/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.item) {
          setMenuGroups((prev) => [...prev, data.item]);
          setSelectedMenuId(data.item.id);
          setGroupFormOpen(false);
          showToast(t('toastSavedMenu'));
          return;
        }
      }
    }
    const created: MenuGroupItem = { id: `group-${Date.now()}`, ...payload };
    setMenuGroups((prev) => [...prev, created]);
    setSelectedMenuId(created.id);
    setGroupFormOpen(false);
    showToast(t('toastSavedMenu'));
  };

  const handleSave = async () => {
    const hasLabel = Object.values(draftLabel).some((v) => v.trim());
    if (!hasLabel) return;

    const payload = {
      menuId: editing?.menuId ?? (selectedMenuId || null),
      location: draftLocation,
      label: draftLabel,
      href: draftHref,
      linkType: draftLinkType,
      parentId: draftParentId || null,
      sortOrder: Math.max(0, Math.round(draftSortOrder)),
      openInNewTab: draftNewTab,
      active: draftActive,
    };

    const displayLabel = resolveLocalized(draftLabel, locale, defaultContentLocale);

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/menus/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setMenus((prev) => prev.map((m) => (m.id === editing.id ? data.item : m)));
              setFormOpen(false);
              showToast(t('toastSavedMenu'));
              onRecordAudit?.(t('menuEditTitle'), displayLabel, editing.id);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setMenus((prev) => prev.map((m) => (m.id === editing.id ? { ...m, ...payload } : m)));
      showToast(t('toastSavedMenu'));
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/menus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setMenus((prev) => [...prev, data.item]);
              setFormOpen(false);
              showToast(t('toastSavedMenu'));
              onRecordAudit?.(t('menuCreateTitle'), displayLabel, data.item.id);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: MenuNavItem = { id: `menu-${Date.now()}`, ...payload };
      setMenus((prev) => [...prev, created]);
      showToast(t('toastSavedMenu'));
    }
    setFormOpen(false);
  };

  const handleAddFromSources = async () => {
    const targetParentId = selectedNodeIds[0] || null;
    const resolvedLoc: MenuNavItem['location'] =
      activeGroup?.position === 'footer' || activeGroup?.position === 'quick'
        ? activeGroup.position
        : locationTab;

    const toCreate: Array<{
      label: LocalizedText;
      href: LocalizedText;
      linkType: MenuNavItem['linkType'];
    }> = [];

    if (sourceTab === 'custom') {
      if (!customSourceTitle.trim()) return;
      toCreate.push({
        label: { [defaultContentLocale]: customSourceTitle.trim() },
        href: { [defaultContentLocale]: customSourceUrl.trim() || '/' },
        linkType: customSourceUrl.trim().startsWith('http') ? 'external' : 'internal',
      });
    } else if (sourceTab === 'pages') {
      for (const id of selectedSourceIds) {
        const pg = staticPages.find((p) => p.id === id);
        if (!pg) continue;
        const href: LocalizedText = {};
        for (const [loc, sl] of Object.entries(pg.slug)) {
          if (sl) href[loc] = `/${sl.replace(/^\/+/, '')}`;
        }
        toCreate.push({ label: { ...pg.title }, href, linkType: 'internal' });
      }
    } else if (sourceTab === 'posts') {
      for (const id of selectedSourceIds) {
        const ps = posts.find((p) => p.id === id);
        if (!ps) continue;
        const href: LocalizedText = {};
        for (const [loc, sl] of Object.entries(ps.slug)) {
          if (sl) href[loc] = `/posts/${sl.replace(/^\/+/, '')}`;
        }
        toCreate.push({ label: { ...ps.title }, href, linkType: 'internal' });
      }
    } else if (sourceTab === 'categories') {
      for (const id of selectedSourceIds) {
        const cat = categories.find((c) => c.id === id);
        if (!cat) continue;
        const href: LocalizedText = {};
        for (const [loc, sl] of Object.entries(cat.slug)) {
          if (sl) href[loc] = `/category/${sl.replace(/^\/+/, '')}`;
        }
        toCreate.push({ label: { ...cat.name }, href, linkType: 'category' });
      }
    }

    if (toCreate.length === 0) return;
    setAddingSources(true);

    try {
      const createdItems: MenuNavItem[] = [];
      for (let idx = 0; idx < toCreate.length; idx++) {
        const entry = toCreate[idx];
        const payload = {
          menuId: selectedMenuId || null,
          location: resolvedLoc,
          label: entry.label,
          href: entry.href,
          linkType: entry.linkType,
          parentId: targetParentId,
          sortOrder: locationItems.length + idx + 1,
          openInNewTab: false,
          active: true,
        };
        if (dbConnected) {
          const res = await apiFetch('/api/menus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              createdItems.push(data.item as MenuNavItem);
              continue;
            }
          }
        }
        createdItems.push({ id: `menu-${Date.now()}-${idx}`, ...payload });
      }

      setMenus((prev) => [...prev, ...createdItems]);
      setSelectedSourceIds([]);
      setCustomSourceTitle('');
      setCustomSourceUrl('/');
      setSourceOpen(false);
      showToast(
        isVi
          ? `Đã thêm ${createdItems.length} mục vào menu`
          : `Added ${createdItems.length} items to menu`
      );
    } finally {
      setAddingSources(false);
    }
  };

  const handleToggleActive = async (item: MenuNavItem) => {
    const nextActive = !item.active;
    setMenus((prev) => prev.map((m) => (m.id === item.id ? { ...m, active: nextActive } : m)));
    if (dbConnected) {
      await apiFetch(`/api/menus/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: nextActive }),
      });
    }
    showToast(t('toastSavedMenu'));
  };

  const handleShiftOrder = async (item: MenuNavItem, direction: -1 | 1) => {
    const idx = locationItems.findIndex((m) => m.id === item.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= locationItems.length) return;
    const other = locationItems[swapIdx];

    const aOrder = other.sortOrder;
    const bOrder = item.sortOrder;
    setMenus((prev) =>
      prev.map((m) => {
        if (m.id === item.id) return { ...m, sortOrder: aOrder };
        if (m.id === other.id) return { ...m, sortOrder: bOrder };
        return m;
      })
    );
    if (dbConnected) {
      await Promise.all([
        apiFetch(`/api/menus/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sortOrder: aOrder }),
        }),
        apiFetch(`/api/menus/${encodeURIComponent(other.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sortOrder: bOrder }),
        }),
      ]);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedNodeIds.length === 0) return;
    const ids = [...selectedNodeIds];
    setMenus((prev) => prev.filter((m) => !ids.includes(m.id)));
    setSelectedNodeIds([]);
    setBulkDeleteOpen(false);
    if (dbConnected) {
      await Promise.all(
        ids.map((id) =>
          apiFetch(`/api/menus/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null)
        )
      );
    }
    showToast(t('toastDeletedMenu'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'open-source-builder',
        label: isVi ? 'Thêm từ nguồn' : 'Add from sources',
        icon: Layers,
        primary: true,
        tone: 'neutral',
        onSelect: () => setSourceOpen(true),
      },
      {
        id: 'create-menu',
        label: t('actionCreateMenu'),
        icon: Plus,
        primary: true,
        onSelect: () => openCreate(),
      },
      {
        id: 'create-menu-group',
        label: isVi ? 'Tạo nhóm Menu' : 'New Menu Group',
        icon: FolderPlus,
        onSelect: openCreateGroup,
      },
      {
        id: 'export-menus-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-menus.json', {
            exportedAt: new Date().toISOString(),
            total: menus.length,
            items: menus,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, locationTab, locationItems.length, defaultContentLocale, menus, selectedMenuId]
  );

  const linkTypeLabel: Record<MenuNavItem['linkType'], string> = {
    internal: t('menuTypeInternal'),
    category: t('menuTypeCategory'),
    external: t('menuTypeExternal'),
  };

  const activeTopLevelPreview = locationItems.filter((m) => m.active && !m.parentId);

  type MenuTreeNode = MenuNavItem & { children: MenuTreeNode[] } & Record<string, unknown>;

  const menuTree = useMemo<MenuTreeNode[]>(() => {
    const map = new Map<string, MenuTreeNode>();
    for (const item of locationItems) {
      map.set(item.id, { ...item, children: [] });
    }
    const roots: MenuTreeNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }, [locationItems]);

  const handleTreeChange = async (nextTree: MenuTreeNode[]) => {
    const updates: Array<{ id: string; parentId: string | null; sortOrder: number }> = [];
    const flatten = (nodes: MenuTreeNode[], parentId: string | null) => {
      nodes.forEach((n, idx) => {
        updates.push({ id: n.id, parentId, sortOrder: idx + 1 });
        if (Array.isArray(n.children) && n.children.length > 0) {
          flatten(n.children, n.id);
        }
      });
    };
    flatten(nextTree, null);

    const updateMap = new Map(updates.map((u) => [u.id, u]));
    setMenus((prev) =>
      prev.map((m) => {
        const u = updateMap.get(m.id);
        return u ? { ...m, parentId: u.parentId, sortOrder: u.sortOrder } : m;
      })
    );

    if (dbConnected) {
      const changed = updates.filter((u) => {
        const orig = locationItems.find((x) => x.id === u.id);
        return !orig || orig.parentId !== u.parentId || orig.sortOrder !== u.sortOrder;
      });
      await Promise.all(
        changed.map((u) =>
          apiFetch(`/api/menus/${encodeURIComponent(u.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ parentId: u.parentId, sortOrder: u.sortOrder }),
          }).catch(() => null)
        )
      );
      showToast(t('toastSavedMenu'));
    }
  };

  const activeGroupLabel = activeGroup
    ? resolveLocalized(activeGroup.title, locale, defaultContentLocale)
    : isVi
      ? 'Chọn nhóm Menu'
      : 'Select Menu';

  const sourceList = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    if (sourceTab === 'pages') {
      return staticPages
        .map((p) => ({
          id: p.id,
          title: resolveLocalized(p.title, locale, defaultContentLocale),
          sub: `/${resolveLocalized(p.slug, locale, defaultContentLocale)}`,
        }))
        .filter((x) => !q || x.title.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q));
    }
    if (sourceTab === 'posts') {
      return posts
        .map((p) => ({
          id: p.id,
          title: resolveLocalized(p.title, locale, defaultContentLocale),
          sub: `/posts/${resolveLocalized(p.slug, locale, defaultContentLocale)}`,
        }))
        .filter((x) => !q || x.title.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q));
    }
    if (sourceTab === 'categories') {
      return categories
        .map((c) => ({
          id: c.id,
          title: resolveLocalized(c.name, locale, defaultContentLocale),
          sub: `/category/${resolveLocalized(c.slug, locale, defaultContentLocale)}`,
        }))
        .filter((x) => !q || x.title.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q));
    }
    return [];
  }, [sourceTab, sourceSearch, staticPages, posts, categories, locale, defaultContentLocale]);

  return (
    <Page
      title={t('menusTitle')}
      subtitle={t('menusSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      toolbarRight={
        <div className="flex items-center gap-2">
          {isRoot && selectedNodeIds.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="btn-glass-danger !h-8"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {isVi ? `Xóa (${selectedNodeIds.length})` : `Delete (${selectedNodeIds.length})`}
              </span>
            </button>
          )}

          {hasMenuGroups ? (
            <Popover open={groupPickerOpen} onOpenChange={setGroupPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  title={activeGroupLabel}
                  className="btn-glass !h-8 max-w-[240px] sm:max-w-[300px]"
                >
                  <ListTree className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <span className="truncate">{activeGroupLabel}</span>
                  <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                    {locationItems.length}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(92vw,380px)] space-y-2.5 p-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--tm-hairline)] pb-2">
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                    {isVi ? 'Nhóm Menu & Điều hướng' : 'Menu Groups'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setGroupPickerOpen(false);
                      openCreateGroup();
                    }}
                    className="btn-glass-primary !h-7 !px-2.5"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{isVi ? 'Tạo nhóm' : 'New'}</span>
                  </button>
                </div>

                <AppInput
                  showCount={false}
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder={isVi ? 'Tìm nhóm menu...' : 'Filter menu groups...'}
                  className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
                />

                <div className="max-h-72 space-y-1 overflow-y-auto pr-0.5">
                  {filteredGroups.map((g) => {
                    const count = menus.filter((m) => m.menuId === g.id).length;
                    const active = g.id === selectedMenuId;
                    const gTitle = resolveLocalized(g.title, locale, defaultContentLocale);
                    return (
                      <div
                        key={g.id}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors',
                          active
                            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
                            : 'hover:bg-[var(--tm-surface-subtle)] text-slate-700 dark:text-slate-200'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMenuId(g.id);
                            setSelectedNodeIds([]);
                            setGroupPickerOpen(false);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="truncate font-medium whitespace-nowrap">{gTitle}</span>
                          <span className="shrink-0 rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {g.position}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {count}
                          </span>
                          <button
                            type="button"
                            title={t('actionEdit')}
                            onClick={() => {
                              setGroupPickerOpen(false);
                              openEditGroup(g);
                            }}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          {isRoot && (
                            <button
                              type="button"
                              title={t('actionDelete')}
                              onClick={() => {
                                setGroupPickerOpen(false);
                                setDeleteGroupTarget(g);
                              }}
                              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            <div
              className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-md border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
              role="tablist"
            >
              {(
                [
                  ['header', t('menuLocHeader')],
                  ['footer', t('menuLocFooter')],
                  ['quick', t('menuLocQuick')],
                ] as const
              ).map(([loc, label]) => (
                <button
                  key={loc}
                  type="button"
                  role="tab"
                  aria-selected={locationTab === loc}
                  onClick={() => setLocationTab(loc)}
                  className={cn(
                    'h-7 shrink-0 rounded-[5px] px-3 text-xs font-normal transition-colors whitespace-nowrap',
                    locationTab === loc
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {locationItems.length} {t('recordsCount')}
        </span>
      }
    >
      <BentoGrid>
        {/* Live Storefront Bar Preview */}
        <BentoCard
          span={12}
          spanSm={6}
          blur
          title={t('menuPreviewTitle')}
          subtitle={t('menuPreviewSubtitle')}
        >
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-3 dark:border-white/10 dark:bg-[#0d1017]/80">
            {activeTopLevelPreview.length === 0 ? (
              <span className="text-xs text-slate-400">—</span>
            ) : (
              activeTopLevelPreview.map((item) => {
                const children = locationItems.filter((c) => c.active && c.parentId === item.id);
                return (
                  <div key={item.id} className="flex items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {resolveLocalized(item.label, locale, defaultContentLocale)}
                    </span>
                    {children.length > 0 && (
                      <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                        (+{children.length})
                      </span>
                    )}
                    {item.openInNewTab && <ExternalLink className="h-3 w-3 text-slate-400" />}
                  </div>
                );
              })
            )}
          </div>
        </BentoCard>

        {/* Menu Items Tree (Drag & Drop Sort + Nesting + Multi-select) */}
        <BentoCard span={12} spanSm={6} solid>
          <TreeMenu
            items={menuTree}
            fieldNames={{ id: 'id', label: 'id', children: 'children' }}
            defaultExpandAll
            hideCheckbox={false}
            selectedKeys={selectedNodeIds}
            onNodeSelect={({ node, isSelected }) => {
              setSelectedNodeIds((prev) =>
                isSelected ? [...prev, node.id] : prev.filter((x) => x !== node.id)
              );
            }}
            draggable
            cardClickable
            onNodeClick={(node) => openEdit(node)}
            onChange={(nextTree) => void handleTreeChange(nextTree)}
            actionOptions={(node) => {
              const idx = locationItems.findIndex((x) => x.id === node.id);
              return [
                {
                  id: 'add-child',
                  label: isVi ? 'Thêm mục con' : 'Add child item',
                  icon: Plus,
                  onSelect: () => openCreate(node.id),
                },
                {
                  id: 'edit',
                  label: t('actionEdit'),
                  icon: Edit3,
                  onSelect: () => openEdit(node),
                },
                {
                  id: 'up',
                  label: t('menuMoveUp'),
                  icon: ArrowUp,
                  disabled: idx <= 0,
                  onSelect: () => void handleShiftOrder(node, -1),
                },
                {
                  id: 'down',
                  label: t('menuMoveDown'),
                  icon: ArrowDown,
                  disabled: idx === -1 || idx >= locationItems.length - 1,
                  onSelect: () => void handleShiftOrder(node, 1),
                },
                {
                  id: 'toggle',
                  label: node.active ? t('langStateDisabled') : t('langStateActive'),
                  icon: Check,
                  onSelect: () => void handleToggleActive(node),
                },
                {
                  id: 'delete',
                  label: t('actionDelete'),
                  icon: Trash2,
                  tone: 'danger',
                  onSelect: () => setDeleteTarget(node),
                },
              ];
            }}
            renderLabel={(node) => {
              const displayLabel = resolveLocalized(node.label, locale, defaultContentLocale);
              const displayHref = resolveLocalized(node.href, locale, defaultContentLocale, '/');
              return (
                <div className="flex items-center justify-between gap-3 py-0.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {displayLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · {linkTypeLabel[node.linkType]}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {displayHref}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                      {enabledLanguages
                        .filter((l) => node.label[l.code]?.trim())
                        .map((l) => l.code.toUpperCase())
                        .join(' · ')}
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
        </BentoCard>
      </BentoGrid>

      {/* MENU BUILDER SOURCE PICKER SLIDEOVER */}
      <ResponsiveSlideover
        open={sourceOpen}
        onClose={() => setSourceOpen(false)}
        title={isVi ? 'Menu Builder — Thêm từ nguồn' : 'Menu Builder — Add from Sources'}
        description={
          selectedNodeIds[0]
            ? isVi
              ? 'Các mục mới sẽ được thêm làm mục con của mục đang chọn trên cây.'
              : 'Selected items will be added under the currently checked node.'
            : isVi
              ? 'Chọn trang, bài viết, danh mục hoặc nhập URL để thêm nhanh vào menu.'
              : 'Pick pages, posts, categories, or a custom URL to add to this menu.'
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSourceOpen(false)}
              className="btn-glass h-9 px-4"
            >
              {t('close')}
            </button>
            <button
              type="button"
              disabled={addingSources || (sourceTab === 'custom' ? !customSourceTitle.trim() : selectedSourceIds.length === 0)}
              onClick={() => void handleAddFromSources()}
              className="btn-glass-primary h-9 px-4"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {addingSources
                  ? isVi
                    ? 'Đang thêm...'
                    : 'Adding...'
                  : sourceTab === 'custom'
                    ? isVi
                      ? 'Thêm liên kết'
                      : 'Add link'
                    : isVi
                      ? `Thêm vào Menu (${selectedSourceIds.length})`
                      : `Add to Menu (${selectedSourceIds.length})`}
              </span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-1">
            {(
              [
                ['pages', isVi ? 'Trang tĩnh' : 'Pages', FileText],
                ['posts', isVi ? 'Bài viết' : 'Posts', FileText],
                ['categories', isVi ? 'Danh mục' : 'Categories', FolderTree],
                ['custom', isVi ? 'URL' : 'Custom', Link2],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSourceTab(key);
                  setSelectedSourceIds([]);
                }}
                className={cn(
                  'inline-flex h-7 items-center justify-center gap-1 rounded-[5px] px-2 text-xs font-normal transition-colors whitespace-nowrap',
                  sourceTab === key
                    ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {sourceTab === 'custom' ? (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('menuFieldLabel')}
                </span>
                <AppInput
                  value={customSourceTitle}
                  onChange={(e) => setCustomSourceTitle(e.target.value)}
                  placeholder={isVi ? 'Ví dụ: Bảng giá 2026' : 'e.g. Pricing 2026'}
                  className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('menuFieldHref')}
                </span>
                <AppInput
                  value={customSourceUrl}
                  onChange={(e) => setCustomSourceUrl(e.target.value)}
                  placeholder="/bang-gia hoặc https://..."
                  className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-2.5">
              <AppInput
                showCount={false}
                value={sourceSearch}
                onChange={(e) => setSourceSearch(e.target.value)}
                placeholder={isVi ? 'Tìm theo tiêu đề hoặc đường dẫn...' : 'Search by title or slug...'}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
              />
              <div className="max-h-96 space-y-1 overflow-y-auto rounded-lg border border-[var(--tm-hairline)] p-2">
                {sourceList.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    {isVi ? 'Không có dữ liệu phù hợp' : 'No matching items'}
                  </p>
                ) : (
                  sourceList.map((src) => {
                    const checked = selectedSourceIds.includes(src.id);
                    return (
                      <label
                        key={src.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-xs transition-colors',
                          checked
                            ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-200'
                            : 'hover:bg-[var(--tm-surface-subtle)]'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedSourceIds((prev) =>
                              e.target.checked ? [...prev, src.id] : prev.filter((x) => x !== src.id)
                            )
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-white/20"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {src.title}
                          </p>
                          <p className="truncate font-mono text-[11px] text-slate-400">{src.sub}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </ResponsiveSlideover>

      {/* CREATE / EDIT MENU GROUP SLIDEOVER */}
      <ResponsiveSlideover
        open={groupFormOpen}
        onClose={() => setGroupFormOpen(false)}
        title={
          editingGroup
            ? isVi
              ? 'Cập nhật Nhóm Menu'
              : 'Edit Menu Group'
            : isVi
              ? 'Tạo Nhóm Menu mới'
              : 'Create Menu Group'
        }
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setGroupFormOpen(false)} className="btn-glass h-9 px-4">
              {t('close')}
            </button>
            <button type="button" onClick={() => void handleSaveGroup()} className="btn-glass-primary h-9 px-4">
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isVi ? 'Tên Nhóm Menu' : 'Group Name'} ({defaultContentLocale.toUpperCase()})
            </span>
            <AppInput
              value={groupTitle[defaultContentLocale] ?? ''}
              onChange={(e) =>
                setGroupTitle((prev) => ({ ...prev, [defaultContentLocale]: e.target.value }))
              }
              placeholder={isVi ? 'Ví dụ: Menu Chân trang' : 'e.g. Footer Menu'}
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {isVi ? 'Vị trí hiển thị (Position)' : 'Position'}
            </span>
            <AppInput
              value={groupPosition}
              onChange={(e) => setGroupPosition(e.target.value)}
              placeholder="header / footer / sidebar / category-product"
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <AppInput
              type="checkbox"
              checked={groupActive}
              onChange={(e) => setGroupActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{t('langStateActive')}</span>
          </label>
        </div>
      </ResponsiveSlideover>

      {/* CREATE / EDIT MENU ITEM SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('menuEditTitle') : t('menuCreateTitle')}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="btn-glass h-9 px-4"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="btn-glass-primary h-9 px-4"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            {enabledLanguages.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setEditLocale(lang.code)}
                className={cn(
                  'h-7 rounded-md px-2.5 text-xs font-medium transition-colors',
                  editLocale === lang.code
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.12]'
                )}
              >
                {lang.nativeName}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldLocation')}
              </span>
              <AppSelect
                value={draftLocation}
                onChange={(e) => setDraftLocation(e.target.value as MenuNavItem['location'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="header">{t('menuLocHeader')}</option>
                <option value="footer">{t('menuLocFooter')}</option>
                <option value="quick">{t('menuLocQuick')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldLinkType')}
              </span>
              <AppSelect
                value={draftLinkType}
                onChange={(e) => setDraftLinkType(e.target.value as MenuNavItem['linkType'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="internal">{t('menuTypeInternal')}</option>
                <option value="category">{t('menuTypeCategory')}</option>
                <option value="external">{t('menuTypeExternal')}</option>
              </AppSelect>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('menuFieldLabel')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftLabel[editLocale] ?? ''}
              onChange={(e) =>
                setDraftLabel((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('menuFieldHref')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftHref[editLocale] ?? ''}
              onChange={(e) =>
                setDraftHref((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder="/products"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldParent')}
              </span>
              <AppSelect
                value={draftParentId}
                onChange={(e) => setDraftParentId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="">{t('menuParentNone')}</option>
                {topLevelOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {resolveLocalized(opt.label, locale, defaultContentLocale)}
                  </option>
                ))}
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('colSortOrder')}
              </span>
              <AppInput
                type="number"
                value={draftSortOrder}
                onChange={(e) => setDraftSortOrder(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <AppInput
                type="checkbox"
                checked={draftNewTab}
                onChange={(e) => setDraftNewTab(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{t('menuFieldNewTab')}</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <AppInput
                type="checkbox"
                checked={draftActive}
                onChange={(e) => setDraftActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{t('langStateActive')}</span>
            </label>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t('actionDelete')}
        message={
          deleteTarget
            ? resolveLocalized(deleteTarget.label, locale, defaultContentLocale)
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          const lbl = resolveLocalized(deleteTarget.label, locale, defaultContentLocale);
          setMenus((prev) => prev.filter((m) => m.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/menus/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          setDeleteTarget(null);
          showToast(t('toastDeletedMenu'));
          onRecordAudit?.(t('actionDelete'), lbl, id);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteGroupTarget)}
        onClose={() => setDeleteGroupTarget(null)}
        title={isVi ? 'Xóa Nhóm Menu?' : 'Delete Menu Group?'}
        message={
          deleteGroupTarget
            ? resolveLocalized(deleteGroupTarget.title, locale, defaultContentLocale)
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
        onConfirm={() => {
          if (!deleteGroupTarget) return;
          const id = deleteGroupTarget.id;
          setMenuGroups((prev) => prev.filter((g) => g.id !== id));
          if (selectedMenuId === id) {
            const next = menuGroups.find((g) => g.id !== id);
            setSelectedMenuId(next?.id ?? '');
          }
          if (dbConnected) {
            void apiFetch(`/api/menus/groups/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          setDeleteGroupTarget(null);
          showToast(t('toastDeletedMenu'));
        }}
      />

      <ConfirmModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title={isVi ? 'Xóa các mục đã chọn?' : 'Delete selected items?'}
        message={
          isVi
            ? `Bạn sắp xóa ${selectedNodeIds.length} mục khỏi menu này.`
            : `You are about to delete ${selectedNodeIds.length} menu items.`
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
        onConfirm={() => void handleBulkDelete()}
      />
    </Page>
  );
}

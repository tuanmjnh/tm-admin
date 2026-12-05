'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileJson,
  Globe,
  Link2,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { FilterPopover } from '@/components/tm-ui/FilterPopover';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AppTextarea } from '@/components/ui/textarea';
import type { ContentRedirectItem } from '../types';

interface SeoAuditIssueItem {
  id: string;
  entityType: 'post' | 'page' | 'product' | 'redirect';
  entityId: string;
  title: string;
  pathOrSlug: string;
  severity: 'critical' | 'warning' | 'info';
  code: string;
  messageVi: string;
  messageEn: string;
  routeHref: '/posts' | '/pages' | '/products' | '/redirects';
}

interface SeoAuditReport {
  checkedAt: string;
  score: number;
  summary: {
    totalScanned: number;
    postsScanned: number;
    pagesScanned: number;
    productsScanned: number;
    redirectsScanned: number;
    criticalCount: number;
    warningCount: number;
    infoCount: number;
    totalIssues: number;
  };
  issues: SeoAuditIssueItem[];
}

interface RedirectsViewProps {
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

const STATUS_CODE_OPTIONS = [
  { value: '301', label: '301 — Permanent' },
  { value: '302', label: '302 — Found (Temporary)' },
  { value: '307', label: '307 — Temporary (Strict)' },
  { value: '308', label: '308 — Permanent (Strict)' },
];

export function RedirectsView({
  dbConnected,
  showToast,
  onRecordAudit,
}: RedirectsViewProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [subTab, setSubTab] = useState<'redirects' | 'audit'>('redirects');
  const [items, setItems] = useState<ContentRedirectItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | '301' | '302' | '307' | '308'>('all');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [pageSize, setPageSize] = useState<number>(60);

  // SEO Health Audit state
  const [auditReport, setAuditReport] = useState<SeoAuditReport | null>(null);
  const [auditLoading, setAuditLoading] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string>('');
  const [auditEntityFilter, setAuditEntityFilter] = useState<
    'all' | 'post' | 'page' | 'product' | 'redirect'
  >('all');
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<
    'all' | 'critical' | 'warning' | 'info'
  >('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContentRedirectItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [draftFrom, setDraftFrom] = useState('');
  const [draftTo, setDraftTo] = useState('');
  const [draftCode, setDraftCode] = useState<'301' | '302' | '307' | '308'>('301');
  const [draftMatchType, setDraftMatchType] = useState<'exact' | 'prefix'>('exact');
  const [draftActive, setDraftActive] = useState(true);
  const [draftNote, setDraftNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<ContentRedirectItem | null>(null);

  const loadRedirects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/redirects', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items)) {
          setItems(data.items as ContentRedirectItem[]);
        }
      }
    } catch {
      // Keep current list on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const res = await apiFetch('/api/redirects', { cache: 'no-store' });
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && Array.isArray(data.items)) {
            setItems(data.items as ContentRedirectItem[]);
          }
        }
      } catch {
        // Keep current list on transient failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadSeoAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError('');
    try {
      const res = await apiFetch('/api/seo/audit', { cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        setAuditError(data?.error || t('seoAuditErrorLoad'));
        return;
      }
      setAuditReport(data as SeoAuditReport);
    } catch {
      setAuditError(t('seoAuditErrorLoad'));
    } finally {
      setAuditLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (subTab !== 'audit' || auditReport) return;
    let cancelled = false;
    async function loadInitialAudit() {
      setAuditLoading(true);
      setAuditError('');
      try {
        const res = await apiFetch('/api/seo/audit', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data) {
          setAuditError(data?.error || t('seoAuditErrorLoad'));
          return;
        }
        setAuditReport(data as SeoAuditReport);
      } catch {
        if (!cancelled) setAuditError(t('seoAuditErrorLoad'));
      } finally {
        if (!cancelled) setAuditLoading(false);
      }
    }
    void loadInitialAudit();
    return () => {
      cancelled = true;
    };
  }, [subTab, auditReport, t]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && String(item.statusCode) !== statusFilter) return false;
      if (activeFilter === 'active' && !item.active) return false;
      if (activeFilter === 'inactive' && item.active) return false;
      if (!q) return true;
      return (
        item.fromPath.toLowerCase().includes(q) ||
        item.toPath.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter, activeFilter]);

  const visibleItems = useMemo(() => filtered.slice(0, pageSize), [filtered, pageSize]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let code301 = 0;
    let code302 = 0;
    let totalHits = 0;
    for (const item of items) {
      if (item.active) activeCount += 1;
      if (item.statusCode === 301 || item.statusCode === 308) code301 += 1;
      else code302 += 1;
      totalHits += item.hits || 0;
    }
    return { total: items.length, activeCount, code301, code302, totalHits };
  }, [items]);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (activeFilter !== 'all' ? 1 : 0);

  const openCreate = () => {
    setEditing(null);
    setFormError('');
    setDraftFrom('/');
    setDraftTo('/');
    setDraftCode('301');
    setDraftMatchType('exact');
    setDraftActive(true);
    setDraftNote('');
    setModalOpen(true);
  };

  const openEdit = (item: ContentRedirectItem) => {
    setEditing(item);
    setFormError('');
    setDraftFrom(item.fromPath);
    setDraftTo(item.toPath);
    setDraftCode(String(item.statusCode) as '301' | '302' | '307' | '308');
    setDraftMatchType(item.matchType);
    setDraftActive(item.active);
    setDraftNote(item.note);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (saving) return;
    const fromTrim = draftFrom.trim();
    const toTrim = draftTo.trim();
    if (!fromTrim.startsWith('/') || fromTrim.startsWith('//')) {
      setFormError(t('redirectsErrFromInvalid'));
      return;
    }
    if (
      !(
        (toTrim.startsWith('/') && !toTrim.startsWith('//')) ||
        /^https?:\/\//i.test(toTrim)
      )
    ) {
      setFormError(t('redirectsErrToInvalid'));
      return;
    }
    if (fromTrim.toLowerCase() === toTrim.toLowerCase()) {
      setFormError(t('redirectsErrLoop'));
      return;
    }

    setSaving(true);
    setFormError('');
    const payload = {
      fromPath: fromTrim,
      toPath: toTrim,
      statusCode: Number(draftCode) as 301 | 302 | 307 | 308,
      matchType: draftMatchType,
      active: draftActive,
      note: draftNote.trim(),
    };

    try {
      if (editing) {
        const res = await apiFetch(`/api/redirects/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.item) {
          setFormError(data?.error || t('redirectsErrSave'));
          return;
        }
        setItems((prev) => prev.map((it) => (it.id === editing.id ? data.item : it)));
        onRecordAudit?.(t('redirectsEditTitle'), `${fromTrim} -> ${toTrim}`, String(payload.statusCode));
        showToast(t('toastSavedRedirect'));
        setModalOpen(false);
      } else {
        const res = await apiFetch('/api/redirects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.item) {
          setFormError(data?.error || t('redirectsErrSave'));
          return;
        }
        setItems((prev) => [data.item, ...prev]);
        onRecordAudit?.(t('redirectsCreateTitle'), `${fromTrim} -> ${toTrim}`, String(payload.statusCode));
        showToast(t('toastSavedRedirect'));
        setModalOpen(false);
      }
    } catch {
      setFormError(t('redirectsErrSave'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: ContentRedirectItem) => {
    const nextActive = !item.active;
    setItems((prev) => prev.map((r) => (r.id === item.id ? { ...r, active: nextActive } : r)));
    if (!dbConnected) return;
    try {
      const res = await apiFetch(`/api/redirects/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: nextActive }),
      });
      if (!res.ok) {
        setItems((prev) => prev.map((r) => (r.id === item.id ? { ...r, active: item.active } : r)));
        showToast(t('redirectsErrSave'));
        return;
      }
      const data = await res.json().catch(() => null);
      if (data?.item) {
        setItems((prev) => prev.map((r) => (r.id === item.id ? data.item : r)));
      }
      showToast(t('toastUpdatedStatus'));
    } catch {
      setItems((prev) => prev.map((r) => (r.id === item.id ? { ...r, active: item.active } : r)));
      showToast(t('redirectsErrSave'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      const res = await apiFetch(`/api/redirects/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast(t('redirectsErrDelete'));
        return;
      }
      setItems((prev) => prev.filter((r) => r.id !== target.id));
      onRecordAudit?.(
        t('actionDelete'),
        `${target.fromPath} -> ${target.toPath}`,
        String(target.statusCode),
        'warning'
      );
      showToast(t('toastDeletedRedirect'));
    } catch {
      showToast(t('redirectsErrDelete'));
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-seo-redirects.csv',
      ['From Path', 'To Path', 'Status Code', 'Match Type', 'Active', 'Hits', 'Note', 'Updated At'],
      filtered.map((r) => [
        r.fromPath,
        r.toPath,
        String(r.statusCode),
        r.matchType,
        r.active ? 'active' : 'inactive',
        String(r.hits),
        r.note,
        r.updatedAt,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-seo-redirects.json', filtered);
    showToast(t('toastJsonDownloaded'));
  };

  const filteredAuditIssues = useMemo(() => {
    const list = auditReport?.issues ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((issue) => {
      if (auditEntityFilter !== 'all' && issue.entityType !== auditEntityFilter) return false;
      if (auditSeverityFilter !== 'all' && issue.severity !== auditSeverityFilter) return false;
      if (!q) return true;
      const msg = locale === 'vi' ? issue.messageVi : issue.messageEn;
      return (
        issue.title.toLowerCase().includes(q) ||
        issue.pathOrSlug.toLowerCase().includes(q) ||
        msg.toLowerCase().includes(q) ||
        issue.code.toLowerCase().includes(q)
      );
    });
  }, [auditReport, search, auditEntityFilter, auditSeverityFilter, locale]);

  const auditFilterCount =
    (auditEntityFilter !== 'all' ? 1 : 0) + (auditSeverityFilter !== 'all' ? 1 : 0);

  const entityLabel = (et: SeoAuditIssueItem['entityType']): string => {
    if (et === 'post') return t('seoAuditEntityPost');
    if (et === 'page') return t('seoAuditEntityPage');
    if (et === 'product') return t('seoAuditEntityProduct');
    return t('seoAuditEntityRedirect');
  };

  const severityLabel = (sev: SeoAuditIssueItem['severity']): string => {
    if (sev === 'critical') return t('seoAuditSeverityCritical');
    if (sev === 'warning') return t('seoAuditSeverityWarning');
    return t('seoAuditSeverityInfo');
  };

  const severityTone = (
    sev: SeoAuditIssueItem['severity']
  ): 'danger' | 'warning' | 'neutral' => {
    if (sev === 'critical') return 'danger';
    if (sev === 'warning') return 'warning';
    return 'neutral';
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      'tm-admin-seo-health-audit.csv',
      ['Entity', 'Title', 'Path / Slug', 'Severity', 'Code', 'Issue'],
      filteredAuditIssues.map((i) => [
        entityLabel(i.entityType),
        i.title,
        i.pathOrSlug,
        severityLabel(i.severity),
        i.code,
        locale === 'vi' ? i.messageVi : i.messageEn,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportAuditJson = () => {
    downloadJson('tm-admin-seo-health-audit.json', auditReport ?? { issues: [] });
    showToast(t('toastJsonDownloaded'));
  };

  const auditColumns: GridColumn<SeoAuditIssueItem>[] = [
    {
      key: 'entityType',
      label: t('seoAuditColEntity'),
      widthClass: 'w-28',
      render: (item) => <StatusBadge label={entityLabel(item.entityType)} tone="accent" />,
    },
    {
      key: 'title',
      label: t('seoAuditColItem'),
      render: (item) => (
        <div className="min-w-0 max-w-[300px]">
          <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.title}
          </p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {item.pathOrSlug}
          </p>
        </div>
      ),
    },
    {
      key: 'message',
      label: t('seoAuditColIssue'),
      render: (item) => (
        <p className="text-xs text-slate-700 dark:text-slate-300">
          {locale === 'vi' ? item.messageVi : item.messageEn}
        </p>
      ),
    },
    {
      key: 'severity',
      label: t('seoAuditColSeverity'),
      widthClass: 'w-28',
      align: 'right',
      render: (item) => (
        <StatusBadge label={severityLabel(item.severity)} tone={severityTone(item.severity)} dot />
      ),
    },
  ];

  const auditRowActions = (item: SeoAuditIssueItem): PageAction[] => [
    {
      id: 'open-module',
      label: t('seoAuditOpenModule'),
      icon: ExternalLink,
      onSelect: () => {
        if (item.routeHref === '/redirects') {
          setSubTab('redirects');
        } else {
          router.push(item.routeHref);
        }
      },
    },
    {
      id: 'copy-path',
      label: t('redirectsCopySource'),
      icon: Copy,
      onSelect: () => {
        void navigator.clipboard?.writeText(item.pathOrSlug);
        showToast(t('redirectsToastCopiedPath'));
      },
    },
  ];

  const pageActions: PageAction[] =
    subTab === 'redirects'
      ? [
          {
            id: 'create',
            label: t('redirectsActionCreate'),
            icon: Plus,
            tone: 'primary',
            primary: true,
            onSelect: openCreate,
          },
          {
            id: 'refresh',
            label: t('actionRefresh'),
            icon: RefreshCw,
            onSelect: () => void loadRedirects(),
          },
          {
            id: 'copy-public-api',
            label: t('redirectsCopyPublicApi'),
            icon: Copy,
            onSelect: () => {
              const ep = '/api/v1/public/redirects';
              const full =
                typeof window !== 'undefined' ? `${window.location.origin}${ep}` : ep;
              void navigator.clipboard?.writeText(full);
              showToast(t('redirectsToastCopiedApi'));
            },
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
        ]
      : [
          {
            id: 'run-seo-audit',
            label: t('seoAuditRunBtn'),
            icon: RefreshCw,
            tone: 'primary',
            primary: true,
            onSelect: () => void loadSeoAudit(),
          },
          {
            id: 'export-audit-csv',
            label: t('actionExportCsv'),
            icon: Download,
            onSelect: handleExportAuditCsv,
          },
          {
            id: 'export-audit-json',
            label: t('actionExportJson'),
            icon: FileJson,
            onSelect: handleExportAuditJson,
          },
        ];

  const columns: GridColumn<ContentRedirectItem>[] = [
    {
      key: 'fromPath',
      label: t('redirectsColFrom'),
      render: (item) => (
        <div className="min-w-0 max-w-[320px]">
          <p className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
            {item.fromPath || '—'}
          </p>
          {item.note && (
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
              {item.note}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'toPath',
      label: t('redirectsColTo'),
      render: (item) => (
        <div className="flex min-w-0 max-w-[320px] items-center gap-1.5">
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate font-mono text-xs text-slate-700 dark:text-slate-300">
            {item.toPath || '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'statusCode',
      label: t('redirectsColCode'),
      widthClass: 'w-28',
      render: (item) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge
            label={String(item.statusCode)}
            tone={item.statusCode === 301 || item.statusCode === 308 ? 'accent' : 'warning'}
          />
          {item.matchType === 'prefix' && (
            <span className="font-mono text-[10px] text-slate-400">*</span>
          )}
        </div>
      ),
    },
    {
      key: 'active',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => (
        <StatusBadge
          label={item.active ? t('langStateActive') : t('langStateDisabled')}
          tone={item.active ? 'success' : 'neutral'}
          dot
        />
      ),
    },
    {
      key: 'hits',
      label: t('redirectsColHits'),
      widthClass: 'w-24',
      align: 'right',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
          {(item.hits ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'updatedAt',
      label: t('colUpdated'),
      widthClass: 'w-28',
      align: 'right',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.updatedAt || '—'}
        </span>
      ),
    },
  ];

  const rowActions = (item: ContentRedirectItem): PageAction[] => [
    {
      id: 'edit',
      label: t('actionEdit'),
      icon: Edit3,
      onSelect: () => openEdit(item),
    },
    {
      id: 'toggle',
      label: item.active ? t('langDisable') : t('langEnable'),
      icon: Globe,
      onSelect: () => void handleToggleActive(item),
    },
    {
      id: 'copy-from',
      label: t('redirectsCopySource'),
      icon: Copy,
      onSelect: () => {
        void navigator.clipboard?.writeText(item.fromPath);
        showToast(t('redirectsToastCopiedPath'));
      },
    },
    {
      id: 'delete',
      label: t('actionDelete'),
      icon: Trash2,
      tone: 'danger',
      onSelect: () => setDeleteTarget(item),
    },
  ];

  return (
    <Page
      title={t('redirectsTitle')}
      subtitle={t('redirectsSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('redirectsSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      totalCount={subTab === 'redirects' ? filtered.length : filteredAuditIssues.length}
      loading={subTab === 'redirects' ? loading : auditLoading}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'redirects'}
              onClick={() => setSubTab('redirects')}
              className={cn(
                'h-7 rounded px-2.5 text-xs font-normal whitespace-nowrap transition-colors',
                subTab === 'redirects'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {t('seoTabRedirects')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'audit'}
              onClick={() => setSubTab('audit')}
              className={cn(
                'h-7 rounded px-2.5 text-xs font-normal whitespace-nowrap transition-colors',
                subTab === 'audit'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {t('seoTabHealthAudit')}
            </button>
          </div>

          {subTab === 'redirects' ? (
            <FilterPopover
              popover
              label={t('redirectsFilterLabel')}
              resetLabel={t('resetFilters')}
              activeCount={activeFilterCount}
              onReset={() => {
                setStatusFilter('all');
                setActiveFilter('all');
              }}
            >
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('redirectsColCode')}
                  </label>
                  <AppSelect
                    value={statusFilter}
                    onValueChange={(v) =>
                      setStatusFilter(v as 'all' | '301' | '302' | '307' | '308')
                    }
                  >
                    <option value="all">{t('filterAll')}</option>
                    <option value="301">301 Permanent</option>
                    <option value="302">302 Temporary</option>
                    <option value="307">307 Strict Temp</option>
                    <option value="308">308 Strict Perm</option>
                  </AppSelect>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('colStatus')}
                  </label>
                  <AppSelect
                    value={activeFilter}
                    onValueChange={(v) => setActiveFilter(v as 'all' | 'active' | 'inactive')}
                  >
                    <option value="all">{t('filterAll')}</option>
                    <option value="active">{t('langStateActive')}</option>
                    <option value="inactive">{t('langStateDisabled')}</option>
                  </AppSelect>
                </div>
              </div>
            </FilterPopover>
          ) : (
            <FilterPopover
              popover
              label={t('redirectsFilterLabel')}
              resetLabel={t('resetFilters')}
              activeCount={auditFilterCount}
              onReset={() => {
                setAuditEntityFilter('all');
                setAuditSeverityFilter('all');
              }}
            >
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('seoAuditColEntity')}
                  </label>
                  <AppSelect
                    value={auditEntityFilter}
                    onValueChange={(v) =>
                      setAuditEntityFilter(
                        v as 'all' | 'post' | 'page' | 'product' | 'redirect'
                      )
                    }
                  >
                    <option value="all">{t('seoAuditEntityAll')}</option>
                    <option value="post">{t('seoAuditEntityPost')}</option>
                    <option value="page">{t('seoAuditEntityPage')}</option>
                    <option value="product">{t('seoAuditEntityProduct')}</option>
                    <option value="redirect">{t('seoAuditEntityRedirect')}</option>
                  </AppSelect>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('seoAuditColSeverity')}
                  </label>
                  <AppSelect
                    value={auditSeverityFilter}
                    onValueChange={(v) =>
                      setAuditSeverityFilter(v as 'all' | 'critical' | 'warning' | 'info')
                    }
                  >
                    <option value="all">{t('filterAll')}</option>
                    <option value="critical">{t('seoAuditSeverityCritical')}</option>
                    <option value="warning">{t('seoAuditSeverityWarning')}</option>
                    <option value="info">{t('seoAuditSeverityInfo')}</option>
                  </AppSelect>
                </div>
              </div>
            </FilterPopover>
          )}
        </div>
      }
      footerLeft={
        subTab === 'redirects' ? (
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums">
              {visibleItems.length} / {filtered.length} {t('recordsCount')}
            </span>
            {filtered.length > visibleItems.length && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPageSize((prev) => prev + 100)}
              >
                {t('redirectsLoadMore')}
              </Button>
            )}
          </div>
        ) : (
          <span className="font-mono tabular-nums">
            {filteredAuditIssues.length} / {auditReport?.summary.totalIssues ?? 0}{' '}
            {t('recordsCount')}
          </span>
        )
      }
      footerRight={
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {subTab === 'redirects' ? 'GET /api/v1/public/redirects' : 'GET /api/seo/audit'}
        </span>
      }
    >
      {subTab === 'redirects' ? (
        <>
          {/* Compact KPI Summary Strip */}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('redirectsKpiTotal')}</p>
              <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                {stats.total.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('redirectsKpiActive')}</p>
              <p className="mt-1 font-mono text-xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.activeCount.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('redirectsKpiPermanent')}
              </p>
              <p className="mt-1 font-mono text-xl font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                {stats.code301.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('redirectsKpiHits')}</p>
              <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                {stats.totalHits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
              </p>
            </BentoCard>
          </div>

          <GridList
            items={visibleItems}
            columns={columns}
            viewMode={viewMode}
            loading={loading}
            onRowClick={(item) => openEdit(item)}
            rowActions={rowActions}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <p className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.fromPath || '—'}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                      <p className="truncate font-mono text-[11px]">{item.toPath || '—'}</p>
                      {/^https?:\/\//i.test(item.toPath) && (
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      )}
                    </div>
                    {item.note && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.note}
                      </p>
                    )}
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      label={String(item.statusCode)}
                      tone={
                        item.statusCode === 301 || item.statusCode === 308 ? 'accent' : 'warning'
                      }
                    />
                    <StatusBadge
                      label={item.active ? t('langStateActive') : t('langStateDisabled')}
                      tone={item.active ? 'success' : 'neutral'}
                      dot
                    />
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {item.hits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}{' '}
                    {t('redirectsColHits').toLowerCase()}
                  </span>
                </div>
              </article>
            )}
            emptyTitle={items.length === 0 ? t('redirectsEmptyTitle') : undefined}
            emptyDescription={items.length === 0 ? t('redirectsEmptyDesc') : undefined}
            emptyAction={
              items.length === 0 && !search.trim() && activeFilterCount === 0 ? (
                <Button size="md" onClick={openCreate}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('redirectsActionCreate')}</span>
                </Button>
              ) : (
                <Button
                  size="md"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setActiveFilter('all');
                  }}
                >
                  {t('resetFilters')}
                </Button>
              )
            }
          />
        </>
      ) : (
        <>
          {auditError && (
            <div className="mb-4 rounded-md border border-rose-200 bg-rose-50/80 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
              {auditError}
            </div>
          )}

          {/* SEO Health Audit KPI Strip */}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('seoAuditScoreLabel')}</p>
              <p
                className={cn(
                  'mt-1 font-mono text-xl font-medium tabular-nums',
                  (auditReport?.score ?? 100) >= 80
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (auditReport?.score ?? 100) >= 55
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                )}
              >
                {auditReport ? `${auditReport.score}/100` : '—'}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('seoAuditScannedLabel')}
              </p>
              <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                {auditReport
                  ? auditReport.summary.totalScanned.toLocaleString(
                      locale === 'vi' ? 'vi-VN' : 'en-US'
                    )
                  : '—'}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('seoAuditCriticalLabel')}
              </p>
              <p
                className={cn(
                  'mt-1 font-mono text-xl font-medium tabular-nums',
                  (auditReport?.summary.criticalCount ?? 0) > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
              >
                {auditReport ? auditReport.summary.criticalCount : '—'}
              </p>
            </BentoCard>
            <BentoCard solid>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('seoAuditWarningLabel')}
              </p>
              <p
                className={cn(
                  'mt-1 font-mono text-xl font-medium tabular-nums',
                  (auditReport?.summary.warningCount ?? 0) > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
              >
                {auditReport ? auditReport.summary.warningCount : '—'}
              </p>
            </BentoCard>
          </div>

          <GridList
            items={filteredAuditIssues}
            columns={auditColumns}
            viewMode={viewMode}
            loading={auditLoading}
            onRowClick={(item) => {
              if (item.routeHref === '/redirects') setSubTab('redirects');
              else router.push(item.routeHref);
            }}
            rowActions={auditRowActions}
            renderCard={(item, actionsMenu) => (
              <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {item.severity === 'critical' ? (
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                      ) : item.severity === 'warning' ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <StatusBadge label={entityLabel(item.entityType)} tone="accent" />
                    </div>
                    <h3 className="mt-1.5 line-clamp-1 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.pathOrSlug}
                    </p>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      {locale === 'vi' ? item.messageVi : item.messageEn}
                    </p>
                  </div>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <StatusBadge
                    label={severityLabel(item.severity)}
                    tone={severityTone(item.severity)}
                    dot
                  />
                  <span className="font-mono text-[10px] text-slate-400">{item.code}</span>
                </div>
              </article>
            )}
            emptyTitle={
              (auditReport?.summary.totalIssues ?? 0) === 0
                ? t('seoAuditEmptyTitle')
                : undefined
            }
            emptyDescription={
              (auditReport?.summary.totalIssues ?? 0) === 0
                ? t('seoAuditEmptyDesc')
                : undefined
            }
            emptyAction={
              auditFilterCount > 0 || search.trim() ? (
                <Button
                  size="md"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setAuditEntityFilter('all');
                    setAuditSeverityFilter('all');
                  }}
                >
                  {t('resetFilters')}
                </Button>
              ) : undefined
            }
          />
        </>
      )}

      {/* Create / Edit Redirect Modal */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('redirectsEditTitle') : t('redirectsCreateTitle')}
        description={t('redirectsModalDesc')}
        size="md"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="outline" size="md" onClick={() => setModalOpen(false)}>
              {t('cancel')}
            </Button>
            <Button size="md" disabled={saving} onClick={() => void handleSave()}>
              {saving ? t('loading') : t('save')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="rounded-md border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              {t('redirectsColFrom')} *
            </label>
            <AppInput
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              placeholder="/old-product-slug"
              maxLength={512}
              className="font-mono text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              {t('redirectsColTo')} *
            </label>
            <AppInput
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              placeholder="/san-pham/new-product-slug"
              maxLength={1024}
              className="font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                {t('redirectsColCode')}
              </label>
              <AppSelect
                value={draftCode}
                onValueChange={(v) => setDraftCode(v as '301' | '302' | '307' | '308')}
              >
                {STATUS_CODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                {t('redirectsMatchType')}
              </label>
              <AppSelect
                value={draftMatchType}
                onValueChange={(v) => setDraftMatchType(v as 'exact' | 'prefix')}
              >
                <option value="exact">{t('redirectsMatchExact')}</option>
                <option value="prefix">{t('redirectsMatchPrefix')}</option>
              </AppSelect>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[var(--tm-hairline)] px-3 py-2.5">
            <div>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {t('redirectsActiveLabel')}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('redirectsActiveHint')}
              </p>
            </div>
            <Switch checked={draftActive} onCheckedChange={setDraftActive} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
              {t('redirectsNoteLabel')}
            </label>
            <AppTextarea
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder={t('redirectsNotePlaceholder')}
              maxLength={400}
              rows={2}
            />
          </div>
        </div>
      </ResponsiveModal>

      {/* Delete Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        variant="danger"
        icon={Trash2}
        title={t('redirectsDeleteTitle')}
        message={
          deleteTarget
            ? `${t('redirectsDeleteDesc')} (${deleteTarget.fromPath} -> ${deleteTarget.toPath})`
            : t('redirectsDeleteDesc')
        }
      />
    </Page>
  );
}

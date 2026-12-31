'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Copy,
  Database,
  DatabaseZap,
  Eye,
  FileJson,
  Flame,
  Layers,
  Loader2,
  Lock,
  MoreHorizontal,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { notifyClientDataInvalidated } from '@/lib/clientApiCache';
import { downloadJson } from '@/lib/csvExport';
import {
  CORE_SEED_MODULE_IDS,
  DEFAULT_SEED_OPTIONS,
  DEFAULT_SELECTED_MODULE_IDS,
  PROTECTED_CORE_COLLECTIONS,
  SEED_INDUSTRIES,
  SEED_MODULES,
  SEED_SCALES,
  WIPE_ALL_CONFIRM_PHRASES,
  getSeedIndustryDefinition,
  getSeedScaleDefinition,
  resolveSeedModuleOrder,
  type SeedExecutionMode,
  type SeedIndustryId,
  type SeedInventoryItem,
  type SeedModuleCategory,
  type SeedModuleId,
  type SeedPurgeReport,
  type SeedReseedReport,
  type SeedRunOptions,
  type SeedRunReport,
  type SeedScaleId,
} from '@/lib/seedCatalog';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { PageAction } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import {
  RadixDropdownMenu,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface SeedStudioPanelProps {
  showToast: (msg: string) => void;
  standalone?: boolean;
  onDataMutated?: () => void;
}

interface SeedInventoryResponse {
  connected: boolean;
  checkedAt: string;
  inventory: SeedInventoryItem[];
  totals: {
    seededDocuments: number;
    trackedDocuments: number;
  };
}

const CATEGORY_ORDER: readonly SeedModuleCategory[] = ['core', 'commerce', 'operations', 'cms'];

export function SeedStudioPanel({
  showToast,
  standalone = false,
  onDataMutated,
}: SeedStudioPanelProps) {
  const { locale, t } = useI18n();
  const isVi = locale === 'vi';
  const { isRoot, getAuthHeader } = useAuth();
  const { tenantCode, brand } = useBrand();
  const tenantBrandName = brand.name?.trim() || brand.shortName?.trim() || '';

  const [inventory, setInventory] = useState<SeedInventoryItem[]>([]);
  const [totalSeededDocs, setTotalSeededDocs] = useState<number>(0);
  const [totalTrackedDocs, setTotalTrackedDocs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [running, setRunning] = useState<
    | 'dry_run'
    | 'run'
    | 'sync'
    | 'reseed_preview'
    | 'reseed'
    | 'purge_preview'
    | 'purge'
    | 'wipe_preview'
    | 'wipe'
    | 'wipe_seed'
    | null
  >(null);
  const [error, setError] = useState<string>('');

  // Customizable options
  const [selectedModules, setSelectedModules] = useState<SeedModuleId[]>([
    ...DEFAULT_SEED_OPTIONS.modules,
  ]);
  const [industry, setIndustry] = useState<SeedIndustryId>(DEFAULT_SEED_OPTIONS.industry);
  const [scale, setScale] = useState<SeedScaleId>(DEFAULT_SEED_OPTIONS.scale);
  const [mode, setMode] = useState<SeedExecutionMode>(DEFAULT_SEED_OPTIONS.mode);
  const [brandName, setBrandName] = useState<string>('');
  const [dateRangeDays, setDateRangeDays] = useState<number>(DEFAULT_SEED_OPTIONS.dateRangeDays);
  const [seedNumber, setSeedNumber] = useState<number>(DEFAULT_SEED_OPTIONS.seedNumber);
  const [autoResolveDependencies, setAutoResolveDependencies] = useState<boolean>(
    DEFAULT_SEED_OPTIONS.autoResolveDependencies
  );
  const [includeDemoAccounts, setIncludeDemoAccounts] = useState<boolean>(false);

  // Reports & Confirmation modals
  const [lastRunReport, setLastRunReport] = useState<SeedRunReport | null>(null);
  const [lastPurgeReport, setLastPurgeReport] = useState<SeedPurgeReport | null>(null);
  const [lastReseedSummary, setLastReseedSummary] = useState<{
    deleted: number;
    inserted: number;
    updated: number;
    skipped: number;
    untaggedSkipped: number;
    targetModules: SeedModuleId[];
  } | null>(null);
  const [confirmRunOpen, setConfirmRunOpen] = useState<boolean>(false);
  const [syncConfirmTarget, setSyncConfirmTarget] = useState<SeedModuleId[] | null>(null);
  const [reseedModalOpen, setReseedModalOpen] = useState<boolean>(false);
  const [reseedTargetModules, setReseedTargetModules] = useState<SeedModuleId[]>([]);
  const [reseedPreview, setReseedPreview] = useState<SeedReseedReport | null>(null);
  const [reseedPreviewError, setReseedPreviewError] = useState<string>('');
  const reseedAbortRef = useRef<AbortController | null>(null);
  const [purgePreview, setPurgePreview] = useState<SeedPurgeReport | null>(null);
  const [wipeModalOpen, setWipeModalOpen] = useState<boolean>(false);
  const [wipeScope, setWipeScope] = useState<'all' | 'selected'>('all');
  const [wipeTargetModules, setWipeTargetModules] = useState<SeedModuleId[] | null>(null);
  const [wipePreview, setWipePreview] = useState<SeedPurgeReport | null>(null);
  const [wipePreviewError, setWipePreviewError] = useState<string>('');
  const [wipeConfirmText, setWipeConfirmText] = useState<string>('');
  const [wipeThenSeed, setWipeThenSeed] = useState<boolean>(false);
  const wipeAbortRef = useRef<AbortController | null>(null);
  const [hideDemoCreds, setHideDemoCreds] = useState<boolean>(false);
  const [modulePreset, setModulePreset] = useState<
    | 'all'
    | 'all_with_accounts'
    | 'core'
    | 'commerce'
    | 'operations'
    | 'cms_seo'
    | 'hr'
    | 'none'
    | 'custom'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SeedModuleCategory>('all');

  const resolvedModules = useMemo(
    () => resolveSeedModuleOrder(selectedModules, autoResolveDependencies),
    [selectedModules, autoResolveDependencies]
  );

  const autoAddedDeps = useMemo(() => {
    const selectedSet = new Set(selectedModules);
    return new Set(resolvedModules.filter((id) => !selectedSet.has(id)));
  }, [selectedModules, resolvedModules]);

  const inventoryMap = useMemo(
    () => new Map(inventory.map((item) => [item.moduleId, item])),
    [inventory]
  );

  const industryDef = useMemo(() => getSeedIndustryDefinition(industry), [industry]);
  const scaleDef = useMemo(() => getSeedScaleDefinition(scale), [scale]);

  const fetchInventory = useCallback(async () => {
    if (!isRoot) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/system/seed', {
        headers: getAuthHeader(),
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error ||
            (isVi ? 'Không thể tải trạng thái Seed Studio.' : 'Unable to load Seed Studio status.')
        );
        return;
      }
      const typed = data as SeedInventoryResponse;
      setInventory(Array.isArray(typed.inventory) ? typed.inventory : []);
      setTotalSeededDocs(typed.totals?.seededDocuments ?? 0);
      setTotalTrackedDocs(typed.totals?.trackedDocuments ?? 0);
    } catch {
      setError(
        isVi
          ? 'Lỗi kết nối khi tải thông tin dữ liệu mẫu.'
          : 'Network error loading seed studio inventory.'
      );
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, isRoot, isVi]);

  useEffect(() => {
    if (!isRoot) return;
    let cancelled = false;
    async function loadInitial() {
      try {
        const res = await fetch('/api/system/seed', {
          headers: getAuthHeader(),
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(
            data?.error ||
              (isVi ? 'Không thể tải trạng thái Seed Studio.' : 'Unable to load Seed Studio status.')
          );
          return;
        }
        const typed = data as SeedInventoryResponse;
        setInventory(Array.isArray(typed.inventory) ? typed.inventory : []);
        setTotalSeededDocs(typed.totals?.seededDocuments ?? 0);
        setTotalTrackedDocs(typed.totals?.trackedDocuments ?? 0);
        setError('');
      } catch {
        if (!cancelled) {
          setError(
            isVi
              ? 'Lỗi kết nối khi tải thông tin dữ liệu mẫu.'
              : 'Network error loading seed studio inventory.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [getAuthHeader, isRoot, isVi]);

  const toggleModule = (id: SeedModuleId) => {
    setModulePreset('custom');
    setSelectedModules((prev) => {
      const exists = prev.includes(id);
      if (id === 'demo_accounts') {
        setIncludeDemoAccounts(!exists);
      }
      return exists ? prev.filter((m) => m !== id) : [...prev, id];
    });
  };

  const handleToggleIncludeDemoAccounts = (checked: boolean) => {
    setModulePreset('custom');
    setIncludeDemoAccounts(checked);
    setSelectedModules((prev) => {
      if (checked) {
        return prev.includes('demo_accounts') ? prev : [...prev, 'demo_accounts'];
      }
      return prev.filter((m) => m !== 'demo_accounts');
    });
  };

  const applyModulePreset = (
    preset: 'all' | 'all_with_accounts' | 'core' | 'commerce' | 'operations' | 'cms_seo' | 'hr' | 'none'
  ) => {
    setModulePreset(preset);
    if (preset === 'all_with_accounts') {
      setSelectedModules(SEED_MODULES.map((m) => m.id));
      setIncludeDemoAccounts(true);
    } else if (preset === 'all') {
      setSelectedModules([...DEFAULT_SELECTED_MODULE_IDS]);
      setIncludeDemoAccounts(false);
    } else if (preset === 'core') {
      setSelectedModules([...CORE_SEED_MODULE_IDS]);
      setIncludeDemoAccounts(false);
    } else if (preset === 'commerce') {
      setSelectedModules([
        'catalog_taxonomy',
        'catalog',
        'customers_crm',
        'sales_orders',
        'shipping',
      ]);
      setIncludeDemoAccounts(false);
    } else if (preset === 'operations') {
      setSelectedModules([
        'warehouses_suppliers',
        'catalog',
        'inventory_purchasing',
        'delivery_dispatch',
        'finance',
        'hr_payroll',
      ]);
      setIncludeDemoAccounts(false);
    } else if (preset === 'cms_seo') {
      setSelectedModules(['cms_content', 'media_seo', 'catalog', 'catalog_taxonomy']);
      setIncludeDemoAccounts(false);
    } else if (preset === 'hr') {
      setSelectedModules(['warehouses_suppliers', 'hr_payroll', 'delivery_dispatch']);
      setIncludeDemoAccounts(false);
    } else {
      setSelectedModules([]);
      setIncludeDemoAccounts(false);
    }
  };

  const buildCurrentOptions = (overrideMode?: SeedExecutionMode): SeedRunOptions => {
    const modules =
      selectedModules.length > 0 ? selectedModules : [...DEFAULT_SELECTED_MODULE_IDS];
    const demoOptIn = includeDemoAccounts && modules.includes('demo_accounts');
    return {
      modules,
      industry,
      scale,
      mode: overrideMode ?? mode,
      brandName: brandName.trim(),
      dateRangeDays,
      seedNumber: Math.min(999_999, Math.max(1, Number(seedNumber) || 2026)),
      autoResolveDependencies,
      includeDemoAccounts: demoOptIn,
    };
  };

  const executeSeed = async (
    overrideMode?: SeedExecutionMode,
    overrideModules?: SeedModuleId[],
    overrideAutoDeps?: boolean
  ) => {
    if (!isRoot || running) return;
    const targetModules = overrideModules ?? selectedModules;
    if (targetModules.length === 0) {
      showToast(isVi ? 'Vui lòng chọn ít nhất 1 phân hệ để seed.' : 'Select at least 1 module.');
      return;
    }
    const baseOpts = buildCurrentOptions(overrideMode);
    const opts: SeedRunOptions = {
      ...baseOpts,
      modules: targetModules,
      autoResolveDependencies: overrideAutoDeps ?? baseOpts.autoResolveDependencies,
      includeDemoAccounts:
        targetModules.includes('demo_accounts') &&
        (overrideModules ? true : baseOpts.includeDemoAccounts),
    };
    const kind =
      opts.mode === 'dry_run'
        ? 'dry_run'
        : opts.mode === 'refresh_seeded'
          ? 'sync'
          : 'run';
    setRunning(kind);
    setError('');
    setLastPurgeReport(null);
    setLastRunReport(null);
    setLastReseedSummary(null);
    setHideDemoCreds(false);

    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        body: JSON.stringify({ action: 'run', ...opts }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || (isVi ? 'Thực thi seed thất bại.' : 'Seed execution failed.'));
        return;
      }
      const report = data as SeedRunReport;
      setLastRunReport(report);
      const skippedPartVi =
        report.totals.skipped > 0 ? `, =${report.totals.skipped} bỏ qua` : '';
      const skippedPartEn =
        report.totals.skipped > 0 ? `, =${report.totals.skipped} skipped` : '';
      showToast(
        report.dryRun
          ? isVi
            ? `Mô phỏng xong: dự kiến +${report.totals.inserted} bản ghi mới${skippedPartVi}.`
            : `Dry-run complete: +${report.totals.inserted} records would be inserted${skippedPartEn}.`
          : report.mode === 'refresh_seeded'
            ? isVi
              ? `Đồng bộ xong: ~${report.totals.updated} cập nhật, +${report.totals.inserted} bổ sung${skippedPartVi}.`
              : `Sync complete: ~${report.totals.updated} updated, +${report.totals.inserted} inserted${skippedPartEn}.`
            : isVi
              ? `Hoàn tất seed: +${report.totals.inserted} mới, ~${report.totals.updated} cập nhật${skippedPartVi}.`
              : `Seed complete: +${report.totals.inserted} inserted, ~${report.totals.updated} updated${skippedPartEn}.`
      );
      if (!report.dryRun) {
        if (onDataMutated) onDataMutated();
        else notifyClientDataInvalidated();
        await fetchInventory();
      }
    } catch {
      setError(isVi ? 'Lỗi kết nối máy chủ khi chạy seed.' : 'Network error during seed run.');
    } finally {
      setRunning(null);
    }
  };

  const closeReseedModal = () => {
    if (running === 'reseed') return;
    if (reseedAbortRef.current) {
      reseedAbortRef.current.abort();
      reseedAbortRef.current = null;
    }
    setReseedModalOpen(false);
    setReseedPreview(null);
    setReseedPreviewError('');
    setRunning((prev) => (prev === 'reseed_preview' ? null : prev));
  };

  const requestReseedPreview = async (overrideModules?: SeedModuleId[]) => {
    if (!isRoot || running) return;
    const rawTargets = overrideModules ?? selectedModules;
    if (rawTargets.length === 0) {
      showToast(isVi ? 'Vui lòng chọn ít nhất 1 phân hệ để reseed.' : 'Select at least 1 module.');
      return;
    }
    if (reseedAbortRef.current) {
      reseedAbortRef.current.abort();
    }
    const controller = new AbortController();
    reseedAbortRef.current = controller;

    const baseOpts = buildCurrentOptions('upsert_missing');
    // Open the confirmation modal immediately so the user sees live progress instead of a frozen button.
    setReseedTargetModules([...rawTargets]);
    setReseedPreview(null);
    setReseedPreviewError('');
    setReseedModalOpen(true);
    setRunning('reseed_preview');
    setError('');
    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({
          action: 'reseed',
          dryRun: true,
          modules: rawTargets,
          industry: baseOpts.industry,
          scale: baseOpts.scale,
          brandName: baseOpts.brandName,
          dateRangeDays: baseOpts.dateRangeDays,
          seedNumber: baseOpts.seedNumber,
          autoResolveDependencies: baseOpts.autoResolveDependencies,
          includeDemoAccounts:
            rawTargets.includes('demo_accounts') && Boolean(baseOpts.includeDemoAccounts),
        }),
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setReseedPreviewError(
          data?.error || (isVi ? 'Không thể lập bản xem trước reseed.' : 'Unable to preview reseed.')
        );
        return;
      }
      setReseedPreview(data as SeedReseedReport);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setReseedPreviewError(
        isVi ? 'Lỗi kết nối khi kiểm tra thông tin reseed.' : 'Network error previewing reseed.'
      );
    } finally {
      if (reseedAbortRef.current === controller) {
        reseedAbortRef.current = null;
        setRunning((prev) => (prev === 'reseed_preview' ? null : prev));
      }
    }
  };

  const executeReseed = async () => {
    if (!isRoot || running || !reseedPreview) return;
    const preview = reseedPreview;
    const baseOpts = buildCurrentOptions('upsert_missing');
    // Keep the confirmation modal open with live loading/process state until rebuild + inventory refresh finish.
    setReseedPreviewError('');
    setRunning('reseed');
    setError('');
    setLastPurgeReport(null);
    setLastRunReport(null);
    setLastReseedSummary(null);
    setHideDemoCreds(false);

    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        body: JSON.stringify({
          action: 'reseed',
          dryRun: false,
          modules: preview.targetModules,
          industry: baseOpts.industry,
          scale: baseOpts.scale,
          brandName: baseOpts.brandName,
          dateRangeDays: baseOpts.dateRangeDays,
          seedNumber: baseOpts.seedNumber,
          autoResolveDependencies: baseOpts.autoResolveDependencies,
          includeDemoAccounts:
            preview.targetModules.includes('demo_accounts') && Boolean(baseOpts.includeDemoAccounts),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error || (isVi ? 'Reseed thất bại.' : 'Reseed execution failed.');
        setReseedPreviewError(msg);
        setError(msg);
        return;
      }
      const report = data as SeedReseedReport;
      setLastRunReport(report.runReport);
      const untaggedSkipped = report.totalUntaggedSkipped ?? 0;
      setLastReseedSummary({
        deleted: report.purgeReport.totalDeleted,
        inserted: report.runReport.totals.inserted,
        updated: report.runReport.totals.updated,
        skipped: report.runReport.totals.skipped,
        untaggedSkipped,
        targetModules: report.targetModules,
      });
      if (onDataMutated) onDataMutated();
      else notifyClientDataInvalidated();
      await fetchInventory();
      setReseedModalOpen(false);
      setReseedPreview(null);
      setReseedPreviewError('');
      const updatedPartVi =
        report.runReport.totals.updated > 0 ? `, ~${report.runReport.totals.updated} cập nhật` : '';
      const updatedPartEn =
        report.runReport.totals.updated > 0 ? `, ~${report.runReport.totals.updated} updated` : '';
      const skippedPartVi =
        report.runReport.totals.skipped > 0
          ? `, =${report.runReport.totals.skipped} bỏ qua${
              untaggedSkipped > 0 ? ` (${untaggedSkipped} chưa gắn thẻ seed)` : ''
            }`
          : '';
      const skippedPartEn =
        report.runReport.totals.skipped > 0
          ? `, =${report.runReport.totals.skipped} skipped${
              untaggedSkipped > 0 ? ` (${untaggedSkipped} untagged)` : ''
            }`
          : '';
      showToast(
        isVi
          ? `Reseed hoàn tất: -${report.purgeReport.totalDeleted} mẫu cũ, +${report.runReport.totals.inserted} bản ghi mới${updatedPartVi}${skippedPartVi}.`
          : `Reseed complete: -${report.purgeReport.totalDeleted} old sample docs, +${report.runReport.totals.inserted} new docs${updatedPartEn}${skippedPartEn}.`
      );
    } catch {
      const msg = isVi ? 'Lỗi kết nối máy chủ khi reseed.' : 'Network error during reseed.';
      setReseedPreviewError(msg);
      setError(msg);
    } finally {
      setRunning(null);
    }
  };

  const requestPurgePreview = async () => {
    if (!isRoot || running) return;
    setRunning('purge_preview');
    setError('');
    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        body: JSON.stringify({
          action: 'purge_seeded',
          dryRun: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || (isVi ? 'Không thể kiểm tra dữ liệu mẫu.' : 'Unable to inspect sample records.'));
        return;
      }
      const preview = data as SeedPurgeReport;
      if (preview.totalDeleted === 0) {
        showToast(
          isVi
            ? 'Không có bản ghi mẫu nào mang thẻ seed cần dọn dẹp.'
            : 'No tagged sample records found to purge.'
        );
        return;
      }
      setPurgePreview(preview);
    } catch {
      setError(isVi ? 'Lỗi kết nối khi kiểm tra dữ liệu mẫu.' : 'Network error previewing purge.');
    } finally {
      setRunning(null);
    }
  };

  const executePurge = async () => {
    if (!isRoot || running) return;
    setRunning('purge');
    setError('');
    setLastRunReport(null);
    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        body: JSON.stringify({
          action: 'purge_seeded',
          dryRun: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || (isVi ? 'Dọn dữ liệu mẫu thất bại.' : 'Purge failed.'));
        return;
      }
      const report = data as SeedPurgeReport;
      setLastPurgeReport(report);
      showToast(
        isVi
          ? `Đã xóa vĩnh viễn ${report.totalDeleted} bản ghi mẫu (dữ liệu thật và bảng lõi được giữ nguyên).`
          : `Permanently purged ${report.totalDeleted} tagged sample records.`
      );
      if (onDataMutated) onDataMutated();
      else notifyClientDataInvalidated();
      await fetchInventory();
    } catch {
      setError(isVi ? 'Lỗi kết nối khi dọn dữ liệu mẫu.' : 'Network error purging sample data.');
    } finally {
      setRunning(null);
    }
  };

  const closeWipeModal = () => {
    if (running === 'wipe' || running === 'wipe_seed') return;
    if (wipeAbortRef.current) {
      wipeAbortRef.current.abort();
      wipeAbortRef.current = null;
    }
    setWipeModalOpen(false);
    setWipeTargetModules(null);
    setWipePreview(null);
    setWipePreviewError('');
    setWipeConfirmText('');
    setRunning((prev) => (prev === 'wipe_preview' ? null : prev));
  };

  const loadWipePreview = async (
    nextScope: 'all' | 'selected' = wipeScope,
    overrideModules?: SeedModuleId[],
    overrideThenSeed?: boolean
  ) => {
    if (!isRoot || running === 'wipe' || running === 'wipe_seed') return;
    const scopedModules =
      nextScope === 'selected' ? (overrideModules ?? selectedModules) : null;
    if (nextScope === 'selected' && (!scopedModules || scopedModules.length === 0)) {
      setWipePreview(null);
      setWipePreviewError(
        isVi
          ? 'Vui lòng chọn ít nhất 1 phân hệ hoặc chuyển phạm vi sang Tất cả.'
          : 'Select at least 1 module or switch scope to All.'
      );
      return;
    }
    if (wipeAbortRef.current) {
      wipeAbortRef.current.abort();
    }
    const controller = new AbortController();
    wipeAbortRef.current = controller;

    if (typeof overrideThenSeed === 'boolean') {
      setWipeThenSeed(overrideThenSeed);
    }
    setWipeScope(nextScope);
    setWipeTargetModules(scopedModules ? [...scopedModules] : null);
    setWipeModalOpen(true);
    setWipePreview(null);
    setWipePreviewError('');
    setRunning('wipe_preview');
    setError('');
    try {
      const res = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({
          action: 'wipe_all',
          dryRun: true,
          ...(scopedModules ? { modules: scopedModules } : {}),
        }),
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setWipePreviewError(
          data?.error ||
            (isVi ? 'Không thể kiểm tra dữ liệu cần dọn.' : 'Unable to inspect records to wipe.')
        );
        return;
      }
      setWipePreview(data as SeedPurgeReport);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setWipePreviewError(
        isVi ? 'Lỗi kết nối khi kiểm tra dữ liệu cần dọn.' : 'Network error previewing wipe.'
      );
    } finally {
      if (wipeAbortRef.current === controller) {
        wipeAbortRef.current = null;
        setRunning((prev) => (prev === 'wipe_preview' ? null : prev));
      }
    }
  };

  const normalizedWipeConfirm = wipeConfirmText.trim().toUpperCase();
  const isWipeConfirmed = WIPE_ALL_CONFIRM_PHRASES.some(
    (phrase) => normalizedWipeConfirm === phrase
  );

  const executeWipeAll = async () => {
    if (!isRoot || running || !wipePreview || !isWipeConfirmed) return;
    const effectiveSelectedModules =
      wipeScope === 'selected' && wipeTargetModules && wipeTargetModules.length > 0
        ? wipeTargetModules
        : selectedModules;
    if (wipeThenSeed && effectiveSelectedModules.length === 0) {
      setWipePreviewError(
        isVi
          ? 'Vui lòng chọn ít nhất 1 phân hệ trước khi bật tự động nạp lại seed mới.'
          : 'Select at least 1 module before enabling auto re-seed.'
      );
      return;
    }

    setWipePreviewError('');
    setRunning('wipe');
    setError('');
    setLastRunReport(null);
    setLastPurgeReport(null);
    setLastReseedSummary(null);
    setHideDemoCreds(false);

    try {
      const wipeRes = await fetch('/api/system/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        credentials: 'include',
        body: JSON.stringify({
          action: 'wipe_all',
          dryRun: false,
          confirmText: wipeConfirmText.trim(),
          ...(wipeScope === 'selected' ? { modules: effectiveSelectedModules } : {}),
        }),
      });
      const wipeData = await wipeRes.json();
      if (!wipeRes.ok) {
        const msg =
          wipeData?.error || (isVi ? 'Dọn sạch dữ liệu thất bại.' : 'Wipe all data failed.');
        setWipePreviewError(msg);
        setError(msg);
        return;
      }

      const purgeReport = wipeData as SeedPurgeReport;
      setLastPurgeReport(purgeReport);

      let seededInserted = 0;
      if (wipeThenSeed) {
        setRunning('wipe_seed');
        const baseOpts = buildCurrentOptions('upsert_missing');
        const seedRes = await fetch('/api/system/seed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          credentials: 'include',
          body: JSON.stringify({
            action: 'run',
            ...baseOpts,
            modules: effectiveSelectedModules,
            mode: 'upsert_missing',
            includeDemoAccounts:
              effectiveSelectedModules.includes('demo_accounts') &&
              Boolean(baseOpts.includeDemoAccounts),
          }),
        });
        const seedData = await seedRes.json();
        if (!seedRes.ok) {
          const msg =
            seedData?.error ||
            (isVi
              ? `Đã dọn sạch ${purgeReport.totalDeleted} bản ghi nhưng nạp lại seed thất bại.`
              : `Wiped ${purgeReport.totalDeleted} records, but seeding failed.`);
          if (onDataMutated) onDataMutated();
          else notifyClientDataInvalidated();
          await fetchInventory();
          setWipePreviewError(msg);
          setError(msg);
          return;
        }
        const runReport = seedData as SeedRunReport;
        setLastRunReport(runReport);
        seededInserted = runReport.totals.inserted;
      }

      if (onDataMutated) onDataMutated();
      else notifyClientDataInvalidated();
      await fetchInventory();

      setWipeModalOpen(false);
      setWipePreview(null);
      setWipePreviewError('');
      setWipeConfirmText('');
      showToast(
        wipeThenSeed
          ? isVi
            ? `Hoàn tất: đã xóa sạch ${purgeReport.totalDeleted} bản ghi cũ và nạp mới +${seededInserted} bản ghi.`
            : `Done: wiped ${purgeReport.totalDeleted} records and seeded +${seededInserted} new records.`
          : isVi
            ? `Đã xóa sạch ${purgeReport.totalDeleted} bản ghi nghiệp vụ (bảng lõi giữ nguyên).`
            : `Wiped ${purgeReport.totalDeleted} business records (core tables preserved).`
      );
    } catch {
      const msg = isVi
        ? 'Lỗi kết nối máy chủ khi dọn sạch dữ liệu.'
        : 'Network error wiping data.';
      setWipePreviewError(msg);
      setError(msg);
    } finally {
      setRunning(null);
    }
  };

  const buildCliCommand = () => {
    const opts = buildCurrentOptions();
    const parts = [
      'pnpm seed',
      `--industry=${opts.industry}`,
      `--scale=${opts.scale}`,
      `--mode=${opts.mode}`,
      `--days=${opts.dateRangeDays}`,
      `--seed=${opts.seedNumber}`,
    ];
    if (opts.modules.length < DEFAULT_SELECTED_MODULE_IDS.length || opts.includeDemoAccounts) {
      parts.push(`--modules=${opts.modules.join(',')}`);
    }
    if (opts.includeDemoAccounts) {
      parts.push('--include-demo-accounts');
    }
    if (opts.brandName) {
      parts.push(`--brand="${opts.brandName.replace(/"/g, '\\"')}"`);
    }
    if (!opts.autoResolveDependencies) {
      parts.push('--no-deps');
    }
    return parts.join(' ');
  };

  const handleCopyDemoCredentials = async () => {
    const accounts = lastRunReport?.generatedDemoAccounts;
    if (!accounts || accounts.length === 0) return;
    const text = accounts
      .map((a) => `${a.email} | ${a.role} | ${a.linkedEntityCode} | ${a.tempPassword}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(
        isVi
          ? `Đã sao chép thông tin ${accounts.length} tài khoản demo (hiển thị 1 lần).`
          : `Copied ${accounts.length} one-time demo account credentials.`
      );
    } catch {
      showToast(isVi ? 'Không thể sao chép vào clipboard' : 'Could not copy to clipboard');
    }
  };

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(buildCliCommand());
      showToast(isVi ? 'Đã sao chép lệnh CLI Seed' : 'CLI seed command copied');
    } catch {
      showToast(isVi ? 'Không thể sao chép vào clipboard' : 'Could not copy to clipboard');
    }
  };

  const handleExportConfig = () => {
    downloadJson('seed.config.json', {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      ...buildCurrentOptions(),
    });
    showToast(isVi ? 'Đã tải xuống seed.config.json' : 'Downloaded seed.config.json');
  };

  const categoryLabels: Record<SeedModuleCategory, string> = {
    core: isVi ? 'Nền tảng lõi (Bảo vệ khi dọn mẫu)' : 'Core System (Protected)',
    commerce: isVi ? 'Thương mại & Bán hàng' : 'Commerce & Sales',
    operations: isVi ? 'Vận hành, Kho, Tài chính & Nhân sự' : 'Operations, Inventory, Finance & HR',
    cms: isVi ? 'Nội dung CMS & Thông báo' : 'CMS Content & Notifications',
  };

  const visibleCategories = useMemo(
    () =>
      categoryFilter === 'all' ? CATEGORY_ORDER : CATEGORY_ORDER.filter((c) => c === categoryFilter),
    [categoryFilter]
  );

  // Always route Page header / mobile bottom bar callbacks through a ref so MobileBarContext
  // signature deduplication never executes a stale closure after user changes filters/options.
  const actionHandlersRef = useRef({
    runPrimary: () => {},
    dryRun: () => {},
    syncBaseline: () => {},
    reseed: () => {},
    refresh: () => {},
    exportConfig: () => {},
    copyCli: () => {},
    purge: () => {},
    wipeAll: () => {},
  });
  actionHandlersRef.current = {
    runPrimary: () => {
      if (mode === 'dry_run') {
        void executeSeed('dry_run');
      } else {
        setConfirmRunOpen(true);
      }
    },
    dryRun: () => void executeSeed('dry_run'),
    syncBaseline: () => setSyncConfirmTarget([...selectedModules]),
    reseed: () => void requestReseedPreview(),
    refresh: () => void fetchInventory(),
    exportConfig: handleExportConfig,
    copyCli: () => void handleCopyCli(),
    purge: () => void requestPurgePreview(),
    wipeAll: () => void loadWipePreview('all'),
  };

  const hasSelectedModules = selectedModules.length > 0;
  const isBusy = Boolean(running);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'run-seed',
        label:
          running === 'run'
            ? isVi
              ? 'Đang Seed...'
              : 'Seeding...'
            : running === 'dry_run'
              ? isVi
                ? 'Đang mô phỏng...'
                : 'Simulating...'
              : running === 'sync'
                ? isVi
                  ? 'Đang đồng bộ...'
                  : 'Syncing...'
                : isVi
                  ? 'Thực thi Seed'
                  : 'Run Seed',
        icon: Play,
        primary: true,
        tone: 'primary',
        loading: running === 'run' || running === 'dry_run' || running === 'sync',
        disabled: isBusy || !hasSelectedModules,
        onSelect: () => actionHandlersRef.current.runPrimary(),
      },
      {
        id: 'reseed-all',
        label:
          running === 'reseed_preview'
            ? isVi
              ? 'Đang kiểm tra...'
              : 'Checking...'
            : running === 'reseed'
              ? isVi
                ? 'Đang Reseed...'
                : 'Reseeding...'
              : 'Reseed',
        icon: RotateCcw,
        primary: true,
        tone: 'neutral',
        loading: running === 'reseed_preview' || running === 'reseed',
        disabled: isBusy || !hasSelectedModules,
        onSelect: () => actionHandlersRef.current.reseed(),
      },
      {
        id: 'dry-run',
        label: isVi ? 'Mô phỏng (Dry-Run)' : 'Dry-Run Preview',
        icon: Eye,
        disabled: isBusy || !hasSelectedModules,
        onSelect: () => actionHandlersRef.current.dryRun(),
      },
      {
        id: 'sync-baseline',
        label: isVi ? 'Đồng bộ ban đầu' : 'Sync Baseline',
        icon: RefreshCw,
        disabled: isBusy || !hasSelectedModules,
        onSelect: () => actionHandlersRef.current.syncBaseline(),
      },
      {
        id: 'refresh-inventory',
        label: isVi ? 'Tải lại số liệu' : 'Refresh Counts',
        icon: RefreshCw,
        loading,
        disabled: loading,
        onSelect: () => actionHandlersRef.current.refresh(),
      },
      {
        id: 'export-config',
        label: isVi ? 'Xuất seed.config.json' : 'Export JSON',
        icon: FileJson,
        onSelect: () => actionHandlersRef.current.exportConfig(),
      },
      {
        id: 'copy-cli',
        label: isVi ? 'Chép lệnh CLI' : 'Copy CLI',
        icon: Copy,
        onSelect: () => actionHandlersRef.current.copyCli(),
      },
      {
        id: 'purge-seeded',
        label:
          running === 'purge_preview' || running === 'purge'
            ? isVi
              ? 'Đang dọn mẫu...'
              : 'Purging...'
            : isVi
              ? 'Dọn dữ liệu mẫu'
              : 'Purge Sample Data',
        icon: Flame,
        tone: 'danger',
        loading: running === 'purge_preview' || running === 'purge',
        disabled: isBusy,
        onSelect: () => actionHandlersRef.current.purge(),
      },
      {
        id: 'wipe-all',
        label:
          running === 'wipe' || running === 'wipe_seed' || running === 'wipe_preview'
            ? isVi
              ? 'Đang dọn sạch...'
              : 'Wiping...'
            : isVi
              ? 'Dọn sạch toàn bộ dữ liệu'
              : 'Wipe All Data',
        icon: Trash2,
        tone: 'danger',
        loading: running === 'wipe' || running === 'wipe_seed' || running === 'wipe_preview',
        disabled: isBusy,
        onSelect: () => actionHandlersRef.current.wipeAll(),
      },
    ],
    [isVi, isBusy, hasSelectedModules, loading, running]
  );

  if (!isRoot) {
    return (
      <BentoCard solid>
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Lock className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-medium text-slate-900 dark:text-white">
            {isVi ? 'Khu vực chỉ dành cho tài khoản Root' : 'Root Access Required'}
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {isVi
              ? 'Module Seed Studio và quyền xóa vĩnh viễn dữ liệu mẫu chỉ được mở cho tài khoản Siêu quản trị (Root). Tài khoản Quản trị viên (Admin) và các vai trò khác không có quyền truy cập.'
              : 'Seed Studio and permanent sample data purge are strictly restricted to Root accounts. Administrators and other roles cannot access this module.'}
          </p>
        </div>
      </BentoCard>
    );
  }

  const content = (
    <div className="space-y-4">
      {/* Top KPI Strip (2x2 compact on mobile, 4x1 on desktop) */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        <BentoCard span={1} spanSm={1} solid bodyClassName="p-3 sm:p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {isVi ? 'Phân hệ thực thi' : 'Active Modules'}
            </span>
            <Layers className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
          </div>
          <p className="mt-1 font-mono text-base font-medium tabular-nums text-slate-900 sm:text-lg dark:text-white">
            {resolvedModules.length}
            <span className="ml-1 text-[11px] font-normal text-slate-400">
              / {SEED_MODULES.length}
            </span>
          </p>
          <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
            {autoAddedDeps.size > 0
              ? isVi
                ? `Gồm +${autoAddedDeps.size} phụ thuộc tự động`
                : `Includes +${autoAddedDeps.size} auto deps`
              : isVi
                ? 'Đã giải quyết phụ thuộc'
                : 'Dependency order ready'}
          </p>
        </BentoCard>

        <BentoCard span={1} spanSm={1} solid bodyClassName="p-3 sm:p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {isVi ? 'Bản ghi mẫu DB' : 'Sample Docs'}
            </span>
            <Database className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
          </div>
          <p className="mt-1 font-mono text-base font-medium tabular-nums text-slate-900 sm:text-lg dark:text-white">
            {loading ? '—' : totalSeededDocs.toLocaleString('vi-VN')}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
            {isVi
              ? `Theo dõi: ${totalTrackedDocs.toLocaleString('vi-VN')}`
              : `Tracked: ${totalTrackedDocs.toLocaleString('en-US')}`}
          </p>
        </BentoCard>

        <BentoCard span={1} spanSm={1} solid bodyClassName="p-3 sm:p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {isVi ? 'Bộ ngành hàng' : 'Industry Pack'}
            </span>
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          </div>
          <p className="mt-1 truncate text-xs font-medium text-slate-900 sm:text-sm dark:text-white">
            {isVi ? industryDef.labelVi : industryDef.labelEn}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
            {brandName.trim() || tenantBrandName || industryDef.defaultBrandName}
          </p>
        </BentoCard>

        <BentoCard span={1} spanSm={1} solid bodyClassName="p-3 sm:p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {isVi ? 'Quy mô dữ liệu' : 'Scale Profile'}
            </span>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-500" />
          </div>
          <p className="mt-1 truncate text-xs font-medium text-slate-900 sm:text-sm dark:text-white">
            {isVi ? scaleDef.labelVi : scaleDef.labelEn}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
            {isVi
              ? `${scaleDef.counts.products} SKU · ${scaleDef.counts.customers} KH · ${scaleDef.counts.orders} ĐH · ${scaleDef.counts.posts} BV`
              : `${scaleDef.counts.products} SKUs · ${scaleDef.counts.customers} Cust · ${scaleDef.counts.orders} Ord · ${scaleDef.counts.posts} Posts`}
          </p>
        </BentoCard>
      </div>

      {running && running !== 'reseed_preview' && running !== 'wipe_preview' && (
        <div className="flex items-center gap-2.5 rounded-lg border border-indigo-500/30 bg-indigo-500/[0.08] px-3.5 py-2.5 text-xs text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/[0.12] dark:text-indigo-200">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-300" />
          <span className="min-w-0 break-words">
            {running === 'reseed'
              ? isVi
                ? 'Đang xóa dữ liệu mẫu cũ và nạp lại theo lô (batch)... Vui lòng chờ trong giây lát.'
                : 'Purging tagged sample records and rebuilding in batches... Please wait.'
              : running === 'wipe'
                ? isVi
                  ? 'Đang xóa sạch toàn bộ dữ liệu nghiệp vụ cũ (giữ nguyên bảng lõi)...'
                  : 'Wiping all non-core business records (core tables preserved)...'
                : running === 'wipe_seed'
                  ? isVi
                    ? 'Đã dọn sạch xong — đang nạp bộ dữ liệu seed mới theo lô...'
                    : 'Wipe complete — seeding fresh sample data in batches...'
                  : running === 'sync'
                    ? isVi
                      ? 'Đang đồng bộ lại dữ liệu mẫu ban đầu theo lô...'
                      : 'Syncing baseline sample data in batches...'
                    : running === 'purge' || running === 'purge_preview'
                      ? isVi
                        ? 'Đang kiểm tra / dọn dẹp bản ghi mẫu...'
                        : 'Inspecting / purging tagged sample records...'
                      : running === 'dry_run'
                        ? isVi
                          ? 'Đang chạy mô phỏng (dry-run)...'
                          : 'Running dry-run preview...'
                        : isVi
                          ? 'Đang nạp dữ liệu mẫu theo lô...'
                          : 'Seeding sample data in batches...'}
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {/* Main 2-column Bento Studio (Desktop: Modules LEFT / Config RIGHT with independent column scrolling) */}
      <BentoGrid className="lg:items-stretch">
        {/* LEFT (Desktop) / TOP (Mobile): Composable Module Picker */}
        <BentoCard
          span={7}
          solid
          title={
            isVi
              ? `Chọn phân hệ dữ liệu (${SEED_MODULES.length} Modules)`
              : `Composable Seed Modules (${SEED_MODULES.length})`
          }
          subtitle={
            isVi
              ? 'Bật/tắt từng phân hệ nghiệp vụ kèm thống kê trực tiếp từ MongoDB.'
              : 'Toggle individual domain modules with live MongoDB record counters.'
          }
          action={
            <StatusBadge
              label={`${selectedModules.length}/${SEED_MODULES.length}`}
              tone={selectedModules.length > 0 ? 'accent' : 'neutral'}
              className="font-mono text-[10px] tabular-nums"
            />
          }
          className="lg:max-h-[calc(100dvh-14.5rem)]"
          bodyClassName="lg:overflow-y-auto lg:pr-2"
        >
          <div className="space-y-4">
            {/* Compact AppSelect Preset & Group Controls */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi ? 'Chọn nhanh gói phân hệ' : 'Quick Module Preset'}
                </span>
                <AppSelect
                  value={modulePreset}
                  onChange={(e) => {
                    const val = e.target.value as
                      | 'all'
                      | 'all_with_accounts'
                      | 'core'
                      | 'commerce'
                      | 'operations'
                      | 'cms_seo'
                      | 'hr'
                      | 'none'
                      | 'custom';
                    if (val !== 'custom') applyModulePreset(val);
                  }}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">
                    {isVi ? 'Cơ bản (Mặc định, bỏ tài khoản)' : 'Default (Exclude Accounts)'}
                  </option>
                  <option value="all_with_accounts">
                    {isVi ? 'Toàn bộ (Gồm tài khoản demo)' : 'All (Include Demo Accounts)'}
                  </option>
                  <option value="core">{isVi ? 'Chỉ nền tảng lõi' : 'Core Only'}</option>
                  <option value="commerce">{isVi ? 'Thương mại & Bán hàng' : 'Commerce & Sales'}</option>
                  <option value="operations">{isVi ? 'Vận hành, Kho & Tài chính' : 'Operations & Finance'}</option>
                  <option value="cms_seo">{isVi ? 'CMS, Media & SEO' : 'CMS, Media & SEO'}</option>
                  <option value="hr">{isVi ? 'Nhân sự & Giao hàng' : 'HR & Dispatch'}</option>
                  <option value="none">{isVi ? 'Bỏ chọn tất cả' : 'Clear Selection'}</option>
                  {modulePreset === 'custom' && (
                    <option value="custom">
                      {isVi
                        ? `Tùy chỉnh (${selectedModules.length} phân hệ)`
                        : `Custom (${selectedModules.length} selected)`}
                    </option>
                  )}
                </AppSelect>
              </label>

              <label className="block min-w-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi ? 'Lọc theo nhóm phân hệ' : 'Filter by Group'}
                </span>
                <AppSelect
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | SeedModuleCategory)}
                  className="mt-1 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">{isVi ? 'Tất cả nhóm' : 'All Groups'}</option>
                  {CATEGORY_ORDER.map((cat) => (
                    <option key={cat} value={cat}>
                      {categoryLabels[cat]}
                    </option>
                  ))}
                </AppSelect>
              </label>
            </div>

            {/* One-click Bulk Selection Actions */}
            {(() => {
              const isAllSelected =
                selectedModules.length === SEED_MODULES.length && includeDemoAccounts;
              const isDefaultSelected =
                selectedModules.length === DEFAULT_SELECTED_MODULE_IDS.length &&
                DEFAULT_SELECTED_MODULE_IDS.every((id) => selectedModules.includes(id)) &&
                !includeDemoAccounts;
              const isNoneSelected = selectedModules.length === 0;
              return (
                <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-slate-50/70 p-1.5 dark:bg-slate-900/40">
                  <Button
                    type="button"
                    size="sm"
                    variant={isAllSelected ? 'default' : 'outline'}
                    onClick={() => applyModulePreset('all_with_accounts')}
                    className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    {isVi ? `Tick toàn bộ (${SEED_MODULES.length})` : `Select all (${SEED_MODULES.length})`}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={isDefaultSelected ? 'default' : 'outline'}
                    onClick={() => applyModulePreset('all')}
                    className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {isVi
                      ? `Tích cơ bản (${DEFAULT_SELECTED_MODULE_IDS.length})`
                      : `Default (${DEFAULT_SELECTED_MODULE_IDS.length})`}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isNoneSelected}
                    onClick={() => applyModulePreset('none')}
                    className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                  >
                    <Square className="h-3.5 w-3.5" />
                    {isVi ? 'Bỏ tích tất cả' : 'Clear all'}
                  </Button>
                </div>
              );
            })()}

            {visibleCategories.map((cat) => {
              const mods = SEED_MODULES.filter((m) => m.category === cat);
              return (
                <div key={cat} className="space-y-2">
                  <h4 className="text-[11px] font-medium tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    {categoryLabels[cat]}
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {mods.map((mod) => {
                      const directlySelected = selectedModules.includes(mod.id);
                      const includedAsDep = autoAddedDeps.has(mod.id);
                      const inv = inventoryMap.get(mod.id);

                      return (
                        <div
                          key={mod.id}
                          role="checkbox"
                          aria-checked={directlySelected}
                          tabIndex={0}
                          onClick={() => toggleModule(mod.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleModule(mod.id);
                            }
                          }}
                          className={cn(
                            'group flex min-w-0 cursor-pointer flex-col justify-between rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                            directlySelected
                              ? 'border-indigo-500/50 bg-indigo-500/[0.06] dark:border-indigo-400/40 dark:bg-indigo-500/[0.1]'
                              : includedAsDep
                                ? 'border-amber-500/40 bg-amber-500/[0.05] dark:border-amber-400/35 dark:bg-amber-500/[0.08]'
                                : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] hover:border-[var(--tm-hairline-strong)] hover:bg-[var(--tm-surface-subtle)]'
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <span className="min-w-0 text-xs font-medium text-slate-900 dark:text-slate-100">
                                {isVi ? mod.labelVi : mod.labelEn}
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                <RadixDropdownMenu>
                                  <RadixDropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      disabled={Boolean(running)}
                                      onClick={(e) => e.stopPropagation()}
                                      onKeyDown={(e) => e.stopPropagation()}
                                      aria-label={
                                        isVi
                                          ? `Thao tác nhanh cho ${mod.labelVi}`
                                          : `Quick actions for ${mod.labelEn}`
                                      }
                                      className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-white/10 dark:hover:text-slate-200"
                                    >
                                      <MoreHorizontal className="h-3.5 w-3.5" />
                                    </button>
                                  </RadixDropdownMenuTrigger>
                                  <RadixDropdownMenuContent align="end">
                                    <RadixDropdownMenuItem
                                      onSelect={() => {
                                        if (mod.optInOnly) {
                                          handleToggleIncludeDemoAccounts(true);
                                        }
                                        void executeSeed('upsert_missing', [mod.id]);
                                      }}
                                    >
                                      <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>
                                        {isVi ? 'Seed phân hệ này' : 'Seed this module'}
                                      </span>
                                    </RadixDropdownMenuItem>
                                    <RadixDropdownMenuItem
                                      disabled={Boolean(mod.protectedFromPurge)}
                                      onSelect={() => setSyncConfirmTarget([mod.id])}
                                    >
                                      <RefreshCw className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                                      <span>
                                        {isVi ? 'Đồng bộ dữ liệu ban đầu' : 'Sync baseline'}
                                      </span>
                                    </RadixDropdownMenuItem>
                                    <RadixDropdownMenuItem
                                      danger
                                      disabled={Boolean(mod.protectedFromPurge)}
                                      onSelect={() => void requestReseedPreview([mod.id])}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      <span>
                                        {isVi ? 'Reseed phân hệ này' : 'Reseed this module'}
                                      </span>
                                    </RadixDropdownMenuItem>
                                  </RadixDropdownMenuContent>
                                </RadixDropdownMenu>

                                <span
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]',
                                    directlySelected
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : includedAsDep
                                        ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                        : 'border-[var(--tm-hairline-strong)] bg-transparent'
                                  )}
                                >
                                  {directlySelected ? '✓' : includedAsDep ? '+' : ''}
                                </span>
                              </div>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              {isVi ? mod.descriptionVi : mod.descriptionEn}
                            </p>
                          </div>

                          <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-1.5 border-t border-[var(--tm-hairline)] pt-2">
                            <div className="flex min-w-0 flex-wrap items-center gap-1">
                              {mod.optInOnly && (
                                <StatusBadge
                                  label={isVi ? 'Tùy chọn bật' : 'Opt-in'}
                                  tone="warning"
                                  className="text-[10px]"
                                />
                              )}
                              {mod.protectedFromPurge && !mod.optInOnly && (
                                <StatusBadge
                                  label={isVi ? 'Lõi bảo vệ' : 'Protected'}
                                  tone="accent"
                                  className="text-[10px]"
                                />
                              )}
                              {includedAsDep && (
                                <StatusBadge
                                  label={isVi ? 'Phụ thuộc tự động' : 'Auto-dep'}
                                  tone="warning"
                                  className="text-[10px]"
                                />
                              )}
                              {!mod.protectedFromPurge && !includedAsDep && (
                                <span className="max-w-full truncate font-mono text-[10px] text-slate-400">
                                  {mod.collections.join(', ')}
                                </span>
                              )}
                            </div>

                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                              {inv ? (
                                mod.protectedFromPurge ? (
                                  `${inv.totalCount} docs`
                                ) : (
                                  <>
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      {inv.seededCount}
                                    </span>
                                    <span className="text-slate-400"> / {inv.totalCount}</span>
                                  </>
                                )
                              ) : (
                                '—'
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>

        {/* RIGHT (Desktop) / BELOW (Mobile): Scenario Controls */}
        <BentoCard
          span={5}
          solid
          title={isVi ? 'Cấu hình kịch bản Seed (Root)' : 'Seed Scenario Configuration (Root)'}
          subtitle={
            isVi
              ? 'Tùy biến ngành hàng, quy mô, khung thời gian và chế độ ghi an toàn.'
              : 'Customize industry preset, volume scale, date span, and write mode.'
          }
          action={
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void fetchInventory()}
              disabled={loading}
              aria-label={isVi ? 'Tải lại số liệu' : 'Refresh counts'}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
          }
          className="lg:max-h-[calc(100dvh-14.5rem)]"
          bodyClassName="lg:overflow-y-auto lg:pr-2"
        >
          <div className="space-y-3.5">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {isVi ? 'Mẫu ngành hàng' : 'Industry Template'}
              </span>
              <AppSelect
                value={industry}
                onChange={(e) => setIndustry(e.target.value as SeedIndustryId)}
                className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
              >
                {SEED_INDUSTRIES.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {isVi ? ind.labelVi : ind.labelEn}
                  </option>
                ))}
              </AppSelect>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {isVi ? industryDef.descriptionVi : industryDef.descriptionEn}
              </p>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Quy mô dữ liệu' : 'Data Scale'}
                </span>
                <AppSelect
                  value={scale}
                  onChange={(e) => setScale(e.target.value as SeedScaleId)}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
                >
                  {SEED_SCALES.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {isVi ? sc.labelVi : sc.labelEn}
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Khung ngày trải đơn' : 'Order Date Span'}
                </span>
                <AppSelect
                  value={dateRangeDays}
                  onChange={(e) => setDateRangeDays(Number(e.target.value))}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 font-mono text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={7}>{isVi ? '7 ngày gần nhất' : 'Last 7 days'}</option>
                  <option value={14}>{isVi ? '14 ngày gần nhất' : 'Last 14 days'}</option>
                  <option value={30}>{isVi ? '30 ngày gần nhất' : 'Last 30 days'}</option>
                  <option value={60}>{isVi ? '60 ngày gần nhất' : 'Last 60 days'}</option>
                  <option value={90}>{isVi ? '90 ngày gần nhất' : 'Last 90 days'}</option>
                </AppSelect>
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {isVi ? 'Chế độ ghi dữ liệu' : 'Execution Mode'}
              </span>
              <AppSelect
                value={mode}
                onChange={(e) => setMode(e.target.value as SeedExecutionMode)}
                className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="upsert_missing">
                  {isVi
                    ? 'Bổ sung bản ghi còn thiếu (Không ghi đè)'
                    : 'Upsert Missing Only (Idempotent)'}
                </option>
                <option value="refresh_seeded">
                  {isVi
                    ? 'Làm mới bản ghi mẫu (Giữ nguyên dữ liệu thật)'
                    : 'Refresh Tagged Samples (Keep Real Data)'}
                </option>
                <option value="dry_run">
                  {isVi ? 'Chỉ mô phỏng (Dry-Run không ghi DB)' : 'Dry-Run Simulation Only'}
                </option>
              </AppSelect>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Tên thương hiệu (tùy chọn)' : 'Custom Brand Name'}
                </span>
                <AppInput
                  type="text"
                  maxLength={120}
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder={tenantBrandName || industryDef.defaultBrandName}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
                />
                <span className="mt-1 block truncate text-[10px] text-slate-400 dark:text-slate-500">
                  {isVi
                    ? `Mặc định theo tenant (${tenantCode}): ${tenantBrandName || industryDef.defaultBrandName}`
                    : `Default from tenant (${tenantCode}): ${tenantBrandName || industryDef.defaultBrandName}`}
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? 'Mã hạt giống (PRNG)' : 'Deterministic Seed #'}
                </span>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <AppInput
                    type="number"
                    min={1}
                    max={999999}
                    value={seedNumber}
                    onChange={(e) =>
                      setSeedNumber(Math.min(999999, Math.max(1, Number(e.target.value) || 1)))
                    }
                    className="h-9 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0 rounded-md"
                    aria-label={isVi ? 'Tạo số ngẫu nhiên' : 'Randomize seed'}
                    onClick={() => setSeedNumber(Math.floor(1000 + Math.random() * 899999))}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  {isVi ? 'Tự động nạp phân hệ phụ thuộc' : 'Auto-resolve dependencies'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi
                    ? 'Ví dụ: chọn Đơn hàng sẽ tự động bổ sung Sản phẩm & Khách hàng trước.'
                    : 'Automatically includes upstream modules like Catalog & Customers.'}
                </p>
              </div>
              <Switch
                checked={autoResolveDependencies}
                onCheckedChange={setAutoResolveDependencies}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2.5 dark:border-amber-400/25 dark:bg-amber-500/[0.08]">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                    {isVi ? 'Tạo tài khoản đăng nhập demo' : 'Create demo login accounts'}
                  </p>
                  <StatusBadge label="Opt-in" tone="warning" className="text-[10px]" />
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800/85 dark:text-amber-200/80">
                  {isVi
                    ? 'Chỉ tạo email @demo.local ẩn danh với mật khẩu ngẫu nhiên hiển thị 1 lần. Bảng accounts không bị xóa khi Purge.'
                    : 'Creates anonymized @demo.local logins with one-time random passwords. Accounts are never auto-purged.'}
                </p>
              </div>
              <Switch
                checked={includeDemoAccounts}
                onCheckedChange={handleToggleIncludeDemoAccounts}
              />
            </div>

            {/* Standalone: concise hint (all actions live in Desktop Header + Mobile Bottom Bar). Embedded: keep inline buttons. */}
            {standalone ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <span>
                  {running
                    ? isVi
                      ? 'Đang xử lý tác vụ Seed Studio, vui lòng chờ...'
                      : 'Running Seed Studio operation, please wait...'
                    : isVi
                      ? `Đã chọn ${resolvedModules.length} phân hệ. Dùng thanh thao tác trên Header (máy tính) hoặc nút ⋯ ở thanh dưới (điện thoại) để chạy Seed, Reseed, Đồng bộ, Dry-Run hoặc Dọn mẫu.`
                      : `${resolvedModules.length} module(s) ready. Use the Header actions (desktop) or bottom ⋯ menu (mobile) for Seed, Reseed, Sync, Dry-Run, or Purge.`}
                </span>
              </div>
            ) : (
              <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3.5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={Boolean(running) || selectedModules.length === 0}
                    onClick={() => void executeSeed('dry_run')}
                    className="w-full"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Mô phỏng (Dry-Run)' : 'Dry-Run Preview'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="md"
                    disabled={Boolean(running) || selectedModules.length === 0}
                    onClick={() => {
                      if (mode === 'dry_run') {
                        void executeSeed('dry_run');
                      } else {
                        setConfirmRunOpen(true);
                      }
                    }}
                    className="w-full"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Thực thi Seed' : 'Run Custom Seed'}</span>
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={Boolean(running) || selectedModules.length === 0}
                    onClick={() => setSyncConfirmTarget([...selectedModules])}
                    className="w-full"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Đồng bộ ban đầu' : 'Sync Baseline'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={Boolean(running) || selectedModules.length === 0}
                    onClick={() => void requestReseedPreview()}
                    className="w-full"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Reseed (1 nút)' : 'One-Click Reseed'}</span>
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(running)}
                    onClick={() => void requestPurgePreview()}
                    className="w-full border-amber-500/30 text-amber-700 hover:bg-amber-500/10 hover:text-amber-800 dark:border-amber-400/30 dark:text-amber-300 dark:hover:bg-amber-500/15 dark:hover:text-amber-200"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Dọn dữ liệu mẫu' : 'Purge Sample'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(running)}
                    onClick={() => void loadWipePreview('all')}
                    className="w-full border-rose-500/40 text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:border-rose-400/40 dark:text-rose-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isVi ? 'Dọn sạch toàn bộ' : 'Wipe All Data'}</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </BentoCard>
      </BentoGrid>

      {/* Run Report Output */}
      {lastRunReport && (
        <BentoCard
          solid
          title={
            lastRunReport.dryRun
              ? isVi
                ? 'Kết quả mô phỏng (Dry-Run — Chưa ghi dữ liệu)'
                : 'Dry-Run Simulation Report (No Writes)'
              : isVi
                ? 'Kết quả thực thi Seed Studio'
                : 'Seed Execution Report'
          }
          subtitle={`${lastRunReport.industry} · ${lastRunReport.scale} · seed #${lastRunReport.seedNumber} · ${lastRunReport.durationMs}ms`}
          action={
            <div className="flex flex-wrap items-center justify-end gap-1.5 font-mono text-xs tabular-nums">
              <StatusBadge
                label={`+${lastRunReport.totals.inserted} ${isVi ? 'mới' : 'new'}`}
                tone="success"
              />
              <StatusBadge
                label={`~${lastRunReport.totals.updated} ${isVi ? 'cập nhật' : 'upd'}`}
                tone="info"
              />
              <StatusBadge
                label={`=${lastRunReport.totals.skipped} ${isVi ? 'bỏ qua' : 'skip'}`}
                tone="neutral"
              />
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--tm-hairline)] text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">{isVi ? 'Phân hệ' : 'Module'}</th>
                  <th className="py-2 pr-3 font-medium">{isVi ? 'Bảng dữ liệu' : 'Collections'}</th>
                  <th className="py-2 pr-3 text-right font-medium">{isVi ? 'Thêm mới' : 'Inserted'}</th>
                  <th className="py-2 pr-3 text-right font-medium">{isVi ? 'Cập nhật' : 'Updated'}</th>
                  <th className="py-2 pr-3 text-right font-medium">{isVi ? 'Bỏ qua' : 'Skipped'}</th>
                  <th className="py-2 text-right font-medium">{isVi ? 'Thời gian' : 'Time'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tm-hairline)]">
                {lastRunReport.results.map((row) => {
                  const def = SEED_MODULES.find((m) => m.id === row.moduleId);
                  return (
                    <tr key={row.moduleId} className="hover:bg-[var(--tm-surface-subtle)]/50">
                      <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-100">
                        {def ? (isVi ? def.labelVi : def.labelEn) : row.moduleId}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {row.collections.map((c) => c.collection).join(', ')}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{row.inserted}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                        ~{row.updated}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-500">
                        {row.skipped}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-slate-400">
                        {row.durationMs}ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </BentoCard>
      )}

      {/* One-time generated demo account credentials */}
      {lastRunReport?.generatedDemoAccounts &&
        lastRunReport.generatedDemoAccounts.length > 0 &&
        !hideDemoCreds && (
          <BentoCard
            solid
            title={
              isVi
                ? 'Tài khoản Demo vừa tạo (Chỉ hiển thị 1 lần)'
                : 'Generated Demo Accounts (Shown Once)'
            }
            subtitle={
              isVi
                ? 'Mật khẩu ngẫu nhiên không được lưu dạng thô trong DB hay log. Vui lòng sao chép ngay trước khi đóng hoặc chạy lại.'
                : 'Temporary passwords are never stored in plaintext in DB or logs. Copy them now before closing or re-running.'
            }
            action={
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyDemoCredentials()}
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Sao chép tất cả' : 'Copy all'}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setHideDemoCreds(true)}
                >
                  {isVi ? 'Ẩn' : 'Dismiss'}
                </Button>
              </div>
            }
          >
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {isVi
                  ? 'Các tài khoản @demo.local này thuộc bảng accounts được bảo vệ khỏi thao tác Purge mẫu; nếu muốn gỡ bỏ, hãy quản lý trong mục Tài khoản.'
                  : 'These @demo.local accounts reside in the protected accounts collection and will not be deleted by sample Purge.'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--tm-hairline)] text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Email</th>
                    <th className="py-2 pr-3 font-medium">{isVi ? 'Tên hiển thị' : 'Display Name'}</th>
                    <th className="py-2 pr-3 font-medium">{isVi ? 'Vai trò' : 'Role'}</th>
                    <th className="py-2 pr-3 font-medium">{isVi ? 'Mã liên kết' : 'Linked Code'}</th>
                    <th className="py-2 font-medium">{isVi ? 'Mật khẩu tạm' : 'Temp Password'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tm-hairline)]">
                  {lastRunReport.generatedDemoAccounts.map((acc) => (
                    <tr key={acc.email} className="hover:bg-[var(--tm-surface-subtle)]/50">
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-800 dark:text-slate-100">
                        {acc.email}
                      </td>
                      <td className="py-2 pr-3 text-slate-700 dark:text-slate-200">
                        {acc.displayName}
                      </td>
                      <td className="py-2 pr-3">
                        <StatusBadge label={acc.role} tone="info" className="text-[10px]" />
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {acc.linkedEntityCode || '—'}
                      </td>
                      <td className="py-2 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                        {acc.tempPassword}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </BentoCard>
        )}

      {/* Purge Report Output */}
      {lastPurgeReport && (
        <BentoCard
          solid
          title={
            lastPurgeReport.mode === 'all'
              ? isVi
                ? 'Kết quả dọn sạch toàn bộ dữ liệu nghiệp vụ'
                : 'Full Business Data Wipe Report'
              : isVi
                ? 'Kết quả dọn dữ liệu mẫu'
                : 'Sample Data Purge Report'
          }
          subtitle={
            lastPurgeReport.mode === 'all'
              ? isVi
                ? `Đã xóa cả bản ghi mẫu (${lastPurgeReport.totalTaggedDeleted ?? 0}) và chưa gắn nhãn (${lastPurgeReport.totalUntaggedDeleted ?? 0}); toàn bộ bảng lõi vẫn được giữ nguyên.`
                : `Removed both tagged (${lastPurgeReport.totalTaggedDeleted ?? 0}) and untagged (${lastPurgeReport.totalUntaggedDeleted ?? 0}) records; core tables remain intact.`
              : isVi
                ? 'Chỉ xóa các bản ghi mang thẻ seed, toàn bộ dữ liệu thật và bảng lõi được bảo toàn.'
                : 'Only tagged sample documents were removed; real records and core tables remain intact.'
          }
          action={
            <StatusBadge
              label={`${lastPurgeReport.totalDeleted} ${isVi ? 'bản ghi đã xóa' : 'deleted'}`}
              tone={lastPurgeReport.mode === 'all' ? 'danger' : 'warning'}
            />
          }
        >
          <div className="flex flex-wrap gap-2">
            {lastPurgeReport.deletedByCollection.map((entry) => (
              <div
                key={entry.collection}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2.5 py-1.5 font-mono text-xs tabular-nums"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-slate-700 dark:text-slate-200">{entry.collection}</span>
                <span className="text-rose-600 dark:text-rose-400">-{entry.deleted}</span>
              </div>
            ))}
          </div>
        </BentoCard>
      )}

      {/* Reseed Summary Banner */}
      {lastReseedSummary && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex min-w-0 items-start gap-2">
            <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 space-y-1">
              <p>
                {isVi
                  ? `Reseed hoàn tất cho ${lastReseedSummary.targetModules.length} phân hệ: -${lastReseedSummary.deleted} mẫu cũ, +${lastReseedSummary.inserted} mới, ~${lastReseedSummary.updated} cập nhật, =${lastReseedSummary.skipped} bỏ qua.`
                  : `Reseed completed for ${lastReseedSummary.targetModules.length} module(s): -${lastReseedSummary.deleted} old tagged, +${lastReseedSummary.inserted} inserted, ~${lastReseedSummary.updated} updated, =${lastReseedSummary.skipped} skipped.`}
              </p>
              {lastReseedSummary.untaggedSkipped > 0 && (
                <p className="text-[11px] opacity-90">
                  {isVi
                    ? `Có ${lastReseedSummary.untaggedSkipped} bản ghi cũ chưa gắn thẻ seed (_seedTag = tm-admin-seed) được giữ nguyên nên ảnh/nội dung cũ không tự ghi đè. Dùng "Dọn sạch & Nạp mới" để thay thế toàn bộ.`
                    : `${lastReseedSummary.untaggedSkipped} untagged legacy/manual record(s) without _seedTag = tm-admin-seed were kept untouched. Use "Wipe & Re-Seed" to replace them.`}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {lastReseedSummary.untaggedSkipped > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void loadWipePreview('selected', lastReseedSummary.targetModules, true)
                }
                className="h-7 border-rose-500/40 px-2.5 text-[11px] text-rose-700 hover:bg-rose-500/10 dark:border-rose-400/40 dark:text-rose-300 dark:hover:bg-rose-500/15"
              >
                <Trash2 className="h-3 w-3" />
                <span>{isVi ? 'Dọn sạch & Nạp mới' : 'Wipe & Re-Seed'}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLastReseedSummary(null)}
              className="h-7 px-2 text-[11px]"
            >
              {isVi ? 'Đóng' : 'Dismiss'}
            </Button>
          </div>
        </div>
      )}

      {/* Confirm Execute Real Seed Modal */}
      <ConfirmModal
        open={confirmRunOpen}
        onClose={() => setConfirmRunOpen(false)}
        onConfirm={() => executeSeed()}
        variant={mode === 'refresh_seeded' ? 'warning' : 'info'}
        icon={DatabaseZap}
        title={isVi ? 'Xác nhận nạp dữ liệu Seed?' : 'Confirm Custom Seed Execution?'}
        message={
          isVi
            ? `Hệ thống sẽ chạy ${resolvedModules.length} phân hệ theo ngành "${industryDef.labelVi}" (quy mô ${scaleDef.labelVi}, chế độ "${mode === 'refresh_seeded' ? 'Làm mới bản ghi mẫu' : 'Chỉ chèn bản ghi còn thiếu'}"). Dữ liệu thật của người dùng không bị ghi đè.`
            : `Execute ${resolvedModules.length} modules for "${industryDef.labelEn}" (${scaleDef.labelEn}, mode: ${mode}). Non-seeded user records will remain untouched.`
        }
        confirmLabel={isVi ? 'Bắt đầu Seed' : 'Run Seed'}
        loadingLabel={isVi ? 'Đang chạy Seed...' : 'Seeding...'}
      />

      {/* Confirm Sync Baseline (refresh_seeded) Modal */}
      <ConfirmModal
        open={Boolean(syncConfirmTarget)}
        onClose={() => setSyncConfirmTarget(null)}
        onConfirm={async () => {
          const targets = syncConfirmTarget ?? [];
          if (targets.length > 0) {
            await executeSeed('refresh_seeded', targets, false);
          }
        }}
        variant="warning"
        icon={RefreshCw}
        title={
          isVi
            ? 'Đồng bộ lại dữ liệu mẫu ban đầu?'
            : 'Sync Tagged Sample Data to Baseline?'
        }
        message={
          syncConfirmTarget
            ? isVi
              ? `Hệ thống sẽ cập nhật (không xóa) toàn bộ bản ghi gắn thẻ seed trong ${syncConfirmTarget.length} phân hệ (${syncConfirmTarget.join(', ')}) về đúng cấu hình gốc "${industryDef.labelVi}" / "${scaleDef.labelVi}" (seed #${seedNumber}) và bổ sung bản ghi còn thiếu. Dữ liệu thật của bạn không bao giờ bị ghi đè.`
              : `Updates (without deleting) tagged sample records across ${syncConfirmTarget.length} module(s) (${syncConfirmTarget.join(', ')}) back to baseline "${industryDef.labelEn}" / "${scaleDef.labelEn}" (seed #${seedNumber}) and inserts any missing items. Real user data is untouched.`
            : ''
        }
        confirmLabel={isVi ? 'Đồng bộ ngay' : 'Sync Now'}
        loadingLabel={isVi ? 'Đang đồng bộ...' : 'Syncing...'}
      />

      {/* Detailed 1-Click Reseed Confirm Modal (stays open with live progress during preview AND execution) */}
      <ResponsiveModal
        open={reseedModalOpen}
        onClose={closeReseedModal}
        size="lg"
        icon={RotateCcw}
        disableBackdropClose={running === 'reseed'}
        title={
          isVi
            ? 'Xác nhận Reseed dữ liệu mẫu (Xóa mẫu cũ & Nạp lại)'
            : 'Confirm Sample Data Reseed (Purge & Rebuild)'
        }
        description={
          isVi
            ? 'Xem kỹ chi tiết các phân hệ và bảng sẽ bị xóa (chỉ bản ghi gắn thẻ seed) rồi nạp lại mới.'
            : 'Review the exact target modules and collections to purge (tagged sample rows only) and rebuild.'
        }
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={running === 'reseed'}
              onClick={closeReseedModal}
            >
              {isVi ? 'Hủy bỏ' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={Boolean(running) || !reseedPreview}
              onClick={() => void executeReseed()}
              className="bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {running === 'reseed_preview' || running === 'reseed' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>
                {running === 'reseed_preview'
                  ? isVi
                    ? 'Đang kiểm tra...'
                    : 'Checking...'
                  : running === 'reseed'
                    ? isVi
                      ? 'Đang Reseed...'
                      : 'Reseeding...'
                    : isVi
                      ? 'Xác nhận Reseed ngay'
                      : 'Confirm & Reseed'}
              </span>
            </Button>
          </div>
        }
      >
        {!reseedPreview && !reseedPreviewError && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 rounded-lg border border-indigo-500/25 bg-indigo-500/[0.06] px-3 py-2.5 text-xs text-indigo-800 dark:border-indigo-400/25 dark:bg-indigo-500/[0.1] dark:text-indigo-200">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-300" />
              <span>
                {isVi
                  ? `Đang quét nhanh ${reseedTargetModules.length} phân hệ để đếm bản ghi mẫu cũ và lập kế hoạch nạp lại...`
                  : `Scanning ${reseedTargetModules.length} module(s) to count tagged sample records and compute rebuild plan...`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5"
                >
                  <div className="h-2.5 w-16 animate-pulse rounded bg-slate-300/70 dark:bg-white/10" />
                  <div className="mt-2 h-4 w-20 animate-pulse rounded bg-slate-300/80 dark:bg-white/15" />
                </div>
              ))}
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 py-1">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-300/70 dark:bg-white/10" />
                  <div className="h-3 w-1/4 animate-pulse rounded bg-slate-200/80 dark:bg-white/10" />
                  <div className="h-3 w-10 animate-pulse rounded bg-rose-300/50 dark:bg-rose-400/20" />
                  <div className="h-3 w-10 animate-pulse rounded bg-emerald-300/50 dark:bg-emerald-400/20" />
                </div>
              ))}
            </div>
          </div>
        )}

        {reseedPreviewError && !reseedPreview && (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-700 dark:text-rose-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">{reseedPreviewError}</span>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void requestReseedPreview(reseedTargetModules)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{isVi ? 'Thử kiểm tra lại' : 'Retry Preview'}</span>
              </Button>
            </div>
          </div>
        )}

        {reseedPreview && (
          <div className="space-y-4">
            {running === 'reseed' && (
              <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/[0.12] dark:text-amber-100">
                <div className="flex items-center gap-2.5">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-600 dark:text-amber-300" />
                  <span className="font-medium">
                    {isVi
                      ? 'Đang thực thi Reseed dữ liệu mẫu... Vui lòng giữ nguyên cửa sổ này.'
                      : 'Reseeding sample data... Please keep this dialog open.'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px] text-amber-800/90 dark:text-amber-200/90">
                  <span>{isVi ? '1. Xóa mẫu cũ' : '1. Purge old samples'}</span>
                  <span aria-hidden="true">→</span>
                  <span>{isVi ? '2. Nạp lại theo lô' : '2. Batch rebuild'}</span>
                  <span aria-hidden="true">→</span>
                  <span>{isVi ? '3. Cập nhật thống kê' : '3. Refresh counts'}</span>
                </div>
              </div>
            )}

            {reseedPreviewError && running !== 'reseed' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{reseedPreviewError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi ? 'Ngành hàng' : 'Industry'}
                </p>
                <p className="mt-0.5 truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {isVi ? industryDef.labelVi : industryDef.labelEn}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isVi ? 'Quy mô / Hạt giống' : 'Scale / Seed #'}
                </p>
                <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {scaleDef.id} · #{seedNumber}
                </p>
              </div>
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] p-2.5">
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  {isVi ? 'Sẽ xóa (mẫu cũ)' : 'Will Delete (tagged)'}
                </p>
                <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-rose-700 dark:text-rose-300">
                  -{reseedPreview.purgeReport.totalDeleted}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {isVi ? 'Tổng nạp lại dự kiến' : 'Planned Rebuild'}
                </p>
                <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
                  {reseedPreview.runReport.results.reduce(
                    (sum, r) => sum + r.collections.reduce((s, c) => s + c.totalProcessed, 0),
                    0
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                {isVi
                  ? `Phân hệ thực thi (${reseedPreview.targetModules.length} mục tiêu, ${reseedPreview.runReport.resolvedModules.length} gồm phụ thuộc):`
                  : `Target modules (${reseedPreview.targetModules.length} selected, ${reseedPreview.runReport.resolvedModules.length} resolved):`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {reseedPreview.runReport.resolvedModules.map((modId) => {
                  const def = SEED_MODULES.find((m) => m.id === modId);
                  const isTarget = reseedPreview.targetModules.includes(modId);
                  return (
                    <StatusBadge
                      key={modId}
                      label={def ? (isVi ? def.labelVi : def.labelEn) : modId}
                      tone={isTarget ? 'accent' : 'neutral'}
                      className="text-[10px]"
                    />
                  );
                })}
              </div>
            </div>

            {(reseedPreview.totalUntaggedSkipped ?? 0) > 0 && (
              <div className="flex flex-col gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/[0.09] px-3.5 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/35 dark:bg-amber-500/[0.12] dark:text-amber-100">
                <div className="flex min-w-0 items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium">
                      {isVi
                        ? `Phát hiện ${reseedPreview.totalUntaggedSkipped} bản ghi cũ chưa gắn thẻ seed sẽ bị BỎ QUA`
                        : `${reseedPreview.totalUntaggedSkipped} untagged record(s) will be SKIPPED by safe Reseed`}
                    </p>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      {isVi
                        ? `Reseed chỉ xóa bản ghi có _seedTag = tm-admin-seed nên các bản ghi cũ/import (${(reseedPreview.untaggedByCollection ?? []).map((u) => `${u.collection}: ${u.count}`).join(', ')}) sẽ giữ nguyên ảnh & dữ liệu cũ (bảng công ty vẫn có thể cập nhật 1 bản ghi).`
                        : `Safe Reseed only purges docs tagged _seedTag = tm-admin-seed, so untagged docs (${(reseedPreview.untaggedByCollection ?? []).map((u) => `${u.collection}: ${u.count}`).join(', ')}) keep their existing images and content.`}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={Boolean(running)}
                  onClick={() => {
                    const targets = [...reseedPreview.targetModules];
                    closeReseedModal();
                    void loadWipePreview('selected', targets, true);
                  }}
                  className="shrink-0 border-rose-500/40 text-rose-700 hover:bg-rose-500/10 dark:border-rose-400/40 dark:text-rose-300 dark:hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Dọn sạch & Nạp mới' : 'Wipe & Re-Seed'}</span>
                </Button>
              </div>
            )}

            <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-lg border border-[var(--tm-hairline)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-[11px] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">{isVi ? 'Phân hệ' : 'Module'}</th>
                    <th className="px-3 py-2 font-medium">{isVi ? 'Bảng (Collection)' : 'Collection'}</th>
                    <th className="px-3 py-2 text-right font-medium">{isVi ? 'Sẽ xóa (mẫu)' : 'Delete'}</th>
                    <th className="px-3 py-2 text-right font-medium">{isVi ? 'Chưa gắn thẻ' : 'Untagged'}</th>
                    <th className="px-3 py-2 text-right font-medium">{isVi ? 'Nạp mục tiêu' : 'Target'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tm-hairline)]">
                  {reseedPreview.runReport.results.flatMap((modRes) => {
                    const def = SEED_MODULES.find((m) => m.id === modRes.moduleId);
                    return modRes.collections.map((col) => {
                      const del =
                        reseedPreview.purgeReport.deletedByCollection.find(
                          (d) => d.collection === col.collection
                        )?.deleted ?? 0;
                      const untagged =
                        reseedPreview.untaggedByCollection?.find(
                          (u) => u.collection === col.collection
                        )?.count ?? 0;
                      return (
                        <tr key={`${modRes.moduleId}-${col.collection}`}>
                          <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                            {def ? (isVi ? def.labelVi : def.labelEn) : modRes.moduleId}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {col.collection}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            {del > 0 ? `-${del}` : '0'}
                          </td>
                          <td
                            className={cn(
                              'px-3 py-1.5 text-right font-mono tabular-nums',
                              untagged > 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                            )}
                          >
                            {untagged}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                            {col.totalProcessed}
                          </td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2.5 text-[11px] text-sky-900 dark:text-sky-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <span>
                {isVi
                  ? 'Cam kết an toàn: chỉ xóa các bản ghi mang thẻ _seedTag = tm-admin-seed trong đúng các phân hệ đang chọn. Toàn bộ dữ liệu thật của bạn và các bảng lõi (accounts, companies, roles, languages, system_configs, provider_configs, audit_logs) luôn được giữ nguyên.'
                  : 'Safety guarantee: only records tagged with _seedTag = tm-admin-seed inside the targeted modules are deleted. Real user data and core tables (accounts, companies, roles, languages, system_configs, provider_configs, audit_logs) are never removed.'}
              </span>
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Confirm Permanent Purge of Tagged Sample Data Modal (Root-only) */}
      <ConfirmModal
        open={Boolean(purgePreview)}
        onClose={() => setPurgePreview(null)}
        onConfirm={() => executePurge()}
        variant="danger"
        icon={Trash2}
        title={isVi ? 'Xóa vĩnh viễn dữ liệu mẫu?' : 'Permanently Purge Sample Data?'}
        message={
          purgePreview
            ? isVi
              ? `Hành động này sẽ xóa vĩnh viễn ${purgePreview.totalDeleted} bản ghi mẫu gắn thẻ seed trên ${purgePreview.deletedByCollection.length} bảng (${purgePreview.deletedByCollection.map((c) => `${c.collection}: ${c.deleted}`).join(', ')}). Toàn bộ dữ liệu thật và bảng lõi (tài khoản, phân quyền, công ty, cấu hình) sẽ không bị ảnh hưởng.`
              : `This will permanently delete ${purgePreview.totalDeleted} tagged sample records across ${purgePreview.deletedByCollection.length} collections (${purgePreview.deletedByCollection.map((c) => `${c.collection}: ${c.deleted}`).join(', ')}). Core tables and real user data are never touched.`
            : ''
        }
        confirmLabel={isVi ? 'Xóa vĩnh viễn bản ghi mẫu' : 'Purge Sample Data'}
        loadingLabel={isVi ? 'Đang xóa dữ liệu mẫu...' : 'Purging sample data...'}
      />

      {/* Wipe ALL Business Data Modal (Root-only, typed confirmation + optional re-seed) */}
      <ResponsiveModal
        open={wipeModalOpen}
        onClose={closeWipeModal}
        size="lg"
        title={
          isVi
            ? 'Dọn sạch toàn bộ dữ liệu nghiệp vụ?'
            : 'Wipe All Non-Core Business Data?'
        }
        description={
          isVi
            ? 'Xóa cả dữ liệu mẫu lẫn dữ liệu cũ chưa gắn nhãn trong các bảng nghiệp vụ. Tài khoản đăng nhập, phân quyền, cài đặt và nhật ký luôn được giữ nguyên.'
            : 'Removes both tagged sample records and untagged legacy/manual records across business collections. Accounts, roles, settings, and audit logs remain intact.'
        }
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={running === 'wipe' || running === 'wipe_seed'}
              onClick={closeWipeModal}
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="md"
              disabled={
                running === 'wipe_preview' ||
                running === 'wipe' ||
                running === 'wipe_seed' ||
                !wipePreview ||
                wipePreview.totalDeleted === 0 ||
                !isWipeConfirmed
              }
              onClick={() => void executeWipeAll()}
            >
              {running === 'wipe' || running === 'wipe_seed' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {running === 'wipe_seed'
                      ? isVi
                        ? 'Đang nạp lại seed mới...'
                        : 'Seeding fresh data...'
                      : isVi
                        ? 'Đang dọn sạch dữ liệu...'
                        : 'Wiping data...'}
                  </span>
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {wipeThenSeed
                      ? isVi
                        ? 'Dọn sạch & Nạp mới'
                        : 'Wipe & Re-Seed'
                      : isVi
                        ? 'Xóa sạch dữ liệu'
                        : 'Wipe All Data'}
                  </span>
                </>
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {isVi ? 'Phạm vi dọn sạch' : 'Wipe scope'}
              </label>
              <AppSelect
                value={wipeScope}
                disabled={running === 'wipe' || running === 'wipe_seed'}
                onValueChange={(value) => {
                  const next = value === 'selected' ? 'selected' : 'all';
                  void loadWipePreview(next);
                }}
              >
                <option value="all">
                  {isVi ? 'Tất cả phân hệ nghiệp vụ' : 'All business modules'}
                </option>
                <option value="selected">
                  {isVi
                    ? `Chỉ phân hệ đang chọn (${(wipeTargetModules ?? selectedModules).length})`
                    : `Selected modules only (${(wipeTargetModules ?? selectedModules).length})`}
                </option>
              </AppSelect>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {isVi ? 'Nạp lại seed mới ngay sau khi dọn' : 'Re-seed right after wiping'}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {industryDef ? (isVi ? industryDef.labelVi : industryDef.labelEn) : industry} ·{' '}
                  {scaleDef ? (isVi ? scaleDef.labelVi : scaleDef.labelEn) : scale}
                </p>
              </div>
              <Switch
                checked={wipeThenSeed}
                disabled={running === 'wipe' || running === 'wipe_seed'}
                onCheckedChange={setWipeThenSeed}
              />
            </div>
          </div>

          {(running === 'wipe' || running === 'wipe_seed') && (
            <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/[0.08] px-3.5 py-3 text-xs text-rose-800 dark:border-rose-400/30 dark:bg-rose-500/[0.12] dark:text-rose-200">
              <div className="flex items-center gap-2 font-medium">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>
                  {running === 'wipe_seed'
                    ? isVi
                      ? 'Bước 2/3 — Đang nạp dữ liệu seed mới theo lô...'
                      : 'Step 2/3 — Seeding fresh sample data in batches...'
                    : isVi
                      ? 'Bước 1/3 — Đang xóa sạch dữ liệu cũ trên MongoDB...'
                      : 'Step 1/3 — Wiping old records from MongoDB...'}
                </span>
              </div>
              <p className="text-[11px] opacity-85">
                {wipeThenSeed
                  ? isVi
                    ? '1. Xóa sạch dữ liệu cũ → 2. Nạp seed mới → 3. Xóa cache & cập nhật thống kê'
                    : '1. Wipe old data → 2. Seed fresh data → 3. Clear caches & refresh counts'
                  : isVi
                    ? '1. Xóa sạch dữ liệu cũ → 2. Xóa cache client/server → 3. Cập nhật thống kê'
                    : '1. Wipe old data → 2. Clear client/server caches → 3. Refresh counts'}
              </p>
            </div>
          )}

          {wipePreviewError && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{wipePreviewError}</span>
            </div>
          )}

          {running === 'wipe_preview' && (
            <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] p-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                <span>
                  {isVi
                    ? 'Đang quét số lượng bản ghi trên các bảng nghiệp vụ...'
                    : 'Scanning record counts across business collections...'}
                </span>
              </div>
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-7 animate-pulse rounded-md bg-slate-200/70 dark:bg-white/[0.06]"
                />
              ))}
            </div>
          )}

          {wipePreview && running !== 'wipe_preview' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    {isVi ? 'Tổng sẽ xóa' : 'Total to wipe'}
                  </p>
                  <p className="mt-0.5 font-mono text-base font-medium tabular-nums text-rose-700 dark:text-rose-300">
                    -{wipePreview.totalDeleted}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isVi ? 'Có thẻ mẫu' : 'Tagged sample'}
                  </p>
                  <p className="mt-0.5 font-mono text-base font-medium tabular-nums text-slate-800 dark:text-slate-100">
                    {wipePreview.totalTaggedDeleted ?? 0}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    {isVi ? 'Chưa gắn nhãn' : 'Untagged / Manual'}
                  </p>
                  <p className="mt-0.5 font-mono text-base font-medium tabular-nums text-amber-700 dark:text-amber-300">
                    {wipePreview.totalUntaggedDeleted ?? 0}
                  </p>
                </div>
              </div>

              {wipePreview.totalDeleted === 0 ? (
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-4 text-center text-xs text-slate-600 dark:text-slate-300">
                  {isVi
                    ? 'Không có bản ghi nào trong phạm vi đang chọn.'
                    : 'No records found in the selected scope.'}
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--tm-hairline)]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[var(--tm-surface-subtle)] text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">Collection</th>
                        <th className="px-3 py-2 text-right font-medium">
                          {isVi ? 'Mẫu' : 'Tagged'}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {isVi ? 'Chưa gắn nhãn' : 'Untagged'}
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          {isVi ? 'Sẽ xóa' : 'Delete'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tm-hairline)]">
                      {wipePreview.deletedByCollection.map((entry) => (
                        <tr key={entry.collection}>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                            {entry.collection}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {entry.taggedCount ?? 0}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            {entry.untaggedCount ?? 0}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                            -{entry.deleted}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isVi ? (
                    <>
                      Nhập chính xác <span className="font-mono text-rose-600 dark:text-rose-400">XOA TAT CA</span> (hoặc <span className="font-mono text-rose-600 dark:text-rose-400">DELETE ALL</span>) để xác nhận:
                    </>
                  ) : (
                    <>
                      Type <span className="font-mono text-rose-600 dark:text-rose-400">DELETE ALL</span> (or <span className="font-mono text-rose-600 dark:text-rose-400">XOA TAT CA</span>) to confirm:
                    </>
                  )}
                </label>
                <AppInput
                  value={wipeConfirmText}
                  disabled={running === 'wipe' || running === 'wipe_seed' || wipePreview.totalDeleted === 0}
                  onChange={(e) => setWipeConfirmText(e.target.value)}
                  placeholder={isVi ? 'XOA TAT CA' : 'DELETE ALL'}
                  maxLength={40}
                  className="font-mono text-xs uppercase"
                />
              </div>
            </>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2.5 text-[11px] text-sky-900 dark:text-sky-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
            <span>
              {isVi
                ? `Các bảng lõi luôn được bảo vệ và không bao giờ bị xóa: ${PROTECTED_CORE_COLLECTIONS.join(', ')}.`
                : `Protected core collections are never deleted: ${PROTECTED_CORE_COLLECTIONS.join(', ')}.`}
            </span>
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );

  if (standalone) {
    return (
      <Page
        title={t('navSeedStudio')}
        subtitle={t('navSubSeedStudio')}
        actions={pageActions}
      >
        {content}
      </Page>
    );
  }

  return content;
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  DatabaseZap,
  Eye,
  FileJson,
  Flame,
  Layers,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import {
  ALL_SEED_MODULE_IDS,
  CORE_SEED_MODULE_IDS,
  DEFAULT_SEED_OPTIONS,
  SEED_INDUSTRIES,
  SEED_MODULES,
  SEED_SCALES,
  getSeedIndustryDefinition,
  getSeedScaleDefinition,
  resolveSeedModuleOrder,
  type SeedExecutionMode,
  type SeedIndustryId,
  type SeedInventoryItem,
  type SeedModuleCategory,
  type SeedModuleId,
  type SeedPurgeReport,
  type SeedRunOptions,
  type SeedRunReport,
  type SeedScaleId,
} from '@/lib/seedCatalog';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface SeedStudioPanelProps {
  showToast: (msg: string) => void;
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

export function SeedStudioPanel({ showToast }: SeedStudioPanelProps) {
  const { locale } = useI18n();
  const isVi = locale === 'vi';
  const { isRoot, getAuthHeader } = useAuth();

  const [inventory, setInventory] = useState<SeedInventoryItem[]>([]);
  const [totalSeededDocs, setTotalSeededDocs] = useState<number>(0);
  const [totalTrackedDocs, setTotalTrackedDocs] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [running, setRunning] = useState<'dry_run' | 'run' | 'purge_preview' | 'purge' | null>(null);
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

  // Reports & Confirmation modals
  const [lastRunReport, setLastRunReport] = useState<SeedRunReport | null>(null);
  const [lastPurgeReport, setLastPurgeReport] = useState<SeedPurgeReport | null>(null);
  const [confirmRunOpen, setConfirmRunOpen] = useState<boolean>(false);
  const [purgePreview, setPurgePreview] = useState<SeedPurgeReport | null>(null);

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
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const applyModulePreset = (preset: 'all' | 'core' | 'commerce' | 'operations' | 'none') => {
    if (preset === 'all') setSelectedModules([...ALL_SEED_MODULE_IDS]);
    else if (preset === 'core') setSelectedModules([...CORE_SEED_MODULE_IDS]);
    else if (preset === 'commerce') {
      setSelectedModules(['catalog', 'customers_crm', 'sales_orders', 'shipping']);
    } else if (preset === 'operations') {
      setSelectedModules(['warehouses_suppliers', 'catalog', 'inventory_purchasing', 'finance', 'hr_payroll']);
    } else {
      setSelectedModules([]);
    }
  };

  const buildCurrentOptions = (overrideMode?: SeedExecutionMode): SeedRunOptions => ({
    modules: selectedModules.length > 0 ? selectedModules : [...ALL_SEED_MODULE_IDS],
    industry,
    scale,
    mode: overrideMode ?? mode,
    brandName: brandName.trim(),
    dateRangeDays,
    seedNumber: Math.min(999_999, Math.max(1, Number(seedNumber) || 2026)),
    autoResolveDependencies,
  });

  const executeSeed = async (overrideMode?: SeedExecutionMode) => {
    if (!isRoot || running) return;
    if (selectedModules.length === 0) {
      showToast(isVi ? 'Vui lòng chọn ít nhất 1 phân hệ để seed.' : 'Select at least 1 module.');
      return;
    }
    const opts = buildCurrentOptions(overrideMode);
    const kind = opts.mode === 'dry_run' ? 'dry_run' : 'run';
    setRunning(kind);
    setError('');
    setLastPurgeReport(null);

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
      showToast(
        report.dryRun
          ? isVi
            ? `Mô phỏng xong: dự kiến +${report.totals.inserted} bản ghi mới.`
            : `Dry-run complete: +${report.totals.inserted} records would be inserted.`
          : isVi
            ? `Hoàn tất seed: +${report.totals.inserted} mới, ~${report.totals.updated} cập nhật.`
            : `Seed complete: +${report.totals.inserted} inserted, ~${report.totals.updated} updated.`
      );
      if (!report.dryRun) {
        await fetchInventory();
      }
    } catch {
      setError(isVi ? 'Lỗi kết nối máy chủ khi chạy seed.' : 'Network error during seed run.');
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
      await fetchInventory();
    } catch {
      setError(isVi ? 'Lỗi kết nối khi dọn dữ liệu mẫu.' : 'Network error purging sample data.');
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
    if (opts.modules.length < ALL_SEED_MODULE_IDS.length) {
      parts.push(`--modules=${opts.modules.join(',')}`);
    }
    if (opts.brandName) {
      parts.push(`--brand="${opts.brandName.replace(/"/g, '\\"')}"`);
    }
    if (!opts.autoResolveDependencies) {
      parts.push('--no-deps');
    }
    return parts.join(' ');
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

  return (
    <div className="space-y-4">
      {/* Top KPI Strip */}
      <BentoGrid>
        <BentoCard span={3} spanSm={6} solid>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Phân hệ thực thi' : 'Active Modules'}
            </span>
            <Layers className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
            {resolvedModules.length}
            <span className="ml-1 text-xs font-normal text-slate-400">
              / {SEED_MODULES.length}
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {autoAddedDeps.size > 0
              ? isVi
                ? `Gồm +${autoAddedDeps.size} phụ thuộc tự động`
                : `Includes +${autoAddedDeps.size} auto dependencies`
              : isVi
                ? 'Đã giải quyết thứ tự phụ thuộc'
                : 'Topological dependency order'}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={6} solid>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Bản ghi mẫu trong DB' : 'Tagged Sample Docs'}
            </span>
            <Database className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
            {loading ? '—' : totalSeededDocs.toLocaleString('vi-VN')}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {isVi
              ? `Tổng theo dõi: ${totalTrackedDocs.toLocaleString('vi-VN')} bản ghi`
              : `Tracked total: ${totalTrackedDocs.toLocaleString('en-US')} docs`}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={6} solid>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Bộ ngành hàng' : 'Industry Pack'}
            </span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 truncate text-sm font-medium text-slate-900 dark:text-white">
            {isVi ? industryDef.labelVi : industryDef.labelEn}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
            {brandName.trim() || industryDef.defaultBrandName}
          </p>
        </BentoCard>

        <BentoCard span={3} spanSm={6} solid>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isVi ? 'Quy mô dữ liệu' : 'Scale Profile'}
            </span>
            <ShieldCheck className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 truncate text-sm font-medium text-slate-900 dark:text-white">
            {isVi ? scaleDef.labelVi : scaleDef.labelEn}
          </p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {scaleDef.counts.products} SKU · {scaleDef.counts.customers} KH · {scaleDef.counts.orders} ĐH
          </p>
        </BentoCard>
      </BentoGrid>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 2-column Bento Studio */}
      <BentoGrid>
        {/* Left: Scenario Controls */}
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
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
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
                  placeholder={industryDef.defaultBrandName}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
                />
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

            {/* Action Buttons */}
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
                  <span>
                    {running === 'dry_run'
                      ? isVi
                        ? 'Đang mô phỏng...'
                        : 'Simulating...'
                      : isVi
                        ? 'Mô phỏng (Dry-Run)'
                        : 'Dry-Run Preview'}
                  </span>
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
                  <span>
                    {running === 'run'
                      ? isVi
                        ? 'Đang nạp dữ liệu...'
                        : 'Seeding...'
                      : isVi
                        ? 'Thực thi Seed'
                        : 'Run Custom Seed'}
                  </span>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportConfig}
                  className="w-full"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Xuất seed.config.json' : 'Export JSON'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyCli()}
                  className="w-full"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Chép lệnh CLI' : 'Copy CLI'}</span>
                </Button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={Boolean(running)}
                onClick={() => void requestPurgePreview()}
                className="w-full border-rose-500/30 text-rose-600 hover:bg-rose-500/10 hover:text-rose-700 dark:border-rose-400/30 dark:text-rose-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>
                  {running === 'purge_preview' || running === 'purge'
                    ? isVi
                      ? 'Đang kiểm tra dữ liệu mẫu...'
                      : 'Checking sample data...'
                    : isVi
                      ? 'Dọn sạch dữ liệu mẫu (Chỉ bản ghi gắn thẻ seed)'
                      : 'Purge Tagged Sample Data (Root Only)'}
                </span>
              </Button>
            </div>
          </div>
        </BentoCard>

        {/* Right: Composable 11-Module Picker */}
        <BentoCard
          span={7}
          solid
          title={isVi ? 'Chọn phân hệ dữ liệu (11 Modules)' : 'Composable Seed Modules (11)'}
          subtitle={
            isVi
              ? 'Bật/tắt từng phân hệ nghiệp vụ kèm thống kê trực tiếp từ MongoDB.'
              : 'Toggle individual domain modules with live MongoDB record counters.'
          }
          action={
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['all', isVi ? 'Tất cả' : 'All'],
                  ['core', isVi ? 'Chỉ lõi' : 'Core'],
                  ['commerce', isVi ? 'Thương mại' : 'Commerce'],
                  ['operations', isVi ? 'Vận hành' : 'Ops'],
                  ['none', isVi ? 'Bỏ chọn' : 'Clear'],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => applyModulePreset(key)}
                  className="h-7 px-2 text-[11px]"
                >
                  {label}
                </Button>
              ))}
            </div>
          }
        >
          <div className="space-y-4">
            {CATEGORY_ORDER.map((cat) => {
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
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => toggleModule(mod.id)}
                          className={cn(
                            'group flex flex-col justify-between rounded-lg border p-3 text-left transition-colors',
                            directlySelected
                              ? 'border-indigo-500/50 bg-indigo-500/[0.06] dark:border-indigo-400/40 dark:bg-indigo-500/[0.1]'
                              : includedAsDep
                                ? 'border-amber-500/40 bg-amber-500/[0.05] dark:border-amber-400/35 dark:bg-amber-500/[0.08]'
                                : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] hover:border-[var(--tm-hairline-strong)] hover:bg-[var(--tm-surface-subtle)]'
                          )}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                                {isVi ? mod.labelVi : mod.labelEn}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]',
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
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              {isVi ? mod.descriptionVi : mod.descriptionEn}
                            </p>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--tm-hairline)] pt-2">
                            <div className="flex flex-wrap items-center gap-1">
                              {mod.protectedFromPurge && (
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
                                <span className="font-mono text-[10px] text-slate-400">
                                  {mod.collections.join(', ')}
                                </span>
                              )}
                            </div>

                            <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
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
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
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
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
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

      {/* Purge Report Output */}
      {lastPurgeReport && (
        <BentoCard
          solid
          title={isVi ? 'Kết quả dọn dữ liệu mẫu' : 'Sample Data Purge Report'}
          subtitle={
            isVi
              ? 'Chỉ xóa các bản ghi mang thẻ seed, toàn bộ dữ liệu thật và bảng lõi được bảo toàn.'
              : 'Only tagged sample documents were removed; real records and core tables remain intact.'
          }
          action={
            <StatusBadge
              label={`${lastPurgeReport.totalDeleted} ${isVi ? 'bản ghi đã xóa' : 'deleted'}`}
              tone="warning"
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

      {/* Confirm Execute Real Seed Modal */}
      <ConfirmModal
        open={confirmRunOpen}
        onClose={() => setConfirmRunOpen(false)}
        onConfirm={() => void executeSeed()}
        variant={mode === 'refresh_seeded' ? 'warning' : 'info'}
        icon={DatabaseZap}
        title={isVi ? 'Xác nhận nạp dữ liệu Seed?' : 'Confirm Custom Seed Execution?'}
        message={
          isVi
            ? `Hệ thống sẽ chạy ${resolvedModules.length} phân hệ theo ngành "${industryDef.labelVi}" (quy mô ${scaleDef.labelVi}, chế độ "${mode === 'refresh_seeded' ? 'Làm mới bản ghi mẫu' : 'Chỉ chèn bản ghi còn thiếu'}"). Dữ liệu thật của người dùng không bị ghi đè.`
            : `Execute ${resolvedModules.length} modules for "${industryDef.labelEn}" (${scaleDef.labelEn}, mode: ${mode}). Non-seeded user records will remain untouched.`
        }
        confirmLabel={isVi ? 'Bắt đầu Seed' : 'Run Seed'}
      />

      {/* Confirm Permanent Purge of Tagged Sample Data Modal (Root-only) */}
      <ConfirmModal
        open={Boolean(purgePreview)}
        onClose={() => setPurgePreview(null)}
        onConfirm={() => void executePurge()}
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
      />
    </div>
  );
}

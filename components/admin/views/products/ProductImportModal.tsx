'use client';

import React, { useMemo, useState } from 'react';
import { Download, FileJson, Upload } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { parseProductImportText, SAMPLE_PRODUCTS_JSON } from '@/lib/csvImport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import type { EditorEngine } from '@/components/tm-ui/types';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';
import { formatVnd, slugifyText, type CategoryItem, type ProductItem } from '../../types';

interface ProductImportModalProps {
  open: boolean;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  dbConnected: boolean;
  onClose: () => void;
  onImported: (created: ProductItem[]) => void;
  showToast: (msg: string) => void;
}

export function ProductImportModal({
  open,
  categories,
  defaultEditor,
  dbConnected,
  onClose,
  onImported,
  showToast,
}: ProductImportModalProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [csvRaw, setCsvRaw] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );

  const parsedImport = useMemo(() => parseProductImportText(csvRaw), [csvRaw]);
  const parsedCsvRows = parsedImport.rows;
  const detectedFormat = parsedImport.format;
  const validCsvRows = useMemo(
    () => parsedCsvRows.filter((r) => r.valid),
    [parsedCsvRows]
  );
  const errorCsvRows = useMemo(
    () => parsedCsvRows.filter((r) => !r.valid),
    [parsedCsvRows]
  );

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvRaw(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    downloadCsv(
      'tm-products-template.csv',
      ['SKU', 'Tên sản phẩm (VI)', 'Product Name (EN)', 'Giá bán', 'Tồn kho', 'Ngưỡng tồn thấp'],
      [
        ['ST-201', 'Máy in mã vạch nhiệt XPrinter XP-365B', 'XPrinter XP-365B Barcode Printer', 1450000, 18, 5],
        ['ST-202', 'Két đựng tiền thu ngân 5 ngăn thép', '5-Slot Steel Cash Drawer', 890000, 24, 6],
      ]
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleDownloadJsonTemplate = () => {
    downloadJson('tm-products-template.json', SAMPLE_PRODUCTS_JSON);
    showToast(t('toastJsonDownloaded'));
  };

  const handleConfirmCsvImport = async () => {
    if (validCsvRows.length === 0 || importingCsv) return;
    setImportingCsv(true);

    const defaultCat = productCategories[0];
    const defaultCatId = defaultCat?.id ?? '';
    const defaultCatName = defaultCat
      ? resolveLocalized(defaultCat.name, defaultContentLocale, defaultContentLocale)
      : '';

    const createdItems: ProductItem[] = [];
    const batchKey = new Date().getTime();

    for (const row of validCsvRows) {
      const payload = {
        sku: row.sku,
        name: { vi: row.nameVi, en: row.nameEn },
        slug: { vi: slugifyText(row.nameVi), en: slugifyText(row.nameEn) },
        description: { vi: '', en: '' },
        categoryId: defaultCatId,
        categoryName: defaultCatName,
        price: row.price,
        compareAtPrice: 0,
        stock: row.stock,
        lowStockThreshold: row.lowStockThreshold,
        status: (row.stock > 0 ? 'active' : 'out_of_stock') as ProductItem['status'],
        editorPreference: defaultEditor,
      };

      let savedFromApi: ProductItem | null = null;
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) savedFromApi = data.item;
          }
        } catch {
          // Fall back locally per row
        }
      }

      createdItems.push(
        savedFromApi ?? {
          id: `prod-csv-${batchKey}-${row.rowNumber}`,
          ...payload,
          updatedAt: '25/11/2026',
        }
      );
    }

    onImported(createdItems);
    setImportingCsv(false);
    setCsvRaw('');
    onClose();
    showToast(`${t('toastImportedProducts')} (${createdItems.length})`);
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={() => !importingCsv && onClose()}
      title={t('importCsvTitle')}
      description={t('importCsvDesc')}
      size="xl"
      footer={
        <>
          <button
            type="button"
            disabled={importingCsv}
            onClick={onClose}
            className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={validCsvRows.length === 0 || importingCsv}
            onClick={() => void handleConfirmCsvImport()}
            className="btn-glass-primary min-h-[40px] gap-1.5 px-4 disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>
              {t('importCsvConfirmBtn')} ({validCsvRows.length})
            </span>
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <label className="btn-glass-primary min-h-[38px] cursor-pointer gap-2 px-3.5">
            <Upload className="h-3.5 w-3.5" />
            <span>{t('importCsvChooseFile')}</span>
            <AppInput
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleCsvFileUpload}
              className="sr-only"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('importCsvDownloadTemplate')}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJsonTemplate}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>{t('importJsonDownloadTemplate')}</span>
            </button>
          </div>
        </div>

        <label className="block">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('importCsvPasteLabel')}
            </span>
            {csvRaw.trim().length > 0 && (
              <span className="font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                {t('importDetectedFormat')}: {detectedFormat.toUpperCase()}
              </span>
            )}
          </div>
          <AppTextarea
            rows={5}
            value={csvRaw}
            onChange={(e) => setCsvRaw(e.target.value)}
            placeholder={
              'ST-201,Máy in mã vạch XPrinter,XPrinter Barcode Printer,1450000,18,5\n— hoặc dán JSON: [{"sku":"ST-201","name":{"vi":"...","en":"..."},"price":1450000,"stock":18}]'
            }
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          />
        </label>

        {parsedCsvRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {t('importCsvPreviewTitle')}
              </span>
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span className="text-emerald-600 dark:text-emerald-400">
                  {validCsvRows.length} {t('importCsvValidCount')}
                </span>
                {errorCsvRows.length > 0 && (
                  <span className="text-red-600 dark:text-red-400">
                    {errorCsvRows.length} {t('importCsvErrorCount')}
                  </span>
                )}
              </div>
            </div>

            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200/80 dark:border-white/10">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-400">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">{t('colProduct')}</th>
                    <th className="px-3 py-2 text-right">{t('colPrice')}</th>
                    <th className="px-3 py-2 text-right">{t('colStock')}</th>
                    <th className="px-3 py-2">{t('colStatus')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                  {parsedCsvRows.slice(0, 50).map((row) => (
                    <tr key={row.rowNumber} className="h-9">
                      <td className="px-3 py-1.5 font-mono text-slate-400 tabular-nums">
                        {row.rowNumber}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100">
                        {row.sku || '—'}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-1.5 text-slate-700 dark:text-slate-200">
                        {row.nameVi || row.nameEn || '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(row.price, locale)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.stock}
                      </td>
                      <td className="px-3 py-1.5 font-medium">
                        {row.valid ? (
                          <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400">{row.error}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ResponsiveModal>
  );
}

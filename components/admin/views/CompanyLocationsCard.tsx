'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Map as MapIcon,
  MapPin,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  buildGoogleMapsOpenUrl,
  derivePrimaryAddressString,
  extractGoogleMapsEmbedUrl,
  joinLocalizedAddressValues,
  normalizeCompanyAddresses,
  parseGoogleMapsEmbedMeta,
  pickFirstLocalizedValue,
  type CompanyAddressItem,
} from '@/lib/mapsEmbed';
import { cn } from '@/lib/utils';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { CopyableText, CopyButton } from '@/components/tm-ui/CopyButton';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SortableHandle, SortableList } from '@/components/tm-ui/SortableList';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface CompanyLocationsCardProps {
  addresses: CompanyAddressItem[];
  companyLocale: string;
  onChange: (nextAddresses: CompanyAddressItem[], primaryAddressFallback: string) => void;
  showToast: (msg: string) => void;
}

export function CompanyLocationsCard({
  addresses,
  companyLocale,
  onChange,
  showToast,
}: CompanyLocationsCardProps) {
  const { t, enabledLanguages } = useI18n();

  const [slideoverOpen, setSlideoverOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLocale, setDraftLocale] = useState<string>(companyLocale);
  const [draftLabel, setDraftLabel] = useState<Record<string, string>>({});
  const [draftAddress, setDraftAddress] = useState<Record<string, string>>({});
  const [draftFullAddress, setDraftFullAddress] = useState<Record<string, string>>({});
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftMapInput, setDraftMapInput] = useState('');
  const [draftIsDefault, setDraftIsDefault] = useState(false);
  const [draftIsActive, setDraftIsActive] = useState(true);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [expandedMapIds, setExpandedMapIds] = useState<Record<string, boolean>>({});

  const mapValidation = useMemo(() => extractGoogleMapsEmbedUrl(draftMapInput), [draftMapInput]);
  const draftEmbedUrl = mapValidation.ok ? mapValidation.url : null;
  const draftEmbedMeta = useMemo(() => parseGoogleMapsEmbedMeta(draftEmbedUrl), [draftEmbedUrl]);

  const commitList = (nextRaw: CompanyAddressItem[]) => {
    const normalized = normalizeCompanyAddresses(nextRaw);
    onChange(normalized, derivePrimaryAddressString(normalized));
  };

  const openCreate = () => {
    setEditingId(null);
    setDraftLocale(companyLocale);
    setDraftLabel({ vi: '', en: '' });
    setDraftAddress({ vi: '', en: '' });
    setDraftFullAddress({ vi: '', en: '' });
    setDraftPhone('');
    setDraftEmail('');
    setDraftMapInput('');
    setDraftIsDefault(addresses.length === 0);
    setDraftIsActive(true);
    setSlideoverOpen(true);
  };

  const openEdit = (loc: CompanyAddressItem) => {
    setEditingId(loc.id);
    setDraftLocale(companyLocale);
    setDraftLabel({ ...loc.label });
    setDraftAddress({ ...loc.address });
    setDraftFullAddress({ ...loc.fullAddress });
    setDraftPhone(loc.phone || '');
    setDraftEmail(loc.email || '');
    setDraftMapInput(loc.mapEmbed || '');
    setDraftIsDefault(Boolean(loc.isDefault));
    setDraftIsActive(loc.isActive !== false);
    setSlideoverOpen(true);
  };

  const handleDuplicate = (loc: CompanyAddressItem) => {
    const copy: CompanyAddressItem = {
      ...loc,
      id: `loc-${Date.now().toString(36)}`,
      label: {
        ...loc.label,
        vi: loc.label.vi ? `${loc.label.vi} (Bản sao)` : 'Chi nhánh mới',
        en: loc.label.en ? `${loc.label.en} (Copy)` : 'New Branch',
      },
      isDefault: false,
      sortOrder: addresses.length,
    };
    commitList([...addresses, copy]);
    showToast(t('companyLocDuplicated'));
  };

  const handleSetDefault = (id: string) => {
    const next = addresses.map((item) => ({
      ...item,
      isDefault: item.id === id,
      isActive: item.id === id ? true : item.isActive,
    }));
    commitList(next);
  };

  const handleToggleActive = (id: string) => {
    const next = addresses.map((item) =>
      item.id === id
        ? {
            ...item,
            isActive: !item.isActive,
            isDefault: !item.isActive ? item.isDefault : false,
          }
        : item
    );
    commitList(next);
  };

  const handleSaveLocation = () => {
    if (!mapValidation.ok) {
      showToast(mapValidation.reason || t('companyLocMapInvalid'));
      return;
    }

    const hasAddress =
      Object.values(draftAddress).some((v) => v.trim()) ||
      Object.values(draftFullAddress).some((v) => v.trim());
    if (!hasAddress) {
      showToast(t('companyLocAddressRequired'));
      return;
    }

    const cleanMapUrl = mapValidation.url;
    const nextEntry: CompanyAddressItem = {
      id: editingId || `loc-${Date.now().toString(36)}`,
      label: draftLabel,
      address: draftAddress,
      fullAddress:
        Object.values(draftFullAddress).some((v) => v.trim()) ? draftFullAddress : draftAddress,
      phone: draftPhone.trim(),
      email: draftEmail.trim(),
      mapEmbed: cleanMapUrl,
      isDefault: draftIsDefault && draftIsActive,
      isActive: draftIsActive,
      sortOrder: editingId
        ? addresses.find((a) => a.id === editingId)?.sortOrder ?? addresses.length
        : addresses.length,
    };

    const nextList = editingId
      ? addresses.map((item) => {
          if (item.id === editingId) return nextEntry;
          return nextEntry.isDefault ? { ...item, isDefault: false } : item;
        })
      : [
          ...addresses.map((item) => (nextEntry.isDefault ? { ...item, isDefault: false } : item)),
          nextEntry,
        ];

    commitList(nextList);
    setSlideoverOpen(false);
    showToast(t('companyLocSavedLocal'));
  };

  const confirmDelete = () => {
    if (!deleteTargetId) return;
    commitList(addresses.filter((a) => a.id !== deleteTargetId));
    setDeleteTargetId(null);
    showToast(t('companyLocDeleted'));
  };

  const inputClass =
    'mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100';

  const previewAddressText =
    joinLocalizedAddressValues(draftFullAddress, draftLocale) ||
    joinLocalizedAddressValues(draftAddress, draftLocale) ||
    pickFirstLocalizedValue(draftLabel, draftLocale);

  const draftMapsOpenHref = useMemo(
    () => buildGoogleMapsOpenUrl(draftEmbedUrl, previewAddressText),
    [draftEmbedUrl, previewAddressText]
  );

  const isCardMapExpanded = (loc: CompanyAddressItem, idx: number) => {
    if (!loc.mapEmbed) return false;
    if (loc.id in expandedMapIds) return Boolean(expandedMapIds[loc.id]);
    return addresses.length <= 2 && (loc.isDefault || idx === 0);
  };

  const toggleCardMap = (loc: CompanyAddressItem, idx: number) => {
    const current = isCardMapExpanded(loc, idx);
    setExpandedMapIds((prev) => ({ ...prev, [loc.id]: !current }));
  };

  return (
    <>
      <BentoCard
        span={12}
        spanSm={6}
        solid
        title={t('companyLocCardTitle')}
        subtitle={t('companyLocCardSubtitle')}
        action={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={openCreate}
            className="h-8 rounded-md font-normal"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('companyLocAddBtn')}</span>
          </Button>
        }
      >
        {addresses.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--tm-hairline-strong)] py-8 text-center">
            <MapPin className="h-6 w-6 text-slate-400" />
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('companyLocEmpty')}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreate}
              className="h-8 rounded-md font-normal"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('companyLocAddBtn')}</span>
            </Button>
          </div>
        ) : (
          <SortableList
            className="space-y-2.5"
            items={addresses}
            onReorder={(next) =>
              commitList(next.map((item, idx) => ({ ...item, sortOrder: idx })))
            }
            renderItem={(loc, handle, idx) => {
              const titleText =
                pickFirstLocalizedValue(loc.label, companyLocale) ||
                `${t('companyLocBranchFallback')} #${idx + 1}`;
              const addrText =
                joinLocalizedAddressValues(loc.fullAddress, companyLocale) ||
                joinLocalizedAddressValues(loc.address, companyLocale);
              const mapsOpenHref = buildGoogleMapsOpenUrl(loc.mapEmbed, addrText || titleText);
              const embedMeta = parseGoogleMapsEmbedMeta(loc.mapEmbed);
              const coordStr =
                embedMeta.lat !== null && embedMeta.lng !== null
                  ? `${embedMeta.lat.toFixed(6)}, ${embedMeta.lng.toFixed(6)}`
                  : null;
              const mapExpanded = isCardMapExpanded(loc, idx);

              return (
                <div
                  className={cn(
                    'space-y-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface)] p-3.5',
                    !loc.isActive && 'opacity-65'
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SortableHandle handle={handle} label={t('dragToReorder')} className="-ml-1.5" />
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {titleText}
                        </span>
                        {loc.isDefault && (
                          <StatusBadge label={t('companyLocDefaultBadge')} tone="accent" />
                        )}
                        {!loc.isActive && (
                          <StatusBadge label={t('companyLocInactiveBadge')} tone="neutral" />
                        )}
                        {loc.mapEmbed ? (
                          <StatusBadge label={t('companyLocMapPinned')} tone="success" />
                        ) : (
                          <StatusBadge label={t('companyLocMapNone')} tone="warning" />
                        )}
                      </div>

                      {addrText && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{addrText}</p>
                      )}

                      {embedMeta.placeName && (
                        <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-400">
                          {embedMeta.placeName}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {loc.phone && <CopyableText value={loc.phone} label={t('fieldPhone')} />}
                        {loc.email && (
                          <CopyableText value={loc.email} label={t('fieldEmail')} mono={false} />
                        )}
                        {coordStr && (
                          <CopyableText
                            value={coordStr}
                            label={t('companyLocCoordinatesLabel')}
                            textClassName="text-[11px]"
                          />
                        )}
                        <span className="inline-flex items-center gap-1">
                          <a
                            href={mapsOpenHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{t('companyLocOpenMaps')}</span>
                          </a>
                          <CopyButton value={mapsOpenHref} label={t('companyLocOpenMaps')} />
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                      {loc.mapEmbed && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleCardMap(loc, idx)}
                          className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
                        >
                          <MapIcon className="h-3 w-3" />
                          <span>
                            {mapExpanded ? t('companyLocHideMapBtn') : t('companyLocPreviewMapBtn')}
                          </span>
                        </Button>
                      )}
                      {!loc.isDefault && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleSetDefault(loc.id)}
                          title={t('companyLocSetDefault')}
                          className="h-7 rounded-md px-2 text-xs font-normal"
                        >
                          <Star className="h-3 w-3" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(loc.id)}
                        className="h-7 rounded-md px-2 text-xs font-normal"
                      >
                        {loc.isActive ? t('companyLocHideBtn') : t('companyLocShowBtn')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleDuplicate(loc)}
                        title={t('companyLocDuplicate')}
                        className="h-7 w-7 rounded-md p-0 font-normal"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEdit(loc)}
                        title={t('actionEdit')}
                        className="h-7 w-7 rounded-md p-0 font-normal"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteTargetId(loc.id)}
                        title={t('companyLocDeleteTitle')}
                        className="h-7 w-7 rounded-md p-0 font-normal text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {loc.mapEmbed && mapExpanded && (
                    <div className="overflow-hidden rounded-md border border-[var(--tm-hairline)]">
                      <iframe
                        key={loc.mapEmbed}
                        title={`${t('companyLocMapPreviewTitle')} — ${titleText}`}
                        src={loc.mapEmbed}
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                        className="h-64 w-full border-0"
                      />
                    </div>
                  )}
                </div>
              );
            }}
          />
        )}
      </BentoCard>

      <ResponsiveSlideover
        open={slideoverOpen}
        onClose={() => setSlideoverOpen(false)}
        title={editingId ? t('companyLocEditTitle') : t('companyLocAddTitle')}
        description={t('companyLocSlideoverDesc')}
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setSlideoverOpen(false)}
              className="rounded-md font-normal"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="md"
              disabled={!mapValidation.ok}
              onClick={handleSaveLocation}
              className="rounded-md font-normal"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t('save')}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] pb-2.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('companyLocLocaleLabel')}
            </span>
            <div className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] p-0.5">
              {enabledLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setDraftLocale(lang.code)}
                  className={cn(
                    'h-6 rounded px-2 font-mono text-[11px] uppercase transition-colors',
                    draftLocale === lang.code
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  )}
                >
                  {lang.code}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('companyLocFieldLabel')} ({draftLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              maxLength={120}
              value={draftLabel[draftLocale] ?? ''}
              onChange={(e) => setDraftLabel((prev) => ({ ...prev, [draftLocale]: e.target.value }))}
              placeholder={t('companyLocLabelPlaceholder')}
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('companyLocFieldShortAddr')} ({draftLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              maxLength={300}
              value={draftAddress[draftLocale] ?? ''}
              onChange={(e) =>
                setDraftAddress((prev) => ({ ...prev, [draftLocale]: e.target.value }))
              }
              placeholder={t('companyLocShortAddrPlaceholder')}
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('companyLocFieldFullAddr')} ({draftLocale.toUpperCase()})
            </span>
            <AppTextarea
              rows={2}
              maxLength={500}
              value={draftFullAddress[draftLocale] ?? ''}
              onChange={(e) =>
                setDraftFullAddress((prev) => ({ ...prev, [draftLocale]: e.target.value }))
              }
              placeholder={t('companyLocFullAddrPlaceholder')}
              className="mt-1.5 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPhone')}
              </span>
              <AppInput
                type="text"
                maxLength={40}
                value={draftPhone}
                onChange={(e) => setDraftPhone(e.target.value)}
                placeholder="028 7300 8899"
                className={cn(inputClass, 'font-mono')}
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldEmail')}
              </span>
              <AppInput
                type="email"
                maxLength={160}
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="branch@company.vn"
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[var(--tm-hairline)] p-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={draftIsDefault}
                onChange={(e) => {
                  setDraftIsDefault(e.target.checked);
                  if (e.target.checked) setDraftIsActive(true);
                }}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>{t('companyLocDefaultToggle')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={draftIsActive}
                onChange={(e) => {
                  setDraftIsActive(e.target.checked);
                  if (!e.target.checked) setDraftIsDefault(false);
                }}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>{t('companyLocActiveToggle')}</span>
            </label>
          </div>

          <div className="space-y-2.5 rounded-lg border border-[var(--tm-hairline)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {t('companyLocMapEmbedLabel')}
              </span>
              {(draftEmbedUrl || previewAddressText) && (
                <span className="inline-flex items-center gap-1">
                  <a
                    href={draftMapsOpenHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{t('companyLocOpenMaps')}</span>
                  </a>
                  <CopyButton value={draftMapsOpenHref} label={t('companyLocOpenMaps')} />
                </span>
              )}
            </div>
            <AppTextarea
              rows={3}
              maxLength={4000}
              value={draftMapInput}
              onChange={(e) => setDraftMapInput(e.target.value)}
              placeholder={t('companyLocMapEmbedPlaceholder')}
              className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white p-2.5 font-mono text-[11px] text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('companyLocMapEmbedHint')}
            </p>

            {draftMapInput.trim() && !mapValidation.ok && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {mapValidation.reason || t('companyLocMapInvalid')}
              </p>
            )}

            {mapValidation.ok && mapValidation.extractedFromIframe && draftEmbedUrl && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {t('companyLocIframeExtracted')}
              </p>
            )}

            {draftEmbedUrl && (
              <div className="space-y-2">
                <div className="overflow-hidden rounded-md border border-[var(--tm-hairline)]">
                  <iframe
                    key={draftEmbedUrl}
                    title={t('companyLocMapPreviewTitle')}
                    src={draftEmbedUrl}
                    loading="lazy"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    className="h-72 w-full border-0"
                  />
                </div>
                {(draftEmbedMeta.placeName ||
                  (draftEmbedMeta.lat !== null && draftEmbedMeta.lng !== null)) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-2.5 py-1.5 text-[11px]">
                    {draftEmbedMeta.placeName && (
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-700 dark:text-slate-200">
                        {draftEmbedMeta.placeName}
                      </span>
                    )}
                    {draftEmbedMeta.lat !== null && draftEmbedMeta.lng !== null && (
                      <CopyableText
                        value={`${draftEmbedMeta.lat.toFixed(6)}, ${draftEmbedMeta.lng.toFixed(6)}`}
                        label={t('companyLocCoordinatesLabel')}
                        textClassName="text-[11px] text-slate-500 dark:text-slate-400"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
        title={t('companyLocDeleteTitle')}
        message={t('companyLocDeleteDesc')}
        confirmLabel={t('deleteConfirmBtn')}
        cancelLabel={t('cancel')}
        danger
      />
    </>
  );
}

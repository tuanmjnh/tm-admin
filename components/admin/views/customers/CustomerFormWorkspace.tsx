'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CreditCard,
  Globe,
  MapPin,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { MediaGalleryField } from '@/components/tm-ui/MediaGalleryField';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  type CustomerAddressItem,
  type CustomerBankAccountItem,
  type CustomerGender,
  type CustomerItem,
  type CustomerSegmentItem,
  type CustomerSocialLinks,
  type OrderItem,
} from '../../types';

interface CustomerFormWorkspaceProps {
  editing: CustomerItem | null;
  customerSegments: CustomerSegmentItem[];
  orders: OrderItem[];
  dbConnected: boolean;
  onBack: () => void;
  onSaved: (saved: CustomerItem, isEdit: boolean) => void;
  showToast: (msg: string) => void;
}

function buildInitialAddresses(editing: CustomerItem | null): CustomerAddressItem[] {
  if (!editing) return [];
  if (Array.isArray(editing.addresses) && editing.addresses.length > 0) {
    return editing.addresses.map((a, idx) => ({
      id: a.id || `addr-${idx + 1}`,
      label: a.label || '',
      recipientName: a.recipientName || editing.name || '',
      phone: a.phone || editing.phone || '',
      street: a.street || '',
      ward: a.ward || '',
      district: a.district || '',
      city: a.city || '',
      country: a.country || 'Vietnam',
      isDefault: Boolean(a.isDefault),
    }));
  }
  if (editing.address?.trim()) {
    return [
      {
        id: 'addr-legacy-1',
        label: '',
        recipientName: editing.name || '',
        phone: editing.phone || '',
        street: editing.address.trim(),
        ward: '',
        district: '',
        city: '',
        country: 'Vietnam',
        isDefault: true,
      },
    ];
  }
  return [];
}

function buildInitialBanks(editing: CustomerItem | null): CustomerBankAccountItem[] {
  if (!editing || !Array.isArray(editing.bankAccounts)) return [];
  return editing.bankAccounts.map((b) => ({
    bankName: b.bankName || '',
    accountNumber: b.accountNumber || '',
    accountHolder: b.accountHolder || '',
    branch: b.branch || '',
    isDefault: Boolean(b.isDefault),
  }));
}

function buildInitialSocial(editing: CustomerItem | null): Required<CustomerSocialLinks> {
  return {
    facebook: editing?.socialLinks?.facebook || '',
    zalo: editing?.socialLinks?.zalo || '',
    instagram: editing?.socialLinks?.instagram || '',
    linkedin: editing?.socialLinks?.linkedin || '',
    website: editing?.socialLinks?.website || '',
  };
}

export function CustomerFormWorkspace({
  editing,
  customerSegments,
  orders,
  dbConnected,
  onBack,
  onSaved,
  showToast,
}: CustomerFormWorkspaceProps) {
  const { locale, t } = useI18n();

  const [name, setName] = useState(editing?.name ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [email, setEmail] = useState(editing?.email ?? '');
  const [avatar, setAvatar] = useState(editing?.avatar ?? '');
  const [gender, setGender] = useState<CustomerGender>(editing?.gender ?? '');
  const [birthday, setBirthday] = useState(editing?.birthday ?? '');
  const [segment, setSegment] = useState<CustomerItem['segment']>(editing?.segment ?? 'retail');
  const [segmentCode, setSegmentCode] = useState(editing?.segmentCode ?? '');
  const [hubUserId, setHubUserId] = useState(editing?.hubUserId ?? '');
  const [loyaltyPoints, setLoyaltyPoints] = useState<number>(editing?.loyaltyPoints ?? 0);
  const [active, setActive] = useState<boolean>(editing?.active ?? true);
  const [note, setNote] = useState(editing?.note ?? '');

  const [addresses, setAddresses] = useState<CustomerAddressItem[]>(() =>
    buildInitialAddresses(editing)
  );
  const [bankAccounts, setBankAccounts] = useState<CustomerBankAccountItem[]>(() =>
    buildInitialBanks(editing)
  );
  const [socialLinks, setSocialLinks] = useState<Required<CustomerSocialLinks>>(() =>
    buildInitialSocial(editing)
  );

  const [recentOrders, setRecentOrders] = useState<OrderItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Hydrate full detail & recent orders when editing in DB mode
  useEffect(() => {
    if (!editing?.id || !dbConnected) return;
    let cancelled = false;
    void apiFetch(`/api/customers/${encodeURIComponent(editing.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const fresh = data.item as CustomerItem | undefined;
        if (fresh) {
          setName(fresh.name || '');
          setPhone(fresh.phone || '');
          setEmail(fresh.email || '');
          setAvatar(fresh.avatar || '');
          setGender(fresh.gender || '');
          setBirthday(fresh.birthday || '');
          setSegment(fresh.segment || 'retail');
          setSegmentCode(fresh.segmentCode || '');
          setHubUserId(fresh.hubUserId || '');
          setLoyaltyPoints(fresh.loyaltyPoints ?? 0);
          setActive(fresh.active ?? true);
          setNote(fresh.note || '');
          setAddresses(buildInitialAddresses(fresh));
          setBankAccounts(buildInitialBanks(fresh));
          setSocialLinks(buildInitialSocial(fresh));
        }
        if (Array.isArray(data.recentOrders)) {
          setRecentOrders(data.recentOrders as OrderItem[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [editing?.id, dbConnected]);

  const displayedOrders = useMemo(() => {
    if (recentOrders.length > 0) return recentOrders;
    if (!editing) return [];
    const nameKey = editing.name.trim().toLowerCase();
    const phoneKey = editing.phone.replace(/\s+/g, '');
    return orders
      .filter((o) => {
        const samePhone = phoneKey && o.customerPhone.replace(/\s+/g, '') === phoneKey;
        const sameName = o.customerName.trim().toLowerCase() === nameKey;
        return Boolean(samePhone || sameName);
      })
      .slice(0, 10);
  }, [recentOrders, editing, orders]);

  const addAddress = () => {
    setAddresses((prev) => [
      ...prev,
      {
        id: `addr-${Date.now()}-${prev.length + 1}`,
        label: '',
        recipientName: name.trim(),
        phone: phone.trim(),
        street: '',
        ward: '',
        district: '',
        city: '',
        country: 'Vietnam',
        isDefault: prev.length === 0,
      },
    ]);
  };

  const updateAddress = (index: number, patch: Partial<CustomerAddressItem>) => {
    setAddresses((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const setDefaultAddress = (index: number) => {
    setAddresses((prev) => prev.map((item, idx) => ({ ...item, isDefault: idx === index })));
  };

  const removeAddress = (index: number) => {
    setAddresses((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (next.length > 0 && !next.some((a) => a.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  };

  const addBankAccount = () => {
    setBankAccounts((prev) => [
      ...prev,
      {
        bankName: '',
        accountNumber: '',
        accountHolder: name.trim().toUpperCase(),
        branch: '',
        isDefault: prev.length === 0,
      },
    ]);
  };

  const updateBankAccount = (index: number, patch: Partial<CustomerBankAccountItem>) => {
    setBankAccounts((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const setDefaultBank = (index: number) => {
    setBankAccounts((prev) => prev.map((item, idx) => ({ ...item, isDefault: idx === index })));
  };

  const removeBankAccount = (index: number) => {
    setBankAccounts((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (next.length > 0 && !next.some((b) => b.isDefault)) {
        next[0] = { ...next[0], isDefault: true };
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);

    const cleanedAddresses = addresses
      .map((a, idx) => ({
        id: a.id || `addr-${idx + 1}`,
        label: a.label.trim(),
        recipientName: a.recipientName.trim(),
        phone: a.phone.trim(),
        street: a.street.trim(),
        ward: a.ward.trim(),
        district: a.district.trim(),
        city: a.city.trim(),
        country: a.country.trim() || 'Vietnam',
        isDefault: a.isDefault,
      }))
      .filter((a) => a.street || a.city || a.district || a.ward || a.recipientName || a.label);

    if (cleanedAddresses.length > 0 && !cleanedAddresses.some((a) => a.isDefault)) {
      cleanedAddresses[0].isDefault = true;
    }

    const primaryAddr = cleanedAddresses.find((a) => a.isDefault) ?? cleanedAddresses[0];
    const derivedFlatAddress = primaryAddr
      ? [primaryAddr.street, primaryAddr.ward, primaryAddr.district, primaryAddr.city]
          .filter(Boolean)
          .join(', ')
      : '';

    const cleanedBanks = bankAccounts
      .map((b) => ({
        bankName: b.bankName.trim(),
        accountNumber: b.accountNumber.trim(),
        accountHolder: b.accountHolder.trim(),
        branch: b.branch.trim(),
        isDefault: b.isDefault,
      }))
      .filter((b) => b.bankName || b.accountNumber);

    if (cleanedBanks.length > 0 && !cleanedBanks.some((b) => b.isDefault)) {
      cleanedBanks[0].isDefault = true;
    }

    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim(),
      avatar: avatar.trim(),
      gender,
      birthday: birthday.trim(),
      segment,
      segmentCode: segmentCode.trim().toUpperCase(),
      hubUserId: hubUserId.trim(),
      loyaltyPoints: Math.max(0, Math.round(Number(loyaltyPoints) || 0)),
      address: derivedFlatAddress,
      addresses: cleanedAddresses,
      bankAccounts: cleanedBanks,
      socialLinks: {
        facebook: socialLinks.facebook.trim(),
        zalo: socialLinks.zalo.trim(),
        instagram: socialLinks.instagram.trim(),
        linkedin: socialLinks.linkedin.trim(),
        website: socialLinks.website.trim(),
      },
      note: note.trim(),
      active,
    };

    try {
      if (dbConnected) {
        const endpoint = editing
          ? `/api/customers/${encodeURIComponent(editing.id)}`
          : '/api/customers';
        const res = await apiFetch(endpoint, {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.item) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSaving(false);
          return;
        }
        onSaved(data.item as CustomerItem, Boolean(editing));
        showToast(t('toastSavedCustomer'));
        onBack();
        return;
      }

      const fallbackItem: CustomerItem = editing
        ? { ...editing, ...payload }
        : {
            id: `cust-${Date.now()}`,
            customerCode: `KH-${String(Math.floor(1000 + Math.random() * 9000))}`,
            ...payload,
            totalOrders: 0,
            totalSpent: 0,
            createdAt: new Date().toLocaleDateString('vi-VN'),
          };
      onSaved(fallbackItem, Boolean(editing));
      showToast(t('toastSavedCustomer'));
      onBack();
    } catch {
      setErrorMsg(t('portalApiError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormWorkspace
      title={editing ? t('editCustomerTitle') : t('createCustomerTitle')}
      subtitle={
        editing
          ? `${editing.customerCode}${editing.phone ? ` · ${editing.phone}` : ''}`
          : t('customersSubtitle')
      }
      onBack={onBack}
      onSave={handleSave}
      saving={saving}
      saveDisabled={!name.trim()}
      headerExtra={
        editing ? (
          <StatusBadge
            label={active ? t('statusActive') : t('statusInactive')}
            tone={active ? 'success' : 'neutral'}
          />
        ) : undefined
      }
      sidebar={
        <>
          <FormSection
            title={t('customerSectionStatus')}
            icon={<Building2 className="h-3.5 w-3.5 text-slate-400" />}
          >
            <div className="flex items-center justify-between rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3 py-2">
              <span className="text-xs text-slate-700 dark:text-slate-200">
                {t('customerActiveLabel')}
              </span>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>

            <FormField label={t('colSegment')}>
              <AppSelect
                value={segment}
                onChange={(e) => setSegment(e.target.value as CustomerItem['segment'])}
              >
                <option value="retail">{t('segmentRetail')}</option>
                <option value="vip">{t('segmentVip')}</option>
                <option value="wholesale">{t('segmentWholesale')}</option>
              </AppSelect>
            </FormField>

            <FormField label={t('fieldSegmentCode')}>
              <AppSelect value={segmentCode} onChange={(e) => setSegmentCode(e.target.value)}>
                <option value="">{t('fieldSegmentCodeNone')}</option>
                {customerSegments.map((s) => (
                  <option key={s.id} value={s.code}>
                    {s.code} · {s.title} (-{s.defaultDiscountPercent}%)
                  </option>
                ))}
              </AppSelect>
            </FormField>

            <FormField label={t('fieldLoyaltyPoints')}>
              <AppInput
                type="number"
                min={0}
                value={loyaltyPoints}
                onChange={(e) => setLoyaltyPoints(Math.max(0, Number(e.target.value) || 0))}
                className="font-mono tabular-nums"
              />
            </FormField>

            <FormField label={t('fieldHubUserId')}>
              <AppInput
                type="text"
                maxLength={120}
                value={hubUserId}
                onChange={(e) => setHubUserId(e.target.value)}
                className="font-mono text-xs"
              />
            </FormField>
          </FormSection>

          <FormSection title={t('customerSectionAvatar')}>
            <MediaGalleryField
              thumbnail={avatar}
              onThumbnailChange={setAvatar}
              showGallery={false}
              thumbnailLabel={t('customerSectionAvatar')}
              dbConnected={dbConnected}
              showToast={showToast}
            />
          </FormSection>

          {editing && (
            <FormSection
              title={t('customerSectionSummary')}
              icon={<ShoppingBag className="h-3.5 w-3.5 text-slate-400" />}
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('colTotalOrders')}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                    {editing.totalOrders}
                  </div>
                </div>
                <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('colTotalSpent')}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(editing.totalSpent, locale)}
                  </div>
                </div>
              </div>

              {displayedOrders.length > 0 ? (
                <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                  {displayedOrders.slice(0, 6).map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-mono font-medium text-slate-900 dark:text-slate-100">
                          {ord.orderCode}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ord.createdAt}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                        {formatVnd(ord.total, locale)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('customerNoOrders')}
                </p>
              )}
            </FormSection>
          )}
        </>
      }
    >
      {errorMsg && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </div>
      )}

      {/* 1. Profile Section */}
      <FormSection
        title={t('customerSectionProfile')}
        description={t('customerSectionProfileDesc')}
        icon={<User className="h-3.5 w-3.5 text-slate-400" />}
      >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label={t('fieldCustomerName')} required className="sm:col-span-2">
            <AppInput
              type="text"
              maxLength={180}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>

          <FormField label={t('fieldPhone')}>
            <AppInput
              type="text"
              maxLength={40}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="font-mono"
            />
          </FormField>

          <FormField label={t('fieldEmail')}>
            <AppInput
              type="email"
              maxLength={180}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>

          <FormField label={t('customerFieldGender')}>
            <AppSelect
              value={gender}
              onChange={(e) => setGender(e.target.value as CustomerGender)}
            >
              <option value="">{t('customerGenderUnspecified')}</option>
              <option value="male">{t('customerGenderMale')}</option>
              <option value="female">{t('customerGenderFemale')}</option>
              <option value="other">{t('customerGenderOther')}</option>
            </AppSelect>
          </FormField>

          <FormField label={t('customerFieldBirthday')}>
            <AppInput
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="font-mono"
            />
          </FormField>

          <FormField label={t('fieldOrderNote')} className="sm:col-span-2">
            <AppTextarea
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </FormField>
        </div>
      </FormSection>

      {/* 2. Multi-Address Book */}
      <FormSection
        title={`${t('customerSectionAddresses')} (${addresses.length})`}
        description={t('customerSectionAddressesDesc')}
        icon={<MapPin className="h-3.5 w-3.5 text-slate-400" />}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addAddress}
            className="h-7 rounded-md font-normal"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('customerAddAddress')}</span>
          </Button>
        }
      >
        {addresses.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--tm-hairline-strong)] px-4 py-6 text-center">
            <MapPin className="h-5 w-5 text-slate-400" />
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {t('customerAddressesEmpty')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addAddress}
              className="mt-3 h-7 rounded-md font-normal"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('customerAddAddress')}</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {addresses.map((addr, idx) => (
              <div
                key={addr.id || idx}
                className={cn(
                  'rounded-lg border p-3.5 transition-colors',
                  addr.isDefault
                    ? 'border-indigo-500/40 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06]'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]'
                )}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                    {addr.isDefault && (
                      <StatusBadge label={t('customerDefaultBadge')} tone="info" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!addr.isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDefaultAddress(idx)}
                        className="h-7 rounded-md px-2 text-xs font-normal text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                      >
                        <Star className="h-3 w-3" />
                        <span>{t('customerSetDefault')}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeAddress(idx)}
                      className="h-7 w-7 rounded-md p-0 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                      aria-label={t('deleteConfirmBtn')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <FormField label={t('customerAddrLabel')}>
                    <AppInput
                      type="text"
                      maxLength={80}
                      value={addr.label}
                      onChange={(e) => updateAddress(idx, { label: e.target.value })}
                      placeholder={t('customerAddrLabelPlaceholder')}
                    />
                  </FormField>
                  <FormField label={t('customerAddrRecipient')}>
                    <AppInput
                      type="text"
                      maxLength={180}
                      value={addr.recipientName}
                      onChange={(e) => updateAddress(idx, { recipientName: e.target.value })}
                    />
                  </FormField>
                  <FormField label={t('fieldPhone')}>
                    <AppInput
                      type="text"
                      maxLength={40}
                      value={addr.phone}
                      onChange={(e) => updateAddress(idx, { phone: e.target.value })}
                      className="font-mono"
                    />
                  </FormField>

                  <FormField label={t('customerAddrStreet')} className="sm:col-span-3">
                    <AppInput
                      type="text"
                      maxLength={260}
                      value={addr.street}
                      onChange={(e) => updateAddress(idx, { street: e.target.value })}
                      placeholder={t('customerAddrStreetPlaceholder')}
                    />
                  </FormField>

                  <FormField label={t('customerAddrWard')}>
                    <AppInput
                      type="text"
                      maxLength={120}
                      value={addr.ward}
                      onChange={(e) => updateAddress(idx, { ward: e.target.value })}
                    />
                  </FormField>
                  <FormField label={t('customerAddrDistrict')}>
                    <AppInput
                      type="text"
                      maxLength={120}
                      value={addr.district}
                      onChange={(e) => updateAddress(idx, { district: e.target.value })}
                    />
                  </FormField>
                  <FormField label={t('customerAddrCity')}>
                    <AppInput
                      type="text"
                      maxLength={120}
                      value={addr.city}
                      onChange={(e) => updateAddress(idx, { city: e.target.value })}
                    />
                  </FormField>
                </div>
              </div>
            ))}
          </div>
        )}
      </FormSection>

      {/* 3. Bank Accounts */}
      <FormSection
        title={`${t('customerSectionBankAccounts')} (${bankAccounts.length})`}
        description={t('customerSectionBankAccountsDesc')}
        icon={<CreditCard className="h-3.5 w-3.5 text-slate-400" />}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addBankAccount}
            className="h-7 rounded-md font-normal"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('customerAddBank')}</span>
          </Button>
        }
      >
        {bankAccounts.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('customerBanksEmpty')}</p>
        ) : (
          <div className="space-y-3">
            {bankAccounts.map((bank, idx) => (
              <div
                key={idx}
                className={cn(
                  'rounded-lg border p-3.5',
                  bank.isDefault
                    ? 'border-indigo-500/40 bg-indigo-500/[0.03] dark:bg-indigo-500/[0.06]'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]'
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">#{idx + 1}</span>
                    {bank.isDefault && (
                      <StatusBadge label={t('customerDefaultBadge')} tone="info" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!bank.isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDefaultBank(idx)}
                        className="h-7 rounded-md px-2 text-xs font-normal text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                      >
                        <Star className="h-3 w-3" />
                        <span>{t('customerSetDefault')}</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeBankAccount(idx)}
                      className="h-7 w-7 rounded-md p-0 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                      aria-label={t('deleteConfirmBtn')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField label={t('customerBankName')}>
                    <AppInput
                      type="text"
                      maxLength={120}
                      value={bank.bankName}
                      onChange={(e) => updateBankAccount(idx, { bankName: e.target.value })}
                      placeholder="Vietcombank, Techcombank, ACB..."
                    />
                  </FormField>
                  <FormField label={t('customerBankAccountNumber')}>
                    <AppInput
                      type="text"
                      maxLength={60}
                      value={bank.accountNumber}
                      onChange={(e) => updateBankAccount(idx, { accountNumber: e.target.value })}
                      className="font-mono"
                    />
                  </FormField>
                  <FormField label={t('customerBankAccountHolder')}>
                    <AppInput
                      type="text"
                      maxLength={160}
                      value={bank.accountHolder}
                      onChange={(e) =>
                        updateBankAccount(idx, { accountHolder: e.target.value.toUpperCase() })
                      }
                      className="uppercase"
                    />
                  </FormField>
                  <FormField label={t('customerBankBranch')}>
                    <AppInput
                      type="text"
                      maxLength={160}
                      value={bank.branch}
                      onChange={(e) => updateBankAccount(idx, { branch: e.target.value })}
                    />
                  </FormField>
                </div>
              </div>
            ))}
          </div>
        )}
      </FormSection>

      {/* 4. Social Links */}
      <FormSection
        title={t('customerSectionSocial')}
        icon={<Globe className="h-3.5 w-3.5 text-slate-400" />}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Facebook">
            <AppInput
              type="text"
              maxLength={300}
              value={socialLinks.facebook}
              onChange={(e) => setSocialLinks((prev) => ({ ...prev, facebook: e.target.value }))}
              placeholder="https://facebook.com/..."
            />
          </FormField>
          <FormField label="Zalo">
            <AppInput
              type="text"
              maxLength={300}
              value={socialLinks.zalo}
              onChange={(e) => setSocialLinks((prev) => ({ ...prev, zalo: e.target.value }))}
              placeholder="https://zalo.me/..."
            />
          </FormField>
          <FormField label="Instagram">
            <AppInput
              type="text"
              maxLength={300}
              value={socialLinks.instagram}
              onChange={(e) => setSocialLinks((prev) => ({ ...prev, instagram: e.target.value }))}
              placeholder="https://instagram.com/..."
            />
          </FormField>
          <FormField label="Website">
            <AppInput
              type="text"
              maxLength={300}
              value={socialLinks.website}
              onChange={(e) => setSocialLinks((prev) => ({ ...prev, website: e.target.value }))}
              placeholder="https://..."
            />
          </FormField>
        </div>
      </FormSection>
    </FormWorkspace>
  );
}

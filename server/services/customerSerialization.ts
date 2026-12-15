import 'server-only';
import { extractMediaUrl } from '@/lib/mediaUrlExtract';
import type {
  CustomerAddressDoc,
  CustomerBankAccountDoc,
  CustomerDoc,
  CustomerGender,
  CustomerSocialLinksDoc,
} from '@/server/models/Customer';

export interface LinkedUserSummary {
  fullName: string;
  email: string;
  phone: string;
}

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function nonEmptyString(val: unknown): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : '';
}

function normalizeSegment(
  rawSegment: unknown,
  customerSegment: unknown
): 'retail' | 'vip' | 'wholesale' {
  const candidate = String(rawSegment ?? customerSegment ?? '').toLowerCase();
  if (candidate.includes('vip')) return 'vip';
  if (candidate.includes('wholesale') || candidate.includes('si') || candidate.includes('b2b')) {
    return 'wholesale';
  }
  return 'retail';
}

function normalizeGender(val: unknown): CustomerGender {
  if (val === 'male' || val === 'female' || val === 'other') return val;
  return '';
}

export function formatAddressLine(addr: {
  street?: string;
  ward?: string;
  district?: string;
  city?: string;
  province?: string;
  country?: string;
}): string {
  return [addr.street, addr.ward, addr.district, addr.city || addr.province]
    .map((part) => nonEmptyString(part))
    .filter(Boolean)
    .join(', ');
}

export function derivePrimaryAddressText(
  addresses?: CustomerAddressDoc[],
  fallbackAddress?: string
): string {
  if (Array.isArray(addresses) && addresses.length > 0) {
    const primary = addresses.find((a) => a.isDefault) ?? addresses[0];
    const formatted = primary ? formatAddressLine(primary) : '';
    if (formatted) return formatted;
  }
  return nonEmptyString(fallbackAddress);
}

function normalizeAddresses(rawAddresses: unknown): Required<
  Pick<
    CustomerAddressDoc,
    'id' | 'label' | 'recipientName' | 'phone' | 'street' | 'ward' | 'district' | 'city' | 'country' | 'isDefault'
  >
>[] {
  if (!Array.isArray(rawAddresses)) return [];
  const mapped = rawAddresses
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((a, idx) => ({
      id: nonEmptyString(a.id) || nonEmptyString(a._id) || `addr-${idx + 1}`,
      label: nonEmptyString(a.label),
      recipientName:
        nonEmptyString(a.recipientName) || nonEmptyString(a.fullName) || nonEmptyString(a.name),
      phone: nonEmptyString(a.phone),
      street: nonEmptyString(a.street) || nonEmptyString(a.addressLine1),
      ward: nonEmptyString(a.ward),
      district: nonEmptyString(a.district),
      city: nonEmptyString(a.city) || nonEmptyString(a.province),
      country: nonEmptyString(a.country) || 'Vietnam',
      isDefault: Boolean(a.isDefault),
    }))
    .filter((a) => a.street || a.city || a.district || a.ward || a.recipientName || a.label);

  if (mapped.length > 0 && !mapped.some((a) => a.isDefault)) {
    mapped[0].isDefault = true;
  }
  return mapped;
}

function normalizeBankAccounts(rawBanks: unknown): Required<CustomerBankAccountDoc>[] {
  if (!Array.isArray(rawBanks)) return [];
  const mapped = rawBanks
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((b) => ({
      bankName: nonEmptyString(b.bankName),
      accountNumber: nonEmptyString(b.accountNumber),
      accountHolder: nonEmptyString(b.accountHolder),
      branch: nonEmptyString(b.branch),
      isDefault: Boolean(b.isDefault),
    }))
    .filter((b) => b.bankName || b.accountNumber);

  if (mapped.length > 0 && !mapped.some((b) => b.isDefault)) {
    mapped[0].isDefault = true;
  }
  return mapped;
}

function normalizeSocialLinks(rawLinks: unknown): CustomerSocialLinksDoc {
  const src =
    rawLinks && typeof rawLinks === 'object' ? (rawLinks as Record<string, unknown>) : {};
  return {
    facebook: nonEmptyString(src.facebook),
    zalo: nonEmptyString(src.zalo),
    instagram: nonEmptyString(src.instagram),
    linkedin: nonEmptyString(src.linkedin),
    website: nonEmptyString(src.website),
  };
}

export function serializeCustomer(
  doc: CustomerDoc & { _id: { toString: () => string } },
  userById?: Map<string, LinkedUserSummary>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const addresses = normalizeAddresses(raw.addresses);
  const primaryAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const metrics =
    raw.metrics && typeof raw.metrics === 'object'
      ? (raw.metrics as Record<string, unknown>)
      : {};
  const linkedUser = raw.userId ? userById?.get(String(raw.userId)) : undefined;
  const customerCode = String(
    raw.customerCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase()
  );

  const name =
    nonEmptyString(raw.name) ||
    nonEmptyString(raw.fullName) ||
    nonEmptyString(primaryAddr?.recipientName) ||
    linkedUser?.fullName ||
    customerCode;

  const phone =
    nonEmptyString(raw.phone) ||
    nonEmptyString(primaryAddr?.phone) ||
    linkedUser?.phone ||
    '';

  const email = nonEmptyString(raw.email) || linkedUser?.email || '';

  const address =
    nonEmptyString(raw.address) || (primaryAddr ? formatAddressLine(primaryAddr) : '');

  const rawBirthday = raw.birthday ?? raw.dateOfBirth;
  let birthday = '';
  if (typeof rawBirthday === 'string' && rawBirthday.trim()) {
    birthday = rawBirthday.trim().slice(0, 10);
  } else if (rawBirthday instanceof Date && !Number.isNaN(rawBirthday.getTime())) {
    birthday = rawBirthday.toISOString().slice(0, 10);
  }

  return {
    id: doc._id.toString(),
    customerCode,
    name,
    phone,
    email,
    avatar: extractMediaUrl(raw.avatar),
    gender: normalizeGender(raw.gender),
    birthday,
    segment: normalizeSegment(raw.segment, raw.customerSegment),
    segmentCode: nonEmptyString(raw.segmentCode).toUpperCase(),
    hubUserId: nonEmptyString(raw.hubUserId),
    loyaltyPoints: Math.max(0, Number(raw.loyaltyPoints ?? metrics.loyaltyPoints ?? 0) || 0),
    address,
    addresses,
    bankAccounts: normalizeBankAccounts(raw.bankAccounts),
    socialLinks: normalizeSocialLinks(raw.socialLinks),
    totalOrders: Number(raw.totalOrders ?? metrics.totalOrders ?? 0) || 0,
    totalSpent: Number(raw.totalSpent ?? metrics.totalSpent ?? 0) || 0,
    note: nonEmptyString(raw.note),
    active:
      typeof raw.active === 'boolean'
        ? raw.active
        : typeof raw.isActive === 'boolean'
          ? raw.isActive
          : true,
    createdAt: formatDate(doc.createdAt),
  };
}

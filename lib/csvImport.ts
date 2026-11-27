/**
 * Zero-dependency RFC-4180 CSV & JSON bulk product parser with UTF-8 BOM support.
 * Accepts both flat CSV sheets and structured JSON arrays or wrapped { items: [...] } exports.
 */
export function parseCsvText(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export interface ParsedProductImportRow {
  rowNumber: number;
  sku: string;
  nameVi: string;
  nameEn: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  valid: boolean;
  error?: string;
}

export const SAMPLE_PRODUCTS_JSON = {
  format: 'tm-admin-products',
  version: 1,
  items: [
    {
      sku: 'ST-201',
      name: {
        vi: 'Máy in mã vạch nhiệt XPrinter XP-365B',
        en: 'XPrinter XP-365B Barcode Printer',
      },
      price: 1450000,
      stock: 18,
      lowStockThreshold: 5,
    },
    {
      sku: 'ST-202',
      name: {
        vi: 'Két đựng tiền thu ngân 5 ngăn thép',
        en: '5-Slot Steel Cash Drawer',
      },
      price: 890000,
      stock: 24,
      lowStockThreshold: 6,
    },
  ],
};

function validateProductFields(
  rowNumber: number,
  sku: string,
  nameVi: string,
  nameEn: string,
  price: number,
  stock: number,
  lowStockThreshold: number
): ParsedProductImportRow {
  if (!sku) {
    return {
      rowNumber,
      sku,
      nameVi,
      nameEn,
      price: 0,
      stock: 0,
      lowStockThreshold: 5,
      valid: false,
      error: 'Missing SKU',
    };
  }
  if (!nameVi && !nameEn) {
    return {
      rowNumber,
      sku,
      nameVi,
      nameEn,
      price: Number.isFinite(price) ? Math.max(0, price) : 0,
      stock: Number.isFinite(stock) ? Math.max(0, stock) : 0,
      lowStockThreshold: Number.isFinite(lowStockThreshold) ? Math.max(0, lowStockThreshold) : 5,
      valid: false,
      error: 'Missing product name',
    };
  }
  if (!Number.isFinite(price) || price < 0) {
    return {
      rowNumber,
      sku,
      nameVi,
      nameEn,
      price: 0,
      stock: Number.isFinite(stock) ? Math.max(0, stock) : 0,
      lowStockThreshold: Number.isFinite(lowStockThreshold) ? Math.max(0, lowStockThreshold) : 5,
      valid: false,
      error: 'Invalid price',
    };
  }

  return {
    rowNumber,
    sku,
    nameVi: nameVi || nameEn,
    nameEn: nameEn || nameVi,
    price: Math.round(price),
    stock: Number.isFinite(stock) ? Math.max(0, Math.round(stock)) : 0,
    lowStockThreshold: Number.isFinite(lowStockThreshold)
      ? Math.max(0, Math.round(lowStockThreshold))
      : 5,
    valid: true,
  };
}

export function parseProductCsvRows(raw: string): ParsedProductImportRow[] {
  const rows = parseCsvText(raw);
  if (rows.length === 0) return [];

  // Skip header row if first cell looks like SKU / Mã
  const firstCell = (rows[0]?.[0] ?? '').toLowerCase();
  const hasHeader =
    firstCell.includes('sku') || firstCell.includes('ma') || firstCell.includes('mã');
  const dataRows = hasHeader ? rows.slice(1) : rows;

  return dataRows.map((cols, idx) => {
    const rowNumber = idx + (hasHeader ? 2 : 1);
    const sku = (cols[0] ?? '').trim().toUpperCase();
    const nameVi = (cols[1] ?? '').trim();
    const nameEn = (cols[2] ?? '').trim();
    const price = Number.parseInt((cols[3] ?? '').replace(/[^0-9-]/g, ''), 10);
    const stock = Number.parseInt((cols[4] ?? '0').replace(/[^0-9-]/g, ''), 10);
    const lowStockThreshold = Number.parseInt((cols[5] ?? '5').replace(/[^0-9-]/g, ''), 10);

    return validateProductFields(rowNumber, sku, nameVi, nameEn, price, stock, lowStockThreshold);
  });
}

function asString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function asNumber(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = Number.parseInt(val.replace(/[^0-9-]/g, ''), 10);
    if (Number.isFinite(cleaned)) return cleaned;
  }
  return fallback;
}

export function parseProductJsonRows(raw: string): ParsedProductImportRow[] {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [
      {
        rowNumber: 1,
        sku: '',
        nameVi: '',
        nameEn: '',
        price: 0,
        stock: 0,
        lowStockThreshold: 5,
        valid: false,
        error: 'Invalid JSON syntax',
      },
    ];
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.products)) list = obj.products;
    else if (Array.isArray(obj.data)) list = obj.data;
    else list = [parsed];
  }

  return list.map((entry, idx) => {
    const rowNumber = idx + 1;
    if (!entry || typeof entry !== 'object') {
      return {
        rowNumber,
        sku: '',
        nameVi: '',
        nameEn: '',
        price: 0,
        stock: 0,
        lowStockThreshold: 5,
        valid: false,
        error: 'Invalid item object',
      };
    }

    const rec = entry as Record<string, unknown>;
    const sku = asString(rec.sku ?? rec.SKU ?? rec.code).toUpperCase();

    let nameVi = asString(rec.nameVi ?? rec.name_vi);
    let nameEn = asString(rec.nameEn ?? rec.name_en);

    if (rec.name && typeof rec.name === 'object') {
      const loc = rec.name as Record<string, unknown>;
      nameVi = nameVi || asString(loc.vi);
      nameEn = nameEn || asString(loc.en);
      if (!nameVi && !nameEn) {
        const firstVal = Object.values(loc).find((v) => typeof v === 'string' && v.trim());
        if (typeof firstVal === 'string') {
          nameVi = firstVal.trim();
        }
      }
    } else if (typeof rec.name === 'string') {
      nameVi = nameVi || rec.name.trim();
    }

    const price = asNumber(rec.price ?? rec.sellingPrice, Number.NaN);
    const stock = asNumber(rec.stock ?? rec.quantity, 0);
    const lowStockThreshold = asNumber(rec.lowStockThreshold ?? rec.low_stock_threshold, 5);

    return validateProductFields(rowNumber, sku, nameVi, nameEn, price, stock, lowStockThreshold);
  });
}

export function detectImportFormat(raw: string): 'json' | 'csv' {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'json';
  }
  return 'csv';
}

export function parseProductImportText(raw: string): {
  format: 'json' | 'csv';
  rows: ParsedProductImportRow[];
} {
  const format = detectImportFormat(raw);
  return {
    format,
    rows: format === 'json' ? parseProductJsonRows(raw) : parseProductCsvRows(raw),
  };
}

export interface ParsedCustomerImportRow {
  rowNumber: number;
  name: string;
  phone: string;
  email: string;
  segment: 'retail' | 'vip' | 'wholesale';
  address: string;
  note: string;
  valid: boolean;
  error?: string;
}

export const SAMPLE_CUSTOMERS_JSON = {
  format: 'tm-admin-customers',
  version: 1,
  items: [
    {
      name: 'Công ty TNHH Thương mại An Khang',
      phone: '0909 551 230',
      email: 'muahang@ankhang.vn',
      segment: 'wholesale',
      address: '45 Điện Biên Phủ, Quận 1, TP. HCM',
      note: 'Đại lý khu vực miền Nam',
    },
    {
      name: 'Phạm Quỳnh Anh',
      phone: '0938 210 994',
      email: 'quynhanh.pham@gmail.com',
      segment: 'vip',
      address: '112 Võ Văn Tần, Quận 3, TP. HCM',
      note: 'Khách hàng thân thiết',
    },
  ],
};

function normalizeSegment(val: string): 'retail' | 'vip' | 'wholesale' {
  const lower = val.trim().toLowerCase();
  if (lower.includes('vip')) return 'vip';
  if (lower.includes('whole') || lower.includes('sỉ') || lower.includes('đại lý') || lower.includes('b2b')) {
    return 'wholesale';
  }
  return 'retail';
}

function validateCustomerFields(
  rowNumber: number,
  name: string,
  phone: string,
  email: string,
  segmentRaw: string,
  address: string,
  note: string
): ParsedCustomerImportRow {
  if (!name) {
    return {
      rowNumber,
      name,
      phone,
      email,
      segment: 'retail',
      address,
      note,
      valid: false,
      error: 'Missing name',
    };
  }
  if (!phone && !email) {
    return {
      rowNumber,
      name,
      phone,
      email,
      segment: normalizeSegment(segmentRaw),
      address,
      note,
      valid: false,
      error: 'Missing phone/email',
    };
  }
  return {
    rowNumber,
    name,
    phone,
    email,
    segment: normalizeSegment(segmentRaw),
    address,
    note,
    valid: true,
  };
}

export function parseCustomerCsvRows(raw: string): ParsedCustomerImportRow[] {
  const rows = parseCsvText(raw);
  if (rows.length === 0) return [];

  const firstCell = (rows[0]?.[0] ?? '').toLowerCase();
  const hasHeader =
    firstCell.includes('name') ||
    firstCell.includes('tên') ||
    firstCell.includes('ten') ||
    firstCell.includes('khách') ||
    firstCell.includes('customer');
  const dataRows = hasHeader ? rows.slice(1) : rows;

  return dataRows.map((cols, idx) => {
    const rowNumber = idx + (hasHeader ? 2 : 1);
    return validateCustomerFields(
      rowNumber,
      (cols[0] ?? '').trim(),
      (cols[1] ?? '').trim(),
      (cols[2] ?? '').trim(),
      (cols[3] ?? 'retail').trim(),
      (cols[4] ?? '').trim(),
      (cols[5] ?? '').trim()
    );
  });
}

export function parseCustomerJsonRows(raw: string): ParsedCustomerImportRow[] {
  const trimmed = raw.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [
      {
        rowNumber: 1,
        name: '',
        phone: '',
        email: '',
        segment: 'retail',
        address: '',
        note: '',
        valid: false,
        error: 'Invalid JSON syntax',
      },
    ];
  }

  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) list = obj.items;
    else if (Array.isArray(obj.customers)) list = obj.customers;
    else if (Array.isArray(obj.data)) list = obj.data;
    else list = [parsed];
  }

  return list.map((entry, idx) => {
    const rowNumber = idx + 1;
    if (!entry || typeof entry !== 'object') {
      return {
        rowNumber,
        name: '',
        phone: '',
        email: '',
        segment: 'retail',
        address: '',
        note: '',
        valid: false,
        error: 'Invalid item object',
      };
    }
    const rec = entry as Record<string, unknown>;
    return validateCustomerFields(
      rowNumber,
      asString(rec.name ?? rec.fullName ?? rec.customerName),
      asString(rec.phone ?? rec.phoneNumber),
      asString(rec.email),
      asString(rec.segment ?? 'retail'),
      asString(rec.address),
      asString(rec.note)
    );
  });
}

export function parseCustomerImportText(raw: string): {
  format: 'json' | 'csv';
  rows: ParsedCustomerImportRow[];
} {
  const format = detectImportFormat(raw);
  return {
    format,
    rows: format === 'json' ? parseCustomerJsonRows(raw) : parseCustomerCsvRows(raw),
  };
}


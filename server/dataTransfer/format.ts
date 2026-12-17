import 'server-only';
import ExcelJS from 'exceljs';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';
import type { DataFieldDef, DataFormat, DataRow, SheetSummary } from './types';

export interface ParsedRow {
  rowNumber: number;
  sheetName?: string;
  values: DataRow;
}

export interface ParseImportOptions {
  fromZip?: boolean;
  /** Specific XLSX sheet name, or '__all__' to merge all matching sheets */
  sheetName?: string;
  /** Optional known column tokens (normalized) to help auto-detect the header row & best sheet */
  knownColumnTokens?: ReadonlySet<string>;
}

export interface ParsedImportBundle {
  rows: ParsedRow[];
  sheets?: SheetSummary[];
  activeSheet?: string;
}

export interface FormatMeta {
  extension: string;
  mimeType: string;
  encoding: 'utf8' | 'base64';
}

export const FORMAT_META: Record<DataFormat, FormatMeta> = {
  csv: { extension: 'csv', mimeType: 'text/csv;charset=utf-8;', encoding: 'utf8' },
  tsv: {
    extension: 'tsv',
    mimeType: 'text/tab-separated-values;charset=utf-8;',
    encoding: 'utf8',
  },
  json: { extension: 'json', mimeType: 'application/json;charset=utf-8;', encoding: 'utf8' },
  jsonl: {
    extension: 'jsonl',
    mimeType: 'application/x-ndjson;charset=utf-8;',
    encoding: 'utf8',
  },
  xml: { extension: 'xml', mimeType: 'application/xml;charset=utf-8;', encoding: 'utf8' },
  xlsx: {
    extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    encoding: 'base64',
  },
  zip: { extension: 'zip', mimeType: 'application/zip', encoding: 'base64' },
};

const DELIMITERS: Partial<Record<DataFormat, string>> = {
  csv: ',',
  tsv: '\t',
};

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeDelimitedCell(raw: unknown, delimiter: string): string {
  const str = raw == null ? '' : stringifyValue(raw);
  const safe = FORMULA_PREFIX.test(str) ? `'${str}` : str;
  if (safe.includes(delimiter) || /["\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function stringifyValue(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function parseDelimitedText(raw: string, delimiter: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim().length > 0)) rows.push(row);
  return rows;
}

function normalizeHeader(value: string): string {
  return value.replace(/^\uFEFF/, '').trim().toLowerCase();
}

function parseDelimitedRows(raw: string, format: DataFormat): ParsedRow[] {
  const delimiter = DELIMITERS[format] ?? ',';
  const grid = parseDelimitedText(raw, delimiter);
  if (grid.length === 0) return [];

  const headers = grid[0].map(normalizeHeader);
  return grid.slice(1).map((cells, index) => {
    const values: DataRow = {};
    headers.forEach((header, column) => {
      if (header) values[header] = cells[column] ?? '';
    });
    return { rowNumber: index + 2, values };
  });
}

function extractJsonList(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.data)) return obj.data;
    return [parsed];
  }
  return [];
}

function toDataRow(entry: unknown, rowNumber: number, label: string): ParsedRow {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`${label} row ${rowNumber} is not an object`);
  }
  return { rowNumber, values: entry as DataRow };
}

function parseJsonRows(raw: string, format: 'json' | 'jsonl'): ParsedRow[] {
  if (format === 'jsonl') {
    return raw
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(line) as unknown;
        } catch {
          throw new Error(`JSONL row ${index + 1} is not valid JSON`);
        }
        return toDataRow(parsed, index + 1, 'JSONL');
      });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, '').trim()) as unknown;
  } catch {
    throw new Error('JSON content is not valid');
  }
  return extractJsonList(parsed).map((entry, index) => toDataRow(entry, index + 1, 'JSON'));
}

function flattenXmlItem(input: unknown): DataRow {
  const out: DataRow = {};
  if (!input || typeof input !== 'object') return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (key.startsWith('@_')) {
      out[key.slice(2)] = value;
      continue;
    }
    if (Array.isArray(value)) {
      out[key] = value.map((entry) => stringifyValue(entry)).join(' | ');
    } else if (value && typeof value === 'object') {
      out[key] = stringifyValue(value);
    } else {
      out[key] = value ?? '';
    }
  }
  return out;
}

function parseXmlRows(raw: string): ParsedRow[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    parseTagValue: false,
  });
  let parsed: unknown;
  try {
    parsed = parser.parse(raw.replace(/^\uFEFF/, '').trim()) as unknown;
  } catch {
    throw new Error('XML content is not valid');
  }
  if (!parsed || typeof parsed !== 'object') return [];

  const root = parsed as Record<string, unknown>;
  const container = (root['tm-admin-data'] ?? root.data ?? root.root ?? root) as unknown;
  let items: unknown = container;
  if (container && typeof container === 'object') {
    const obj = container as Record<string, unknown>;
    items = obj.items ?? obj.item ?? obj.records ?? obj;
    if (items && typeof items === 'object' && !Array.isArray(items)) {
      const wrapped = items as Record<string, unknown>;
      if (wrapped.item !== undefined) items = wrapped.item;
      else if (wrapped.record !== undefined) items = wrapped.record;
    }
  }
  const list = Array.isArray(items) ? items : [items];
  return list
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry, index) => ({
      rowNumber: index + 1,
      values: flattenXmlItem(entry),
    }));
}

function canonicalTokenForHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function extractSheetRows(
  sheet: ExcelJS.Worksheet,
  knownColumnTokens?: ReadonlySet<string>
): { rows: ParsedRow[]; headerScore: number } {
  // Scan the first 10 non-empty rows to find the real header row (handles title/banner rows in Excel)
  const maxScan = Math.min(10, sheet.rowCount);
  let headerRowIdx = 1;
  let bestScore = -1;

  for (let r = 1; r <= maxScan; r += 1) {
    const row = sheet.getRow(r);
    let nonEmpty = 0;
    let knownMatches = 0;
    row.eachCell({ includeEmpty: false }, (cell) => {
      const txt = String(cell.text ?? '').trim();
      if (!txt) return;
      nonEmpty += 1;
      if (knownColumnTokens && knownColumnTokens.has(canonicalTokenForHeader(txt))) {
        knownMatches += 1;
      }
    });
    if (nonEmpty === 0) continue;
    const score = knownColumnTokens && knownColumnTokens.size > 0
      ? knownMatches * 100 + nonEmpty
      : nonEmpty;
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  const headers: string[] = [];
  sheet.getRow(headerRowIdx).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = normalizeHeader(String(cell.text ?? ''));
  });

  const rows: ParsedRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowIdx) return;
    const values: DataRow = {};
    let hasValue = false;
    headers.forEach((header, col) => {
      if (!header) return;
      const cell = row.getCell(col);
      const rawVal = cell.value;
      let text = String(cell.text ?? '').trim();
      if (!text && rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
        text = rawVal.toISOString().slice(0, 10);
      }
      if (text) hasValue = true;
      values[header] = text;
    });
    if (hasValue) {
      values._sheetName = sheet.name;
      rows.push({ rowNumber, sheetName: sheet.name, values });
    }
  });

  const matchedHeaderCount =
    knownColumnTokens && knownColumnTokens.size > 0
      ? headers.filter((h) => h && knownColumnTokens.has(canonicalTokenForHeader(h))).length
      : headers.filter(Boolean).length;

  return { rows, headerScore: matchedHeaderCount };
}

async function parseXlsxBundle(
  base64: string,
  options?: ParseImportOptions
): Promise<ParsedImportBundle> {
  const workbook = new ExcelJS.Workbook();
  const data = Buffer.from(base64, 'base64');
  await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);

  const nonEmptySheets = workbook.worksheets.filter((ws) => ws.rowCount > 0);
  if (nonEmptySheets.length === 0) return { rows: [], sheets: [], activeSheet: '' };

  const inspected = nonEmptySheets.map((ws) => {
    const extracted = extractSheetRows(ws, options?.knownColumnTokens);
    return {
      name: ws.name,
      rows: extracted.rows,
      headerScore: extracted.headerScore,
    };
  });

  const sheets: SheetSummary[] = inspected.map((s) => ({
    name: s.name,
    rowCount: s.rows.length,
  }));

  const requested = options?.sheetName?.trim();
  if (requested === '__all__') {
    const merged: ParsedRow[] = [];
    for (const s of inspected) {
      // Skip cover/summary tabs with zero matching headers when other sheets match
      if (options?.knownColumnTokens && s.headerScore === 0 && inspected.some((x) => x.headerScore > 0)) {
        continue;
      }
      merged.push(...s.rows);
    }
    return { rows: merged, sheets, activeSheet: '__all__' };
  }

  if (requested) {
    const exact = inspected.find((s) => s.name === requested);
    if (exact) {
      return { rows: exact.rows, sheets, activeSheet: exact.name };
    }
  }

  // Auto-pick the sheet with the highest matching column score (tie-break by row count)
  const sorted = [...inspected].sort((a, b) => {
    if (b.headerScore !== a.headerScore) return b.headerScore - a.headerScore;
    return b.rows.length - a.rows.length;
  });
  const best = sorted[0];
  return { rows: best.rows, sheets, activeSheet: best.name };
}

async function parseXlsxRows(
  base64: string,
  options?: ParseImportOptions
): Promise<ParsedRow[]> {
  const bundle = await parseXlsxBundle(base64, options);
  return bundle.rows;
}

async function parseZipRows(base64: string): Promise<ParsedRow[]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(Buffer.from(base64, 'base64'));
  } catch {
    throw new Error('ZIP archive is not valid');
  }

  const entries = Object.values(zip.files).filter(
    (entry) =>
      !entry.dir &&
      !entry.name.startsWith('__MACOSX/') &&
      !entry.name.split('/').pop()?.startsWith('.')
  );

  let manifestFile = '';
  let manifestEntity = '';
  const manifest = entries.find((entry) => entry.name.toLowerCase().endsWith('manifest.json'));
  if (manifest) {
    try {
      const parsed = JSON.parse(await manifest.async('string')) as Record<string, unknown>;
      manifestFile = typeof parsed.file === 'string' ? parsed.file : '';
      manifestEntity = typeof parsed.entity === 'string' ? parsed.entity : '';
    } catch {
      // Ignore a malformed manifest and fall back to filename detection
    }
  }

  const supported = entries.filter((entry) =>
    /\.(csv|tsv|json|jsonl|ndjson|xml|xlsx)$/i.test(entry.name)
  );
  if (supported.length === 0) {
    throw new Error('ZIP không chứa tệp CSV, TSV, JSON, XML hoặc XLSX nào');
  }

  const target =
    (manifestFile && entries.find((entry) => entry.name === manifestFile)) ||
    supported.find((entry) => !entry.name.toLowerCase().endsWith('manifest.json')) ||
    supported[0];

  const fileName = target.name.toLowerCase();
  const ext = fileName.split('.').pop() ?? '';
  if (ext === 'xlsx') {
    const content = await target.async('base64');
    return parseXlsxRows(content);
  }
  const content = await target.async('string');
  const format: DataFormat = ext === 'tsv' ? 'tsv' : ext === 'xml' ? 'xml' : ext === 'json' ? 'json' : ext === 'jsonl' || ext === 'ndjson' ? 'jsonl' : 'csv';
  const rows = await parseImportText(format, content, { fromZip: true });
  if (manifestEntity) {
    for (const row of rows) {
      if (!row.values.__entity) row.values.__entity = manifestEntity;
    }
  }
  return rows;
}

export async function parseImportBundle(
  format: DataFormat,
  raw: string,
  options?: ParseImportOptions
): Promise<ParsedImportBundle> {
  if (format === 'xlsx') {
    return parseXlsxBundle(raw, options);
  }
  const rows = await parseImportText(format, raw, options);
  return { rows };
}

export async function parseImportText(
  format: DataFormat,
  raw: string,
  options?: ParseImportOptions
): Promise<ParsedRow[]> {
  switch (format) {
    case 'csv':
    case 'tsv':
      return parseDelimitedRows(raw, format);
    case 'json':
    case 'jsonl':
      return parseJsonRows(raw, format);
    case 'xml':
      return parseXmlRows(raw);
    case 'xlsx':
      return parseXlsxRows(raw, options);
    case 'zip':
      return parseZipRows(raw);
    default:
      throw new Error(`Unsupported format: ${String(format)}`);
  }
}

function pickFields(row: DataRow, fields: readonly DataFieldDef[]): DataRow {
  const out: DataRow = {};
  for (const field of fields) {
    out[field.key] = row[field.key] ?? '';
  }
  return out;
}

function escapeXml(value: unknown): string {
  const str = stringifyValue(value);
  // Strip control chars that are invalid in XML 1.0
  return str
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeXmlTag(key: string): string {
  const cleaned = key.replace(/[^a-zA-Z0-9_.-]/g, '_');
  return /^[a-zA-Z_]/.test(cleaned) ? cleaned : `f_${cleaned}`;
}

function serializeXml(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[],
  meta: { entity: string; exportedAt: string }
): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<tm-admin-data entity="${escapeXml(meta.entity)}" exportedAt="${escapeXml(meta.exportedAt)}">`,
    '  <items>',
  ];
  for (const row of rows) {
    const item = pickFields(row, fields);
    lines.push('    <item>');
    for (const field of fields) {
      const tag = safeXmlTag(field.key);
      lines.push(`      <${tag}>${escapeXml(item[field.key])}</${tag}>`);
    }
    lines.push('    </item>');
  }
  lines.push('  </items>', '</tm-admin-data>');
  return lines.join('\n');
}

async function serializeXlsx(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[]
): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Data');
  sheet.columns = fields.map((field) => ({
    header: field.key,
    key: field.key,
    width: Math.min(48, Math.max(14, field.key.length + 4)),
  }));
  for (const row of rows) {
    const item = pickFields(row, fields);
    sheet.addRow(item);
  }
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer).toString('base64');
}

async function serializeZip(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[],
  meta: { entity: string; exportedAt: string }
): Promise<string> {
  const zip = new JSZip();
  zip.file(
    'manifest.json',
    JSON.stringify(
      {
        format: 'tm-admin-data',
        version: 1,
        entity: meta.entity,
        exportedAt: meta.exportedAt,
        rowCount: rows.length,
        files: [`${meta.entity}.csv`, `${meta.entity}.json`],
      },
      null,
      2
    )
  );
  zip.file(`${meta.entity}.csv`, serializeDelimited(rows, fields, 'csv'));
  zip.file(`${meta.entity}.json`, serializeJSON(rows, fields, meta));
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return Buffer.from(buffer).toString('base64');
}

function serializeDelimited(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[],
  format: 'csv' | 'tsv'
): string {
  const delimiter = DELIMITERS[format] ?? ',';
  const header = fields.map((field) => escapeDelimitedCell(field.key, delimiter)).join(delimiter);
  const body = rows.map((row) => {
    const item = pickFields(row, fields);
    return fields
      .map((field) => escapeDelimitedCell(item[field.key], delimiter))
      .join(delimiter);
  });
  return `\uFEFF${[header, ...body].join('\r\n')}`;
}

function serializeJSON(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[],
  meta: { entity: string; exportedAt: string }
): string {
  const items = rows.map((row) => pickFields(row, fields));
  return JSON.stringify(
    {
      format: 'tm-admin-data',
      version: 1,
      entity: meta.entity,
      exportedAt: meta.exportedAt,
      fields: fields.map((field) => field.key),
      items,
    },
    null,
    2
  );
}

export async function serializeRows(
  rows: readonly DataRow[],
  fields: readonly DataFieldDef[],
  format: DataFormat,
  meta: { entity: string; exportedAt: string }
): Promise<string> {
  switch (format) {
    case 'json':
      return serializeJSON(rows, fields, meta);
    case 'jsonl':
      return rows
        .map((row) => JSON.stringify(pickFields(row, fields)))
        .join('\n');
    case 'csv':
    case 'tsv':
      return serializeDelimited(rows, fields, format);
    case 'xml':
      return serializeXml(rows, fields, meta);
    case 'xlsx':
      return serializeXlsx(rows, fields);
    case 'zip':
      return serializeZip(rows, fields, meta);
    default:
      throw new Error(`Unsupported format: ${String(format)}`);
  }
}

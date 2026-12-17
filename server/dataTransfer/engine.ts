import 'server-only';
import type { Connection } from 'mongoose';
import { invalidateCatalogCache } from '@/server/cache/catalogCache';
import { FORMAT_META, parseImportBundle, serializeRows } from './format';
import { getEntityAdapter } from './registry';
import {
  ImportRowError,
  type DataFormat,
  type DataRow,
  type EntityAdapter,
  type ImportCommitResult,
  type ImportIssue,
  type ImportMode,
  type ImportPreview,
  type NormalizedRow,
  type SheetSummary,
} from './types';

export const MAX_IMPORT_ROWS = 5_000;
export const MAX_ERRORS = 100;

export class ImportLimitError extends Error {}

function canonicalToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function buildColumnMap(adapter: EntityAdapter): Map<string, string> {
  const map = new Map<string, string>();
  for (const field of adapter.fields) {
    map.set(canonicalToken(field.key), field.key);
    map.set(canonicalToken(field.label.vi), field.key);
    map.set(canonicalToken(field.label.en), field.key);
  }
  return map;
}

function mapRow(
  adapter: EntityAdapter,
  columnMap: Map<string, string>,
  raw: DataRow
): DataRow {
  const mapped: DataRow = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === '_sheetName') {
      mapped._sheetName = value;
      continue;
    }
    const canonical = columnMap.get(canonicalToken(key));
    if (canonical) mapped[canonical] = value;
  }
  return mapped;
}

interface AnalyzedRow {
  rowNumber: number;
  sheetName?: string;
  raw: DataRow;
  normalized?: NormalizedRow;
  error?: string;
}

interface Analysis {
  adapter: EntityAdapter;
  rows: AnalyzedRow[];
  errors: ImportIssue[];
  validCount: number;
  sheets?: SheetSummary[];
  activeSheet?: string;
}

async function analyze(
  entity: string,
  format: DataFormat,
  text: string,
  options?: { sheetName?: string }
): Promise<Analysis> {
  const adapter = getEntityAdapter(entity);
  if (!adapter) throw new ImportRowError(`Không hỗ trợ thực thể "${entity}"`);

  const columnMap = buildColumnMap(adapter);
  const knownColumnTokens = new Set<string>(columnMap.keys());

  let bundle;
  try {
    bundle = await parseImportBundle(format, text, {
      sheetName: options?.sheetName,
      knownColumnTokens,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Tệp không hợp lệ';
    throw new ImportRowError(`Không đọc được tệp ${format.toUpperCase()}: ${message}`);
  }

  const parsed = bundle.rows;
  if (parsed.length > MAX_IMPORT_ROWS) {
    throw new ImportLimitError(
      `Tệp có ${parsed.length} dòng, vượt giới hạn ${MAX_IMPORT_ROWS} dòng cho nhập đồng bộ`
    );
  }

  const rows: AnalyzedRow[] = [];
  const errors: ImportIssue[] = [];
  let validCount = 0;

  for (const entry of parsed) {
    const raw = mapRow(adapter, columnMap, entry.values);
    try {
      const normalized = adapter.normalize(raw);
      rows.push({ rowNumber: entry.rowNumber, sheetName: entry.sheetName, raw, normalized });
      validCount += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Dòng không hợp lệ';
      rows.push({ rowNumber: entry.rowNumber, sheetName: entry.sheetName, raw, error: message });
      if (errors.length < MAX_ERRORS) {
        errors.push({
          row: entry.rowNumber,
          ...(entry.sheetName ? { sheet: entry.sheetName } : {}),
          message,
        });
      }
    }
  }

  return {
    adapter,
    rows,
    errors,
    validCount,
    sheets: bundle.sheets,
    activeSheet: bundle.activeSheet,
  };
}

function toPreview(analysis: Analysis, entity: string, format: DataFormat): ImportPreview {
  return {
    entity,
    format,
    totalRows: analysis.rows.length,
    validRows: analysis.validCount,
    invalidRows: analysis.rows.length - analysis.validCount,
    errors: analysis.errors,
    sample: analysis.rows
      .filter((row) => row.normalized)
      .slice(0, 5)
      .map((row) => row.raw),
    ...(analysis.sheets ? { sheets: analysis.sheets } : {}),
    ...(analysis.activeSheet ? { activeSheet: analysis.activeSheet } : {}),
  };
}

export async function previewImport(
  entity: string,
  format: DataFormat,
  text: string,
  options?: { sheetName?: string }
): Promise<ImportPreview> {
  const analysis = await analyze(entity, format, text, options);
  return toPreview(analysis, entity, format);
}

function duplicateMessage(error: unknown): string | null {
  const code = (error as { code?: number })?.code;
  if (code === 11000) {
    return 'Trùng khóa duy nhất (slug/mã/tiêu đề đã tồn tại ở bản ghi khác)';
  }
  return null;
}

export async function commitImport(
  conn: Connection,
  entity: string,
  format: DataFormat,
  text: string,
  mode: ImportMode,
  options?: { sheetName?: string }
): Promise<ImportCommitResult> {
  const analysis = await analyze(entity, format, text, options);
  const preview = toPreview(analysis, entity, format);
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let failed = preview.invalidRows;
  const errors = [...preview.errors];

  for (const row of analysis.rows) {
    if (!row.normalized) continue;
    try {
      const outcome = await analysis.adapter.apply(conn, row.normalized, mode);
      if (outcome === 'created') created += 1;
      else if (outcome === 'updated') updated += 1;
      else skipped += 1;
    } catch (error) {
      failed += 1;
      const duplicate = duplicateMessage(error);
      const message =
        duplicate ??
        (error instanceof ImportRowError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể ghi dòng dữ liệu');
      if (errors.length < MAX_ERRORS) errors.push({ row: row.rowNumber, message });
    }
  }

  if (created + updated > 0) {
    invalidateCatalogCache();
  }

  return {
    ...preview,
    errors,
    mode,
    created,
    updated,
    skipped,
    failed,
  };
}

export async function exportEntity(
  conn: Connection,
  entity: string,
  format: DataFormat
): Promise<{
  content: string;
  encoding: 'utf8' | 'base64';
  fileName: string;
  mimeType: string;
  rowCount: number;
}> {
  const adapter = getEntityAdapter(entity);
  if (!adapter) throw new ImportRowError(`Không hỗ trợ thực thể "${entity}"`);

  const rows = await adapter.exportRows(conn);
  const exportedAt = new Date().toISOString();
  const content = await serializeRows(rows, adapter.fields, format, {
    entity: adapter.key,
    exportedAt,
  });
  const stamp = exportedAt.slice(0, 10);
  const meta = FORMAT_META[format];
  return {
    content,
    encoding: meta.encoding,
    fileName: `${adapter.key}-${stamp}.${meta.extension}`,
    mimeType: meta.mimeType,
    rowCount: rows.length,
  };
}

export async function buildTemplate(
  entity: string,
  format: DataFormat
): Promise<{
  content: string;
  encoding: 'utf8' | 'base64';
  fileName: string;
  mimeType: string;
}> {
  const adapter = getEntityAdapter(entity);
  if (!adapter) throw new ImportRowError(`Không hỗ trợ thực thể "${entity}"`);
  const content = await serializeRows(adapter.sampleRows, adapter.fields, format, {
    entity: adapter.key,
    exportedAt: new Date().toISOString(),
  });
  const meta = FORMAT_META[format];
  return {
    content,
    encoding: meta.encoding,
    fileName: `${adapter.key}-template.${meta.extension}`,
    mimeType: meta.mimeType,
  };
}

import 'server-only';
import type { Connection } from 'mongoose';

export const DATA_FORMATS = ['csv', 'tsv', 'json', 'jsonl', 'xml', 'xlsx', 'zip'] as const;
export type DataFormat = (typeof DATA_FORMATS)[number];

export const IMPORT_MODES = ['skip', 'update', 'fail'] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

export type ImportOutcome = 'created' | 'updated' | 'skipped';

export interface DataFieldDef {
  key: string;
  label: { vi: string; en: string };
  required?: boolean;
  hint?: { vi: string; en: string };
}

export type DataRow = Record<string, unknown>;

export class ImportRowError extends Error {}

export interface NormalizedRow {
  key: string;
  payload: Record<string, unknown>;
}

export interface EntityAdapter {
  key: string;
  module: string;
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  fields: readonly DataFieldDef[];
  sampleRows: readonly DataRow[];
  exportRows: (conn: Connection) => Promise<DataRow[]>;
  normalize: (row: DataRow) => NormalizedRow;
  apply: (
    conn: Connection,
    row: NormalizedRow,
    mode: ImportMode
  ) => Promise<ImportOutcome>;
}

export interface SheetSummary {
  name: string;
  rowCount: number;
}

export interface ImportIssue {
  row: number;
  sheet?: string;
  message: string;
}

export interface ImportPreview {
  entity: string;
  format: DataFormat;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  errors: ImportIssue[];
  sample: DataRow[];
  sheets?: SheetSummary[];
  activeSheet?: string;
}

export interface ImportCommitResult extends ImportPreview {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  mode: ImportMode;
}

export interface EntitySummary {
  key: string;
  module: string;
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  fields: readonly DataFieldDef[];
  formats: readonly DataFormat[];
}

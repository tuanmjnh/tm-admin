export type DataFormatKey = 'csv' | 'tsv' | 'json' | 'jsonl' | 'xml' | 'xlsx' | 'zip';
export type DataImportMode = 'skip' | 'update' | 'fail';

export interface DataEntityField {
  key: string;
  label: { vi: string; en: string };
  required?: boolean;
  hint?: { vi: string; en: string };
}

export interface DataEntitySummary {
  key: string;
  module: string;
  title: { vi: string; en: string };
  description: { vi: string; en: string };
  fields: DataEntityField[];
  formats: DataFormatKey[];
}

export type DataEntityTarget = Pick<DataEntitySummary, 'key' | 'title' | 'fields'>;

export interface DataImportSheetSummary {
  name: string;
  rowCount: number;
}

export interface DataImportIssue {
  row: number;
  sheet?: string;
  message: string;
}

export interface DataImportPreview {
  entity: string;
  format: DataFormatKey;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  errors: DataImportIssue[];
  sample: Array<Record<string, unknown>>;
  sheets?: DataImportSheetSummary[];
  activeSheet?: string;
}

export interface DataImportResult extends DataImportPreview {
  mode: DataImportMode;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface DataExportResponse {
  fileName: string;
  mimeType: string;
  content: string;
  encoding?: 'utf8' | 'base64';
  rowCount: number;
}

export const DATA_FORMAT_OPTIONS: Array<{ value: DataFormatKey; label: string; hint: string }> = [
  { value: 'csv', label: 'CSV', hint: 'Excel / Google Sheets' },
  { value: 'tsv', label: 'TSV', hint: 'Tab-separated' },
  { value: 'json', label: 'JSON', hint: 'Structured bundle' },
  { value: 'jsonl', label: 'JSONL', hint: 'One object per line' },
  { value: 'xml', label: 'XML', hint: 'System integration' },
  { value: 'xlsx', label: 'XLSX', hint: 'Excel workbook' },
  { value: 'zip', label: 'ZIP', hint: 'CSV + JSON bundle' },
];

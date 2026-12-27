import 'server-only';
import { clampPagination } from '@tuanmjnh/tm-core';
import {
  buildDiacriticRegex,
  escapeRegex as sharedEscapeRegex,
  tokenizeSearchQuery,
} from '@/lib/search';

export type SortDirection = 1 | -1;
export type SortSpec = Record<string, SortDirection>;
export type SortMap = Record<string, string | SortSpec>;

export interface ListQueryOptions {
  defaultLimit?: number;
  maxLimit?: number;
  defaultSort: SortSpec;
  sortMap: SortMap;
}

export interface ParsedListQuery {
  page: number;
  limit: number;
  skip: number;
  q: string;
  sort: SortSpec;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

export function escapeRegex(value: string): string {
  return sharedEscapeRegex(value);
}

export function buildSearchOr(
  q: string,
  fields: readonly string[]
): Array<Record<string, RegExp>> | undefined {
  const trimmed = q.trim().slice(0, 100);
  if (!trimmed || fields.length === 0) return undefined;
  const rx = buildDiacriticRegex(trimmed, 100);
  if (!rx) return undefined;
  return fields.map((field) => ({ [field]: rx }));
}

export function applySearchFilter(
  filter: Record<string, unknown>,
  q: string,
  fields: readonly string[]
): void {
  const trimmed = q.trim().slice(0, 100);
  if (!trimmed || fields.length === 0) return;

  const tokens = tokenizeSearchQuery(trimmed, 8);
  const attachCondition = (condition: Record<string, unknown>) => {
    if (filter.$or) {
      const existingOr = filter.$or;
      delete filter.$or;
      const existingAnd = Array.isArray(filter.$and) ? filter.$and : [];
      filter.$and = [...existingAnd, { $or: existingOr }, condition];
      return;
    }
    if (Array.isArray(filter.$and)) {
      filter.$and = [...filter.$and, condition];
      return;
    }
    Object.assign(filter, condition);
  };

  if (tokens.length <= 1) {
    const orClause = buildSearchOr(trimmed, fields);
    if (orClause) attachCondition({ $or: orClause });
    return;
  }

  const tokenClauses: Array<Record<string, unknown>> = [];
  for (const tok of tokens) {
    const rx = buildDiacriticRegex(tok, 64);
    if (!rx) continue;
    tokenClauses.push({ $or: fields.map((field) => ({ [field]: rx })) });
  }
  if (tokenClauses.length === 1) {
    attachCondition(tokenClauses[0]);
  } else if (tokenClauses.length > 1) {
    attachCondition({ $and: tokenClauses });
  }
}

export function resolveSortSpec(
  rawSort: string | null,
  rawDir: string | null,
  defaultSort: SortSpec,
  sortMap: SortMap
): SortSpec {
  const sortKey = (rawSort ?? '').trim();
  const dirRaw = (rawDir ?? '').trim().toLowerCase();
  const hasExplicitDir = dirRaw === 'asc' || dirRaw === 'desc';
  const dir: SortDirection = dirRaw === 'asc' ? 1 : -1;

  if (sortKey && Object.prototype.hasOwnProperty.call(sortMap, sortKey)) {
    const mapped = sortMap[sortKey];
    if (typeof mapped === 'string') {
      return { [mapped]: dir };
    }
    if (!hasExplicitDir) {
      return { ...mapped };
    }
    const overridden: SortSpec = {};
    for (const field of Object.keys(mapped)) {
      overridden[field] = dir;
    }
    return overridden;
  }

  return { ...defaultSort };
}

export function parseListQuery(
  searchParams: URLSearchParams,
  options: ListQueryOptions
): ParsedListQuery {
  const defaultLimit = options.defaultLimit ?? 300;
  const maxLimit = options.maxLimit ?? 500;
  const { page, limit, skip } = clampPagination({
    page: searchParams.get('page'),
    limit: searchParams.get('limit'),
    defaultLimit,
    maxLimit,
  });

  const q = (searchParams.get('q') ?? '').trim().slice(0, 100);
  const sort = resolveSortSpec(
    searchParams.get('sort'),
    searchParams.get('dir') ?? searchParams.get('sortDir'),
    options.defaultSort,
    options.sortMap
  );

  return { page, limit, skip, q, sort };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number
): PaginationMeta {
  const safeTotal = Math.max(0, Math.floor(total));
  return {
    total: safeTotal,
    page,
    limit,
    totalPages: safeTotal > 0 ? Math.ceil(safeTotal / limit) : 0,
    hasMore: page * limit < safeTotal,
  };
}

export function pickAllowedParam(
  searchParams: URLSearchParams,
  key: string,
  allowed: ReadonlySet<string>
): string | null {
  const value = (searchParams.get(key) ?? '').trim();
  return value && allowed.has(value) ? value : null;
}

export function pickTrimmedParam(
  searchParams: URLSearchParams,
  key: string,
  maxLen = 64
): string | null {
  const value = (searchParams.get(key) ?? '').trim();
  if (!value || value.length > maxLen) return null;
  return value;
}

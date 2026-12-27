/**
 * Shared Vietnamese accent-insensitive search utilities (client & server safe).
 * Supports both diacritics ("bàn gỗ", "điện thoại") and plain ASCII ("ban go", "dien thoai")
 * while keeping regex generation linear-time and safely escaped against injection/ReDoS.
 */

const VIETNAMESE_CHAR_GROUPS: Readonly<Record<string, string>> = {
  a: 'aàáảãạăằắẳẵặâầấẩẫậAÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬ',
  e: 'eèéẻẽẹêềếểễệEÈÉẺẼẸÊỀẾỂỄỆ',
  i: 'iìíỉĩịIÌÍỈĨỊ',
  o: 'oòóỏõọôồốổỗộơờớởỡợOÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢ',
  u: 'uùúủũụưừứửữựUÙÚỦŨỤƯỪỨỬỮỰ',
  y: 'yỳýỷỹỵYỲÝỶỸỴ',
  d: 'dđDĐ',
};

export function foldVietnamese(input: string): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Splits a query into unique non-empty folded tokens for multi-word matching.
 */
export function tokenizeSearchQuery(query: string, maxTokens = 8): string[] {
  const folded = foldVietnamese(query);
  if (!folded) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of folded.split(' ')) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    tokens.push(part);
    if (tokens.length >= maxTokens) break;
  }
  return tokens;
}

/**
 * Matches a search query against one or more candidate values, ignoring Vietnamese
 * diacritics and case. For multi-word queries, every token must match somewhere across
 * the candidate values (e.g. "ban go 140" matches "Bàn làm việc gỗ sồi 140cm").
 */
export function matchesSearch(
  query: string,
  ...candidates: ReadonlyArray<string | number | null | undefined>
): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;
  if (candidates.length === 0) return false;
  let haystack = '';
  for (const val of candidates) {
    if (val === null || val === undefined || val === '') continue;
    const folded = foldVietnamese(String(val));
    if (folded) haystack += ` ${folded}`;
  }
  if (!haystack) return false;
  return tokens.every((tok) => haystack.includes(tok));
}

/**
 * Builds a flat, linear-time MongoDB/JS regex pattern that matches both accented and
 * unaccented Vietnamese text regardless of whether the user typed diacritics or not.
 */
export function buildDiacriticRegexPattern(input: string, maxLength = 100): string {
  const folded = foldVietnamese(input).slice(0, maxLength);
  if (!folded) return '';
  let pattern = '';
  for (const ch of folded) {
    const group = VIETNAMESE_CHAR_GROUPS[ch];
    if (group) {
      pattern += `[${group}]`;
    } else if (ch === ' ') {
      pattern += '\\s+';
    } else {
      pattern += escapeRegex(ch);
    }
  }
  return pattern;
}

export function buildDiacriticRegex(input: string, maxLength = 100): RegExp | null {
  const pattern = buildDiacriticRegexPattern(input, maxLength);
  if (!pattern) return null;
  return new RegExp(pattern, 'i');
}

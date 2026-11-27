const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'code',
  'pre',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'div',
  'span',
]);

/**
 * Sanitizes rich-text HTML by stripping disallowed tags, event handler attributes,
 * and unsafe URL protocols (javascript:, data:, vbscript:).
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return '';

  // Remove script/style/iframe/object/embed blocks iteratively to block nested bypasses
  let clean = input;
  for (let pass = 0; pass < 5; pass++) {
    const next = clean
      .replace(/<(script|style|iframe|object|embed|form|meta|link|base)[\s\S]*?<\/\1>/gi, '')
      .replace(/<(script|style|iframe|object|embed|form|meta|link|base)[^>]*\/?>/gi, '');
    if (next === clean) break;
    clean = next;
  }

  // Filter tags and attributes
  clean = clean.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (match, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }

    const isClosing = match.startsWith('</');
    if (isClosing) {
      return `</${tag}>`;
    }

    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim();
      const isSafeRelative = href.startsWith('/') && !href.startsWith('//');
      if (/^https?:\/\//i.test(href) || isSafeRelative || href.startsWith('#')) {
        const safeHref = href.replace(/"/g, '&quot;');
        return `<a href="${safeHref}" rel="noopener noreferrer" target="_blank">`;
      }
      return '<a>';
    }

    return `<${tag}>`;
  });

  return clean;
}

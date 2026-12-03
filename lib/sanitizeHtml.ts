const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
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
  'img',
  'figure',
  'figcaption',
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

function extractAttr(rawAttrs: string, attrName: string): string {
  const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i');
  const m = rawAttrs.match(regex);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
}

function isSafeHttpOrRelativeUrl(url: string): boolean {
  const isSafeRelative = url.startsWith('/') && !url.startsWith('//');
  return /^https?:\/\//i.test(url) || isSafeRelative;
}

function isSafeYouTubeEmbedUrl(url: string): boolean {
  return /^https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/embed\/[a-zA-Z0-9_-]{6,32}(?:\?[^\s"'<>]*)?$/i.test(
    url
  );
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Sanitizes rich-text HTML by stripping HTML comments, disallowed tags, event handler attributes,
 * and unsafe URL protocols (javascript:, data:, vbscript:), while allowing safe images
 * and YouTube embed iframes.
 */
export function sanitizeRichHtml(input: string): string {
  if (!input) return '';

  // Strip HTML comments before parsing tags
  let clean = input.replace(/<!--[\s\S]*?-->/g, '');

  // Remove dangerous tags (preserving safe YouTube embed iframes by replacing them temporarily)
  const preservedEmbeds: string[] = [];
  clean = clean.replace(
    /<iframe\b([^>]*)>(?:[\s\S]*?<\/iframe>)?/gi,
    (_full, attrs: string) => {
      const src = extractAttr(attrs, 'src');
      if (isSafeYouTubeEmbedUrl(src)) {
        const idx = preservedEmbeds.length;
        const safeSrc = escapeAttr(src);
        preservedEmbeds.push(
          `<iframe src="${safeSrc}" title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy" class="aspect-video w-full rounded-lg border-0"></iframe>`
        );
        return `__TM_YT_EMBED_${idx}__`;
      }
      return '';
    }
  );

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
      const href = extractAttr(rawAttrs, 'href');
      if (isSafeHttpOrRelativeUrl(href) || href.startsWith('#')) {
        const safeHref = escapeAttr(href);
        return `<a href="${safeHref}" rel="noopener noreferrer" target="_blank">`;
      }
      if (/^mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\?[^\s"'<>]*)?$/i.test(href) || /^tel:[+\d().\-\s]{3,28}$/i.test(href)) {
        const safeHref = escapeAttr(href);
        return `<a href="${safeHref}">`;
      }
      return '<a>';
    }

    if (tag === 'img') {
      const src = extractAttr(rawAttrs, 'src');
      if (!isSafeHttpOrRelativeUrl(src)) return '';
      const alt = escapeAttr(extractAttr(rawAttrs, 'alt'));
      const safeSrc = escapeAttr(src);
      return `<img src="${safeSrc}" alt="${alt}" loading="lazy" class="max-w-full rounded-lg" />`;
    }

    if (tag === 'hr') {
      return '<hr />';
    }

    return `<${tag}>`;
  });

  for (let i = 0; i < preservedEmbeds.length; i++) {
    clean = clean.replace(`__TM_YT_EMBED_${i}__`, () => preservedEmbeds[i]);
  }

  return clean;
}

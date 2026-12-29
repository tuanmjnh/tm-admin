/**
 * Safe client/server helpers to resolve Video / Audio / Iframe / External Link URLs
 * into embeddable players without allowing unsafe schemes (`javascript:`, `data:`, etc.).
 */

export type PostMediaType = 'video' | 'audio' | 'iframe';

export type MediaEmbedProvider =
  | 'youtube'
  | 'vimeo'
  | 'spotify'
  | 'soundcloud'
  | 'direct'
  | 'iframe'
  | 'invalid';

export interface ResolvedMediaEmbed {
  kind: 'video' | 'audio' | 'iframe' | 'invalid';
  provider: MediaEmbedProvider;
  embedUrl: string;
  originalUrl: string;
  hostname: string;
  compact: boolean;
  thumbnailUrl?: string;
}

const VIDEO_EXT_RE = /\.(mp4|webm|ogv|mov|m4v)(?:$|[?#])/i;
const AUDIO_EXT_RE = /\.(mp3|wav|ogg|oga|m4a|flac|aac|opus)(?:$|[?#])/i;

/**
 * Allows only `https://`, `http://`, or single-leading-slash relative paths.
 * Rejects protocol-relative URLs (`//evil.com`) and dangerous schemes.
 */
export function sanitizeSafeMediaUrl(raw: string | undefined | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSafeHttpUrl(raw: string | undefined | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractUrlHostname(raw: string | undefined | null): string {
  const safe = sanitizeSafeHttpUrl(raw);
  if (!safe) return '';
  try {
    return new URL(safe).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function parseYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v') ?? '';
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
      return /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1]) ? parts[1] : null;
    }
  }
  return null;
}

function parseVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'player.vimeo.com') {
    const match = url.pathname.match(/^\/video\/(\d{5,15})/);
    return match ? match[1] : null;
  }
  if (host === 'vimeo.com') {
    const match = url.pathname.match(/^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d{5,15})/);
    return match ? match[1] : null;
  }
  return null;
}

function parseSpotifyEmbedUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'open.spotify.com') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  // Support optional /intl-xx prefix
  const offset = parts[0]?.startsWith('intl-') ? 1 : 0;
  if (parts[offset] === 'embed' && parts[offset + 1] && parts[offset + 2]) {
    const type = parts[offset + 1];
    const id = parts[offset + 2];
    if (/^(track|episode|show|album|playlist)$/.test(type) && /^[a-zA-Z0-9]{10,40}$/.test(id)) {
      return `https://open.spotify.com/embed/${type}/${id}`;
    }
  }
  const type = parts[offset];
  const id = parts[offset + 1];
  if (
    type &&
    id &&
    /^(track|episode|show|album|playlist)$/.test(type) &&
    /^[a-zA-Z0-9]{10,40}$/.test(id)
  ) {
    return `https://open.spotify.com/embed/${type}/${id}`;
  }
  return null;
}

function parseSoundCloudEmbedUrl(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'w.soundcloud.com' && url.pathname.startsWith('/player')) {
    return url.toString();
  }
  if (host === 'soundcloud.com' && url.pathname.split('/').filter(Boolean).length >= 2) {
    return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&color=%236366f1&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`;
  }
  return null;
}

/**
 * Resolves a stored post media entry into a safe player specification for direct
 * inline playback (`<video>`, `<audio>`, or sandboxed HTTPS `<iframe>`).
 */
export function resolveMediaEmbed(
  rawUrl: string | undefined | null,
  declaredType: PostMediaType = 'video'
): ResolvedMediaEmbed {
  const safeUrl = sanitizeSafeMediaUrl(rawUrl);
  if (!safeUrl) {
    return {
      kind: 'invalid',
      provider: 'invalid',
      embedUrl: '',
      originalUrl: (rawUrl ?? '').trim(),
      hostname: '',
      compact: false,
    };
  }

  // Relative media file served from same origin (e.g. /uploads/... or /api/media/...)
  if (safeUrl.startsWith('/')) {
    const isAudio =
      declaredType === 'audio' || (declaredType !== 'video' && AUDIO_EXT_RE.test(safeUrl));
    const isVideo =
      declaredType === 'video' || (declaredType !== 'audio' && VIDEO_EXT_RE.test(safeUrl));
    if (isAudio && !VIDEO_EXT_RE.test(safeUrl)) {
      return {
        kind: 'audio',
        provider: 'direct',
        embedUrl: safeUrl,
        originalUrl: safeUrl,
        hostname: '',
        compact: true,
      };
    }
    if (isVideo) {
      return {
        kind: 'video',
        provider: 'direct',
        embedUrl: safeUrl,
        originalUrl: safeUrl,
        hostname: '',
        compact: false,
      };
    }
  }

  let parsed: URL | null = null;
  try {
    parsed = new URL(safeUrl);
  } catch {
    parsed = null;
  }

  const hostname = parsed ? parsed.hostname.replace(/^www\./i, '') : '';

  if (parsed) {
    const ytId = parseYouTubeId(parsed);
    if (ytId) {
      return {
        kind: 'iframe',
        provider: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
        originalUrl: safeUrl,
        hostname,
        compact: false,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      };
    }

    const vimeoId = parseVimeoId(parsed);
    if (vimeoId) {
      return {
        kind: 'iframe',
        provider: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
        originalUrl: safeUrl,
        hostname,
        compact: false,
      };
    }

    const spotifyEmbed = parseSpotifyEmbedUrl(parsed);
    if (spotifyEmbed) {
      return {
        kind: 'iframe',
        provider: 'spotify',
        embedUrl: spotifyEmbed,
        originalUrl: safeUrl,
        hostname,
        compact: true,
      };
    }

    const soundCloudEmbed = parseSoundCloudEmbedUrl(parsed);
    if (soundCloudEmbed) {
      return {
        kind: 'iframe',
        provider: 'soundcloud',
        embedUrl: soundCloudEmbed,
        originalUrl: safeUrl,
        hostname,
        compact: true,
      };
    }
  }

  if (AUDIO_EXT_RE.test(safeUrl) || (declaredType === 'audio' && !VIDEO_EXT_RE.test(safeUrl))) {
    return {
      kind: 'audio',
      provider: 'direct',
      embedUrl: safeUrl,
      originalUrl: safeUrl,
      hostname,
      compact: true,
    };
  }

  if (VIDEO_EXT_RE.test(safeUrl) || (declaredType === 'video' && parsed)) {
    return {
      kind: 'video',
      provider: 'direct',
      embedUrl: safeUrl,
      originalUrl: safeUrl,
      hostname,
      compact: false,
    };
  }

  if (declaredType === 'iframe' && parsed && parsed.protocol === 'https:') {
    return {
      kind: 'iframe',
      provider: 'iframe',
      embedUrl: safeUrl,
      originalUrl: safeUrl,
      hostname,
      compact: false,
    };
  }

  return {
    kind: 'invalid',
    provider: 'invalid',
    embedUrl: '',
    originalUrl: safeUrl,
    hostname,
    compact: false,
  };
}

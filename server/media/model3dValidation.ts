/**
 * Strict binary/container validators for 3D media uploads (`.glb`, `.gltf`, `.usdz`).
 * Pure Node/Buffer module so both server storage drivers and unit tests can validate directly.
 */

const DANGEROUS_ARCHIVE_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.svg',
  '.xml',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.jsx',
  '.tsx',
  '.php',
  '.asp',
  '.aspx',
  '.jsp',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.sh',
  '.bash',
  '.zsh',
  '.bat',
  '.cmd',
  '.ps1',
  '.vbs',
  '.jar',
]);

const SAFE_DATA_URI_PREFIXES = [
  'data:application/octet-stream;base64,',
  'data:application/gltf-buffer;base64,',
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/ktx2;base64,',
];

function isBlockedPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::'
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (host.includes(':')) {
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:169.254.') ||
      host.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }
  return false;
}

export function isSafeGltfResourceUri(uri: unknown): { ok: true } | { ok: false; reason: string } {
  if (typeof uri !== 'string') return { ok: true };
  const trimmed = uri.trim();
  if (!trimmed) return { ok: true };

  const lower = trimmed.toLowerCase();

  // Reject dangerous schemes outright
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('ftp:') ||
    lower.startsWith('blob:')
  ) {
    return { ok: false, reason: 'Disallowed URI scheme inside glTF document' };
  }

  // Validate data: URIs against explicit safe binary/image prefixes (rejects data:text/html, data:image/svg+xml, etc.)
  if (lower.startsWith('data:')) {
    const allowed = SAFE_DATA_URI_PREFIXES.some((prefix) => lower.startsWith(prefix));
    if (!allowed) {
      return { ok: false, reason: 'Disallowed data URI MIME type inside glTF document' };
    }
    return { ok: true };
  }

  // Reject path traversal or backslashes
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return { ok: false, reason: 'Path traversal or unsafe characters in glTF URI' };
  }

  // External HTTP(S) URIs must be strict HTTPS and public (non-private/non-localhost)
  if (lower.startsWith('http://')) {
    return { ok: false, reason: 'Insecure http:// external URI in glTF is not allowed' };
  }
  if (lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.username || parsed.password || isBlockedPrivateHost(parsed.hostname)) {
        return { ok: false, reason: 'Blocked private/internal host in glTF URI' };
      }
      return { ok: true };
    } catch {
      return { ok: false, reason: 'Malformed external URI in glTF document' };
    }
  }

  // Reject protocol-relative or other unknown schemes (e.g. //evil.com, custom:)
  if (trimmed.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return { ok: false, reason: 'Unsupported URI scheme in glTF document' };
  }

  // Reject leading slash absolute filesystem paths
  if (trimmed.startsWith('/')) {
    return { ok: false, reason: 'Absolute path URI in glTF is not allowed' };
  }

  return { ok: true };
}

function validateGltfJsonStructure(
  parsed: unknown
): { ok: true } | { ok: false; reason: string } {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'glTF payload must be a JSON object' };
  }
  const obj = parsed as Record<string, unknown>;
  const asset = obj.asset as Record<string, unknown> | undefined;
  const version = typeof asset?.version === 'string' ? asset.version.trim() : '';
  if (!version.startsWith('2')) {
    return { ok: false, reason: 'Only glTF 2.x assets are supported' };
  }

  const checkUriList = (list: unknown): { ok: true } | { ok: false; reason: string } => {
    if (!Array.isArray(list)) return { ok: true };
    for (const item of list) {
      if (item && typeof item === 'object' && 'uri' in item) {
        const res = isSafeGltfResourceUri((item as Record<string, unknown>).uri);
        if (!res.ok) return res;
      }
    }
    return { ok: true };
  };

  const buffersCheck = checkUriList(obj.buffers);
  if (!buffersCheck.ok) return buffersCheck;
  const imagesCheck = checkUriList(obj.images);
  if (!imagesCheck.ok) return imagesCheck;

  return { ok: true };
}

/**
 * Validates a binary glTF 2.0 (.glb) buffer:
 * - 12-byte header: magic `glTF` (0x46546C67), version === 2, totalLength === buffer.length
 * - First chunk: 8-byte header with type `JSON` (0x4E4F534A) + valid glTF 2.x JSON structure
 * - Subsequent chunks (if any): bounds-checked within totalLength
 */
export function validateGlbBuffer(
  buffer: Buffer
): { ok: true; byteLength: number } | { ok: false; reason: string } {
  if (!buffer || buffer.length < 20) {
    return { ok: false, reason: 'GLB file is too small to contain a valid header' };
  }

  const magic = buffer.readUInt32LE(0);
  if (magic !== 0x46546c67) {
    return { ok: false, reason: 'Invalid GLB magic header (expected glTF)' };
  }

  const version = buffer.readUInt32LE(4);
  if (version !== 2) {
    return { ok: false, reason: `Unsupported GLB version (${version}); expected 2` };
  }

  const declaredLength = buffer.readUInt32LE(8);
  if (declaredLength < 20 || declaredLength > buffer.length || declaredLength !== buffer.length) {
    return { ok: false, reason: 'GLB declared byte length does not match file size' };
  }

  const chunk0Length = buffer.readUInt32LE(12);
  const chunk0Type = buffer.readUInt32LE(16);
  if (chunk0Type !== 0x4e4f534a) {
    return { ok: false, reason: 'First GLB chunk must be JSON' };
  }
  if (chunk0Length === 0 || 20 + chunk0Length > declaredLength) {
    return { ok: false, reason: 'GLB JSON chunk length exceeds file boundary' };
  }

  const jsonBytes = buffer.subarray(20, 20 + chunk0Length);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonBytes.toString('utf8').replace(/\0+$/, '').trim());
  } catch {
    return { ok: false, reason: 'GLB JSON chunk is not valid JSON' };
  }

  const structCheck = validateGltfJsonStructure(parsed);
  if (!structCheck.ok) return structCheck;

  // Walk any remaining chunks to verify structural bounds
  let offset = 20 + chunk0Length;
  while (offset < declaredLength) {
    if (offset + 8 > declaredLength) {
      return { ok: false, reason: 'Truncated GLB chunk header' };
    }
    const chunkLen = buffer.readUInt32LE(offset);
    if (offset + 8 + chunkLen > declaredLength) {
      return { ok: false, reason: 'GLB chunk length exceeds file boundary' };
    }
    offset += 8 + chunkLen;
  }

  return { ok: true, byteLength: buffer.length };
}

/**
 * Validates a JSON glTF 2.0 (.gltf) file buffer.
 */
export function validateGltfJsonBuffer(
  buffer: Buffer
): { ok: true; byteLength: number } | { ok: false; reason: string } {
  if (!buffer || buffer.length < 16) {
    return { ok: false, reason: 'glTF JSON file is empty or truncated' };
  }

  const head = buffer.subarray(0, Math.min(64, buffer.length)).toString('utf8').trimStart();
  if (!head.startsWith('{')) {
    return { ok: false, reason: 'glTF JSON must start with a JSON object' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(buffer.toString('utf8'));
  } catch {
    return { ok: false, reason: 'Invalid JSON syntax in glTF file' };
  }

  const structCheck = validateGltfJsonStructure(parsed);
  if (!structCheck.ok) return structCheck;

  return { ok: true, byteLength: buffer.length };
}

function getLowerExtension(entryName: string): string {
  const base = entryName.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot).toLowerCase() : '';
}

function validateZipEntryName(entryName: string): { ok: true } | { ok: false; reason: string } {
  if (!entryName || entryName.length > 512) {
    return { ok: false, reason: 'Invalid entry name in USDZ archive' };
  }
  if (
    entryName.includes('\0') ||
    entryName.includes('\\') ||
    entryName.startsWith('/') ||
    entryName.split('/').some((seg) => seg === '..')
  ) {
    return { ok: false, reason: 'Unsafe path traversal inside USDZ archive' };
  }
  const ext = getLowerExtension(entryName);
  if (ext && DANGEROUS_ARCHIVE_EXTENSIONS.has(ext)) {
    return { ok: false, reason: `Disallowed active file (${ext}) inside USDZ archive` };
  }
  return { ok: true };
}

/**
 * Validates an Apple AR Quick Look USDZ (.usdz) uncompressed ZIP archive:
 * - Must begin with ZIP local file header `PK\x03\x04`
 * - Parses Central Directory (or Local File Headers fallback), rejects zip bombs (>2000 entries),
 *   rejects path traversal and active executable/HTML/JS/SVG files
 * - Requires at least one `.usd`, `.usda`, or `.usdc` entry
 */
export function validateUsdzBuffer(
  buffer: Buffer
): { ok: true; byteLength: number; entries: string[] } | { ok: false; reason: string } {
  if (!buffer || buffer.length < 30) {
    return { ok: false, reason: 'USDZ archive is too small' };
  }
  // ZIP local file header signature: 0x04034b50 ("PK\x03\x04")
  if (buffer.readUInt32LE(0) !== 0x04034b50) {
    return { ok: false, reason: 'Invalid USDZ container signature (expected ZIP PK header)' };
  }

  const entries: string[] = [];
  const MAX_ENTRIES = 2000;

  // Prefer End of Central Directory (EOCD: 0x06054b50) scan from the tail (up to 65KB comment)
  const searchStart = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= searchStart; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset >= 0) {
    const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

    if (totalEntries === 0 || totalEntries > MAX_ENTRIES) {
      return { ok: false, reason: 'USDZ archive entry count is empty or exceeds safety limit' };
    }
    if (cdOffset + cdSize > buffer.length) {
      return { ok: false, reason: 'USDZ central directory exceeds archive bounds' };
    }

    let offset = cdOffset;
    for (let i = 0; i < totalEntries; i++) {
      if (offset + 46 > cdOffset + cdSize) {
        return { ok: false, reason: 'Truncated USDZ central directory header' };
      }
      if (buffer.readUInt32LE(offset) !== 0x02014b50) {
        return { ok: false, reason: 'Corrupted USDZ central directory signature' };
      }
      const nameLen = buffer.readUInt16LE(offset + 28);
      const extraLen = buffer.readUInt16LE(offset + 30);
      const commentLen = buffer.readUInt16LE(offset + 32);
      const headerEnd = offset + 46 + nameLen + extraLen + commentLen;
      if (headerEnd > cdOffset + cdSize) {
        return { ok: false, reason: 'USDZ central directory entry exceeds bounds' };
      }
      const entryName = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
      const nameCheck = validateZipEntryName(entryName);
      if (!nameCheck.ok) return nameCheck;
      entries.push(entryName);
      offset = headerEnd;
    }
  } else {
    // Fallback: walk sequential Local File Headers (standard for minimal uncompressed USDZ)
    let offset = 0;
    while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
      if (entries.length >= MAX_ENTRIES) {
        return { ok: false, reason: 'USDZ archive exceeds entry count limit' };
      }
      const compSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const dataStart = offset + 30 + nameLen + extraLen;
      if (dataStart > buffer.length || dataStart + compSize > buffer.length) {
        return { ok: false, reason: 'USDZ local file entry exceeds archive bounds' };
      }
      const entryName = buffer.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
      const nameCheck = validateZipEntryName(entryName);
      if (!nameCheck.ok) return nameCheck;
      entries.push(entryName);
      offset = dataStart + compSize;
    }
  }

  const hasUsdPayload = entries.some((name) => {
    const ext = getLowerExtension(name);
    return ext === '.usd' || ext === '.usda' || ext === '.usdc';
  });

  if (!hasUsdPayload) {
    return { ok: false, reason: 'USDZ archive must contain at least one .usd, .usda, or .usdc file' };
  }

  return { ok: true, byteLength: buffer.length, entries };
}

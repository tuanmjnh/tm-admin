import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const TENANT_CODE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SOURCE_LOGO_FILES = ['logo.svg', 'logo.png', 'logo.webp', 'logo.jpg', 'logo.jpeg'];
export const SUPPORTED_LOGO_EXTS = new Set(['.svg', '.png', '.webp', '.jpg', '.jpeg']);

export const DEFAULT_BRAND_META = {
  name: 'TM-Admin',
  shortName: 'TM-Admin',
  tagline: 'Quản trị doanh nghiệp & nội dung tập trung',
  description:
    'Hệ thống quản trị doanh nghiệp, bán hàng POS, kho vận và nội dung đa ngôn ngữ tập trung.',
  primaryColor: '#4f46e5',
  accentColor: '#38bdf8',
  backgroundColor: '#0b101d',
  themeColor: '#0b101d',
  gradientFrom: '#0f172a',
  gradientTo: '#312e81',
  monogram: 'TM',
};

export const REQUIRED_TENANT_ICON_FILES = [
  'apple-touch-icon.png',
  'pwa-192.png',
  'pwa-384.png',
  'pwa-512.png',
  'pwa-maskable-192.png',
  'pwa-maskable-512.png',
  'favicon.ico',
  'favicon.svg',
];

let cachedSharpPromise = null;
async function getSharp() {
  if (!cachedSharpPromise) {
    cachedSharpPromise = import('sharp')
      .then((mod) => mod.default || mod)
      .catch(() => null);
  }
  return cachedSharpPromise;
}

export function getTenantsBaseDir(rootDir = process.cwd()) {
  return path.resolve(rootDir, 'public', 'tenants');
}

export function normalizeTenantCode(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || 'default';
}

export function isValidTenantCode(code) {
  return (
    typeof code === 'string' &&
    code.length > 0 &&
    code.length <= 48 &&
    TENANT_CODE_PATTERN.test(code)
  );
}

export function parseCliArgs(argv) {
  const flags = {};
  const positionals = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') continue;
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      flags[key] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { flags, positionals };
}

/**
 * Resolves tenant folder candidates from TM_TENANT_CODE / TENANT_ID with suffix stripping.
 * Checks <cleanId>, then stripped (-admin|-cms|-website|-web), then falls back to 'default'.
 */
export function resolveTenantDirName(rootDir = process.cwd(), env = process.env, explicitTenant) {
  const baseDir = getTenantsBaseDir(rootDir);
  const raw = explicitTenant ?? env.TM_TENANT_CODE ?? env.TENANT_ID ?? 'default';
  const cleanId = String(raw || 'default').trim().toLowerCase();

  if (!isValidTenantCode(cleanId)) {
    return { tenantCode: 'default', requestedCode: cleanId || 'default', valid: false, isFallback: true };
  }

  const stripped = cleanId.replace(/-(admin|cms|website|web)$/, '');
  const candidates = stripped && stripped !== cleanId ? [cleanId, stripped] : [cleanId];

  for (const candidate of candidates) {
    const candidateDir = path.resolve(baseDir, candidate);
    if (!candidateDir.startsWith(baseDir + path.sep)) continue;
    try {
      if (fs.existsSync(candidateDir) && fs.statSync(candidateDir).isDirectory()) {
        return {
          tenantCode: candidate,
          requestedCode: cleanId,
          valid: true,
          isFallback: false,
        };
      }
    } catch {
      // Ignore stat error and continue
    }
  }

  return {
    tenantCode: 'default',
    requestedCode: cleanId,
    valid: true,
    isFallback: cleanId !== 'default',
  };
}

export function listTenantCodes(rootDir = process.cwd()) {
  const baseDir = getTenantsBaseDir(rootDir);
  if (!fs.existsSync(baseDir)) return ['default'];

  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  const codes = entries
    .filter((entry) => entry.isDirectory() && isValidTenantCode(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => {
      if (a === 'default') return -1;
      if (b === 'default') return 1;
      return a.localeCompare(b);
    });

  return codes.length > 0 ? codes : ['default'];
}

export function readTenantBrandJson(rootDir, tenantCode) {
  if (!isValidTenantCode(tenantCode)) return {};
  const filePath = path.resolve(getTenantsBaseDir(rootDir), tenantCode, 'brand.json');
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function resolveTenantBrandConfig(rootDir = process.cwd(), tenantCode = 'default', env = process.env, overrides = {}) {
  const defaultJson = readTenantBrandJson(rootDir, 'default');
  const tenantJson = tenantCode !== 'default' ? readTenantBrandJson(rootDir, tenantCode) : {};

  const cleanOverrides = Object.fromEntries(
    Object.entries(overrides || {}).filter(([, val]) => val !== undefined && val !== null && val !== '')
  );

  const envBrand = {
    ...(env.TM_BRAND_NAME ? { name: env.TM_BRAND_NAME } : {}),
    ...(env.TM_BRAND_SHORT_NAME ? { shortName: env.TM_BRAND_SHORT_NAME } : {}),
    ...(env.TM_BRAND_TAGLINE ? { tagline: env.TM_BRAND_TAGLINE } : {}),
    ...(env.TM_BRAND_DESCRIPTION ? { description: env.TM_BRAND_DESCRIPTION } : {}),
    ...(env.TM_PRIMARY_COLOR ? { primaryColor: env.TM_PRIMARY_COLOR } : {}),
    ...(env.TM_ACCENT_COLOR ? { accentColor: env.TM_ACCENT_COLOR } : {}),
    ...(env.TM_BG_COLOR ? { backgroundColor: env.TM_BG_COLOR } : {}),
    ...(env.TM_THEME_COLOR ? { themeColor: env.TM_THEME_COLOR } : {}),
    ...(env.TM_GRADIENT_FROM ? { gradientFrom: env.TM_GRADIENT_FROM } : {}),
    ...(env.TM_GRADIENT_TO ? { gradientTo: env.TM_GRADIENT_TO } : {}),
    ...(env.TM_BRAND_MONOGRAM ? { monogram: String(env.TM_BRAND_MONOGRAM).toUpperCase().slice(0, 3) } : {}),
  };

  return {
    ...DEFAULT_BRAND_META,
    ...defaultJson,
    ...tenantJson,
    ...envBrand,
    ...cleanOverrides,
  };
}

/**
 * Parses dotenv file content cleanly into a plain object without mutating process.env.
 */
export function parseDotEnv(content) {
  const out = {};
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim().replace(/^export\s+/, '');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
      value = value.replace(/\\n/g, '\n');
    } else {
      const commentIdx = value.indexOf(' #');
      if (commentIdx !== -1) value = value.slice(0, commentIdx).trim();
    }
    out[key] = value;
  }
  return out;
}

/**
 * Builds an isolated env dictionary for a specific tenant:
 * shell/baseEnv wins over tenant file overrides, while `.env.<tenant>` wins over `.env.local` and `.env`.
 */
export function buildTenantProcessEnv(rootDir = process.cwd(), tenantCode = 'default', baseEnv = process.env) {
  const candidateFiles = [
    path.join(rootDir, '.env'),
    path.join(rootDir, '.env.local'),
  ];

  const cleanCode = normalizeTenantCode(tenantCode);
  const stripped = cleanCode.replace(/-(admin|cms|website|web)$/, '');
  if (stripped && stripped !== cleanCode) {
    candidateFiles.push(path.join(rootDir, `.env.${stripped}`));
  }
  candidateFiles.push(path.join(rootDir, `.env.${cleanCode}`));

  const mergedFromFiles = {};
  const loadedFiles = [];

  for (const filePath of candidateFiles) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = parseDotEnv(fs.readFileSync(filePath, 'utf8'));
      Object.assign(mergedFromFiles, parsed);
      loadedFiles.push(path.basename(filePath));
    } catch {
      // Ignore unreadable env file
    }
  }

  const finalEnv = {
    ...mergedFromFiles,
    ...baseEnv,
    TM_TENANT_CODE: cleanCode,
    TENANT_ID: cleanCode,
  };

  return { env: finalEnv, loadedFiles };
}

/**
 * Strictly resolves the source logo file for a tenant:
 * 1. Explicit `--logo <path>` if provided
 * 2. Tenant folder `public/tenants/<tenantCode>/`: STRICT priority `logo.svg` -> `logo.png` -> `logo.webp` -> `logo.jpg` -> `logo.jpeg`
 * 3. Default folder `public/tenants/default/` in the same strict priority (`logo.svg` -> `logo.png` -> ...)
 */
export function resolveTenantSourceLogo(rootDir = process.cwd(), tenantCode = 'default', explicitLogoPath) {
  if (explicitLogoPath && typeof explicitLogoPath === 'string') {
    const abs = path.isAbsolute(explicitLogoPath)
      ? explicitLogoPath
      : path.resolve(rootDir, explicitLogoPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Không tìm thấy file logo đầu vào: ${explicitLogoPath}`);
    }
    const ext = path.extname(abs).toLowerCase();
    if (!SUPPORTED_LOGO_EXTS.has(ext)) {
      throw new Error(
        `Định dạng logo "${ext}" không được hỗ trợ. Chỉ chấp nhận: ${Array.from(SUPPORTED_LOGO_EXTS).join(', ')}`
      );
    }
    return {
      sourcePath: abs,
      filename: path.basename(abs),
      ext,
      kind: ext === '.svg' ? 'svg' : 'raster',
      origin: 'explicit',
      fromTenant: tenantCode,
    };
  }

  const baseDir = getTenantsBaseDir(rootDir);
  const dirsToCheck =
    tenantCode !== 'default'
      ? [
          { code: tenantCode, dir: path.resolve(baseDir, tenantCode), origin: 'tenant' },
          { code: 'default', dir: path.resolve(baseDir, 'default'), origin: 'default-fallback' },
        ]
      : [{ code: 'default', dir: path.resolve(baseDir, 'default'), origin: 'tenant' }];

  for (const entry of dirsToCheck) {
    if (!fs.existsSync(entry.dir)) continue;
    for (const filename of SOURCE_LOGO_FILES) {
      const candidate = path.join(entry.dir, filename);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(filename).toLowerCase();
        return {
          sourcePath: candidate,
          filename,
          ext,
          kind: ext === '.svg' ? 'svg' : 'raster',
          origin: entry.origin,
          fromTenant: entry.code,
        };
      }
    }
  }

  return null;
}

// ============================================================================
// SVG & Pure-JS PNG fallback + Sharp Rasterizer + Multi-size ICO encoder
// ============================================================================

export function buildBrandSvg({
  gradientFrom = '#0f172a',
  gradientTo = '#312e81',
  accentColor = '#38bdf8',
} = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradientFrom}"/>
      <stop offset="100%" stop-color="${gradientTo}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#6366f1" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#6366f1" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <rect width="512" height="512" rx="116" fill="url(#glow)"/>
  <rect x="10" y="10" width="492" height="492" rx="106" stroke="#ffffff" stroke-opacity="0.12" stroke-width="2"/>
  <circle cx="256" cy="256" r="112" stroke="#e0e7ff" stroke-opacity="0.32" stroke-width="10"/>
  <g stroke="#ffffff" stroke-linecap="round">
    <line x1="256" y1="118" x2="256" y2="210" stroke-width="16"/>
    <line x1="256" y1="302" x2="256" y2="394" stroke-width="16"/>
    <line x1="118" y1="256" x2="210" y2="256" stroke-width="16"/>
    <line x1="302" y1="256" x2="394" y2="256" stroke-width="16"/>
    <line x1="186" y1="186" x2="220" y2="220" stroke-width="11" stroke-opacity="0.88"/>
    <line x1="292" y1="292" x2="326" y2="326" stroke-width="11" stroke-opacity="0.88"/>
    <line x1="326" y1="186" x2="292" y2="220" stroke-width="11" stroke-opacity="0.88"/>
    <line x1="220" y1="292" x2="186" y2="326" stroke-width="11" stroke-opacity="0.88"/>
  </g>
  <circle cx="256" cy="256" r="42" stroke="#ffffff" stroke-opacity="0.88" stroke-width="10"/>
  <circle cx="256" cy="256" r="20" fill="${accentColor}"/>
  <circle cx="256" cy="256" r="9" fill="#ffffff"/>
</svg>
`;
}

function hexToRgb(hex, fallback) {
  const clean = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function mixRgb(a, b, t) {
  const k = clamp(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function renderFallbackBrandPng(
  size,
  { maskable = false, fromRgb = [15, 23, 42], toRgb = [49, 46, 129], accentRgb = [56, 189, 248] } = {}
) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = maskable ? 0 : size * 0.22;
  const scale = maskable ? 0.68 : 0.84;
  const aa = 1.5 / size;
  const rayAngles = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (deg * Math.PI) / 180);

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;

    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      let alpha = 1;
      if (radius > 0) {
        const cx = Math.abs(x + 0.5 - size / 2) - (size / 2 - radius);
        const cy = Math.abs(y + 0.5 - size / 2) - (size / 2 - radius);
        const sdf = Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - radius;
        alpha = clamp(0.5 - sdf);
      }

      if (alpha <= 0.002) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const nx = ((x + 0.5) / size - 0.5) * 2;
      const ny = ((y + 0.5) / size - 0.5) * 2;
      const distCenter = Math.hypot(nx, ny);
      const gradT = (x + y) / (2 * size);
      let rgb = mixRgb(fromRgb, toRgb, gradT);
      const radialGlow = Math.exp(-distCenter * distCenter * 2.6) * 0.42;
      rgb = mixRgb(rgb, accentRgb, radialGlow * 0.45);
      rgb = mixRgb(rgb, [99, 102, 241], radialGlow * 0.55);

      if (!maskable) {
        const rimDist = Math.abs(Math.max(Math.abs(nx), Math.abs(ny)) - 0.93);
        const rimMask = clamp(1 - rimDist / 0.025) * 0.14;
        rgb = mixRgb(rgb, [255, 255, 255], rimMask);
      }

      const ux = nx / scale;
      const uy = ny / scale;
      const uDist = Math.hypot(ux, uy);
      const ringDist = Math.abs(uDist - 0.52);
      const ringAlpha = clamp(1 - (ringDist - 0.022) / (aa * 2.4)) * 0.35;
      rgb = mixRgb(rgb, [224, 231, 255], ringAlpha);

      let spokeMask = 0;
      for (let i = 0; i < rayAngles.length; i += 1) {
        const ang = rayAngles[i];
        const isMajor = i % 2 === 0;
        const rInner = isMajor ? 0.21 : 0.25;
        const rOuter = isMajor ? 0.64 : 0.46;
        const thickness = isMajor ? 0.036 : 0.024;
        const d = distToSegment(
          ux,
          uy,
          Math.cos(ang) * rInner,
          Math.sin(ang) * rInner,
          Math.cos(ang) * rOuter,
          Math.sin(ang) * rOuter
        );
        const m = clamp(1 - (d - thickness) / (aa * 2.6));
        if (m > spokeMask) spokeMask = m;
      }
      rgb = mixRgb(rgb, [255, 255, 255], spokeMask * 0.92);

      const coreRingDist = Math.abs(uDist - 0.19);
      const coreRingAlpha = clamp(1 - (coreRingDist - 0.02) / (aa * 2.2));
      rgb = mixRgb(rgb, [255, 255, 255], coreRingAlpha * 0.85);

      const coreDotAlpha = clamp(1 - (uDist - 0.095) / (aa * 2.2));
      rgb = mixRgb(rgb, accentRgb, coreDotAlpha * 0.85);
      const coreSpecAlpha = clamp(1 - (uDist - 0.045) / (aa * 2.0));
      rgb = mixRgb(rgb, [255, 255, 255], coreSpecAlpha);

      raw[idx] = Math.round(clamp(rgb[0], 0, 255));
      raw[idx + 1] = Math.round(clamp(rgb[1], 0, 255));
      raw[idx + 2] = Math.round(clamp(rgb[2], 0, 255));
      raw[idx + 3] = Math.round(alpha * 255);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Computes optimal SVG rasterization density from width/height/viewBox attributes
 * so even 24x24 or 1em SVGs render razor-sharp at 512px+.
 */
function computeSvgDensity(svgBuffer, targetSize) {
  const snippet = svgBuffer.toString('utf8', 0, Math.min(svgBuffer.length, 4096));
  let maxDim = 0;

  const viewBoxMatch = snippet.match(/viewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']/i);
  if (viewBoxMatch) {
    maxDim = Math.max(Number(viewBoxMatch[1]) || 0, Number(viewBoxMatch[2]) || 0);
  }

  const widthMatch = snippet.match(/\bwidth\s*=\s*["']\s*([0-9.]+)(px)?\s*["']/i);
  const heightMatch = snippet.match(/\bheight\s*=\s*["']\s*([0-9.]+)(px)?\s*["']/i);
  if (widthMatch && heightMatch) {
    const w = Number(widthMatch[1]) || 0;
    const h = Number(heightMatch[1]) || 0;
    if (w > 0 && h > 0) {
      maxDim = maxDim > 0 ? Math.min(maxDim, Math.max(w, h)) : Math.max(w, h);
    }
  }

  if (!maxDim || maxDim <= 0) maxDim = 64;
  return Math.min(2400, Math.max(144, Math.ceil((Math.max(targetSize, 512) / maxDim) * 72)));
}

/**
 * Builds a multi-resolution Microsoft .ICO binary containing PNG-compressed entries (16x16, 32x32, 48x48).
 */
export function buildMultiSizeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type = 1
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  const dataChunks = [];
  let offset = 6 + entries.length * 16;

  for (const { size, buffer } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4); // Color planes
    dir.writeUInt16LE(32, 6); // Bits per pixel
    dir.writeUInt32LE(buffer.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    dataChunks.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...dataChunks]);
}

async function rasterizeWithSharp(sharpMod, sourceBuffer, ext, size, options = {}) {
  const { paddingRatio = 0, backgroundHex = null } = options;
  const inputOptions =
    ext === '.svg'
      ? { density: computeSvgDensity(sourceBuffer, size) }
      : undefined;

  const innerSize = Math.max(1, Math.round(size * (1 - 2 * paddingRatio)));
  const padLeft = Math.floor((size - innerSize) / 2);
  const padRight = size - innerSize - padLeft;
  const padTop = Math.floor((size - innerSize) / 2);
  const padBottom = size - innerSize - padTop;

  const bgRgb = backgroundHex ? hexToRgb(backgroundHex, [11, 16, 29]) : null;
  const padBg = bgRgb
    ? { r: bgRgb[0], g: bgRgb[1], b: bgRgb[2], alpha: 1 }
    : { r: 0, g: 0, b: 0, alpha: 0 };

  let pipeline = sharpMod(sourceBuffer, inputOptions)
    .ensureAlpha()
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });

  if (padLeft > 0 || padRight > 0 || padTop > 0 || padBottom > 0) {
    pipeline = pipeline.extend({
      top: padTop,
      bottom: padBottom,
      left: padLeft,
      right: padRight,
      background: padBg,
    });
  }

  if (bgRgb) {
    pipeline = pipeline.flatten({ background: { r: bgRgb[0], g: bgRgb[1], b: bgRgb[2] } });
  }

  return pipeline.png({ compressionLevel: 9 }).toBuffer();
}

async function buildFaviconSvg(sharpMod, sourceBuffer, ext) {
  if (ext === '.svg') {
    return Buffer.isBuffer(sourceBuffer) ? sourceBuffer : Buffer.from(sourceBuffer, 'utf8');
  }
  const png128 = sharpMod
    ? await rasterizeWithSharp(sharpMod, sourceBuffer, ext, 128, { paddingRatio: 0 })
    : sourceBuffer;
  const b64 = png128.toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <image width="128" height="128" href="data:image/png;base64,${b64}"/>
</svg>
`;
  return Buffer.from(svg, 'utf8');
}

function shouldWriteTarget(targetPath, sourceMtimeMs, force) {
  if (force || !fs.existsSync(targetPath)) return true;
  if (!sourceMtimeMs) return false;
  try {
    return fs.statSync(targetPath).mtimeMs < sourceMtimeMs;
  } catch {
    return true;
  }
}

/**
 * Generates or updates a complete brand kit + PWA/Favicon suite under `public/tenants/<tenantCode>/`.
 * Strictly prioritizes `logo.svg` first, then `logo.png` (and fallback geometric SVG if neither exists).
 */
export async function generateTenantAssets({
  rootDir = process.cwd(),
  tenantCode = 'default',
  brandOverrides = {},
  logoPath = null,
  force = false,
  cleanSource = false,
  writeBrandJson = false,
  env = process.env,
}) {
  const cleanCode = normalizeTenantCode(tenantCode);
  if (!isValidTenantCode(cleanCode)) {
    throw new Error(`Mã tenant không hợp lệ: "${tenantCode}"`);
  }

  const tenantDir = path.resolve(getTenantsBaseDir(rootDir), cleanCode);
  fs.mkdirSync(tenantDir, { recursive: true });

  const brandJsonPath = path.join(tenantDir, 'brand.json');
  const existingBrand = readTenantBrandJson(rootDir, cleanCode);
  const brand = resolveTenantBrandConfig(rootDir, cleanCode, env, brandOverrides);

  const generatedFiles = [];
  const skippedFiles = [];
  const warnings = [];

  if (writeBrandJson || force || !fs.existsSync(brandJsonPath) || Object.keys(brandOverrides || {}).length > 0) {
    const mergedJson = { ...brand, ...existingBrand, ...brandOverrides };
    // Re-apply explicit overrides cleanly
    for (const [k, v] of Object.entries(brandOverrides || {})) {
      if (v !== undefined && v !== null && v !== '') {
        mergedJson[k] = v;
      }
    }
    if (!fs.existsSync(brandJsonPath) || writeBrandJson || Object.keys(brandOverrides || {}).length > 0) {
      fs.writeFileSync(brandJsonPath, JSON.stringify(mergedJson, null, 2) + '\n', 'utf8');
      generatedFiles.push('brand.json');
    } else {
      skippedFiles.push('brand.json');
    }
  } else {
    skippedFiles.push('brand.json');
  }

  let effectiveForce = Boolean(force);
  let activeSource = null;

  if (logoPath) {
    const explicit = resolveTenantSourceLogo(rootDir, cleanCode, logoPath);
    effectiveForce = true;

    if (cleanSource) {
      for (const f of SOURCE_LOGO_FILES) {
        const p = path.join(tenantDir, f);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    }

    const destLogoName = `logo${explicit.ext}`;
    const destLogoPath = path.join(tenantDir, destLogoName);
    if (path.resolve(explicit.sourcePath) !== path.resolve(destLogoPath)) {
      fs.copyFileSync(explicit.sourcePath, destLogoPath);
      generatedFiles.push(destLogoName);
    }

    if (explicit.ext !== '.svg' && fs.existsSync(path.join(tenantDir, 'logo.svg'))) {
      warnings.push(
        `[${cleanCode}] logo.svg đang tồn tại trong thư mục và sẽ được ưu tiên hơn ${destLogoName} khi chạy runtime (dùng --clean-source để xóa logo.svg cũ nếu muốn dùng ${destLogoName}).`
      );
    }

    activeSource = {
      ...explicit,
      sourcePath: destLogoPath,
      filename: destLogoName,
      origin: 'imported',
      fromTenant: cleanCode,
    };
  } else {
    // Check strictly within this tenant directory first: logo.svg -> logo.png -> ...
    for (const filename of SOURCE_LOGO_FILES) {
      const candidate = path.join(tenantDir, filename);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(filename).toLowerCase();
        activeSource = {
          sourcePath: candidate,
          filename,
          ext,
          kind: ext === '.svg' ? 'svg' : 'raster',
          origin: 'tenant',
          fromTenant: cleanCode,
        };
        break;
      }
    }

    // If tenant has no logo yet, synthesize geometric logo.svg
    if (!activeSource) {
      const defaultLogoSvg = buildBrandSvg(brand);
      const outLogoPath = path.join(tenantDir, 'logo.svg');
      fs.writeFileSync(outLogoPath, defaultLogoSvg, 'utf8');
      generatedFiles.push('logo.svg');
      activeSource = {
        sourcePath: outLogoPath,
        filename: 'logo.svg',
        ext: '.svg',
        kind: 'svg',
        origin: 'generated-fallback',
        fromTenant: cleanCode,
      };
    }
  }

  const sourceBuffer = fs.readFileSync(activeSource.sourcePath);
  const sourceMtimeMs = fs.statSync(activeSource.sourcePath).mtimeMs;
  const sharpMod = await getSharp();

  const fromRgb = hexToRgb(brand.gradientFrom, [15, 23, 42]);
  const toRgb = hexToRgb(brand.gradientTo, [49, 46, 129]);
  const accentRgb = hexToRgb(brand.accentColor, [56, 189, 248]);

  const makePng = async (size, { maskable = false, paddingRatio = 0 } = {}) => {
    if (sharpMod) {
      return rasterizeWithSharp(sharpMod, sourceBuffer, activeSource.ext, size, {
        paddingRatio,
        backgroundHex: maskable ? brand.backgroundColor : null,
      });
    }
    return renderFallbackBrandPng(size, { maskable, fromRgb, toRgb, accentRgb });
  };

  const pngSpecs = [
    { file: 'apple-touch-icon.png', size: 180, maskable: false, paddingRatio: 0.04 },
    { file: 'pwa-192.png', size: 192, maskable: false, paddingRatio: 0.04 },
    { file: 'pwa-384.png', size: 384, maskable: false, paddingRatio: 0.04 },
    { file: 'pwa-512.png', size: 512, maskable: false, paddingRatio: 0.04 },
    { file: 'pwa-maskable-192.png', size: 192, maskable: true, paddingRatio: 0.16 },
    { file: 'pwa-maskable-512.png', size: 512, maskable: true, paddingRatio: 0.16 },
  ];

  for (const spec of pngSpecs) {
    const outPath = path.join(tenantDir, spec.file);
    if (!shouldWriteTarget(outPath, sourceMtimeMs, effectiveForce)) {
      skippedFiles.push(spec.file);
      continue;
    }
    const buf = await makePng(spec.size, {
      maskable: spec.maskable,
      paddingRatio: spec.paddingRatio,
    });
    fs.writeFileSync(outPath, buf);
    generatedFiles.push(spec.file);
  }

  // Multi-size favicon.ico (16, 32, 48)
  const faviconIcoPath = path.join(tenantDir, 'favicon.ico');
  if (shouldWriteTarget(faviconIcoPath, sourceMtimeMs, effectiveForce)) {
    const icoEntries = await Promise.all(
      [16, 32, 48].map(async (sz) => ({
        size: sz,
        buffer: await makePng(sz, { maskable: false, paddingRatio: 0 }),
      }))
    );
    fs.writeFileSync(faviconIcoPath, buildMultiSizeIco(icoEntries));
    generatedFiles.push('favicon.ico');
  } else {
    skippedFiles.push('favicon.ico');
  }

  // SVG favicon (direct SVG copy when source is .svg, or PNG-wrapped SVG when source is raster)
  const faviconSvgPath = path.join(tenantDir, 'favicon.svg');
  if (shouldWriteTarget(faviconSvgPath, sourceMtimeMs, effectiveForce)) {
    const svgBuf = await buildFaviconSvg(sharpMod, sourceBuffer, activeSource.ext);
    fs.writeFileSync(faviconSvgPath, svgBuf);
    generatedFiles.push('favicon.svg');
  } else {
    skippedFiles.push('favicon.svg');
  }

  return {
    tenantCode: cleanCode,
    tenantDir,
    brand,
    sourceLogo: activeSource.filename,
    sourcePath: activeSource.sourcePath,
    sourceKind: activeSource.kind,
    usedSharp: Boolean(sharpMod),
    generatedFiles,
    skippedFiles,
    warnings,
  };
}

export function inspectTenantAssets(rootDir = process.cwd(), tenantCode = 'default') {
  const tenantDir = path.resolve(getTenantsBaseDir(rootDir), tenantCode);
  const brandJsonExists = fs.existsSync(path.join(tenantDir, 'brand.json'));
  const brand = resolveTenantBrandConfig(rootDir, tenantCode);
  const sourceLogo = resolveTenantSourceLogo(rootDir, tenantCode);
  const hasOwnLogoSvg = fs.existsSync(path.join(tenantDir, 'logo.svg'));
  const hasOwnLogoPng = fs.existsSync(path.join(tenantDir, 'logo.png'));

  const missingIcons = REQUIRED_TENANT_ICON_FILES.filter(
    (file) => !fs.existsSync(path.join(tenantDir, file))
  );

  const envFileExists = fs.existsSync(path.join(rootDir, `.env.${tenantCode}`));

  return {
    tenantCode,
    tenantDir,
    brandJsonExists,
    brand,
    sourceLogo,
    hasOwnLogoSvg,
    hasOwnLogoPng,
    missingIcons,
    ready: brandJsonExists && Boolean(sourceLogo) && missingIcons.length === 0,
    envFileExists,
  };
}

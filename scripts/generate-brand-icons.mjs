import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.join(process.cwd(), 'public');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = 'true';
    }
  }
  return args;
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

// Standard CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Renders a crisp geometric brand icon into an RGBA PNG buffer.
 * Supports custom tenant gradient colors and maskable safe-zone padding.
 */
function renderBrandPng(
  size,
  { maskable = false, fromRgb = [30, 27, 75], toRgb = [79, 70, 229], accentRgb = [6, 182, 212] } = {}
) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const pad = maskable ? 0.24 : 0.16;

  const minX = size * pad;
  const maxX = size * (1 - pad);
  const minY = size * pad;
  const maxY = size * (1 - pad);
  const span = maxX - minX;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;

      let inside = true;
      if (radius > 0) {
        const dx = x < radius ? radius - x : x >= size - radius ? x - (size - radius - 1) : 0;
        const dy = y < radius ? radius - y : y >= size - radius ? y - (size - radius - 1) : 0;
        if (dx > 0 && dy > 0 && dx * dx + dy * dy > radius * radius) {
          inside = false;
        }
      }

      if (!inside) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const t = (x + y) / (2 * size);
      let r = Math.round(fromRgb[0] + t * (toRgb[0] - fromRgb[0]));
      let g = Math.round(fromRgb[1] + t * (toRgb[1] - fromRgb[1]));
      let b = Math.round(fromRgb[2] + t * (toRgb[2] - fromRgb[2]));

      // Subtle inner border ring for non-maskable icons
      if (!maskable) {
        const edgeDist = Math.min(x, y, size - 1 - x, size - 1 - y);
        if (edgeDist >= Math.round(size * 0.025) && edgeDist <= Math.round(size * 0.038)) {
          r = Math.min(255, r + 22);
          g = Math.min(255, g + 22);
          b = Math.min(255, b + 28);
        }
      }

      const u = (x - minX) / span;
      const v = (y - minY) / span;

      let isEmblem = false;
      let isAccent = false;

      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        // Geometric "T" (left half)
        const inTBar = u >= 0.04 && u <= 0.45 && v >= 0.17 && v <= 0.31;
        const inTStem = u >= 0.175 && u <= 0.315 && v >= 0.17 && v <= 0.83;

        // Geometric "M" (right half)
        const inMLeft = u >= 0.51 && u <= 0.625 && v >= 0.17 && v <= 0.83;
        const inMRight = u >= 0.845 && u <= 0.96 && v >= 0.17 && v <= 0.83;
        const diagLeftY = 0.17 + ((u - 0.57) / 0.165) * 0.40;
        const diagRightY = 0.17 + ((0.90 - u) / 0.165) * 0.40;
        const inMDiagL = u >= 0.57 && u <= 0.735 && Math.abs(v - diagLeftY) <= 0.065;
        const inMDiagR = u >= 0.735 && u <= 0.90 && Math.abs(v - diagRightY) <= 0.065;

        // Subtle accent dot at top-right of T-stem / center bridge
        const dotDist = Math.hypot(u - 0.45, v - 0.76);
        if (dotDist <= 0.055) {
          isAccent = true;
        } else if (inTBar || inTStem || inMLeft || inMRight || inMDiagL || inMDiagR) {
          isEmblem = true;
        }
      }

      if (isAccent) {
        r = accentRgb[0];
        g = accentRgb[1];
        b = accentRgb[2];
      } else if (isEmblem) {
        r = 255;
        g = 255;
        b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function buildBrandSvg({
  gradientFrom = '#1e1b4b',
  gradientTo = '#4f46e5',
  accentColor = '#06b6d4',
  monogram = 'TM',
}) {
  const useMonogramText = monogram !== 'TM';
  const glyph = useMonogramText
    ? `<text x="256" y="308" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="190" font-weight="800" letter-spacing="-8" fill="#ffffff">${monogram
        .slice(0, 3)
        .replace(/[<>&"']/g, '')}</text>`
    : `<path d="M98 148h144v48h-48v168h-48V196H98v-48zm168 0h42l48 116 48-116h42v216h-42V226l-34 84h-28l-34-84v138h-42V148z" fill="#ffffff"/>
  <circle cx="242" cy="342" r="20" fill="${accentColor}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${gradientFrom}"/>
      <stop offset="100%" stop-color="${gradientTo}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="14" y="14" width="484" height="484" rx="98" stroke="#ffffff" stroke-opacity="0.14" stroke-width="4"/>
  ${glyph}
</svg>
`;
}

const args = parseArgs(process.argv.slice(2));
const tenantCode = (args.tenant || 'default').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'default';
const brandMeta = {
  name: args.name || 'TM-Admin',
  shortName: args.short || args.name || 'TM-Admin',
  tagline: args.tagline || 'Quản trị doanh nghiệp & nội dung tập trung',
  description:
    args.description ||
    'Hệ thống quản trị doanh nghiệp, bán hàng POS, kho vận và nội dung đa ngôn ngữ tập trung.',
  primaryColor: args.to || '#4f46e5',
  accentColor: args.accent || '#06b6d4',
  backgroundColor: args.bg || '#0f172a',
  themeColor: args.bg || '#0f172a',
  gradientFrom: args.from || '#1e1b4b',
  gradientTo: args.to || '#4f46e5',
  monogram: (args.monogram || 'TM').toUpperCase().slice(0, 3),
};

const fromRgb = hexToRgb(brandMeta.gradientFrom, [30, 27, 75]);
const toRgb = hexToRgb(brandMeta.gradientTo, [79, 70, 229]);
const accentRgb = hexToRgb(brandMeta.accentColor, [6, 182, 212]);

const tenantDir = path.join(PUBLIC_DIR, 'tenants', tenantCode);
fs.mkdirSync(tenantDir, { recursive: true });

const svg = buildBrandSvg(brandMeta);
const apple180 = renderBrandPng(180, { maskable: false, fromRgb, toRgb, accentRgb });
const pwa192 = renderBrandPng(192, { maskable: false, fromRgb, toRgb, accentRgb });
const pwa384 = renderBrandPng(384, { maskable: false, fromRgb, toRgb, accentRgb });
const pwa512 = renderBrandPng(512, { maskable: false, fromRgb, toRgb, accentRgb });
const maskable192 = renderBrandPng(192, { maskable: true, fromRgb, toRgb, accentRgb });
const maskable512 = renderBrandPng(512, { maskable: true, fromRgb, toRgb, accentRgb });

fs.writeFileSync(path.join(tenantDir, 'brand.json'), JSON.stringify(brandMeta, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(tenantDir, 'logo.svg'), svg, 'utf8');
fs.writeFileSync(path.join(tenantDir, 'apple-touch-icon.png'), apple180);
fs.writeFileSync(path.join(tenantDir, 'pwa-192.png'), pwa192);
fs.writeFileSync(path.join(tenantDir, 'pwa-384.png'), pwa384);
fs.writeFileSync(path.join(tenantDir, 'pwa-512.png'), pwa512);
fs.writeFileSync(path.join(tenantDir, 'pwa-maskable-192.png'), maskable192);
fs.writeFileSync(path.join(tenantDir, 'pwa-maskable-512.png'), maskable512);

if (tenantCode === 'default') {
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), svg, 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), apple180);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), pwa192);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-384x384.png'), pwa384);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), pwa512);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-192x192.png'), maskable192);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), maskable512);
}

console.log(`Generated PWA & tenant brand kit for "${tenantCode}" successfully.`);

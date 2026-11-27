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

// Distance from point (px, py) to segment (ax, ay)-(bx, by)
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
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
 * Renders a crisp, anti-aliased precision Command-Hub geometric emblem into an RGBA PNG buffer.
 */
function renderBrandPng(
  size,
  { maskable = false, fromRgb = [15, 23, 42], toRgb = [49, 46, 129], accentRgb = [56, 189, 248] } = {}
) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = maskable ? 0 : size * 0.22;
  const scale = maskable ? 0.68 : 0.84;
  const aa = 1.5 / size;

  // 8-ray precision control-plane spoke angles
  const rayAngles = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (deg * Math.PI) / 180);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;

      // Smooth rounded-rect alpha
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

      // Normalized [-1..1] coordinates
      const nx = ((x + 0.5) / size - 0.5) * 2;
      const ny = ((y + 0.5) / size - 0.5) * 2;
      const distCenter = Math.hypot(nx, ny);

      // Deep slate-indigo gradient + soft radial core glow
      const gradT = ((x + y) / (2 * size));
      let rgb = mixRgb(fromRgb, toRgb, gradT);
      const radialGlow = Math.exp(-distCenter * distCenter * 2.6) * 0.42;
      rgb = mixRgb(rgb, accentRgb, radialGlow * 0.45);
      rgb = mixRgb(rgb, [99, 102, 241], radialGlow * 0.55);

      // Subtle hairline inner rim for non-maskable icons
      if (!maskable) {
        const rimDist = Math.abs(Math.max(Math.abs(nx), Math.abs(ny)) - 0.93);
        const rimMask = clamp(1 - rimDist / 0.025) * 0.14;
        rgb = mixRgb(rgb, [255, 255, 255], rimMask);
      }

      // Emblem coordinates scaled to safe zone
      const ux = nx / scale;
      const uy = ny / scale;
      const uDist = Math.hypot(ux, uy);

      // Outer precision orbital ring
      const ringDist = Math.abs(uDist - 0.52);
      const ringAlpha = clamp(1 - (ringDist - 0.022) / (aa * 2.4)) * 0.35;
      rgb = mixRgb(rgb, [224, 231, 255], ringAlpha);

      // 8 geometric radial spokes (major cardinal + minor diagonal)
      let spokeMask = 0;
      for (let i = 0; i < rayAngles.length; i++) {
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

      // Inner precision ring around core
      const coreRingDist = Math.abs(uDist - 0.19);
      const coreRingAlpha = clamp(1 - (coreRingDist - 0.02) / (aa * 2.2));
      rgb = mixRgb(rgb, [255, 255, 255], coreRingAlpha * 0.85);

      // Glowing cyan/white center core node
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
  gradientFrom = '#0f172a',
  gradientTo = '#312e81',
  accentColor = '#38bdf8',
}) {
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
  accentColor: args.accent || '#38bdf8',
  backgroundColor: args.bg || '#0b101d',
  themeColor: args.bg || '#0b101d',
  gradientFrom: args.from || '#0f172a',
  gradientTo: args.to || '#312e81',
  monogram: (args.monogram || 'TM').toUpperCase().slice(0, 3),
};

const fromRgb = hexToRgb(brandMeta.gradientFrom, [15, 23, 42]);
const toRgb = hexToRgb(brandMeta.gradientTo, [49, 46, 129]);
const accentRgb = hexToRgb(brandMeta.accentColor, [56, 189, 248]);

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

console.log(`Generated precision PWA & tenant brand kit for "${tenantCode}" successfully.`);

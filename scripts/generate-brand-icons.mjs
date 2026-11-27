import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const DEFAULT_TENANT_DIR = path.join(PUBLIC_DIR, 'tenants', 'default');

fs.mkdirSync(DEFAULT_TENANT_DIR, { recursive: true });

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
 * Renders a crisp geometric TM-Admin brand icon into an RGBA PNG buffer.
 * When `maskable` is true, keeps the emblem inside the central 70% safe zone on a full-bleed background.
 */
function renderBrandPng(size, { maskable = false } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const pad = maskable ? 0.24 : 0.16;

  // Normalized emblem bounds [pad .. 1 - pad]
  const minX = size * pad;
  const maxX = size * (1 - pad);
  const minY = size * pad;
  const maxY = size * (1 - pad);
  const span = maxX - minX;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0 (None)

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;

      // Rounded-rect clip for non-maskable icons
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

      // Rich Indigo-to-Slate diagonal brand backdrop (#1e1b4b -> #4f46e5)
      const t = (x + y) / (2 * size);
      let r = Math.round(30 + t * (79 - 30));
      let g = Math.round(27 + t * (70 - 27));
      let b = Math.round(75 + t * (229 - 75));

      // Normalized coordinates inside emblem safe zone [0..1]
      const u = (x - minX) / span;
      const v = (y - minY) / span;

      let isEmblem = false;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        // Stylized geometric "T" (left half: u in 0.04..0.46)
        const inTBar = u >= 0.04 && u <= 0.46 && v >= 0.16 && v <= 0.30;
        const inTStem = u >= 0.18 && u <= 0.32 && v >= 0.16 && v <= 0.84;

        // Stylized geometric "M" (right half: u in 0.52..0.96)
        const inMLeft = u >= 0.52 && u <= 0.63 && v >= 0.16 && v <= 0.84;
        const inMRight = u >= 0.85 && u <= 0.96 && v >= 0.16 && v <= 0.84;
        const diagLeftY = 0.16 + ((u - 0.58) / 0.16) * 0.40;
        const diagRightY = 0.16 + ((0.90 - u) / 0.16) * 0.40;
        const inMDiagL = u >= 0.58 && u <= 0.74 && Math.abs(v - diagLeftY) <= 0.065;
        const inMDiagR = u >= 0.74 && u <= 0.90 && Math.abs(v - diagRightY) <= 0.065;

        if (inTBar || inTStem || inMLeft || inMRight || inMDiagL || inMDiagR) {
          isEmblem = true;
        }
      }

      if (isEmblem) {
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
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

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <path d="M96 144h148v50h-50v174h-48V194H96v-50zm176 0h44l48 118 48-118h44v224h-44V228l-34 86h-28l-34-86v140h-44V144z" fill="#ffffff"/>
</svg>
`;

const apple180 = renderBrandPng(180, { maskable: false });
const pwa192 = renderBrandPng(192, { maskable: false });
const pwa512 = renderBrandPng(512, { maskable: false });
const maskable512 = renderBrandPng(512, { maskable: true });

// Write root PWA icons
fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), ICON_SVG, 'utf8');
fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), apple180);
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), pwa192);
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), pwa512);
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), maskable512);

// Mirror default tenant branding assets (Overview Spec §6)
fs.writeFileSync(path.join(DEFAULT_TENANT_DIR, 'logo.svg'), ICON_SVG, 'utf8');
fs.writeFileSync(path.join(DEFAULT_TENANT_DIR, 'apple-touch-icon.png'), apple180);
fs.writeFileSync(path.join(DEFAULT_TENANT_DIR, 'pwa-192.png'), pwa192);
fs.writeFileSync(path.join(DEFAULT_TENANT_DIR, 'pwa-512.png'), pwa512);

console.log('Generated PWA & default tenant brand icons successfully.');

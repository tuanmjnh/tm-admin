#!/usr/bin/env node
/**
 * Generates 5 realistic procedural PBR glTF 2.0 binary (.glb) sample product models
 * with embedded PNG textures (via sharp), vertex normals, UVs, metallic/roughness
 * materials, and emissive details so both TM-Admin and TM-Site can preview real 3D assets.
 *
 * Outputs to:
 *   - public/assets/models/*.glb       (git-tracked, direct public URL /assets/models/*.glb)
 *   - storage/uploads/products/*.glb   (served by /api/media/file/products/*.glb)
 *
 * Usage:
 *   node scripts/generate-sample-3d-models.mjs
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_OUT_DIR = path.resolve(process.cwd(), 'public', 'assets', 'models');
const STORAGE_OUT_DIR = path.resolve(process.cwd(), 'storage', 'uploads', 'products');

/* -------------------------------------------------------------------------- */
/* Minimal glTF 2.0 Binary (.glb) Scene Builder                               */
/* -------------------------------------------------------------------------- */

function align4(buf) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, 0)]);
}

class GlbBuilder {
  constructor(name = 'tm-product-model') {
    this.name = name;
    this.chunks = [];
    this.byteLength = 0;
    this.bufferViews = [];
    this.accessors = [];
    this.images = [];
    this.textures = [];
    this.materials = [];
    this.meshes = [];
    this.nodes = [];
    this.samplers = [
      { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
    ];
  }

  _pushBytes(rawBuf, target) {
    const padded = align4(rawBuf);
    const byteOffset = this.byteLength;
    this.chunks.push(padded);
    this.byteLength += padded.length;
    const bvIndex = this.bufferViews.length;
    const bv = { buffer: 0, byteOffset, byteLength: rawBuf.length };
    if (target) bv.target = target;
    this.bufferViews.push(bv);
    return bvIndex;
  }

  _pushAccessor(typedArray, componentType, type, count, target, min, max) {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const bufferView = this._pushBytes(raw, target);
    const acc = { bufferView, componentType, count, type };
    if (min) acc.min = min;
    if (max) acc.max = max;
    const idx = this.accessors.length;
    this.accessors.push(acc);
    return idx;
  }

  addPngTexture(pngBuffer) {
    const bufferView = this._pushBytes(pngBuffer);
    const imgIdx = this.images.length;
    this.images.push({ bufferView, mimeType: 'image/png' });
    const texIdx = this.textures.length;
    this.textures.push({ sampler: 0, source: imgIdx });
    return texIdx;
  }

  addMaterial({
    name,
    color = [0.8, 0.8, 0.8, 1],
    metallic = 0.0,
    roughness = 0.5,
    emissive = null,
    textureIndex = null,
    emissiveTextureIndex = null,
    doubleSided = false,
  }) {
    const pbr = {
      baseColorFactor: color,
      metallicFactor: metallic,
      roughnessFactor: roughness,
    };
    if (textureIndex !== null) {
      pbr.baseColorTexture = { index: textureIndex };
    }
    const mat = { name, pbrMetallicRoughness: pbr };
    if (emissive) mat.emissiveFactor = emissive;
    if (emissiveTextureIndex !== null) {
      mat.emissiveTexture = { index: emissiveTextureIndex };
      if (!emissive) mat.emissiveFactor = [1, 1, 1];
    }
    if (doubleSided) mat.doubleSided = true;
    const idx = this.materials.length;
    this.materials.push(mat);
    return idx;
  }

  addGeometry(geom, materialIdx, { translation = [0, 0, 0], rotation = null, scale = null, name = 'part' } = {}) {
    const pos = geom.positions;
    const nrm = geom.normals;
    const uvs = geom.uvs;
    const idx = geom.indices;

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (pos[i + k] < min[k]) min[k] = pos[i + k];
        if (pos[i + k] > max[k]) max[k] = pos[i + k];
      }
    }

    const posAcc = this._pushAccessor(pos, 5126, 'VEC3', pos.length / 3, 34962, min, max);
    const nrmAcc = this._pushAccessor(nrm, 5126, 'VEC3', nrm.length / 3, 34962);
    const attributes = { POSITION: posAcc, NORMAL: nrmAcc };
    if (uvs && uvs.length > 0) {
      attributes.TEXCOORD_0 = this._pushAccessor(uvs, 5126, 'VEC2', uvs.length / 2, 34962);
    }

    const useU32 = pos.length / 3 > 65535;
    const idxArr = useU32 ? new Uint32Array(idx) : new Uint16Array(idx);
    const idxAcc = this._pushAccessor(
      idxArr,
      useU32 ? 5125 : 5123,
      'SCALAR',
      idxArr.length,
      34963
    );

    const meshIdx = this.meshes.length;
    this.meshes.push({
      name,
      primitives: [{ attributes, indices: idxAcc, material: materialIdx, mode: 4 }],
    });

    const node = { name, mesh: meshIdx, translation };
    if (rotation) node.rotation = rotation;
    if (scale) node.scale = scale;
    const nodeIdx = this.nodes.length;
    this.nodes.push(node);
    return nodeIdx;
  }

  buildGlb() {
    const bin = Buffer.concat(this.chunks);
    const gltf = {
      asset: { version: '2.0', generator: 'TM-Admin Procedural 3D Builder' },
      scene: 0,
      scenes: [{ name: this.name, nodes: this.nodes.map((_, i) => i) }],
      nodes: this.nodes,
      meshes: this.meshes,
      materials: this.materials,
      accessors: this.accessors,
      bufferViews: this.bufferViews,
      buffers: [{ byteLength: bin.length }],
    };
    if (this.images.length > 0) {
      gltf.images = this.images;
      gltf.textures = this.textures;
      gltf.samplers = this.samplers;
    }

    let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonRem = jsonBuf.length % 4;
    if (jsonRem !== 0) {
      jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - jsonRem, 0x20)]); // space-pad JSON chunk per glTF 2.0 spec
    }

    const totalLen = 12 + 8 + jsonBuf.length + 8 + bin.length;
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); // "glTF"
    header.writeUInt32LE(2, 4); // version 2
    header.writeUInt32LE(totalLen, 8);

    const jsonHeader = Buffer.alloc(8);
    jsonHeader.writeUInt32LE(jsonBuf.length, 0);
    jsonHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(bin.length, 0);
    binHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

    return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, bin]);
  }
}

/* -------------------------------------------------------------------------- */
/* Quaternion & Procedural Geometry Helpers                                   */
/* -------------------------------------------------------------------------- */

function eulerToQuat(rx, ry, rz) {
  const cx = Math.cos(rx / 2), sx = Math.sin(rx / 2);
  const cy = Math.cos(ry / 2), sy = Math.sin(ry / 2);
  const cz = Math.cos(rz / 2), sz = Math.sin(rz / 2);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function createBox(w, h, d) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const faces = [
    // +Z front
    { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
    // -Z back
    { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
    // +X right
    { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
    // -X left
    { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    // +Y top
    { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
    // -Y bottom
    { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
  ];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let base = 0;
  for (const f of faces) {
    const faceUvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
    for (let i = 0; i < 4; i++) {
      positions.push(...f.v[i]);
      normals.push(...f.n);
      uvs.push(...faceUvs[i]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices,
  };
}

function createPlane(w, h) {
  const hx = w / 2, hy = h / 2;
  return {
    positions: new Float32Array([
      -hx, -hy, 0,
       hx, -hy, 0,
       hx,  hy, 0,
      -hx,  hy, 0,
    ]),
    normals: new Float32Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]),
    uvs: new Float32Array([
      0, 1,
      1, 1,
      1, 0,
      0, 0,
    ]),
    indices: [0, 1, 2, 0, 2, 3],
  };
}

function createCylinder(rTop, rBot, h, segs = 28) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const hy = h / 2;
  const slope = (rBot - rTop) / h;

  // Side surface
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const th = u * Math.PI * 2;
    const cx = Math.cos(th), sz = Math.sin(th);
    const nLen = Math.hypot(cx, slope, sz) || 1;
    const nx = cx / nLen, ny = slope / nLen, nz = sz / nLen;
    positions.push(rTop * cx, hy, rTop * sz);
    normals.push(nx, ny, nz);
    uvs.push(u, 0);
    positions.push(rBot * cx, -hy, rBot * sz);
    normals.push(nx, ny, nz);
    uvs.push(u, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  // Top cap
  const topCenter = positions.length / 3;
  positions.push(0, hy, 0); normals.push(0, 1, 0); uvs.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const cx = Math.cos(th), sz = Math.sin(th);
    positions.push(rTop * cx, hy, rTop * sz);
    normals.push(0, 1, 0);
    uvs.push(0.5 + 0.5 * cx, 0.5 + 0.5 * sz);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(topCenter, topCenter + i + 1, topCenter + i);
  }

  // Bottom cap
  const botCenter = positions.length / 3;
  positions.push(0, -hy, 0); normals.push(0, -1, 0); uvs.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const cx = Math.cos(th), sz = Math.sin(th);
    positions.push(rBot * cx, -hy, rBot * sz);
    normals.push(0, -1, 0);
    uvs.push(0.5 + 0.5 * cx, 0.5 + 0.5 * sz);
  }
  for (let i = 1; i <= segs; i++) {
    indices.push(botCenter, botCenter + i, botCenter + i + 1);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices,
  };
}

function createTorusArc(majorR, minorR, arcRad, startRad, majorSegs = 28, minorSegs = 14) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= majorSegs; i++) {
    const u = i / majorSegs;
    const phi = startRad + u * arcRad;
    const cPhi = Math.cos(phi), sPhi = Math.sin(phi);
    for (let j = 0; j <= minorSegs; j++) {
      const v = j / minorSegs;
      const th = v * Math.PI * 2;
      const cTh = Math.cos(th), sTh = Math.sin(th);
      const r = majorR + minorR * cTh;
      const x = r * cPhi;
      const y = r * sPhi;
      const z = minorR * sTh;
      positions.push(x, y, z);
      normals.push(cTh * cPhi, cTh * sPhi, sTh);
      uvs.push(u, v);
    }
  }
  const stride = minorSegs + 1;
  for (let i = 0; i < majorSegs; i++) {
    for (let j = 0; j < minorSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices,
  };
}

function createRoundedSlab(w, h, d, radius, cornerSegs = 6) {
  // Extrude a rounded rectangle along Z
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const r = Math.min(radius, hx * 0.9, hy * 0.9);
  const ring = [];
  const corners = [
    { cx: hx - r, cy: hy - r, a0: 0 },
    { cx: -hx + r, cy: hy - r, a0: Math.PI / 2 },
    { cx: -hx + r, cy: -hy + r, a0: Math.PI },
    { cx: hx - r, cy: -hy + r, a0: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = c.a0 + (i / cornerSegs) * (Math.PI / 2);
      ring.push([c.cx + r * Math.cos(a), c.cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
    }
  }
  const N = ring.length;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // Perimeter band
  for (let i = 0; i <= N; i++) {
    const p = ring[i % N];
    positions.push(p[0], p[1], hz);
    normals.push(p[2], p[3], 0);
    uvs.push(i / N, 0);
    positions.push(p[0], p[1], -hz);
    normals.push(p[2], p[3], 0);
    uvs.push(i / N, 1);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  // Front cap (+Z)
  const fc = positions.length / 3;
  positions.push(0, 0, hz); normals.push(0, 0, 1); uvs.push(0.5, 0.5);
  for (let i = 0; i <= N; i++) {
    const p = ring[i % N];
    positions.push(p[0], p[1], hz);
    normals.push(0, 0, 1);
    uvs.push((p[0] + hx) / w, 1 - (p[1] + hy) / h);
  }
  for (let i = 1; i <= N; i++) indices.push(fc, fc + i, fc + i + 1);

  // Back cap (-Z)
  const bc = positions.length / 3;
  positions.push(0, 0, -hz); normals.push(0, 0, -1); uvs.push(0.5, 0.5);
  for (let i = 0; i <= N; i++) {
    const p = ring[i % N];
    positions.push(p[0], p[1], -hz);
    normals.push(0, 0, -1);
    uvs.push(1 - (p[0] + hx) / w, 1 - (p[1] + hy) / h);
  }
  for (let i = 1; i <= N; i++) indices.push(bc, bc + i + 1, bc + i);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices,
  };
}

/* -------------------------------------------------------------------------- */
/* Procedural PNG Textures (embedded right inside the GLB binary chunk)       */
/* -------------------------------------------------------------------------- */

async function svgToPng(svg, width, height) {
  return sharp(Buffer.from(svg)).resize(width, height).png().toBuffer();
}

async function createPhoneScreenPng() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="1024">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0b1026"/>
        <stop offset="45%" stop-color="#1e2a6d"/>
        <stop offset="75%" stop-color="#4c1d95"/>
        <stop offset="100%" stop-color="#0f766e"/>
      </linearGradient>
      <radialGradient id="glow1" cx="72%" cy="32%" r="50%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glow2" cx="25%" cy="68%" r="48%">
        <stop offset="0%" stop-color="#c084fc" stop-opacity="0.58"/>
        <stop offset="100%" stop-color="#c084fc" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="512" height="1024" fill="url(#bg)"/>
    <rect width="512" height="1024" fill="url(#glow1)"/>
    <rect width="512" height="1024" fill="url(#glow2)"/>
    <!-- Dynamic Island -->
    <rect x="184" y="28" width="144" height="36" rx="18" fill="#05060a"/>
    <!-- Lock screen time -->
    <text x="256" y="220" text-anchor="middle" fill="#ffffff" fill-opacity="0.94" font-family="sans-serif" font-size="112" font-weight="600" letter-spacing="-3">09:41</text>
    <text x="256" y="266" text-anchor="middle" fill="#e2e8f0" fill-opacity="0.82" font-family="sans-serif" font-size="24">Nova X1 Pro · OLED 120Hz</text>
    <!-- Glass widgets -->
    <rect x="44" y="700" width="424" height="108" rx="24" fill="#ffffff" fill-opacity="0.12" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.5"/>
    <circle cx="96" cy="754" r="24" fill="#38bdf8" fill-opacity="0.85"/>
    <rect x="138" y="736" width="180" height="14" rx="7" fill="#ffffff" fill-opacity="0.85"/>
    <rect x="138" y="762" width="270" height="10" rx="5" fill="#cbd5e1" fill-opacity="0.55"/>
    <!-- Home bar -->
    <rect x="166" y="982" width="180" height="8" rx="4" fill="#ffffff" fill-opacity="0.72"/>
  </svg>`;
  return svgToPng(svg, 512, 1024);
}

async function createMonitorScreenPng() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="576">
    <defs>
      <linearGradient id="desk" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="50%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#0c4a6e"/>
      </linearGradient>
      <linearGradient id="wave1" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#f43f5e" stop-opacity="0.72"/>
        <stop offset="33%" stop-color="#f59e0b" stop-opacity="0.72"/>
        <stop offset="66%" stop-color="#10b981" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.72"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="576" fill="url(#desk)"/>
    <path d="M0 370 C 260 220, 540 460, 1024 250 L 1024 576 L 0 576 Z" fill="url(#wave1)" opacity="0.55"/>
    <path d="M0 430 C 310 340, 660 510, 1024 360 L 1024 576 L 0 576 Z" fill="#0ea5e9" opacity="0.32"/>
    <!-- Calibrated color swatch strip -->
    <g transform="translate(312, 232)">
      <rect x="0" y="0" width="400" height="112" rx="18" fill="#0b1220" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.5"/>
      <text x="200" y="46" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="28" font-weight="600">4K IPS · 99% DCI-P3</text>
      <rect x="34" y="68" width="54" height="22" rx="6" fill="#ef4444"/>
      <rect x="96" y="68" width="54" height="22" rx="6" fill="#f59e0b"/>
      <rect x="158" y="68" width="54" height="22" rx="6" fill="#10b981"/>
      <rect x="220" y="68" width="54" height="22" rx="6" fill="#06b6d4"/>
      <rect x="282" y="68" width="54" height="22" rx="6" fill="#6366f1"/>
      <rect x="344" y="68" width="22" height="22" rx="6" fill="#f8fafc"/>
    </g>
    <!-- Dock -->
    <rect x="332" y="528" width="360" height="28" rx="14" fill="#ffffff" fill-opacity="0.14" stroke="#ffffff" stroke-opacity="0.2" stroke-width="1"/>
  </svg>`;
  return svgToPng(svg, 1024, 576);
}

async function createOakWoodPng() {
  const streaks = [];
  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * 512;
    const h = 4 + (i % 5) * 3;
    const op = (0.04 + ((i * 7) % 10) * 0.012).toFixed(3);
    const col = i % 2 === 0 ? '#784c24' : '#c6935f';
    streaks.push(`<rect x="0" y="${y.toFixed(1)}" width="1024" height="${h}" fill="${col}" opacity="${op}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">
    <defs>
      <linearGradient id="oak" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#b98653"/>
        <stop offset="50%" stop-color="#c89660"/>
        <stop offset="100%" stop-color="#a87646"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="512" fill="url(#oak)"/>
    ${streaks.join('\n')}
    <path d="M0 130 Q 260 118, 520 136 T 1024 128" fill="none" stroke="#6b4220" stroke-opacity="0.18" stroke-width="3"/>
    <path d="M0 320 Q 340 342, 680 310 T 1024 326" fill="none" stroke="#6b4220" stroke-opacity="0.16" stroke-width="4"/>
  </svg>`;
  return svgToPng(svg, 1024, 512);
}

/* -------------------------------------------------------------------------- */
/* 5 Product 3D Model Builders                                                */
/* -------------------------------------------------------------------------- */

async function buildNovaX1Pro() {
  const b = new GlbBuilder('nova-x1-pro');
  const screenTex = b.addPngTexture(await createPhoneScreenPng());

  const matTitanium = b.addMaterial({ name: 'TitaniumFrame', color: [0.22, 0.24, 0.28, 1], metallic: 0.92, roughness: 0.28 });
  const matRearGlass = b.addMaterial({ name: 'RearMatteGlass', color: [0.14, 0.16, 0.22, 1], metallic: 0.25, roughness: 0.36 });
  const matBump = b.addMaterial({ name: 'CameraIsland', color: [0.19, 0.21, 0.27, 1], metallic: 0.7, roughness: 0.24 });
  const matLensRing = b.addMaterial({ name: 'LensRing', color: [0.68, 0.71, 0.76, 1], metallic: 0.96, roughness: 0.2 });
  const matLensGlass = b.addMaterial({ name: 'SapphireLens', color: [0.03, 0.05, 0.11, 1], metallic: 0.9, roughness: 0.05 });
  const matFlash = b.addMaterial({ name: 'FlashLED', color: [0.98, 0.94, 0.78, 1], metallic: 0.1, roughness: 0.2, emissive: [0.75, 0.65, 0.38] });
  const matScreen = b.addMaterial({ name: 'OledScreen', color: [1, 1, 1, 1], metallic: 0.05, roughness: 0.08, textureIndex: screenTex, emissiveTextureIndex: screenTex, emissive: [0.42, 0.42, 0.48] });

  // Main rounded body
  b.addGeometry(createRoundedSlab(0.76, 1.56, 0.086, 0.11, 8), matTitanium, { name: 'body-frame' });
  // Matte rear glass plate
  b.addGeometry(createRoundedSlab(0.71, 1.51, 0.008, 0.095, 8), matRearGlass, { translation: [0, 0, -0.044], name: 'rear-glass' });
  // Front OLED display
  b.addGeometry(createPlane(0.69, 1.49), matScreen, { translation: [0, 0, 0.044], name: 'oled-screen' });

  // Camera island on back top-left
  b.addGeometry(createRoundedSlab(0.32, 0.34, 0.028, 0.06, 6), matBump, { translation: [-0.15, 0.54, -0.058], name: 'camera-island' });
  // 3 camera lenses (facing -Z)
  const rotBack = eulerToQuat(-Math.PI / 2, 0, 0);
  const lenses = [
    [-0.22, 0.62],
    [-0.22, 0.46],
    [-0.08, 0.54],
  ];
  lenses.forEach(([lx, ly], idx) => {
    b.addGeometry(createCylinder(0.064, 0.064, 0.022, 24), matLensRing, { translation: [lx, ly, -0.072], rotation: rotBack, name: `lens-ring-${idx}` });
    b.addGeometry(createCylinder(0.048, 0.048, 0.026, 24), matLensGlass, { translation: [lx, ly, -0.074], rotation: rotBack, name: `lens-glass-${idx}` });
  });
  // Flash LED
  b.addGeometry(createCylinder(0.024, 0.024, 0.012, 16), matFlash, { translation: [-0.08, 0.64, -0.072], rotation: rotBack, name: 'flash-led' });

  // Side buttons
  b.addGeometry(createBox(0.016, 0.16, 0.028), matTitanium, { translation: [0.386, 0.24, 0], name: 'power-btn' });
  b.addGeometry(createBox(0.016, 0.11, 0.028), matTitanium, { translation: [-0.386, 0.36, 0], name: 'vol-up' });
  b.addGeometry(createBox(0.016, 0.11, 0.028), matTitanium, { translation: [-0.386, 0.21, 0], name: 'vol-down' });

  return b.buildGlb();
}

async function buildMonitor27() {
  const b = new GlbBuilder('monitor-27-4k-ips');
  const screenTex = b.addPngTexture(await createMonitorScreenPng());

  const matAlum = b.addMaterial({ name: 'BrushedAluminum', color: [0.73, 0.76, 0.80, 1], metallic: 0.9, roughness: 0.32 });
  const matBezel = b.addMaterial({ name: 'DarkBezel', color: [0.09, 0.10, 0.13, 1], metallic: 0.35, roughness: 0.42 });
  const matBack = b.addMaterial({ name: 'RearShell', color: [0.16, 0.18, 0.22, 1], metallic: 0.5, roughness: 0.48 });
  const matScreen = b.addMaterial({ name: 'IpsPanel', color: [1, 1, 1, 1], metallic: 0.04, roughness: 0.12, textureIndex: screenTex, emissiveTextureIndex: screenTex, emissive: [0.38, 0.38, 0.42] });
  const matAccent = b.addMaterial({ name: 'PowerLed', color: [0.3, 0.82, 0.98, 1], metallic: 0.1, roughness: 0.2, emissive: [0.25, 0.75, 0.95] });

  // Display frame & panel
  b.addGeometry(createRoundedSlab(2.24, 1.32, 0.06, 0.04, 5), matBezel, { translation: [0, 1.05, 0.08], name: 'display-bezel' });
  // Slim aluminum chin
  b.addGeometry(createBox(2.24, 0.06, 0.062), matAlum, { translation: [0, 0.41, 0.08], name: 'display-chin' });
  // Rear contoured housing
  b.addGeometry(createRoundedSlab(1.88, 1.02, 0.11, 0.14, 6), matBack, { translation: [0, 1.04, 0.0], name: 'rear-housing' });
  // IPS Panel plane
  b.addGeometry(createPlane(2.14, 1.20), matScreen, { translation: [0, 1.07, 0.112], name: 'ips-screen' });
  // Stand indicator LED
  b.addGeometry(createBox(0.08, 0.012, 0.01), matAccent, { translation: [0.96, 0.41, 0.112], name: 'power-led' });

  // Stand neck & flat rounded base
  b.addGeometry(createBox(0.24, 0.96, 0.065), matAlum, { translation: [0, 0.50, -0.11], rotation: eulerToQuat(0.14, 0, 0), name: 'stand-neck' });
  b.addGeometry(createRoundedSlab(0.92, 0.032, 0.56, 0.06, 6), matAlum, { translation: [0, 0.016, -0.04], rotation: eulerToQuat(Math.PI / 2, 0, 0), name: 'stand-base' });
  // Wait: rounded slab extrudes along Z, so rotate X by 90° puts width=0.92 on X, height=0.56 on Z, depth=0.032 on Y!
  // Base Y=0.016 puts bottom at Y=0! Adjust stand-base properly with box-height = 0.032 on Y.
  b.nodes.pop(); b.meshes.pop();
  b.addGeometry(createRoundedSlab(0.92, 0.56, 0.032, 0.06, 6), matAlum, { translation: [0, 0.016, -0.04], rotation: eulerToQuat(Math.PI / 2, 0, 0), name: 'stand-base' });

  // Circular mount hub
  b.addGeometry(createCylinder(0.17, 0.17, 0.045, 24), matAlum, { translation: [0, 1.02, -0.075], rotation: eulerToQuat(Math.PI / 2, 0, 0), name: 'vesa-hub' });

  return b.buildGlb();
}

async function buildOakDesk140() {
  const b = new GlbBuilder('oak-desk-140cm');
  const woodTex = b.addPngTexture(await createOakWoodPng());

  const matOak = b.addMaterial({ name: 'NaturalOak', color: [1, 1, 1, 1], metallic: 0.02, roughness: 0.58, textureIndex: woodTex });
  const matSteel = b.addMaterial({ name: 'MatteCharcoalSteel', color: [0.13, 0.14, 0.17, 1], metallic: 0.78, roughness: 0.42 });
  const matRubber = b.addMaterial({ name: 'LevelingFoot', color: [0.06, 0.06, 0.07, 1], metallic: 0.05, roughness: 0.85 });

  // Oak tabletop slab (2.8 x 1.4m scaled 1:0.5 -> 2.8m wide = 140cm x2 units)
  b.addGeometry(createBox(2.8, 0.08, 1.4), matOak, { translation: [0, 1.48, 0], name: 'oak-tabletop' });
  // Under-desk steel frame apron rails
  b.addGeometry(createBox(2.38, 0.06, 0.06), matSteel, { translation: [0, 1.41, 0.34], name: 'rail-front' });
  b.addGeometry(createBox(2.38, 0.06, 0.06), matSteel, { translation: [0, 1.41, -0.34], name: 'rail-back' });
  // Cable tray under rear
  b.addGeometry(createBox(1.4, 0.09, 0.22), matSteel, { translation: [0, 1.33, -0.44], name: 'cable-tray' });

  // Left & Right T-frame legs
  for (const side of [-1, 1]) {
    const x = side * 1.18;
    const tag = side < 0 ? 'left' : 'right';
    // Vertical steel column
    b.addGeometry(createBox(0.11, 1.38, 0.11), matSteel, { translation: [x, 0.75, 0], name: `leg-col-${tag}` });
    // Top mounting bracket
    b.addGeometry(createBox(0.18, 0.04, 1.05), matSteel, { translation: [x, 1.42, 0], name: `leg-top-${tag}` });
    // Bottom horizontal foot beam
    b.addGeometry(createBox(0.14, 0.055, 1.16), matSteel, { translation: [x, 0.048, 0], name: `leg-foot-${tag}` });
    // Rubber leveling pads
    b.addGeometry(createCylinder(0.055, 0.055, 0.022, 16), matRubber, { translation: [x, 0.011, 0.5], name: `pad-f-${tag}` });
    b.addGeometry(createCylinder(0.055, 0.055, 0.022, 16), matRubber, { translation: [x, 0.011, -0.5], name: `pad-b-${tag}` });
  }
  // Crossbar stabilizer
  b.addGeometry(createBox(2.32, 0.05, 0.05), matSteel, { translation: [0, 0.42, -0.02], name: 'crossbar' });

  return b.buildGlb();
}

async function buildLedDeskLamp() {
  const b = new GlbBuilder('led-desk-lamp');

  const matBlackAlum = b.addMaterial({ name: 'MatteBlackMetal', color: [0.11, 0.12, 0.15, 1], metallic: 0.72, roughness: 0.34 });
  const matBrass = b.addMaterial({ name: 'BrushedBrass', color: [0.82, 0.65, 0.34, 1], metallic: 0.92, roughness: 0.28 });
  const matDiffuser = b.addMaterial({ name: 'WarmLedDiffuser', color: [1.0, 0.96, 0.86, 1], metallic: 0.0, roughness: 0.18, emissive: [1.0, 0.91, 0.72] });
  const matTouchRing = b.addMaterial({ name: 'TouchAccent', color: [0.42, 0.72, 1.0, 1], metallic: 0.2, roughness: 0.2, emissive: [0.28, 0.55, 0.92] });

  // Weighted circular base
  b.addGeometry(createCylinder(0.36, 0.38, 0.055, 36), matBlackAlum, { translation: [0, 0.0275, 0], name: 'base-disc' });
  b.addGeometry(createCylinder(0.365, 0.365, 0.008, 36), matBrass, { translation: [0, 0.056, 0], name: 'base-trim' });
  // Touch power control button on base front
  b.addGeometry(createCylinder(0.055, 0.055, 0.012, 24), matTouchRing, { translation: [0, 0.062, 0.22], name: 'touch-button' });

  // Lower stem hinge
  b.addGeometry(createCylinder(0.048, 0.048, 0.11, 20), matBrass, { translation: [0, 0.11, -0.18], name: 'base-joint' });
  // Lower angled arm
  b.addGeometry(createCylinder(0.028, 0.032, 0.86, 18), matBlackAlum, {
    translation: [0, 0.51, -0.32],
    rotation: eulerToQuat(-0.32, 0, 0),
    name: 'lower-arm',
  });
  // Mid brass elbow hinge
  b.addGeometry(createCylinder(0.044, 0.044, 0.09, 20), matBrass, {
    translation: [0, 0.92, -0.45],
    rotation: eulerToQuat(0, 0, Math.PI / 2),
    name: 'elbow-hinge',
  });
  // Upper forward arm
  b.addGeometry(createCylinder(0.024, 0.026, 0.96, 18), matBlackAlum, {
    translation: [0, 1.18, -0.06],
    rotation: eulerToQuat(1.02, 0, 0),
    name: 'upper-arm',
  });
  // Head brass swivel joint
  b.addGeometry(createCylinder(0.036, 0.036, 0.075, 18), matBrass, {
    translation: [0, 1.43, 0.35],
    rotation: eulerToQuat(0, 0, Math.PI / 2),
    name: 'head-joint',
  });
  // Sleek elongated LED light head bar
  b.addGeometry(createRoundedSlab(0.82, 0.14, 0.036, 0.06, 6), matBlackAlum, {
    translation: [0, 1.42, 0.38],
    rotation: eulerToQuat(Math.PI / 2 + 0.16, 0, 0),
    name: 'light-bar-shell',
  });
  // Warm LED glowing diffuser underneath
  b.addGeometry(createRoundedSlab(0.74, 0.10, 0.012, 0.04, 5), matDiffuser, {
    translation: [0, 1.40, 0.38],
    rotation: eulerToQuat(Math.PI / 2 + 0.16, 0, 0),
    name: 'led-diffuser',
  });

  return b.buildGlb();
}

async function buildAncHeadphonesPro() {
  const b = new GlbBuilder('anc-headphones-pro');

  const matMatte = b.addMaterial({ name: 'MatteObsidian', color: [0.12, 0.13, 0.17, 1], metallic: 0.35, roughness: 0.45 });
  const matMetal = b.addMaterial({ name: 'AnodizedSilver', color: [0.76, 0.78, 0.82, 1], metallic: 0.94, roughness: 0.22 });
  const matCushion = b.addMaterial({ name: 'LeatheretteCushion', color: [0.08, 0.08, 0.10, 1], metallic: 0.04, roughness: 0.78 });
  const matAccent = b.addMaterial({ name: 'AncLed', color: [0.35, 0.86, 0.68, 1], metallic: 0.1, roughness: 0.2, emissive: [0.22, 0.75, 0.56] });

  // Headband outer metal arch
  b.addGeometry(createTorusArc(0.68, 0.065, Math.PI * 1.06, -0.03 * Math.PI, 36, 16), matMetal, {
    translation: [0, 0.14, 0],
    scale: [1, 1.08, 1.35],
    name: 'headband-arch',
  });
  // Inner padded headband cushion
  b.addGeometry(createTorusArc(0.62, 0.048, Math.PI * 0.72, 0.14 * Math.PI, 28, 12), matCushion, {
    translation: [0, 0.14, 0],
    scale: [1, 1.08, 1.15],
    name: 'headband-pad',
  });

  // Left & Right slider stems + earcups
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'left' : 'right';
    const x = side * 0.68;
    // Metal yoke slider
    b.addGeometry(createCylinder(0.026, 0.026, 0.36, 16), matMetal, {
      translation: [x, 0.02, 0],
      rotation: eulerToQuat(0, 0, side * 0.12),
      name: `slider-${tag}`,
    });
    // Outer earcup shell
    b.addGeometry(createCylinder(0.28, 0.30, 0.18, 32), matMatte, {
      translation: [side * 0.61, -0.26, 0],
      rotation: eulerToQuat(0, 0, side * (Math.PI / 2 - 0.14)),
      scale: [1.0, 1.0, 1.18],
      name: `cup-shell-${tag}`,
    });
    // Brushed metal accent cap
    b.addGeometry(createCylinder(0.23, 0.24, 0.04, 32), matMetal, {
      translation: [side * 0.695, -0.265, 0],
      rotation: eulerToQuat(0, 0, side * (Math.PI / 2 - 0.14)),
      scale: [1.0, 1.0, 1.18],
      name: `cup-cap-${tag}`,
    });
    // Soft plush ear cushion ring
    b.addGeometry(createTorusArc(0.21, 0.085, Math.PI * 2, 0, 28, 14), matCushion, {
      translation: [side * 0.50, -0.25, 0],
      rotation: eulerToQuat(0, Math.PI / 2, side * 0.14),
      scale: [1.15, 1.0, 1.0],
      name: `cushion-${tag}`,
    });
  }
  // Tiny ANC status LED on right earcup
  b.addGeometry(createCylinder(0.018, 0.018, 0.012, 12), matAccent, {
    translation: [0.64, -0.45, 0.24],
    rotation: eulerToQuat(Math.PI / 2, 0, 0),
    name: 'anc-led',
  });

  return b.buildGlb();
}

/* -------------------------------------------------------------------------- */
/* GLB Structural Validation (matches server/media/model3dValidation.ts)      */
/* -------------------------------------------------------------------------- */

function verifyGlb(buf) {
  if (buf.length < 20) throw new Error('GLB too small');
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('Invalid magic');
  if (buf.readUInt32LE(4) !== 2) throw new Error('Invalid version');
  if (buf.readUInt32LE(8) !== buf.length) throw new Error('Declared length mismatch');
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('Missing JSON chunk');
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').trim());
  if (!String(json?.asset?.version || '').startsWith('2')) throw new Error('Invalid glTF asset version');
  return { meshes: json.meshes?.length || 0, materials: json.materials?.length || 0, textures: json.textures?.length || 0 };
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

const MODELS = [
  { sku: 'TECH-SP-001', file: 'nova-x1-pro.glb', build: buildNovaX1Pro },
  { sku: 'AUDIO-002', file: 'anc-headphones-pro.glb', build: buildAncHeadphonesPro },
  { sku: 'DISP-010', file: 'monitor-27-4k-ips.glb', build: buildMonitor27 },
  { sku: 'HOME-DK-011', file: 'oak-desk-140cm.glb', build: buildOakDesk140 },
  { sku: 'HOME-LP-012', file: 'led-desk-lamp.glb', build: buildLedDeskLamp },
];

await fs.mkdir(PUBLIC_OUT_DIR, { recursive: true });
await fs.mkdir(STORAGE_OUT_DIR, { recursive: true });

for (const item of MODELS) {
  const buf = await item.build();
  const stats = verifyGlb(buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);

  await fs.writeFile(path.join(PUBLIC_OUT_DIR, item.file), buf);
  await fs.writeFile(path.join(STORAGE_OUT_DIR, item.file), buf);

  console.log(
    `OK ${item.sku.padEnd(12)} ${item.file.padEnd(24)} ${(buf.length / 1024).toFixed(1).padStart(6)} KB  meshes=${stats.meshes} mats=${stats.materials} tex=${stats.textures} sha256=${sha256}`
  );
}

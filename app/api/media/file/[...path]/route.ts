import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeLocalFile } from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isCrossOriginPublicMime(mimeType: string): boolean {
  const lower = mimeType.toLowerCase();
  return (
    lower.startsWith('image/') ||
    lower.startsWith('video/') ||
    lower.startsWith('audio/') ||
    lower === 'model/gltf-binary' ||
    lower === 'model/gltf+json' ||
    lower === 'model/vnd.usdz+zip'
  );
}

const PUBLIC_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range, If-None-Match',
  'Access-Control-Max-Age': '86400',
  'Cross-Origin-Resource-Policy': 'cross-origin',
};

async function buildFileHeaders(resolved: {
  absolutePath: string;
  mimeType: string;
  size: number;
}) {
  const stat = await fs.stat(resolved.absolutePath);
  const mtimeMs = Math.trunc(stat.mtimeMs);
  const etag = `W/"${stat.size}-${mtimeMs}"`;
  const lastModified = stat.mtime.toUTCString();
  const allowCrossOrigin = isCrossOriginPublicMime(resolved.mimeType);
  const baseHeaders: Record<string, string> = {
    'Content-Type': resolved.mimeType,
    'Content-Length': String(stat.size),
    ETag: etag,
    'Last-Modified': lastModified,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'public, max-age=31536000, immutable',
    ...(allowCrossOrigin
      ? PUBLIC_CORS_HEADERS
      : { 'Cross-Origin-Resource-Policy': 'same-origin' }),
  };
  if (resolved.mimeType === 'model/vnd.usdz+zip') {
    baseHeaders['Content-Disposition'] = 'attachment';
  }
  return {
    etag,
    headers: baseHeaders,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: PUBLIC_CORS_HEADERS,
  });
}

function isNotModified(req: NextRequest, etag: string): boolean {
  const ifNoneMatch = req.headers.get('if-none-match');
  if (!ifNoneMatch) return false;
  return ifNoneMatch
    .split(',')
    .map((v) => v.trim())
    .some((candidate) => candidate === '*' || candidate === etag || candidate === etag.replace(/^W\//, ''));
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const resolved = await resolveSafeLocalFile(segments);

  if (!resolved) {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const { etag, headers } = await buildFileHeaders(resolved);
    if (isNotModified(req, etag)) {
      return new NextResponse(null, { status: 304, headers });
    }
    return new NextResponse(null, { status: 200, headers });
  } catch {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  const resolved = await resolveSafeLocalFile(segments);

  if (!resolved) {
    return NextResponse.json(
      { error: 'Media file not found' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const { etag, headers } = await buildFileHeaders(resolved);
    if (isNotModified(req, etag)) {
      return new NextResponse(null, { status: 304, headers });
    }
    const fileBuffer = await fs.readFile(resolved.absolutePath);
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: 'Media file unavailable' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

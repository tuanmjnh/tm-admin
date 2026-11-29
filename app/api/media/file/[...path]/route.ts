import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { resolveSafeLocalFile } from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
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
    const fileBuffer = await fs.readFile(resolved.absolutePath);
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': resolved.mimeType,
        'Content-Length': String(resolved.size),
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Cross-Origin-Resource-Policy': 'same-origin',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Media file unavailable' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

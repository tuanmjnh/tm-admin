import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getPathForTab, isValidNavTab, PATH_ALIAS_REDIRECTS } from '@/lib/adminRoutes';

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (pathname === '/') {
    const rawTab = searchParams.get('tab');
    if (rawTab && isValidNavTab(rawTab)) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = getPathForTab(rawTab);
      targetUrl.searchParams.delete('tab');
      return NextResponse.redirect(targetUrl, 307);
    }
    return NextResponse.next();
  }

  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '').toLowerCase() : '/';
  const aliasTarget = PATH_ALIAS_REDIRECTS[normalized];
  if (aliasTarget) {
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = aliasTarget;
    return NextResponse.redirect(targetUrl, 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/dashboard', '/content', '/categories', '/company-config'],
};

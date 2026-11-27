import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCompanyModel } from '@/server/models/Company';
import { getInquiryModel } from '@/server/models/Inquiry';
import { getOrderModel } from '@/server/models/Order';
import { getPostModel } from '@/server/models/Post';
import { getProductModel } from '@/server/models/Product';
import { getStaticPageModel } from '@/server/models/StaticPage';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireAdminOrServiceKey } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Authenticated Service API v1: Operational Readiness & Domain Summary.
 * Requires either `X-Service-Key` matching `process.env.TM_ADMIN_SERVICE_KEY`
 * or an authenticated `admin` Bearer session token.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'service:summary', 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }

  const auth = requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const [
      company,
      config,
      activeProducts,
      totalProducts,
      publishedPosts,
      publishedPages,
      openOrders,
      unreadInquiries,
      activeWarehouses,
    ] = await Promise.all([
      getCompanyModel(conn).findOne({ key: 'primary' }).lean(),
      getSystemConfigModel(conn).findOne({ key: 'primary' }).lean(),
      getProductModel(conn).countDocuments({ status: 'active' }),
      getProductModel(conn).countDocuments({}),
      getPostModel(conn).countDocuments({ status: 'published' }),
      getStaticPageModel(conn).countDocuments({ status: 'published' }),
      getOrderModel(conn).countDocuments({ status: { $in: ['pending', 'confirmed', 'shipping'] } }),
      getInquiryModel(conn).countDocuments({ status: { $in: ['new', 'in_progress'] } }),
      getWarehouseModel(conn).countDocuments({ active: true }),
    ]);

    return NextResponse.json(
      {
        version: 'v1',
        authMode: auth.mode,
        timestamp: new Date().toISOString(),
        company: {
          brandName: company?.brandName ?? '',
          taxCode: company?.taxCode ?? '',
          email: company?.email ?? '',
        },
        config: {
          publishToWebsite: config?.publishToWebsite ?? true,
          siteShortName: config?.siteShortName ?? '',
          timezone: config?.timezone ?? 'Asia/Ho_Chi_Minh',
          baseCurrency: config?.finance?.baseCurrency ?? 'VND',
          defaultSiteLocale: config?.localization?.defaultSiteLocale ?? 'vi',
        },
        counts: {
          activeProducts,
          totalProducts,
          publishedPosts,
          publishedPages,
          openOrders,
          unreadInquiries,
          activeWarehouses,
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'service.summary_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to compute service summary' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

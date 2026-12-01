import { NextRequest, NextResponse } from 'next/server';
import { buildPublicCorsHeaders } from '@/server/security/cors';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * OpenAPI 3.1 machine-readable specification for TM-Admin v1 Public, Service, Portal, Webhook, and Workspace APIs.
 * Used for TM-Site integration handover and contract verification.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'TM-Admin Platform API',
      version: '1.1.0',
      description:
        'Versioned public read-only APIs, authenticated service APIs, customer/supplier portals, signed shipping webhooks, and TM-Hub Direct API + TOTP session endpoints for TM-Admin & TM-Site.',
    },
    servers: [{ url: '/', description: 'Current TM-Admin deployment' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description:
            'HMAC-SHA256 signed session token (or HttpOnly tm_admin_session cookie) issued by /api/auth/login, /api/auth/totp, or /api/auth/refresh.',
        },
        ServiceKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Service-Key',
          description: 'Server-to-server integration key matching TM_ADMIN_SERVICE_KEY.',
        },
        WebhookSignatureAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Shipping-Signature',
          description:
            'HMAC-SHA256 hex digest signed with carrier webhookSecret (optional X-Shipping-Timestamp replay protection within ±300s).',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          required: ['error'],
          properties: {
            error: { type: 'string' },
          },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Liveness health check',
          responses: { '200': { description: 'Service is alive with safe database status' } },
        },
      },
      '/api/ready': {
        get: {
          summary: 'Readiness probe with live MongoDB ping',
          responses: {
            '200': { description: 'Database ready' },
            '503': { description: 'Database unavailable' },
          },
        },
      },
      '/api/auth/me': {
        get: {
          summary: 'Current session, RBAC permissions, and TM-Hub configuration status',
          responses: { '200': { description: 'Session metadata' } },
        },
      },
      '/api/auth/login': {
        post: {
          summary: 'Authenticate via TM-Hub Direct API and issue role-routed session or TOTP challenge',
          responses: {
            '200': { description: 'Authenticated or pendingTotpToken challenge issued' },
            '400': { description: 'Invalid credentials payload' },
            '401': { description: 'Invalid TM-Hub credentials' },
            '403': { description: 'Account lacks an authorized TM-Admin role' },
            '429': { description: 'Rate limit exceeded' },
            '503': { description: 'TM-Hub unconfigured or unreachable' },
          },
        },
      },
      '/api/auth/totp': {
        post: {
          summary: 'Verify 2FA TOTP code via TM-Hub and establish session',
          responses: {
            '200': { description: '2FA verified and session token/cookie issued' },
            '400': { description: 'Invalid verification code payload' },
            '401': { description: 'Invalid or expired TOTP code' },
            '403': { description: 'Account lacks an authorized TM-Admin role' },
            '429': { description: 'Rate limit exceeded' },
            '503': { description: 'TM-Hub unconfigured or unreachable' },
          },
        },
      },
      '/api/auth/refresh': {
        post: {
          summary: 'Rotate active Bearer/cookie session token',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Rotated token issued' },
            '401': { description: 'Session expired or revoked' },
          },
        },
      },
      '/api/auth/logout': {
        post: {
          summary: 'Revoke active session token and clear session cookie',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Signed out' } },
        },
      },
      '/api/auth/setup': {
        post: {
          deprecated: true,
          summary: 'Retired local admin bootstrap (TM-Hub Direct API is the sole identity provider)',
          responses: {
            '410': { description: 'Endpoint permanently retired' },
          },
        },
      },
      '/api/auth/register-portal': {
        post: {
          deprecated: true,
          summary: 'Disabled public self-registration (accounts are provisioned centrally in TM-Hub)',
          responses: {
            '403': { description: 'Public registration disabled' },
          },
        },
      },
      '/api/auth/hub-callback': {
        get: {
          deprecated: true,
          summary: 'Retired legacy OAuth redirect callback (replaced by TM-Hub Direct API + TOTP)',
          responses: {
            '410': { description: 'Endpoint permanently retired' },
          },
        },
      },
      '/api/accounts': {
        get: {
          summary: 'List TM-Hub linked account metadata directory (admin-only RBAC)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Sanitized account directory (no password hashes)' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
          },
        },
        post: {
          deprecated: true,
          summary: 'Retired local account creation (provision users centrally in TM-Hub)',
          security: [{ BearerAuth: [] }],
          responses: {
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
            '410': { description: 'Local account creation permanently retired' },
          },
        },
      },
      '/api/accounts/{id}': {
        patch: {
          summary: 'Update account business metadata (displayName, role, linkedEntityCode, active)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Account metadata updated' },
            '400': { description: 'Invalid payload or password modification attempted' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
            '404': { description: 'Account not found' },
          },
        },
        delete: {
          summary: 'Delete account metadata record (cannot delete active self session)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Account metadata deleted' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
            '409': { description: 'Cannot delete currently signed-in account' },
          },
        },
      },
      '/api/analytics/dashboard': {
        get: {
          summary: 'Aggregated 7-day and 30-day revenue, cashflow, receivables, payables, and shipment metrics',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Dashboard analytics series and KPI summary' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders view permission required' },
          },
        },
      },
      '/api/orders': {
        get: {
          summary: 'List workspace sales/POS orders (workspace RBAC enforced)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Order list' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders view permission required' },
          },
        },
        post: {
          summary: 'Create sales/POS order with atomic inventory deduction & X-Idempotency-Key replay safety',
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              name: 'X-Idempotency-Key',
              in: 'header',
              required: false,
              schema: { type: 'string', pattern: '^[a-zA-Z0-9._-]{8,128}$' },
              description: 'Optional deduplication key preventing double order creation or stock deduction on retry.',
            },
          ],
          responses: {
            '200': { description: 'Idempotent replay of existing order (X-Idempotency-Replayed: true)' },
            '201': { description: 'Order created and stock atomically deducted' },
            '400': { description: 'Invalid payload or malformed X-Idempotency-Key' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders create permission required' },
            '409': { description: 'Insufficient product inventory (atomically rolled back)' },
          },
        },
      },
      '/api/quotations': {
        get: {
          summary: 'List B2B/retail sales quotations',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Quotation list' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders view permission required' },
          },
        },
        post: {
          summary: 'Create sales quotation with itemized pricing and validity date',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Quotation created' },
            '400': { description: 'Invalid quotation payload' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders create permission required' },
          },
        },
      },
      '/api/quotations/{id}/convert': {
        post: {
          summary: 'Convert an accepted quotation into a live sales order',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Order created from quotation' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Orders create permission required' },
            '409': { description: 'Quotation already converted or invalid state' },
          },
        },
      },
      '/api/shipping/carriers': {
        get: {
          summary: 'List configured shipping carriers (secrets masked)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Carrier list' },
            '401': { description: 'Authentication required' },
          },
        },
        post: {
          summary: 'Create shipping carrier configuration',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Carrier created' },
            '400': { description: 'Invalid carrier payload' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/api/shipping/calculate': {
        post: {
          summary: 'Estimate shipping rates across active carriers',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Calculated carrier rate quotes' },
            '400': { description: 'Invalid rate calculation payload' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/api/shipping/shipments': {
        get: {
          summary: 'List shipments and tracking logs',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Shipment list' },
            '401': { description: 'Authentication required' },
          },
        },
        post: {
          summary: 'Create shipment linked to an order and carrier',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Shipment created' },
            '400': { description: 'Invalid shipment payload' },
            '401': { description: 'Authentication required' },
          },
        },
      },
      '/api/hr/attendances': {
        get: {
          summary: 'List staff attendance records',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Attendance records' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Staff view permission required' },
          },
        },
        post: {
          summary: 'Record staff check-in/check-out attendance entry',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Attendance recorded' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Staff create permission required' },
          },
        },
      },
      '/api/hr/payrolls': {
        get: {
          summary: 'List monthly payroll sheets',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Payroll records' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Staff view permission required' },
          },
        },
        post: {
          summary: 'Generate or save staff payroll record',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Payroll created' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Staff create permission required' },
          },
        },
      },
      '/api/customer-segments': {
        get: {
          summary: 'List CRM customer segments and discount rules',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Customer segments' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customers view permission required' },
          },
        },
        post: {
          summary: 'Create a customer segment',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Segment created' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customers create permission required' },
          },
        },
      },
      '/api/providers': {
        get: {
          summary: 'List app-managed AI and infrastructure provider configurations (secrets masked)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Provider catalog and runtime status' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Settings view permission required' },
          },
        },
        put: {
          summary: 'Save encrypted provider configuration and API secrets',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Provider configuration saved' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Settings edit permission required' },
          },
        },
      },
      '/api/providers/models': {
        post: {
          summary: 'Synchronize available AI models from configured provider endpoint',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Model catalog synced' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Settings edit permission required' },
          },
        },
      },
      '/api/providers/test': {
        post: {
          summary: 'Verify live connectivity for a configured AI or infrastructure provider',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Connectivity verification result' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Settings edit permission required' },
          },
        },
      },
      '/api/v1/webhooks/shipping/{carrierCode}': {
        post: {
          summary: 'Receive signed shipping carrier tracking status webhook',
          security: [{ WebhookSignatureAuth: [] }],
          responses: {
            '200': { description: 'Webhook processed (or idempotent duplicate ignored)' },
            '400': { description: 'Invalid carrier code or malformed payload' },
            '401': { description: 'Missing/invalid HMAC signature or replay timestamp' },
            '404': { description: 'Carrier or shipment not found' },
          },
        },
      },
      '/api/v1/public/bootstrap': {
        get: {
          summary: 'Public company profile, locales, config, and navigation menus for TM-Site',
          responses: {
            '200': { description: 'Bootstrap payload' },
            '404': { description: 'Public API disabled' },
            '503': { description: 'Database unavailable' },
          },
        },
      },
      '/api/v1/public/branding': {
        get: {
          summary: 'Server-resolved tenant branding & PWA icon asset URLs',
          responses: {
            '200': { description: 'Resolved tenant branding asset URLs' },
          },
        },
      },
      '/api/v1/public/push-config': {
        get: {
          summary: 'Web Push VAPID readiness & public key metadata (never exposes private key)',
          responses: {
            '200': { description: 'VAPID public readiness payload' },
          },
        },
      },
      '/api/v1/public/products': {
        get: {
          summary: 'Published public product catalog',
          parameters: [
            { name: 'locale', in: 'query', schema: { type: 'string', default: 'vi' } },
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
          ],
          responses: { '200': { description: 'Paginated active products' } },
        },
      },
      '/api/v1/public/posts': {
        get: {
          summary: 'Published public articles',
          responses: { '200': { description: 'Paginated published posts' } },
        },
      },
      '/api/v1/public/pages': {
        get: {
          summary: 'Published static pages and SEO metadata',
          responses: { '200': { description: 'Published static pages' } },
        },
      },
      '/api/v1/public/orders/lookup': {
        get: {
          summary: 'Customer Portal order status lookup (code + phone verification)',
          responses: {
            '200': { description: 'Sanitized order summary' },
            '400': { description: 'Missing code or phone' },
            '404': { description: 'Order not found' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/public/supplier/orders': {
        get: {
          summary: 'Supplier Portal purchase order lookup (PO code + supplier phone)',
          responses: {
            '200': { description: 'Sanitized purchase order summary' },
            '400': { description: 'Missing PO code or phone' },
            '404': { description: 'Purchase order not found' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/public/inquiries': {
        post: {
          summary: 'Submit customer or supplier inquiry',
          responses: {
            '201': { description: 'Inquiry accepted' },
            '400': { description: 'Invalid inquiry payload' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/portal/my-orders': {
        get: {
          summary: 'Authenticated customer order history strictly scoped to verified session',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Customer-owned order history' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customer portal role required' },
          },
        },
      },
      '/api/v1/portal/my-quotations': {
        get: {
          summary: 'Authenticated customer quotations strictly scoped to verified session (portal-safe DTO)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Customer-owned quotations' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customer portal role required' },
          },
        },
        post: {
          summary: 'Accept or reject a sent quotation from the Customer Portal',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Quotation status updated' },
            '400': { description: 'Invalid quotation action payload' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customer portal role required' },
            '409': { description: 'Quotation no longer awaiting confirmation' },
          },
        },
      },
      '/api/v1/portal/my-purchase-orders': {
        get: {
          summary: 'Authenticated supplier purchase order history strictly scoped to verified session',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Supplier-owned purchase orders' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Supplier portal role required' },
          },
        },
      },
      '/api/v1/service/summary': {
        get: {
          summary: 'Authenticated operational summary & readiness counts',
          security: [{ ServiceKeyAuth: [] }, { BearerAuth: [] }],
          responses: {
            '200': { description: 'Domain counts and company snapshot' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
          },
        },
      },
      '/api/v1/service/catalog': {
        get: {
          summary: 'Authenticated full catalog feed for TM-Site SSR & ERP sync',
          security: [{ ServiceKeyAuth: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'draft', 'out_of_stock'] } },
            { name: 'sort', in: 'query', schema: { type: 'string', enum: ['updated_desc', 'price_asc', 'price_desc', 'stock_asc', 'sku_asc'] } },
          ],
          responses: { '200': { description: 'Paginated catalog feed' } },
        },
      },
      '/api/v1/service/orders': {
        get: {
          summary: 'Authenticated orders reconciliation feed',
          security: [{ ServiceKeyAuth: [] }, { BearerAuth: [] }],
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'confirmed', 'shipping', 'completed', 'cancelled'] } },
            { name: 'channel', in: 'query', schema: { type: 'string', enum: ['pos', 'website', 'wholesale'] } },
          ],
          responses: { '200': { description: 'Paginated orders feed' } },
        },
      },
      '/api/system/maintenance': {
        get: {
          summary: 'Admin database collection inventory and integrity diagnostics',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Diagnostics report' } },
        },
        post: {
          summary: 'Run dry-run check or idempotent maintenance reconciliation',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Operation summary' } },
        },
      },
    },
  };

  return NextResponse.json(spec, {
    status: 200,
    headers: {
      'Cache-Control': 'public, max-age=300',
      'X-Request-Id': requestId,
      ...corsHeaders,
    },
  });
}

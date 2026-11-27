import { NextRequest, NextResponse } from 'next/server';
import { buildPublicCorsHeaders } from '@/server/security/cors';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * OpenAPI 3.1 machine-readable specification for TM-Admin v1 Public, Service, and Auth APIs.
 * Used for TM-Site integration handover and contract verification.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);

  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'TM-Admin Platform API',
      version: '1.0.0',
      description:
        'Versioned public read-only APIs, authenticated service APIs, and role-based session endpoints for TM-Admin & TM-Site.',
    },
    servers: [{ url: '/', description: 'Current TM-Admin deployment' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'HMAC-SHA256 signed session token issued by /api/auth/login or /api/auth/refresh.',
        },
        ServiceKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-Service-Key',
          description: 'Server-to-server integration key matching TM_ADMIN_SERVICE_KEY.',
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
          responses: { '200': { description: 'Service is alive' } },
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
          summary: 'Current session & auth configuration status',
          responses: { '200': { description: 'Session metadata' } },
        },
      },
      '/api/auth/login': {
        post: {
          summary: 'Sign in and receive role-routed Bearer session token',
          responses: {
            '200': { description: 'Authenticated' },
            '401': { description: 'Invalid credentials' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/auth/refresh': {
        post: {
          summary: 'Rotate active Bearer session token',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Rotated token issued' },
            '401': { description: 'Session expired or revoked' },
          },
        },
      },
      '/api/auth/setup': {
        post: {
          summary: 'One-time initial administrator account claim (locks permanently once claimed)',
          responses: {
            '201': { description: 'Admin account created and Bearer session token issued' },
            '400': { description: 'Invalid email, displayName, or weak password' },
            '403': { description: 'Initial setup already completed or locked by ADMIN_PASSCODE/TM-Hub' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/auth/register-portal': {
        post: {
          summary: 'Self-registration strictly scoped to customer or supplier portal accounts',
          responses: {
            '201': { description: 'Portal account created and Bearer session token issued' },
            '400': { description: 'Invalid payload or non-portal role requested' },
            '403': { description: 'Unverified linkedEntityCode ownership' },
            '409': { description: 'Email already registered' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/auth/hub-callback': {
        get: {
          summary: 'TM-Hub centralized IAM authorization code exchange callback',
          responses: {
            '200': { description: 'Session established via TM-Hub' },
            '400': { description: 'Missing or invalid callback parameters' },
            '503': { description: 'TM-Hub integration not configured' },
          },
        },
      },
      '/api/auth/logout': {
        post: {
          summary: 'Revoke active session token',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Signed out' } },
        },
      },
      '/api/accounts': {
        get: {
          summary: 'List workspace and portal accounts (admin-only RBAC)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Sanitized account directory (no password hashes)' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
          },
        },
        post: {
          summary: 'Provision a new workspace or portal account (admin-only RBAC)',
          security: [{ BearerAuth: [] }],
          responses: {
            '201': { description: 'Account created' },
            '400': { description: 'Validation error' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Admin permission required' },
            '409': { description: 'Email already registered' },
          },
        },
      },
      '/api/v1/public/bootstrap': {
        get: {
          summary: 'Public company profile, locales, config, and navigation menus for TM-Site',
          responses: {
            '200': { description: 'Bootstrap payload' },
            '404': { description: 'Public API disabled' },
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
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/portal/my-orders': {
        get: {
          summary: 'Authenticated customer order history strictly scoped to verified Bearer session',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': { description: 'Customer-owned order history' },
            '401': { description: 'Authentication required' },
            '403': { description: 'Customer portal role required' },
          },
        },
      },
      '/api/v1/portal/my-purchase-orders': {
        get: {
          summary: 'Authenticated supplier purchase order history strictly scoped to verified Bearer session',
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

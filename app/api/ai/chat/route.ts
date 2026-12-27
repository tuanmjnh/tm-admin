import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildDiacriticRegexPattern } from '@/lib/search';
import { generateChatWithConfiguredAI } from '@/server/ai/client';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel } from '@/server/models/Customer';
import { getDeliveryDispatchModel } from '@/server/models/DeliveryDispatch';
import { getOrderModel } from '@/server/models/Order';
import { getPostModel } from '@/server/models/Post';
import { getProductModel } from '@/server/models/Product';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
});

const aiChatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1).max(30),
  locale: z.enum(['vi', 'en']).optional().default('vi'),
  includeLiveContext: z.boolean().optional().default(true),
  preferredProvider: z.string().trim().max(60).optional(),
});

const PORTAL_ONLY_ROLES = new Set(['customer', 'supplier', 'portal']);

function extractLocalizedProductName(rawName: unknown, fallback: string): string {
  if (!rawName) return fallback;
  if (rawName instanceof Map) {
    return String(rawName.get('vi') || rawName.get('en') || fallback);
  }
  if (typeof rawName === 'object') {
    const obj = rawName as Record<string, unknown>;
    return String(obj.vi || obj.en || fallback);
  }
  return typeof rawName === 'string' && rawName.trim() ? rawName : fallback;
}

function extractLookupKeywords(text: string): string[] {
  const stopWords = new Set([
    'cua', 'cho', 'voi', 'trong', 'nhung', 'cac', 'nay', 'kia', 'bao', 'nhieu',
    'the', 'and', 'for', 'with', 'from', 'what', 'how', 'many', 'list', 'show',
    'hay', 'giup', 'toi', 'kiem', 'tra', 'don', 'hang', 'san', 'pham', 'kho',
  ]);
  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\-_]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));
  return Array.from(new Set(tokens)).slice(0, 4);
}

interface WorkspaceSnapshotSummary {
  text: string;
  stats: {
    products: number;
    lowStock: number;
    orders: number;
    pendingOrders: number;
    customers: number;
    warehouses: number;
    deliveriesActive: number;
    posts: number;
  };
}

async function buildLiveWorkspaceContext(
  latestUserMessage: string,
  allowedModules: Set<string>,
  isAdmin: boolean
): Promise<WorkspaceSnapshotSummary | null> {
  const conn = await getMongoConnection();
  if (!conn) return null;

  const canProducts = isAdmin || allowedModules.has('products') || allowedModules.has('inventory');
  const canOrders = isAdmin || allowedModules.has('orders') || allowedModules.has('shipping');
  const canCustomers = isAdmin || allowedModules.has('customers');
  const canContent = isAdmin || allowedModules.has('content');

  const Product = getProductModel(conn);
  const Order = getOrderModel(conn);
  const Customer = getCustomerModel(conn);
  const Warehouse = getWarehouseModel(conn);
  const DeliveryDispatch = getDeliveryDispatchModel(conn);
  const Post = getPostModel(conn);

  const [
    productsCount,
    lowStockDocs,
    ordersCount,
    pendingOrdersDocs,
    customersCount,
    warehousesDocs,
    activeDispatchesCount,
    postsCount,
  ] = await Promise.all([
    canProducts ? Product.countDocuments({}) : Promise.resolve(0),
    canProducts
      ? Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
          .select('sku name stock lowStockThreshold price')
          .sort({ stock: 1 })
          .limit(8)
          .lean()
      : Promise.resolve([]),
    canOrders ? Order.countDocuments({}) : Promise.resolve(0),
    canOrders
      ? Order.find({ status: { $in: ['pending', 'confirmed', 'shipping'] } })
          .select('orderCode customerName total status paymentStatus createdAt')
          .sort({ createdAt: -1 })
          .limit(8)
          .lean()
      : Promise.resolve([]),
    canCustomers ? Customer.countDocuments({}) : Promise.resolve(0),
    canProducts
      ? Warehouse.find({ active: true }).select('code name isDefault').limit(10).lean()
      : Promise.resolve([]),
    canOrders
      ? DeliveryDispatch.countDocuments({ status: { $in: ['scheduled', 'in_transit'] } })
      : Promise.resolve(0),
    canContent ? Post.countDocuments({}) : Promise.resolve(0),
  ]);

  const lines: string[] = [
    'LIVE WORKSPACE OPERATIONAL SNAPSHOT (read-only from MongoDB):',
    `- Products: ${productsCount} total (${lowStockDocs.length} shown at/below low-stock threshold)`,
    `- Orders: ${ordersCount} total (${pendingOrdersDocs.length} active/pending shown)`,
    `- Active Delivery Dispatches: ${activeDispatchesCount}`,
    `- Customers: ${customersCount}`,
    `- Active Warehouses: ${warehousesDocs.map((w) => `${w.code}:${w.name}`).join(', ') || 'none'}`,
    `- CMS Posts: ${postsCount}`,
  ];

  if (lowStockDocs.length > 0) {
    lines.push(
      'Low-stock products:',
      ...lowStockDocs.map((p) => {
        const name = extractLocalizedProductName(p.name, p.sku);
        return `  * ${p.sku} | ${name} | stock=${p.stock} (threshold=${p.lowStockThreshold}) | price=${p.price} VND`;
      })
    );
  }

  if (pendingOrdersDocs.length > 0) {
    lines.push(
      'Recent open orders:',
      ...pendingOrdersDocs.map(
        (o) =>
          `  * ${o.orderCode} | ${o.customerName} | total=${o.total} VND | status=${o.status} | payment=${o.paymentStatus}`
      )
    );
  }

  // Targeted lookup by keywords in the latest user message (SKU, order code, product/customer name)
  const keywords = extractLookupKeywords(latestUserMessage);
  if (keywords.length > 0) {
    const patterns = keywords.map((kw) => buildDiacriticRegexPattern(kw, 64)).filter(Boolean);
    const regex = patterns.length > 0 ? new RegExp(patterns.join('|'), 'i') : null;
    if (regex) {
      const [matchedProducts, matchedOrders] = await Promise.all([
        canProducts
          ? Product.find({
              $or: [{ sku: regex }, { 'name.vi': regex }, { 'name.en': regex }],
            })
              .select('sku name stock price status categoryName')
              .limit(6)
              .lean()
          : Promise.resolve([]),
        canOrders
          ? Order.find({
              $or: [{ orderCode: regex }, { customerName: regex }, { packageCode: regex }],
            })
              .select('orderCode customerName packageCode total status paymentStatus')
              .limit(6)
              .lean()
          : Promise.resolve([]),
      ]);

      if (matchedProducts.length > 0) {
        lines.push(
          'Matched products for query:',
          ...matchedProducts.map((p) => {
            const name = extractLocalizedProductName(p.name, p.sku);
            return `  * ${p.sku} | ${name} | stock=${p.stock} | price=${p.price} VND | status=${p.status}`;
          })
        );
      }
      if (matchedOrders.length > 0) {
        lines.push(
          'Matched orders for query:',
          ...matchedOrders.map(
            (o) =>
              `  * ${o.orderCode}${o.packageCode ? ` (${o.packageCode})` : ''} | ${o.customerName} | total=${o.total} VND | status=${o.status}/${o.paymentStatus}`
          )
        );
      }
    }
  }

  return {
    text: lines.join('\n'),
    stats: {
      products: productsCount,
      lowStock: lowStockDocs.length,
      orders: ordersCount,
      pendingOrders: pendingOrdersDocs.length,
      customers: customersCount,
      warehouses: warehousesDocs.length,
      deliveriesActive: activeDispatchesCount,
      posts: postsCount,
    },
  };
}

/**
 * POST /api/ai/chat
 * Internal staff AI assistant chat workspace with optional RBAC-scoped live MongoDB context.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:ai_chat', 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many chat requests. Please wait a moment.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const roleLower = String(auth.user.role || '').toLowerCase();
  if (PORTAL_ONLY_ROLES.has(roleLower)) {
    return NextResponse.json(
      { error: 'AI Chat workspace is restricted to internal staff accounts.' },
      { status: 403, headers: baseHeaders }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = aiChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const { messages, locale, includeLiveContext, preferredProvider } = parsed.data;
  const latestUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!latestUser) {
    return NextResponse.json(
      { error: 'At least one user message is required.' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const isAdmin =
      roleLower === 'root' || roleLower === 'admin' || roleLower === 'super_admin';
    const resolvedPermissions = await resolveUserPermissions(auth.user);
    const allowedModules = new Set<string>(
      Object.entries(resolvedPermissions)
        .filter(([, actions]) => Array.isArray(actions) && actions.includes('view'))
        .map(([mod]) => mod)
    );

    const liveSnapshot = includeLiveContext
      ? await buildLiveWorkspaceContext(latestUser.content, allowedModules, isAdmin).catch(
          () => null
        )
      : null;

    const replyLang = locale === 'en' ? 'English' : 'Vietnamese';
    const systemPromptParts = [
      `You are the internal operations & content assistant for TM-Admin staff (logged-in user: ${auth.user.displayName || auth.user.email || 'Staff'}).`,
      `Respond clearly, concisely, and practically in ${replyLang} unless the user writes in another language.`,
      'Help staff with: operational Q&A, inventory/order lookups, drafting Vietnamese/English SEO articles, architecture & interior project descriptions, customer responses, and quotation preparation.',
      'Never invent exact stock numbers, order totals, or customer records that are not present in the provided live snapshot. If data is missing or not permitted, say so transparently.',
      'Use clean plain markdown (headings, bullet lists, bold labels) without raw HTML or scripts.',
    ];

    if (liveSnapshot) {
      systemPromptParts.push(liveSnapshot.text);
    }

    const { providerKey, result } = await generateChatWithConfiguredAI(
      {
        messages: [
          { role: 'system', content: systemPromptParts.join('\n\n') },
          ...messages.map((m) => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
          })),
        ],
        temperature: 0.45,
        maxTokens: 2000,
      },
      preferredProvider
    );

    const reply = (result.content || '').trim();
    if (!reply) {
      return NextResponse.json(
        { error: 'AI provider returned an empty reply. Please retry.' },
        { status: 502, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        reply,
        providerKey,
        model: result.model ?? '',
        contextUsed: Boolean(liveSnapshot),
        stats: liveSnapshot?.stats ?? null,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI chat request failed';
    logServerEvent('error', 'ai.chat_failed', requestId, {
      error: message,
      actor: auth.user.email || auth.user.id,
    });
    return NextResponse.json(
      { error: message },
      { status: message.includes('No enabled AI provider') ? 503 : 502, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getShippingCarrierModel } from '@/server/models/ShippingCarrier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { calculateShippingFeeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ZONE_MULTIPLIER: Record<'inner_city' | 'provincial' | 'remote', number> = {
  inner_city: 1,
  provincial: 1.25,
  remote: 1.55,
};

const TIER_MULTIPLIER: Record<'standard' | 'express', number> = {
  standard: 1,
  express: 1.4,
};

function roundTo500(val: number): number {
  return Math.round(val / 500) * 500;
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'view', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = calculateShippingFeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shipping calculation payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, quotes: [] }, { status: 200, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    const filter: Record<string, unknown> = { isActive: true };
    if (parsed.data.carrierCode) {
      filter.code = parsed.data.carrierCode.toLowerCase();
    }
    const carriers = await Carrier.find(filter).sort({ isDefault: -1, title: 1 }).lean();

    const { weightGrams, orderValue, codAmount, zone, serviceTier } = parsed.data;
    const extraKg = Math.max(0, Math.ceil((weightGrams - 500) / 1000));
    const zoneFactor = ZONE_MULTIPLIER[zone];
    const tierFactor = TIER_MULTIPLIER[serviceTier];

    const quotes = carriers.map((c) => {
      const baseFee = c.rateCard?.baseFee ?? 30000;
      const perKgFee = c.rateCard?.perKgFee ?? 5000;
      const codFeePercent = c.rateCard?.codFeePercent ?? 1;
      const freeShipThreshold = c.rateCard?.freeShipThreshold ?? 0;
      const minDays = c.rateCard?.estimatedDaysMin ?? 1;
      const maxDays = c.rateCard?.estimatedDaysMax ?? 3;

      const freeShipApplied = freeShipThreshold > 0 && orderValue >= freeShipThreshold;
      const rawFreight = Math.round((baseFee + extraKg * perKgFee) * zoneFactor * tierFactor);
      const freightFee = freeShipApplied ? 0 : roundTo500(rawFreight);
      const codFee = codAmount > 0 ? roundTo500((codAmount * codFeePercent) / 100) : 0;
      const totalFee = freightFee + codFee;

      const adjMin = serviceTier === 'express' ? Math.max(1, minDays - 1) : minDays;
      const adjMax =
        zone === 'remote' ? maxDays + 2 : zone === 'provincial' ? maxDays + 1 : maxDays;

      return {
        carrierId: String(c._id),
        carrierCode: c.code,
        carrierTitle: c.title,
        isDefault: Boolean(c.isDefault),
        freightFee,
        codFee,
        totalFee,
        freeShipApplied,
        estimatedDaysMin: adjMin,
        estimatedDaysMax: Math.max(adjMin, adjMax),
      };
    });

    quotes.sort((a, b) => a.totalFee - b.totalFee);

    return NextResponse.json({ connected: true, quotes }, { headers });
  } catch (err) {
    logServerEvent('error', 'shipping.calculate.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to calculate shipping fees' }, { status: 500, headers });
  }
}

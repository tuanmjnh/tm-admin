import 'server-only';
import type { Connection } from 'mongoose';
import type { SecurityPolicyConfig } from '@/lib/systemConfig';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { DEFAULT_SECURITY_POLICY, normalizeSecurityPolicy } from './securityPolicy';

export async function loadSecurityPolicy(conn: Connection | null): Promise<SecurityPolicyConfig> {
  if (!conn) return { ...DEFAULT_SECURITY_POLICY };
  try {
    const SystemConfig = getSystemConfigModel(conn);
    const doc = await SystemConfig.findOne({ key: 'primary' })
      .select('securityPolicy')
      .lean();
    return normalizeSecurityPolicy(doc?.securityPolicy);
  } catch {
    return { ...DEFAULT_SECURITY_POLICY };
  }
}

export async function saveSecurityPolicy(
  conn: Connection,
  partial: Partial<SecurityPolicyConfig>
): Promise<SecurityPolicyConfig> {
  const current = await loadSecurityPolicy(conn);
  const next = normalizeSecurityPolicy({ ...current, ...partial });
  const SystemConfig = getSystemConfigModel(conn);
  await SystemConfig.updateOne(
    { key: 'primary' },
    { $set: { securityPolicy: next } },
    { upsert: true }
  );
  return next;
}

import 'server-only';
import crypto from 'node:crypto';
import type { Connection } from 'mongoose';
import { hashPassword } from '@/server/auth/password';
import { getAccountModel } from '@/server/models/Account';
import type { AccountRole } from '@/server/policies/permissions';

declare global {
  var __tmEnvBootstrapDoneSig: string | undefined;
  var __tmEnvBootstrapPromise: Promise<void> | undefined;
}

interface EnvAccountSpec {
  email: string;
  username?: string;
  displayName: string;
  password: string;
  role: Extract<AccountRole, 'root' | 'admin'>;
  roleCodes: string[];
}

function readEnvBootstrapSpecs(): EnvAccountSpec[] {
  const specs: EnvAccountSpec[] = [];

  const rootEmail = (process.env.SEED_ROOT_EMAIL || '').trim().toLowerCase();
  const rootUsername = (process.env.SEED_ROOT_USERNAME || '').trim().toLowerCase() || undefined;
  const rootName = (process.env.SEED_ROOT_NAME || 'Root Administrator').trim();
  const rootPassword = (process.env.SEED_ROOT_PASSWORD || '').trim();

  if (rootEmail && rootPassword.length >= 8) {
    specs.push({
      email: rootEmail,
      username: rootUsername,
      displayName: rootName,
      password: rootPassword,
      role: 'root',
      roleCodes: ['root', 'admin'],
    });
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminUsername = (process.env.SEED_ADMIN_USERNAME || '').trim().toLowerCase() || undefined;
  const adminName = (process.env.SEED_ADMIN_NAME || 'System Administrator').trim();
  const adminPassword = (process.env.SEED_ADMIN_PASSWORD || '').trim();

  const collidesWithRoot =
    (Boolean(rootEmail) && adminEmail === rootEmail) ||
    (Boolean(rootUsername) && Boolean(adminUsername) && adminUsername === rootUsername);

  if (adminEmail && adminPassword.length >= 8 && !collidesWithRoot) {
    specs.push({
      email: adminEmail,
      username: adminUsername,
      displayName: adminName,
      password: adminPassword,
      role: 'admin',
      roleCodes: ['admin'],
    });
  }

  return specs;
}

/**
 * Idempotently provisions missing Root (`SEED_ROOT_*`) and Admin (`SEED_ADMIN_*`)
 * accounts from server-side environment secrets into MongoDB on first sign-in.
 *
 * Security invariants:
 * - Never uses hardcoded fallback passwords.
 * - Never overwrites existing accounts or resets already-provisioned passwords.
 * - Runs once per process per env configuration signature.
 */
export async function ensureEnvBootstrapAccounts(conn: Connection): Promise<void> {
  const specs = readEnvBootstrapSpecs();
  if (specs.length === 0) return;

  const signature = crypto
    .createHash('sha256')
    .update(specs.map((s) => `${s.role}:${s.email}:${s.username ?? ''}`).join('|'))
    .digest('hex');

  if (global.__tmEnvBootstrapDoneSig === signature) return;
  if (global.__tmEnvBootstrapPromise) {
    await global.__tmEnvBootstrapPromise;
    return;
  }

  const task = (async () => {
    const Account = getAccountModel(conn);
    for (const spec of specs) {
      const lookupFilters: Record<string, unknown>[] = [{ email: spec.email }];
      if (spec.username) {
        lookupFilters.push({ username: spec.username });
      }
      const existing = await Account.findOne({ $or: lookupFilters }).select('_id').lean();
      if (existing) continue;

      const passwordHash = await hashPassword(spec.password);
      try {
        await Account.create({
          email: spec.email,
          ...(spec.username ? { username: spec.username } : {}),
          displayName: spec.displayName,
          passwordHash,
          role: spec.role,
          roleCodes: spec.roleCodes,
          linkedEntityCode: '',
          active: true,
        });
      } catch (err: unknown) {
        // Ignore concurrent duplicate-key creation races (Mongo E11000)
        const code = (err as { code?: number })?.code;
        if (code !== 11000) {
          throw err;
        }
      }
    }
    global.__tmEnvBootstrapDoneSig = signature;
  })();

  global.__tmEnvBootstrapPromise = task;
  try {
    await task;
  } finally {
    global.__tmEnvBootstrapPromise = undefined;
  }
}

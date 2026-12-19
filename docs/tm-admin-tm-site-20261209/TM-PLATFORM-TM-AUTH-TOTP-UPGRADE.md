# TM-Platform — Upgrade `@tuanmjnh/tm-auth` for Full 2FA (TOTP) & Passkey (WebAuthn)

**Repository:** `tuanmjnh/tm-platform`  
**Target package:** `@tuanmjnh/tm-auth` (`0.1.0` → `0.2.0`)  
**Checked against:** npm `@tuanmjnh/tm-auth@0.1.0` and `tm-admin` source (2026-12-18)

## 1. Current Baseline Findings (`@tuanmjnh/tm-auth@0.1.0`)

Verified from `node_modules/@tuanmjnh/tm-auth`:

- `AuthCapabilities` already has `mfa: boolean` and `passkey: boolean`.
- `AuthSignInResult` already has:
  ```ts
  {
    session: AuthSession;
    mfaRequired?: boolean;
    pendingChallengeToken?: string;
  }
  ```
- `hub.js` (`createHubAuthProvider`) sets `capabilities.mfa = true`, `capabilities.passkey = true`, and maps `res.requiresTotp` / `res.pendingTotpToken` → `pendingChallengeToken`.
- **Missing in `@tuanmjnh/tm-auth@0.1.0`:**
  1. `AuthProvider` has no `verifyMfa` / `verifyTotp` method to complete step-2 TOTP or recovery-code sign-in.
  2. `AuthSignInResult` does not distinguish `'verify'` vs forced `'setup'` (`mfaMode?: 'verify' | 'setup'`).
  3. `AuthErrorCode` has no `'auth.mfa_required'`, `'auth.mfa_invalid'`, `'auth.account_locked'`, `'auth.passkey_failed'`.
  4. No Passkey (WebAuthn) contract methods on `AuthProvider` (login start/finish, register start/finish, list, delete) despite `capabilities.passkey`.
  5. `createHubAuthProvider` does not wire `hubClient.auth.verifyTotp` or passkey methods.
  6. `createCustomTokenAuthProvider` has no optional `verifyMfaHandler` or passkey handlers.
  7. No pure framework-agnostic TOTP / recovery-code helper subpath (e.g. `@tuanmjnh/tm-auth/totp`) for reuse across apps.

## 2. Recommended Contract Additions (`0.2.0`)

### 2.1 Shared Auth Error Codes & 2FA Types

```ts
export type AuthErrorCode =
  | 'auth.invalid_credentials'
  | 'auth.expired'
  | 'auth.refresh_failed'
  | 'auth.network'
  | 'auth.provider_unavailable'
  | 'auth.unauthenticated'
  | 'auth.forbidden'
  | 'auth.invalid_token'
  | 'auth.unsupported'
  | 'auth.mfa_required'
  | 'auth.mfa_invalid'
  | 'auth.account_locked'
  | 'auth.passkey_failed';

export type MfaChallengeMode = 'verify' | 'setup';

export interface MfaCredentials {
  pendingChallengeToken: string;
  code?: string;
  recoveryCode?: string;
}

export interface MfaStatus {
  enabled: boolean;
  recoveryCodesRemaining: number;
  requiredByPolicy?: boolean;
  enrolledAt?: string | null;
  lastVerifiedAt?: string | null;
}

export interface MfaSetupResult {
  secret: string;
  otpauthUri: string;
  qrDataUrl?: string;
}

export interface MfaConfirmResult {
  enabled: true;
  recoveryCodes: string[];
  recoveryCodesRemaining: number;
  session?: AuthSession;
}

export interface AuthSignInResult {
  session: AuthSession;
  mfaRequired?: boolean;
  mfaMode?: MfaChallengeMode;
  pendingChallengeToken?: string;
}
```

### 2.2 Passkey (WebAuthn) Types

Keep `@tuanmjnh/tm-auth` free of `@simplewebauthn/*` runtime lock-in (use typed JSON-compatible option/response bags or optional peer types):

```ts
export interface PasskeyCredentialSummary {
  id: string;
  credentialId: string;
  name?: string;
  deviceType?: string;
  backedUp?: boolean;
  transports?: string[];
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface PasskeyStartResult<TOptions = Record<string, unknown>> {
  challengeId: string;
  options: TOptions;
}

export interface PasskeyFinishInput<TResponse = Record<string, unknown>> {
  challengeId: string;
  response: TResponse;
  name?: string;
}
```

### 2.3 Optional Methods on `AuthProvider`

```ts
export interface AuthProvider {
  // ...existing methods...

  // 2FA / TOTP
  verifyMfa?(credentials: MfaCredentials): Promise<AuthSignInResult>;
  getMfaStatus?(): Promise<MfaStatus>;
  setupMfa?(options?: { pendingChallengeToken?: string }): Promise<MfaSetupResult>;
  confirmMfa?(input: {
    code: string;
    pendingChallengeToken?: string;
  }): Promise<MfaConfirmResult>;
  disableMfa?(input: {
    password: string;
    code?: string;
    recoveryCode?: string;
  }): Promise<void>;

  // Passkey (WebAuthn)
  startPasskeyLogin?(input?: { email?: string }): Promise<PasskeyStartResult>;
  finishPasskeyLogin?(input: PasskeyFinishInput): Promise<AuthSignInResult>;
  startPasskeyRegistration?(): Promise<PasskeyStartResult>;
  finishPasskeyRegistration?(input: PasskeyFinishInput): Promise<PasskeyCredentialSummary>;
  listPasskeys?(): Promise<PasskeyCredentialSummary[]>;
  deletePasskey?(credentialId: string): Promise<void>;
}
```

### 2.4 Adapters (`@tuanmjnh/tm-auth/hub` & `createCustomTokenAuthProvider`)

- **Hub adapter (`@tuanmjnh/tm-auth/hub`)**: wire optional `verifyTotp`, `getMfaStatus`, `setupMfa`, `confirmMfa`, `disableMfa`, and passkey methods (`startPasskeyLogin`, `finishPasskeyLogin`, `startPasskeyRegistration`, `finishPasskeyRegistration`, `listPasskeys`, `deletePasskey`) when present on `hubClient.auth`, otherwise throw `AuthError('auth.unsupported', ...)`. Only report `capabilities.mfa` / `capabilities.passkey` as `true` when the backing methods actually exist (or keep explicit opt-in flags).
- **Custom token adapter (`createCustomTokenAuthProvider`)**: accept optional handlers for MFA (`verifyMfaHandler`, etc.) and passkey (`startPasskeyLoginHandler`, `finishPasskeyLoginHandler`, etc.).

### 2.5 Optional Subpath `@tuanmjnh/tm-auth/totp` (Pure Helpers)

Export zero-dependency RFC 6238 helpers (using Node `crypto` or WebCrypto) so `tm-admin`, `tm-site`, and satellites do not duplicate them:

- `encodeBase32`, `decodeBase32`, `generateTotpSecret`
- `buildOtpAuthUri`
- `computeTotpCode`, `verifyTotpCode` (constant-time compare, `±windowSteps`, replay rejection via `lastUsedStep`)
- `generateRecoveryCodes`, `hashRecoveryCode`, `consumeRecoveryCode` (constant-time single-use removal)

## 3. TM-Admin Alignment (Already Completed Locally)

`tm-admin` implements full standalone TOTP login & recovery codes (`server/auth/totp.ts`, `app/api/auth/mfa/{verify,setup,confirm,disable,status}/route.ts`) and aligns with `@tuanmjnh/tm-auth`:

- `POST /api/auth/login` returns both `challengeToken` and `pendingChallengeToken` (plus `requiresTotp` and `mfaMode: 'verify' | 'setup'`).
- `POST /api/auth/mfa/verify` accepts `challengeToken`, `pendingChallengeToken`, or `pendingTotpToken`.
- `GET /api/auth/me` and `POST /api/auth/refresh` return `mfaEnabled`, `totpEnabled`, and populate `session.user.claims.{mfaEnabled,totpEnabled}` via `toTmAuthSession()`.
- `POST /api/auth/totp` remains intentionally unimplemented (404) per `scripts/verify-core.mjs`.
- Once `@tuanmjnh/tm-auth@0.2.0` is published on npm, `tm-admin` can adopt it for:
  1. Reusing `@tuanmjnh/tm-auth/totp` (replacing local `server/auth/totp.ts` duplication),
  2. Unified **Profile & Security** UI (2FA + Passkeys for all roles), and
  3. Complete Passkey (WebAuthn) login & credential management.


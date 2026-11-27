import 'server-only';

export interface TmHubStatus {
  configured: boolean;
  loginUrl: string | null;
}

/**
 * Server-side TM-Hub IAM adapter boundary.
 * Keeps TM_HUB_APP_SECRET strictly on the server and never exposes credentials to clients.
 */
export function getTmHubStatus(): TmHubStatus {
  const rawBase = process.env.TM_HUB_BASE_URL?.trim();
  const appId = process.env.TM_HUB_APP_ID?.trim();
  const appSecret = process.env.TM_HUB_APP_SECRET?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!rawBase || !appId || !appSecret) {
    return { configured: false, loginUrl: null };
  }

  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { configured: false, loginUrl: null };
    }
    const callback = appUrl
      ? `${appUrl.replace(/\/$/, '')}/api/auth/hub-callback`
      : '/api/auth/hub-callback';
    const authorize = new URL('/oauth/authorize', parsed.origin);
    authorize.searchParams.set('client_id', appId);
    authorize.searchParams.set('redirect_uri', callback);
    authorize.searchParams.set('response_type', 'code');
    return {
      configured: true,
      loginUrl: authorize.toString(),
    };
  } catch {
    return { configured: false, loginUrl: null };
  }
}

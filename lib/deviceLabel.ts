export type DeviceKind = 'desktop' | 'mobile' | 'tablet';

export interface ParsedDeviceInfo {
  kind: DeviceKind;
  browser: string;
  os: string;
  label: string;
}

/**
 * Parses a User-Agent string into a concise, safe human-readable device label
 * without relying on heavy external libraries.
 */
export function parseUserAgentDevice(userAgent: string | null | undefined): ParsedDeviceInfo {
  const ua = String(userAgent || '');
  if (!ua.trim()) {
    return { kind: 'desktop', browser: 'Unknown browser', os: 'Unknown OS', label: 'Unknown device' };
  }

  let kind: DeviceKind = 'desktop';
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    kind = 'tablet';
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) {
    kind = 'mobile';
  }

  let os = 'Unknown OS';
  if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/windows nt/i.test(ua)) os = 'Windows';
  else if (/cros/i.test(ua)) os = 'ChromeOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/chrome\/|crios\//i.test(ua)) browser = 'Chrome';
  else if (/firefox\/|fxios\//i.test(ua)) browser = 'Firefox';
  else if (/safari\//i.test(ua) && !/chrome|chromium|crios/i.test(ua)) browser = 'Safari';
  else if (/curl\//i.test(ua)) browser = 'cURL';

  return {
    kind,
    browser,
    os,
    label: os === 'Unknown OS' ? browser : `${browser} · ${os}`,
  };
}

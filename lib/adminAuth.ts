import crypto from 'crypto';

export type AdminRole = 'owner' | 'manager';

export const SESSION_COOKIE_NAME = 'hps_admin_session';

const DEFAULT_OWNER_PASSCODE = 'owner-admin786';
const DEFAULT_MANAGER_PASSCODE = 'manager786';
const DEFAULT_API_TOKEN = 'hps-manager-api-token-change-me';
const DEFAULT_SESSION_SECRET = 'hps-admin-session-secret-change-me';

function getOwnerPasscode(): string {
  return process.env.ADMIN_OWNER_PASSCODE?.trim() || DEFAULT_OWNER_PASSCODE;
}

function getManagerPasscode(): string {
  return process.env.ADMIN_MANAGER_PASSCODE?.trim() || DEFAULT_MANAGER_PASSCODE;
}

function getApiToken(): string {
  return process.env.ADMIN_API_TOKEN?.trim() || DEFAULT_API_TOKEN;
}

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET?.trim() || DEFAULT_SESSION_SECRET;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPasscode(passcode: string): AdminRole | null {
  const normalized = passcode.trim();
  if (!normalized) return null;

  if (timingSafeEqualStr(normalized, getOwnerPasscode())) {
    return 'owner';
  }
  if (timingSafeEqualStr(normalized, getManagerPasscode())) {
    return 'manager';
  }
  return null;
}

export function createSessionToken(role: AdminRole, ttlSeconds = 60 * 60 * 24 * 7): string {
  const payload = {
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): { role: AdminRole } | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  if (!timingSafeEqualStr(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: AdminRole;
      exp?: number;
    };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (parsed.role !== 'owner' && parsed.role !== 'manager') {
      return null;
    }
    return { role: parsed.role };
  } catch {
    return null;
  }
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getAdminSessionFromRequest(request: Request): { role: AdminRole } | null {
  const token = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  return verifySessionToken(token);
}

export function isAuthorizedAdminRequest(request: Request): {
  authorized: boolean;
  role?: AdminRole;
} {
  // 1. Check Bearer API token (used by client Antigravity Skill / automation)
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && timingSafeEqualStr(token, getApiToken())) {
      return { authorized: true, role: 'manager' };
    }
  }

  // 2. Check signed httpOnly session cookie (used by /admin web UI)
  const session = getAdminSessionFromRequest(request);
  if (session) {
    return { authorized: true, role: session.role };
  }

  return { authorized: false };
}

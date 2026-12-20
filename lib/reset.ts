import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Self-service password reset links. Stateless: the signature covers the current password hash,
 * so a link stops working as soon as the password changes (single use) or after 30 minutes.
 */
const TTL_MS = 30 * 60 * 1000;
const secret = () => process.env.AUTH_SECRET || process.env.CRON_SECRET || process.env.DATABASE_URL || 'dev-only-secret';
const sign = (id: number, exp: number, hash: string) => createHmac('sha256', secret()).update(`${id}.${exp}.${hash}`).digest('base64url');

export function resetToken(id: number, passwordHash: string, now = Date.now()) {
  const exp = now + TTL_MS;
  return `${id}.${exp}.${sign(id, exp, passwordHash)}`;
}

/** Splits a token without trusting it. Check with `resetTokenOk` once the person is loaded. */
export function parseResetToken(tok: string) {
  const m = /^(\d+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(String(tok || ''));
  return m ? { id: +m[1], exp: +m[2], sig: m[3] } : null;
}

export function resetTokenOk(tok: string, passwordHash: string | null | undefined, now = Date.now()) {
  const p = parseResetToken(tok);
  if (!p || !passwordHash || p.exp < now) return false;
  const a = Buffer.from(sign(p.id, p.exp, passwordHash)), b = Buffer.from(p.sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

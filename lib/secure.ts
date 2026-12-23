import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, t } from './db';
import { ID_KEYS, emptyIds, maskIds, type Ids } from './ids';

/** Field encryption for bank details, PAN and Aadhaar (AES-256-GCM).
 *  The key comes from DATA_KEY and is never stored in the database, so a copy of the
 *  database (or a backup file) alone doesn't reveal the numbers.
 *  Losing DATA_KEY means losing these numbers: keep a copy somewhere safe. */

const PREFIX = 'v1.';

export const secureReady = () => (process.env.DATA_KEY || '').length >= 32;

function key() {
  const k = process.env.DATA_KEY || '';
  if (k.length < 32) throw new Error('Secure storage isn’t set up yet (DATA_KEY is missing).');
  return createHash('sha256').update(k).digest();
}

export function seal(obj: unknown) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

export function open<T>(s: string): T {
  if (!s.startsWith(PREFIX)) throw new Error('Unknown format');
  const b = Buffer.from(s.slice(PREFIX.length), 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as T;
}

/** Decrypted details for one person, or null when none are saved. Throws if the key is wrong. */
export async function readIds(personId: number): Promise<Ids | null> {
  const r = (await db.select({ s: t.hrRecords.secure }).from(t.hrRecords).where(eq(t.hrRecords.personId, personId)).limit(1))[0];
  return r?.s ? fill(open<Partial<Ids>>(r.s)) : null;
}

/** What a page may send to the browser: masked numbers only. */
export async function maskedIds(personId: number): Promise<{ ready: boolean; masked: Ids | null }> {
  if (!secureReady()) return { ready: false, masked: null };
  try {
    const x = await readIds(personId);
    return { ready: true, masked: x ? maskIds(x) : null };
  } catch {
    return { ready: false, masked: null }; // saved with a different key
  }
}

export async function readAllIds(): Promise<Map<number, Ids>> {
  const out = new Map<number, Ids>();
  if (!secureReady()) return out;
  const rows = await db.select({ id: t.hrRecords.personId, s: t.hrRecords.secure }).from(t.hrRecords);
  for (const r of rows) if (r.s) { try { out.set(r.id, fill(open<Partial<Ids>>(r.s))); } catch { /* wrong key: treat as unreadable */ } }
  return out;
}

export async function writeIds(personId: number, x: Ids) {
  const any = ID_KEYS.some((k) => x[k]);
  const secure = any ? seal(x) : null;
  await db.insert(t.hrRecords).values({ personId, secure })
    .onConflictDoUpdate({ target: t.hrRecords.personId, set: { secure, updatedAt: new Date() } });
}

const fill = (x: Partial<Ids>): Ids => ({ ...emptyIds(), ...x });

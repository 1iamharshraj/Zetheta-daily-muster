'use server';
import { refresh } from 'next/cache';
import { and, eq, ne } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { actionHr, actionUser } from '@/lib/auth';
import { audit, dbNow } from '@/lib/data';
import type { PolicyKind } from '@/lib/db/schema';

type R = { ok?: string; error?: string; slug?: string };
const KINDS: PolicyKind[] = ['policy', 'procedure', 'manual'];
const PDF_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'policy';

/** "I have read and understood" for the current version. */
export async function ackPolicy(id: number): Promise<R> {
  const me = await actionUser();
  const p = (await db.select({ version: t.policies.version, title: t.policies.title }).from(t.policies).where(and(eq(t.policies.id, id), eq(t.policies.archived, false))).limit(1))[0];
  if (!p) return { error: 'That document is no longer there.' };
  await db.insert(t.policyAcks).values({ policyId: id, personId: me.id, version: p.version }).onConflictDoNothing();
  await audit(me.id, 'policy.ack', me.id, { id, version: p.version });
  refresh();
  return { ok: 'Thanks. Your acknowledgement is recorded.' };
}

/** HR adds or edits a document. Changing the text or PDF bumps the version, so everyone acknowledges again. */
export async function savePolicy(v: { id?: number; title: string; kind: string; summary: string; body: string; mustAck: boolean; pdf?: string | null }): Promise<R> {
  const me = await actionHr();
  const title = String(v.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (title.length < 3) return { error: 'Give the document a title.' };
  const kind = KINDS.includes(v.kind as PolicyKind) ? (v.kind as PolicyKind) : 'policy';
  const summary = String(v.summary || '').trim().slice(0, 300);
  const body = String(v.body || '').replace(/\r/g, '').slice(0, 60000);
  const pdf = v.pdf === undefined ? undefined : v.pdf || null;
  if (pdf && (!PDF_RE.test(pdf) || pdf.length > 7_000_000)) return { error: 'Attach a PDF under 5 MB.' };
  if (!body.trim() && !pdf && !v.id) return { error: 'Add the text, or attach a PDF.' };
  const now = (await dbNow()).toISOString();
  if (v.id) {
    const old = (await db.select().from(t.policies).where(eq(t.policies.id, v.id)).limit(1))[0];
    if (!old) return { error: 'That document is no longer there.' };
    const changed = old.body !== body || (pdf !== undefined && pdf !== old.pdf) || (!old.mustAck && !!v.mustAck);
    await db.update(t.policies).set({
      title, kind, summary, body, mustAck: !!v.mustAck, ...(pdf !== undefined ? { pdf } : {}),
      version: changed ? old.version + 1 : old.version, updatedBy: me.id, updatedAt: now,
    }).where(eq(t.policies.id, v.id));
    await audit(me.id, 'policy.edit', null, { id: v.id, title, version: changed ? old.version + 1 : old.version });
    refresh();
    return { ok: changed && v.mustAck ? 'Saved. Everyone will be asked to read and acknowledge the new version.' : 'Saved.', slug: old.slug };
  }
  let slug = slugify(title);
  for (let n = 2; (await db.select({ id: t.policies.id }).from(t.policies).where(eq(t.policies.slug, slug)).limit(1)).length; n++) slug = `${slugify(title)}-${n}`;
  await db.insert(t.policies).values({ slug, title, kind, summary, body, pdf: pdf || null, mustAck: !!v.mustAck, updatedBy: me.id, updatedAt: now });
  await audit(me.id, 'policy.add', null, { slug, title });
  refresh();
  return { ok: 'Document added.', slug };
}

/** HR removes a document from the list (kept in the database with its acknowledgements). */
export async function archivePolicy(id: number): Promise<R> {
  const me = await actionHr();
  const r = await db.update(t.policies).set({ archived: true, updatedBy: me.id }).where(and(eq(t.policies.id, id), ne(t.policies.archived, true))).returning({ title: t.policies.title });
  if (!r.length) return { error: 'That document is no longer there.' };
  await audit(me.id, 'policy.archive', null, { id, title: r[0].title });
  refresh();
  return { ok: 'Removed from Policies.' };
}

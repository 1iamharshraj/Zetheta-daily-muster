'use server';
import { refresh } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { actionHr, actionUser } from '@/lib/auth';
import { audit, dbNow } from '@/lib/data';
import { notifyHr, notifyPerson } from '@/lib/notify';
import { shortName } from '@/lib/names';
import { addD, fmtShort, keyOf } from '@/lib/time';
import { CLAIM_CATEGORIES, RECEIPT_MAX, RECEIPT_RE, rupees } from '@/lib/claims';

type R = { ok?: string; error?: string };

/** Anyone claims money they spent for work, with a photo of the bill or a screenshot. */
export async function submitClaim(v: { spentOn: string; amount: string; category: string; note: string; receipt: string }): Promise<R> {
  const me = await actionUser();
  const today = keyOf(await dbNow());
  const spentOn = String(v.spentOn || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn) || spentOn > today || spentOn < addD(today, -180)) return { error: 'Pick the date of the bill (today or in the last 6 months).' };
  const amt = String(v.amount || '').replace(/[,₹\s]/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(amt) || +amt <= 0) return { error: 'Enter the amount in rupees, e.g. 450 or 1299.50.' };
  const amountPaise = Math.round(+amt * 100);
  if (amountPaise > 50_000_000) return { error: 'That amount looks too large. Check it and try again.' };
  const category = CLAIM_CATEGORIES.includes(v.category as (typeof CLAIM_CATEGORIES)[number]) ? v.category : '';
  if (!category) return { error: 'Pick what it was for.' };
  const note = String(v.note || '').trim().slice(0, 300);
  if (!note) return { error: 'Say briefly what it was for, e.g. Cab to the HDFC meeting.' };
  const receipt = String(v.receipt || '');
  if (!receipt) return { error: 'Add a photo of the bill or a screenshot of the payment.' };
  if (!RECEIPT_RE.test(receipt)) return { error: 'Couldn’t read that file. Use a photo, a screenshot or a PDF.' };
  if (receipt.length > RECEIPT_MAX) return { error: 'That file is too big. Use a photo or a PDF under 2 MB.' };
  const [c] = await db.insert(t.reimbursements).values({ personId: me.id, spentOn, amountPaise, category, note, receipt }).returning({ id: t.reimbursements.id });
  await audit(me.id, 'claim.submit', me.id, { id: c.id, amount: amountPaise, category });
  await notifyHr('claim', `Reimbursement claim from ${shortName(me.fullName)}`, `${rupees(amountPaise)} · ${category} · ${note}`, '/reimbursements#review');
  refresh();
  return { ok: `Claim for ${rupees(amountPaise)} sent to HR. You’ll be told when it’s decided.` };
}

/** The claimant withdraws a claim HR hasn't decided yet. */
export async function cancelClaim(id: number): Promise<R> {
  const me = await actionUser();
  const r = await db.update(t.reimbursements).set({ status: 'cancelled' })
    .where(and(eq(t.reimbursements.id, id), eq(t.reimbursements.personId, me.id), eq(t.reimbursements.status, 'pending'))).returning({ id: t.reimbursements.id });
  if (!r.length) return { error: 'That claim is no longer waiting.' };
  await audit(me.id, 'claim.cancel', me.id, { id });
  refresh();
  return { ok: 'Claim withdrawn.' };
}

/** HR: approve, reject (with a reason) or mark an approved claim as paid. */
export async function decideClaim(id: number, action: 'approve' | 'reject' | 'paid', hrNote = ''): Promise<R> {
  const me = await actionHr();
  const c = (await db.select({ id: t.reimbursements.id, personId: t.reimbursements.personId, status: t.reimbursements.status, amountPaise: t.reimbursements.amountPaise, category: t.reimbursements.category, spentOn: t.reimbursements.spentOn })
    .from(t.reimbursements).where(eq(t.reimbursements.id, id)).limit(1))[0];
  if (!c) return { error: 'Claim not found.' };
  const note = String(hrNote || '').trim().slice(0, 300);
  const now = (await dbNow()).toISOString();
  const what = `${rupees(c.amountPaise)} · ${c.category} · ${fmtShort(c.spentOn)}`;
  if (action === 'approve' || action === 'reject') {
    if (c.status !== 'pending') return { error: 'That claim has already been decided.' };
    if (action === 'reject' && !note) return { error: 'Say briefly why, so they know.' };
    if (c.personId === me.id) return { error: 'Another HR person has to decide your own claim.' };
    await db.update(t.reimbursements).set({ status: action === 'approve' ? 'approved' : 'rejected', hrNote: note || null, decidedBy: me.id, decidedAt: now })
      .where(and(eq(t.reimbursements.id, id), eq(t.reimbursements.status, 'pending')));
    await audit(me.id, action === 'approve' ? 'claim.approve' : 'claim.reject', c.personId, { id, note });
    await notifyPerson(c.personId, action === 'approve' ? 'Reimbursement approved' : 'Reimbursement not approved', `${what}${note ? ' · ' + note : ''}`, '/reimbursements');
    refresh();
    return { ok: action === 'approve' ? 'Approved. Mark it paid once the money is sent.' : 'Not approved. They’ve been told why.' };
  }
  if (c.status !== 'approved') return { error: 'Only an approved claim can be marked paid.' };
  await db.update(t.reimbursements).set({ status: 'paid', paidAt: now, ...(note ? { hrNote: note } : {}) }).where(eq(t.reimbursements.id, id));
  await audit(me.id, 'claim.paid', c.personId, { id, note });
  await notifyPerson(c.personId, 'Reimbursement paid', what, '/reimbursements');
  refresh();
  return { ok: 'Marked as paid.' };
}

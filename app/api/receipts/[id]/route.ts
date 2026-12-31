import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getMe } from '@/lib/auth';
import { db, t } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** A claim's receipt (bill photo, screenshot or PDF). Only the claimant and HR can open it. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me || !me.mfaOk || me.status !== 'active') return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const c = (await db.select({ personId: t.reimbursements.personId, receipt: t.reimbursements.receipt }).from(t.reimbursements).where(eq(t.reimbursements.id, id)).limit(1))[0];
  if (!c || (c.personId !== me.id && me.sessionRole !== 'hr')) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const m = /^data:([\w/+.-]+);base64,(.*)$/.exec(c.receipt);
  if (!m) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return new NextResponse(Buffer.from(m[2], 'base64'), {
    headers: {
      'content-type': m[1],
      'content-disposition': `inline; filename="receipt-${id}.${m[1] === 'application/pdf' ? 'pdf' : 'jpg'}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

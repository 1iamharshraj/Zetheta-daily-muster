import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getMe } from '@/lib/auth';
import { db, t } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** A policy's attached PDF, for anyone signed in. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const me = await getMe();
  if (!me || !me.mfaOk || me.status !== 'active') return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  const p = (await db.select({ pdf: t.policies.pdf, slug: t.policies.slug }).from(t.policies).where(eq(t.policies.slug, (await ctx.params).slug)).limit(1))[0];
  const m = p?.pdf && /^data:application\/pdf;base64,(.*)$/.exec(p.pdf);
  if (!m) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return new NextResponse(Buffer.from(m[1], 'base64'), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${p.slug}.pdf"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
  });
}

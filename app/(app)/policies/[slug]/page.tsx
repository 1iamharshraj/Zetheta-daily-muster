import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { getPeople } from '@/lib/data';
import { shortName } from '@/lib/names';
import { fmtShort } from '@/lib/time';
import { Topbar } from '@/components/Shell';
import { Chip } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { AckButton, PolicyHrBar } from '../PolicyEditor';

const KIND = { policy: 'Policy', procedure: 'Procedure', manual: 'Employee manual' } as const;

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireUser();
  const hr = me.sessionRole === 'hr';
  const p = (await db.select().from(t.policies).where(and(eq(t.policies.slug, (await params).slug), eq(t.policies.archived, false))).limit(1))[0];
  if (!p) notFound();
  const acks = await db.select({ personId: t.policyAcks.personId, at: t.policyAcks.at }).from(t.policyAcks).where(and(eq(t.policyAcks.policyId, p.id), eq(t.policyAcks.version, p.version)));
  const mine = acks.find((a) => a.personId === me.id);
  const ppl = hr ? (await getPeople()).filter((x) => x.status === 'active') : [];
  const ackBy = new Map(acks.map((a) => [a.personId, a.at]));
  const missing = ppl.filter((x) => !ackBy.has(x.id));
  return (
    <>
      <Topbar title="Policies" />
      <main id="app" className="anim">
        <Link className="link back" href="/policies">← All policies</Link>
        <section className="card">
          <div className="sec-h pol-h">
            <div><div className="eyebrow">{KIND[p.kind]} · version {p.version} · updated {fmtShort(p.updatedAt.slice(0, 10))}</div><h2>{p.title}</h2></div>
            {hr && <PolicyHrBar d={{ id: p.id, title: p.title, kind: p.kind, summary: p.summary, body: p.body, mustAck: p.mustAck, hasPdf: !!p.pdf }} />}
          </div>
          {p.body.trim() && <Markdown text={p.body} />}
          {p.pdf && <p><a className="btn" href={`/api/policies/${p.slug}`} target="_blank" rel="noopener">Open the PDF ↗</a></p>}
          {p.mustAck && (mine
            ? <p className="note"><Chip c="ok">Acknowledged</Chip> You acknowledged this version on {fmtShort(mine.at.slice(0, 10))}.</p>
            : <AckButton id={p.id} />)}
        </section>
        {hr && p.mustAck && (
          <section className="card" id="acks">
            <div className="sec-h"><h3>Acknowledgements</h3><span className="count">{ppl.length - missing.length}/{ppl.length}</span></div>
            {missing.length ? <p><b>Not yet:</b> {missing.map((x) => shortName(x.fullName)).join(', ')}</p> : <p className="hint">Everyone has acknowledged this version.</p>}
            {ppl.length > missing.length && <p className="muted">Done: {ppl.filter((x) => ackBy.has(x.id)).map((x) => `${shortName(x.fullName)} (${fmtShort(ackBy.get(x.id)!.slice(0, 10))})`).join(', ')}</p>}
          </section>
        )}
      </main>
    </>
  );
}

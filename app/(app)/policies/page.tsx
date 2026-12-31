import Link from 'next/link';
import { and, asc, eq, sql } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { Topbar } from '@/components/Shell';
import { Chip } from '@/components/ui';
import { AddPolicyButton } from './PolicyEditor';

const GROUPS = [
  { k: 'policy', h: 'Policies', empty: 'No policies yet.' },
  { k: 'procedure', h: 'Procedures', empty: 'No procedures yet.' },
  { k: 'manual', h: 'Employee manual', empty: 'The employee manual hasn’t been added yet.' },
] as const;

export default async function PoliciesPage() {
  const me = await requireUser();
  const hr = me.sessionRole === 'hr';
  const [docs, active] = await Promise.all([
    db.select({
      id: t.policies.id, slug: t.policies.slug, title: t.policies.title, kind: t.policies.kind, summary: t.policies.summary, mustAck: t.policies.mustAck, version: t.policies.version,
      mine: sql<boolean>`exists (select 1 from policy_acks a where a.policy_id = ${t.policies.id} and a.person_id = ${me.id} and a.version = ${t.policies.version})`,
      acks: sql<number>`(select count(distinct a.person_id)::int from policy_acks a join people p on p.id = a.person_id and p.status = 'active' where a.policy_id = ${t.policies.id} and a.version = ${t.policies.version})`,
    }).from(t.policies).where(eq(t.policies.archived, false)).orderBy(asc(t.policies.title)),
    hr ? db.select({ n: sql<number>`count(*)::int` }).from(t.people).where(and(eq(t.people.status, 'active'))) : Promise.resolve([{ n: 0 }]),
  ]);
  const N = active[0].n;
  const todo = docs.filter((d) => d.mustAck && !d.mine);
  return (
    <>
      <Topbar title="Policies" />
      <main id="app" className="anim">
        <div className="toolbar">
          <div><h2>Policies, procedures &amp; employee manual</h2><p className="muted">Company rules in one place. Documents marked “Please acknowledge” must be read by everyone.</p></div>
          {hr && <AddPolicyButton />}
        </div>
        {todo.length > 0 && <p className="note warnnote">Please read and acknowledge: {todo.map((d, i) => <span key={d.id}>{i ? ', ' : ''}<Link className="link" href={`/policies/${d.slug}`}>{d.title}</Link></span>)}.</p>}
        {GROUPS.map((g) => {
          const list = docs.filter((d) => d.kind === g.k);
          return (
            <section className="card" key={g.k} id={g.k}>
              <div className="sec-h"><h3>{g.h}</h3><span className="count">{list.length + (g.k === 'policy' ? 1 : 0)}</span></div>
              <ul className="pol-list">
                {g.k === 'policy' && (
                  <li><Link href="/rules"><b>Attendance &amp; daily reporting rules</b><small className="muted">Hours, late marks, leave, the daily routine and privacy.</small></Link></li>
                )}
                {list.map((d) => (
                  <li key={d.id} data-policy={d.slug}>
                    <Link href={`/policies/${d.slug}`}><b>{d.title}</b>{d.summary && <small className="muted">{d.summary}</small>}</Link>
                    <span className="pol-tags">
                      {d.mustAck && (d.mine ? <Chip c="ok">Acknowledged</Chip> : <Chip c="warn">Please acknowledge</Chip>)}
                      {hr && d.mustAck && <Chip c={d.acks >= N ? 'ok' : 'mute'}>{d.acks}/{N} acknowledged</Chip>}
                    </span>
                  </li>
                ))}
              </ul>
              {!list.length && g.k !== 'policy' && <p className="hint">{g.empty}{hr ? ' Tap “Add document” to add it as text or a PDF.' : ''}</p>}
            </section>
          );
        })}
      </main>
    </>
  );
}

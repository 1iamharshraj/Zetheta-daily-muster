import Link from 'next/link';
import { requireHr } from '@/lib/auth';
import { today as getToday, getSettings, getPeople, getAllHr } from '@/lib/data';
import { addD, fmtShort } from '@/lib/time';
import { shortName } from '@/lib/names';
import { profilePct } from '@/lib/profile';
import { Topbar } from '@/components/Shell';
import { db } from '@/lib/db';
import { sql } from 'drizzle-orm';
import { PracticeNote } from '@/components/PracticeNote';
import { leaveRequests, editRequests, upcomingLeave, absenceList } from '@/lib/hrqueue';

export default async function HrDesk() {
  await requireHr();
  const [today, s, all, hrAll] = await Promise.all([getToday(), getSettings(), getPeople(), getAllHr()]);
  const ppl = all.filter((p) => p.status === 'active');
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const [requests, edits, { upcoming, onLeave }, absences] = await Promise.all([
    leaveRequests(s, ppl, today), editRequests(ppl), upcomingLeave(s, ppl, today), absenceList(s, ppl, today),
  ]);
  const week = upcoming.filter((l) => l.k <= addD(today, 7));

  // Forgot-password requests from the last week that nobody has dealt with yet.
  const resets = (await db.execute<{ target_id: number }>(sql`
    select distinct r.target_id from audit_log r
    where r.action = 'password.resetRequest' and r.at > now() - interval '7 days'
      and not exists (select 1 from audit_log x where x.at > r.at and (
        (x.action = 'account.resetPassword' and x.target_id = r.target_id) or
        (x.action in ('password.reset', 'password.change') and x.actor_id = r.target_id)))`)).rows
    .map((r) => byId.get(r.target_id)).filter(Boolean).map((p) => shortName(p!.fullName));
  const pend = all.filter((p) => p.status === 'pending').length;
  const [{ claims, unpaid }] = (await db.execute<{ claims: number; unpaid: number }>(sql`select count(*) filter (where status = 'pending')::int as claims, count(*) filter (where status = 'approved')::int as unpaid from reimbursements`)).rows;
  // POSH: the Internal Committee must be named in the policy, and everyone must acknowledge it.
  const posh = (await db.execute<{ unnamed: boolean; missing: number }>(sql`select p.body ilike '%[to be named by HR]%' or p.body ilike '%[IC email%' as unnamed,
      (select count(*)::int from people x where x.status = 'active' and not exists (select 1 from policy_acks a where a.policy_id = p.id and a.person_id = x.id and a.version = p.version)) as missing
    from policies p where p.slug = 'posh' and not p.archived`)).rows[0];
  const noAppt = ppl.filter((p) => !hrAll.get(p.id)?.job?.apptLetterDate).length;
  const incomplete = ppl.filter((p) => profilePct(hrAll.get(p.id)?.personal, !!p.photo, p.fullName).pct < 100).length;
  const notIn = ppl.filter((p) => !p.hasAccount).length;
  type Item = [number, string, string];
  const decide: Item[] = ([
    [requests.length, `leave request${requests.length === 1 ? '' : 's'} to decide`, '/hr/leave'],
    [edits.length, `past-day attendance edit${edits.length === 1 ? '' : 's'} to review`, '/hr/edits'],
    [claims, `reimbursement claim${claims === 1 ? '' : 's'} to decide`, '/hr/claims'],
    [unpaid, `approved reimbursement${unpaid === 1 ? '' : 's'} to pay`, '/hr/claims'],
    [pend, `new registration${pend === 1 ? '' : 's'} to confirm`, '/hr/settings/team'],
    [resets.length, `${resets.length === 1 ? 'person' : 'people'} asked for a password reset (${resets.join(', ')})`, '/hr/settings/accounts'],
  ] as Item[]).filter((x) => x[0]);
  const records: Item[] = ([
    [posh?.unnamed ? 1 : 0, 'POSH policy: name the Internal Committee members and contact', '/policies/posh'],
    [posh?.missing || 0, `${posh?.missing === 1 ? 'person hasn’t' : 'people haven’t'} acknowledged the POSH policy`, '/policies/posh#acks'],
    [noAppt, `${noAppt === 1 ? 'employee' : 'employees'} without an appointment letter recorded`, '/hr/records'],
    [incomplete, `${incomplete === 1 ? 'employee' : 'employees'} with an incomplete profile`, '/hr/records'],
    [notIn, `${notIn === 1 ? 'employee hasn’t' : 'employees haven’t'} signed in yet`, '/hr/settings/accounts'],
  ] as Item[]).filter((x) => x[0]);
  const list = (items: Item[], tone: string) => (
    <ul className="alist">{items.map(([n, txt, h]) => (
      <li key={txt}><span className={'adot ' + tone} /><Link className="atext" href={h} style={{ textDecoration: 'none' }}><b>{n}</b> {txt}</Link><span className="go">→</span></li>
    ))}</ul>
  );
  const tile = (n: number, l: string, h: string, tone = '') => <Link href={h} className={'tile ' + (n ? tone : '')}><b>{n}</b><span>{l}</span></Link>;

  return (
    <>
      <Topbar title="HR desk" />
      <main id="app" className="anim">
        <PracticeNote goLive={s.goLive} today={today} hr />
        <nav className="strip tiles" aria-label="Waiting for HR">
          {tile(requests.length, 'Leave to decide', '/hr/leave', 'warn')}
          {tile(edits.length, 'Attendance edits', '/hr/edits', 'warn')}
          {tile(claims, 'Claims to decide', '/hr/claims', 'warn')}
          {tile(onLeave, 'On leave today', '/hr/leave/upcoming')}
          {tile(absences.length, 'Unplanned or absent, 30 days', '/hr/leave/upcoming', 'bad')}
        </nav>
        <div className="two" style={{ alignItems: 'start' }}>
          <section className="card"><div className="sec-h"><h3>Needs a decision</h3><span className="count">{decide.length ? `${decide.length} item${decide.length > 1 ? 's' : ''}` : 'all clear'}</span></div>
            {decide.length ? list(decide, 'warn') : <div className="empty-ok" role="status"><span className="eo-dot" aria-hidden>✓</span><div><b>Nothing waiting</b><small>Requests, edits and claims show up here as they come in.</small></div></div>}
          </section>
          <section className="card"><div className="sec-h"><h3>Off this week</h3><Link className="count" href="/hr/leave/upcoming">next 60 days →</Link></div>
            {week.length ? <ul className="alist">{week.map((l) => (
              <li key={l.id}><span className={'adot ' + (l.planned ? 'info' : 'bad')} /><Link className="atext" href={`/team/${l.personId}`} style={{ textDecoration: 'none' }}><b>{l.name}</b> {fmtShort(l.k)} · {l.half ? 'half day' : 'full day'} · {l.kind}</Link></li>
            ))}</ul> : <p className="hint">Nobody has approved leave in the next 7 days.</p>}
          </section>
        </div>
        {records.length > 0 && (
          <section className="card"><div className="sec-h"><h3>Keep records complete</h3><span className="count">compliance and profiles</span></div>{list(records, 'mute')}</section>
        )}
      </main>
    </>
  );
}


import Link from 'next/link';
import { requireHr } from '@/lib/auth';
import { today as getToday, getSettings, loadDays, getPeople, getAllHr, getLeaves, getAssigned } from '@/lib/data';
import { AssignTask, AssignedList } from '@/components/AssignTask';
import { monthSummary, yearSummary, leaveYearStart, leaveYearEnd, leavePlanned } from '@/lib/rules';
import { addD, monthOf, addMonth, num } from '@/lib/time';
import { paidTypes, typeName } from '@/lib/leave';
import { shortName } from '@/lib/names';
import { profilePct } from '@/lib/profile';
import { Topbar } from '@/components/Shell';
import { Icon } from '@/components/Icon';
import { db } from '@/lib/db';
import { sql } from 'drizzle-orm';
import { PracticeNote } from '@/components/PracticeNote';
import { HrDeskLists, type LeaveReq, type Absence, type EditRow } from './HrDeskLists';

export default async function HrDesk() {
  await requireHr();
  const [today, s, all, hrAll] = await Promise.all([getToday(), getSettings(), getPeople(), getAllHr()]);
  const ppl = all.filter((p) => p.status === 'active');
  const ids = ppl.map((p) => p.id);
  const from = [leaveYearStart(s, today), addD(today, -31)].sort()[0];
  const [daysMap, lvs, assigned] = await Promise.all([loadDays(ids, from, [addD(today, 60), leaveYearEnd(s, today)].sort()[1]), getLeaves(ids, addD(today, -31), addD(today, 120)), getAssigned(addD(today, -14), addD(today, 90))]);
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const nm = (id: number) => shortName(byId.get(id)?.fullName || '');

  // Pending requests, grouped by person + application time so a multi-day request is one row.
  const pendingRaw = lvs.filter((l) => l.status === 'pending');
  const groups = new Map<string, typeof pendingRaw>();
  pendingRaw.forEach((l) => { const g = `${l.personId}|${l.appliedAt}|${l.kind}|${l.half}`; groups.set(g, [...(groups.get(g) || []), l]); });
  const requests: LeaveReq[] = [...groups.values()].map((ls) => ({
    ids: ls.map((l) => l.id), personId: ls[0].personId, name: nm(ls[0].personId), photo: byId.get(ls[0].personId)?.photo || null,
    from: ls[0].date, to: ls[ls.length - 1].date, n: ls.length, half: ls[0].half, kind: typeName(s, ls[0].kind), reason: ls[0].reason,
    planned: leavePlanned(ls[0], ls[0].date, s),
  })).sort((a, b) => (a.from < b.from ? -1 : 1));

  const upcoming = lvs.filter((l) => l.status === 'approved' && l.date >= today && l.date <= addD(today, 60));
  const onLeave = lvs.filter((l) => l.date === today && !l.half && ['approved', 'pending'].includes(l.status)).length;

  const absences: Absence[] = [];
  const edits: EditRow[] = [];
  for (const p of ppl) {
    const days = daysMap.get(p.id)!;
    for (const ym of [addMonth(monthOf(today), -1), monthOf(today)]) {
      monthSummary(s, p, days, ym, today).cells.forEach((c) => {
        if (c.k < addD(today, -30) || c.k >= today) return;
        const lv = c.rec?.leave && ['approved', 'pending'].includes(c.rec.leave.status) ? c.rec.leave : null;
        if (c.i.absent && !lv) absences.push({ personId: p.id, name: shortName(p.fullName), photo: p.photo, k: c.k, kind: 'absent', label: c.rec?.spot === 'no' ? 'Not in office at spot check' : 'No check-in, no leave' });
        else if (lv && c.i.unplanned) absences.push({ personId: p.id, name: shortName(p.fullName), photo: p.photo, k: c.k, kind: 'unplanned', label: `${lv.half ? 'Half day' : 'Full day'} · ${typeName(s, lv.kind)}${lv.reason ? ' · ' + lv.reason : ''}` });
      });
    }
    Object.values(days).forEach((d) => {
      const e = d.edit as { status: string; reason: string } | null | undefined;
      if (e?.status === 'pending') edits.push({ personId: p.id, name: shortName(p.fullName), photo: p.photo, k: d.date, reason: e.reason });
    });
  }
  absences.sort((a, b) => (a.k > b.k ? -1 : 1));
  edits.sort((a, b) => (a.k > b.k ? -1 : 1));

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
  const todo: [number, string, string][] = ([
    [resets.length, `${resets.length === 1 ? 'person' : 'people'} asked for a password reset (${resets.join(', ')}). Reset under Accounts`, '/hr/settings#accounts'],
    [pend, `new registration${pend === 1 ? '' : 's'} to confirm`, '/hr/settings#pending'],
    [requests.length, `leave request${requests.length === 1 ? '' : 's'} waiting for a decision`, '#requests'],
    [claims, `reimbursement claim${claims === 1 ? '' : 's'} waiting for a decision`, '/reimbursements#review'],
    [unpaid, `approved reimbursement${unpaid === 1 ? '' : 's'} not yet paid`, '/reimbursements#review'],
    [posh?.unnamed ? 1 : 0, 'POSH policy: name the Internal Committee members and contact (Edit the policy)', '/policies/posh'],
    [posh?.missing || 0, `${posh?.missing === 1 ? 'person hasn’t' : 'people haven’t'} acknowledged the POSH policy`, '/policies/posh#acks'],
    [noAppt, `${noAppt === 1 ? 'employee' : 'employees'} without an appointment letter recorded`, '/hr/records'],
    [incomplete, `${incomplete === 1 ? 'employee' : 'employees'} with an incomplete profile`, '/hr/records'],
    [notIn, `${notIn === 1 ? 'employee' : 'employees'} not signed in yet`, '/hr/settings#accounts'],
  ] as [number, string, string][]).filter((x) => x[0]);

  return (
    <>
      <Topbar title="HR desk"><a className="btn primary sm" href="/api/registers/leave"><Icon n="dl" /> Leave register</a></Topbar>
      <main id="app" className="anim">
        <PracticeNote goLive={s.goLive} today={today} hr />
        <div className="strip">
          <div><b>{onLeave}</b><span>On leave today</span></div>
          <div><b>{upcoming.length}</b><span>Leave in the next 60 days</span></div>
          <div className={absences.length ? 'bad' : ''}><b>{absences.length}</b><span>Unplanned or absent, last 30 days</span></div>
          <div className={edits.length + requests.length ? 'warn' : ''}><b>{edits.length + requests.length}</b><span>Requests &amp; edits to review</span></div>
        </div>
        {todo.length > 0 && (
          <section className="card"><div className="sec-h"><h3>HR to-do</h3></div>
            <ul className="alist">{todo.map(([n, txt, h]) => (
              <li key={txt}><span className="adot warn" /><Link className="atext" href={h} style={{ textDecoration: 'none' }}><b>{n}</b> {txt}</Link><span className="go">→</span></li>
            ))}</ul>
          </section>
        )}
        <div className="two" style={{ alignItems: 'start' }}>
          <AssignTask people={ppl.map((p) => ({ id: p.id, name: shortName(p.fullName) }))} today={today} />
          <AssignedList today={today} rows={assigned.filter((a) => byId.has(a.personId)).map((a) => ({ ...a, name: nm(a.personId) }))} />
        </div>
        <HrDeskLists requests={requests} absences={absences} edits={edits}
          upcoming={upcoming.map((l) => ({ id: l.id, personId: l.personId, name: nm(l.personId), photo: byId.get(l.personId)?.photo || null, k: l.date, half: l.half, kind: typeName(s, l.kind), reason: l.reason, planned: leavePlanned(l, l.date, s) }))} />
        <section className="card"><div className="sec-h"><h3>Leave balances</h3><a className="btn sm" href="/api/registers/leave"><Icon n="dl" /> Leave register</a></div>
          <div className="tbl" style={{ border: 0 }}><table>
            <thead><tr><th className="nm">Employee</th>{paidTypes(s).map((t) => <th key={t.id} title={t.name}>{t.code} left</th>)}<th>Without pay</th></tr></thead>
            <tbody>{ppl.map((p) => {
              const yr = yearSummary(s, p, daysMap.get(p.id)!, today, +(hrAll.get(p.id)?.job?.openingEL || 0));
              return (
                <tr key={p.id}><td className="nm"><Link href={`/team/${p.id}`}>{shortName(p.fullName)}</Link> <small className="muted">{p.empNo}</small></td>
                  {yr.types.map((t) => <td key={t.id}>{num(t.bal)} / {num(t.ent)}</td>)}<td className={yr.lwp ? 'sum bad' : ''}>{num(yr.lwp)}</td></tr>
              );
            })}</tbody>
          </table></div>
        </section>
      </main>
    </>
  );
}


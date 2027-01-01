import Link from 'next/link';
import { requireHr } from '@/lib/auth';
import { today as getToday, getSettings, loadDays, getPeople, getAllHr } from '@/lib/data';
import { yearSummary, leaveYearStart, leaveYearEnd } from '@/lib/rules';
import { num } from '@/lib/time';
import { paidTypes } from '@/lib/leave';
import { shortName } from '@/lib/names';
import { Topbar } from '@/components/Shell';
import { leaveRequests } from '@/lib/hrqueue';
import { LeaveTabs } from '../tabs';

export default async function HrLeaveBalances() {
  await requireHr();
  const [today, s, all, hrAll] = await Promise.all([getToday(), getSettings(), getPeople(), getAllHr()]);
  const ppl = all.filter((p) => p.status === 'active');
  const [daysMap, requests] = await Promise.all([loadDays(ppl.map((p) => p.id), leaveYearStart(s, today), leaveYearEnd(s, today)), leaveRequests(s, ppl, today)]);
  return (
    <>
      <Topbar title="Team leave" />
      <main id="app" className="anim">
        <LeaveTabs waiting={requests.length} />
        <section className="card"><div className="sec-h"><h3>Leave balances</h3><span className="count">this leave year · left / allowed</span></div>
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

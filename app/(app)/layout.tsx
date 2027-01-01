import { cookies } from 'next/headers';
import { sql } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { getHr, getSettings, today as getToday } from '@/lib/data';
import { getDay, liveLeaveOn } from '@/lib/day';
import { profilePct } from '@/lib/profile';
import { shortName } from '@/lib/names';
import { asTheme, SIDE_COOKIE, THEME_COOKIE } from '@/lib/theme';
import { Shell, type DayState } from '@/components/Shell';
import { Guide } from '@/components/Guide';
import { TaskReminders, type ReminderItem } from '@/components/TaskReminders';
import { remindAtMin, reminderText } from '@/lib/tasks';
import { hm2m } from '@/lib/time';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const hrView = me.sessionRole === 'hr';
  const today = await getToday();
  const [hr, s, day, lv, waiting, reqs, pols, jar] = await Promise.all([
    getHr(me.id), getSettings(), getDay(me.id, today), liveLeaveOn(me.id, today),
    // Waiting for HR, one badge per page: leave requests (grouped like the list), past-day edits, claims, new sign-ups.
    hrView ? db.execute<{ leave: number; edits: number; claims: number; signups: number }>(sql`select
        (select count(distinct (l.person_id, l.applied_at, l.kind, l.half)) from leaves l join people p on p.id = l.person_id and p.status = 'active' where l.status = 'pending')::int as leave,
        (select count(*) from day_logs d join people p on p.id = d.person_id and p.status = 'active' where d.edit->>'status' = 'pending')::int as edits,
        (select count(*) from reimbursements where status = 'pending')::int as claims,
        (select count(*) from people where status = 'pending')::int as signups`) : null,
    db.execute<{ n: string }>(sql`select count(*)::text as n from task_requests where to_id = ${me.id} and status = 'pending'`),
    // Policies everyone must acknowledge that I haven't acknowledged (current version).
    db.execute<{ n: string }>(sql`select count(*)::text as n from policies p where p.must_ack and not p.archived
      and not exists (select 1 from policy_acks a where a.policy_id = p.id and a.person_id = ${me.id} and a.version = p.version)`),
    cookies(),
  ]);
  const pct = profilePct(hr?.personal, !!me.photo, me.fullName).pct;
  const reminders: ReminderItem[] = (day?.plan || []).flatMap((x) => {
    const at = remindAtMin(x);
    return at === null || x.status === 'done' ? [] : [{ key: today + ':' + x.id, at, until: hm2m(x.from!) + 5, url: '/home#sec-tasks', ...reminderText(x) }];
  });
  const state: DayState = lv && !lv.half ? 'leave' : day?.checkOutAt ? 'out' : day?.checkInAt ? 'in' : 'none';
  return (
    <Shell
      me={{ name: shortName(me.fullName), empNo: me.empNo, photo: me.photo, role: me.sessionRole, pct, superadmin: me.isSuperadmin }}
      state={state} badges={{ '/requests': +reqs.rows[0].n, '/policies': +pols.rows[0].n, ...(waiting ? { '/hr/leave': waiting.rows[0].leave, '/hr/edits': waiting.rows[0].edits, '/hr/claims': waiting.rows[0].claims, '/hr/settings': waiting.rows[0].signups } : {}) }} theme={asTheme(jar.get(THEME_COOKIE)?.value)}
      rail={jar.get(SIDE_COOKIE)?.value === 'rail'}
    >
      {children}
      <TaskReminders items={reminders} />
      <Guide autoOpen={!me.guideSeen} s={s} hr={hrView} remote={me.type === 'remote'} />
    </Shell>
  );
}

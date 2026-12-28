import { requireUser } from '@/lib/auth';
import { dbNow, getSettings, getHr, loadDays, getWeeks, getBirthdays } from '@/lib/data';
import { activeFestival } from '@/lib/festival';
import { carryCandidates } from '@/lib/day';
import { and, eq, sql } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { monthSummary, yearSummary, weekSummary, tPct, tDone, gameSet, holidaySet, holidayName, isWorkday, leaveYearStart, leaveYearEnd, liveLeave, balanceLine } from '@/lib/rules';
import { keyOf, monday, monthOf, addD, minsOf, dow } from '@/lib/time';
import { shortName } from '@/lib/names';
import { profilePct } from '@/lib/profile';
import { HomeClient } from './HomeClient';

export default async function HomePage() {
  const me = await requireUser();
  const [now, s, hr] = await Promise.all([dbNow(), getSettings(), getHr(me.id)]);
  const today = keyOf(now);
  const mon = monday(today);
  const p = { id: me.id, type: me.type };
  const [daysMap, weeks, carry, bdays] = await Promise.all([
    loadDays([me.id], leaveYearStart(s, today) < addD(mon, -40) ? leaveYearStart(s, today) : addD(mon, -40), [addD(today, 120), leaveYearEnd(s, today)].sort()[1]),
    getWeeks([me.id], mon),
    carryCandidates(me.id, today),
    s.birthdays !== false ? getBirthdays(today, 30) : Promise.resolve([]),
  ]);
  const days = daysMap.get(me.id)!;
  const rec = days[today] || null;
  // Days since the last clock-in before today (none in range = first time, or long ago: no "back" meme).
  const lastIn = Object.values(days).filter((x) => x.date < today && x.checkInAt).map((x) => x.date).sort().pop();
  const awayDays = lastIn ? Math.round((Date.parse(today) - Date.parse(lastIn)) / 864e5) : 0;
  const ms = monthSummary(s, p, days, monthOf(today), today);
  const yr = yearSummary(s, p, days, today, +(hr?.job?.openingEL || 0));
  const wk = weekSummary(s, p, days, mon, today);
  const week = weeks.get(me.id);
  const targets = week?.targets || [];

  const coming: { k: string; name: string; sub: string }[] = [];
  (s.holidays || []).forEach((h) => { const k = String(h).slice(0, 10); if (k >= today) coming.push({ k, name: String(h).slice(10).trim() || 'Holiday', sub: 'Holiday' }); });
  (s.gamesdays || []).forEach((h) => { const k = String(h).slice(0, 10); if (k >= today) coming.push({ k, name: 'Gamesday', sub: 'Team event' }); });
  Object.values(days).forEach((d) => { const lv = liveLeave(d.leave); if (lv && d.date > today) coming.push({ k: d.date, name: 'Your leave', sub: (lv.half ? 'Half day' : 'Full day') + (lv.status === 'pending' ? ' · awaiting HR' : '') }); });
  bdays.filter((b) => b.date > today).forEach((b) => coming.push({ k: b.date, name: b.id === me.id ? 'Your birthday' : `${b.name}’s birthday`, sub: 'Birthday' }));
  coming.sort((a, b) => (a.k < b.k ? -1 : 1));

  const tag = [gameSet(s).has(today) ? 'Gamesday' : '', holidaySet(s).has(today) ? 'Holiday' : '', !isWorkday(s, today) && !holidaySet(s).has(today) ? 'Not a working day' : ''].filter(Boolean).join(' · ');
  const lv = liveLeave(rec?.leave);
  const WDN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let off: { what: string; next: string } | null = null;
  if (!isWorkday(s, today) && !gameSet(s).has(today)) {
    let next = addD(today, 1);
    for (let i = 0; i < 30 && !isWorkday(s, next) && !gameSet(s).has(next); i++) next = addD(next, 1);
    off = { what: holidayName(s, today) || WDN[dow(today)], next };
  }

  return (
    <HomeClient
      d={{
        first: shortName(me.fullName), empNo: me.empNo, role: me.role, type: me.type, metrics: me.metrics,
        bday: { mine: bdays.some((b) => b.id === me.id && b.date === today), others: bdays.filter((b) => b.id !== me.id && b.date === today).map((b) => b.name) },
        fest: activeFestival(s.festival, today),
        s, today, serverNow: now.getTime(), nowMins: minsOf(now), tag, off, awayDays,
        rec: rec ? {
          mode: rec.mode ?? null, intent: rec.intent ?? null, checkInAt: rec.checkInAt ?? null, checkOutAt: rec.checkOutAt ?? null,
          meetingNote: rec.meetingNote ?? null, plan: rec.plan || [], eod: rec.eod ?? null,
          metrics: rec.metrics || {}, blocker: rec.blocker ?? null,
          spot: rec.spot ?? null, lateStatus: rec.lateStatus ?? null, lateMins: rec.lateMins ?? null, lateExcused: !!rec.lateExcused,
        } : null,
        leave: lv ? { half: lv.half, status: lv.status, planned: lv.source === 'hr' || keyOf(lv.appliedAt) < today } : null,
        carry: { from: carry.from, count: carry.items.filter((x) => !(rec?.plan || []).some((y) => y.text.trim().toLowerCase() === x.text.trim().toLowerCase())).length },
        goals: {
          pct: tPct(targets, wk), comment: week?.seniorComment || '',
          items: targets.slice(0, 4).map((x) => ({ text: x.text, done: tDone(x, wk), goal: Math.max(1, +x.goal || 1) })),
        },
        glance: {
          totalMarks: ms.totalMarks, halfDays: ms.halfDays, balance: yr.balance, split: balanceLine(yr), lwp: yr.lwp,
          office: wk.office, worked: wk.office + wk.wfh, hours: wk.hours,
        },
        coming: coming.slice(0, 4),
        profilePct: profilePct(hr?.personal, !!me.photo, me.fullName).pct,
        selfTasks: s.selfTasks !== false,
        requestsWaiting: +(await db.select({ n: sql<string>`count(*)` }).from(t.taskRequests).where(and(eq(t.taskRequests.toId, me.id), eq(t.taskRequests.status, 'pending'))))[0].n,
      }}
    />
  );
}

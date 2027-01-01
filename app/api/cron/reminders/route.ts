import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { dbNow, getSettings, loadDays, getWeeks } from '@/lib/data';
import { gameSet, isWorkday, liveLeave } from '@/lib/rules';
import { addD, dow, fmtShort, hm2m, keyOf, m2label, minsOf, monday } from '@/lib/time';
import { deliver } from '@/lib/notify';
import { shortName } from '@/lib/names';
import { remindAtMin, reminderText } from '@/lib/tasks';
import { isBirthday } from '@/lib/birthday';

export const dynamic = 'force-dynamic';

/**
 * v2 P1 reminders. Call every 10–15 minutes during the working day
 * (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; external pingers can use ?key=).
 * Each reminder goes out at most once per person per day (reminder_log).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (!secret || (auth !== `Bearer ${secret}` && req.nextUrl.searchParams.get('key') !== secret)) {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const now = await dbNow();
  const k = keyOf(now), m = minsOf(now), s = await getSettings();
  const taskSent = await taskReminders(k, m, s.reminders?.push !== false, s.reminders?.email !== false);
  if (s.birthdays !== false && m >= 9 * 60) taskSent.push(...await birthdayNotes(k, s.reminders?.push !== false, s.reminders?.email !== false));
  if (!isWorkday(s, k) || k < s.goLive) return NextResponse.json({ skipped: 'not a working day', sent: taskSent });

  const ppl = await db.select().from(t.people).where(and(eq(t.people.status, 'active'), sql`${t.people.passwordHash} is not null`));
  const ids = ppl.map((p) => p.id);
  const [days, weeks] = await Promise.all([loadDays(ids, k, k), getWeeks(ids, monday(k))]);
  const start = hm2m(s.officeStart), grace = start + +s.graceMin, planBy = hm2m(s.planBy), eodBy = hm2m(s.eodBy);
  const sent: string[] = [...taskSent];

  for (const p of ppl) {
    const rec = days.get(p.id)![k], lv = liveLeave(rec?.leave), full = !!(lv && !lv.half), wk = weeks.get(p.id), first = shortName(p.fullName);
    const due: [string, string, string, string][] = [];
    if (!full && p.type !== 'part' && !rec?.checkInAt && m >= grace && m < start + 240)
      due.push(['checkin', 'You haven’t clocked in yet', `${first}, it’s past ${m2label(grace)}. Clock in now, or apply leave if you’re off today.`, '/home']);
    if (rec?.checkInAt && !(rec.plan || []).length && m >= planBy)
      due.push(['plan', 'Add today’s tasks', `Plan your day: tasks were due by ${m2label(planBy)}.`, '/home#sec-tasks']);
    if (rec?.checkInAt && !rec.checkOutAt && m >= eodBy && m < eodBy + 180)
      due.push(['eod', 'Write your summary and clock out', `It’s past ${m2label(eodBy)}. Add 2–3 lines on your day and clock out.`, '/home']);
    if (dow(k) === 5 && !full && m >= eodBy - 120 && !wk?.selfReview)
      due.push(['review', 'Friday self-review', 'Two lines: what went well, what slipped, what you need.', '/goals']);

    for (const [kind, title, body, url] of due) {
      const ins = await db.insert(t.reminderLog).values({ personId: p.id, date: k, kind }).onConflictDoNothing().returning();
      if (!ins.length) continue;
      await deliver(p, title, body, url, { email: s.reminders?.email !== false, push: s.reminders?.push !== false });
      sent.push(`${p.empNo}:${kind}`);
    }
  }
  // Monday: remind HR whose targets are still missing (targets are set by HR now).
  if (dow(k) === 1 && m >= start + 60) {
    const missing = ppl.filter((p) => !(weeks.get(p.id)?.targets || []).length).map((p) => shortName(p.fullName));
    if (missing.length) {
      for (const h of ppl.filter((p) => p.isHr)) {
        const ins = await db.insert(t.reminderLog).values({ personId: h.id, date: k, kind: 'targets-hr' }).onConflictDoNothing().returning();
        if (!ins.length) continue;
        await deliver(h, 'Weekly targets still to set', `${missing.length} people have no targets this week: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? '…' : ''}`, '/reviews', { email: s.reminders?.email !== false, push: s.reminders?.push !== false });
        sent.push(`${h.empNo}:targets-hr`);
      }
    }
  }
  // Evening: remind HR who has no work lined up for the next working day, so tasks are waiting at clock-in.
  if (m >= eodBy - 60) {
    let next = addD(k, 1);
    for (let i = 0; i < 30 && !isWorkday(s, next) && !gameSet(s).has(next); i++) next = addD(next, 1);
    const nd = await loadDays(ids, next, next);
    const idle = ppl.filter((p) => {
      const r = nd.get(p.id)![next], lv = liveLeave(r?.leave);
      return !(lv && !lv.half) && !(r?.plan || []).length;
    }).map((p) => shortName(p.fullName));
    if (idle.length) {
      for (const h of ppl.filter((p) => p.isHr)) {
        const ins = await db.insert(t.reminderLog).values({ personId: h.id, date: k, kind: 'assign-hr' }).onConflictDoNothing().returning();
        if (!ins.length) continue;
        await deliver(h, `Assign work for ${fmtShort(next)}`, `${idle.length} ${idle.length === 1 ? 'person has' : 'people have'} nothing assigned yet: ${idle.slice(0, 8).join(', ')}${idle.length > 8 ? '…' : ''}`, '/tasks', { email: false, push: s.reminders?.push !== false });
        sent.push(`${h.empNo}:assign-hr`);
      }
    }
  }
  return NextResponse.json({ at: now.toISOString(), sent });
}

/**
 * Reminders for timed tasks and meetings (any day, not only working days).
 * Due from the reminder time until the task starts (or 20 min after, if this run came late); once per task.
 * The open app tab shows the same reminder on time with the same tag, so the browser shows only one.
 */
async function taskReminders(k: string, m: number, push: boolean, email: boolean) {
  const out: string[] = [];
  const rows = await db.select({ personId: t.dayLogs.personId, plan: t.dayLogs.plan, empNo: t.people.empNo, email: t.people.email })
    .from(t.dayLogs).innerJoin(t.people, eq(t.people.id, t.dayLogs.personId))
    .where(and(eq(t.dayLogs.date, k), eq(t.people.status, 'active'), sql`exists (select 1 from jsonb_array_elements(${t.dayLogs.plan}) e where e ? 'from')`));
  for (const r of rows) {
    for (const x of r.plan) {
      const at = remindAtMin(x);
      if (at === null || x.status === 'done' || m < at || m > hm2m(x.from!) + 20) continue;
      const ins = await db.insert(t.reminderLog).values({ personId: r.personId, date: k, kind: 'task:' + x.id }).onConflictDoNothing().returning();
      if (!ins.length) continue;
      const { title, body } = reminderText(x);
      await deliver({ id: r.personId, email: r.email }, title, body, '/home#sec-tasks', { push, email: email && !!x.meeting, tag: 'task-' + k + ':' + x.id });
      out.push(`${r.empNo}:task`);
    }
  }
  return out;
}

/**
 * Birthdays (any day, from 9:00): wish the birthday person, and tell the rest of the team. Once per person per day.
 * Uses only day and month of the date of birth.
 */
async function birthdayNotes(k: string, push: boolean, email: boolean) {
  const out: string[] = [];
  const ppl = await db.select({ id: t.people.id, empNo: t.people.empNo, fullName: t.people.fullName, email: t.people.email, dob: sql<string | null>`${t.hrRecords.personal}->>'dob'` })
    .from(t.people).leftJoin(t.hrRecords, eq(t.hrRecords.personId, t.people.id))
    .where(and(eq(t.people.status, 'active'), sql`${t.people.passwordHash} is not null`));
  const bdays = ppl.filter((p) => isBirthday(p.dob, k));
  for (const b of bdays) {
    const name = shortName(b.fullName);
    if ((await db.insert(t.reminderLog).values({ personId: b.id, date: k, kind: 'bday' }).onConflictDoNothing().returning()).length) {
      await deliver(b, `Happy birthday, ${name}! 🎂`, 'Wishing you a wonderful year ahead, from everyone at Zetheta.', '/home', { push, email, tag: 'bday-' + k });
      out.push(`${b.empNo}:bday`);
    }
    for (const p of ppl.filter((x) => x.id !== b.id)) {
      if (!(await db.insert(t.reminderLog).values({ personId: p.id, date: k, kind: 'bday:' + b.id }).onConflictDoNothing().returning()).length) continue;
      await deliver(p, `It’s ${name}’s birthday today 🎂`, `Wish ${name} a happy birthday!`, '/home', { push, email: false, tag: `bday-${k}-${b.id}` });
      out.push(`${p.empNo}:bday:${b.empNo}`);
    }
  }
  return out;
}

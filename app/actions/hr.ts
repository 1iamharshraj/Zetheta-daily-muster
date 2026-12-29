'use server';
import { refresh } from 'next/cache';
import { asPriority, cleanExtra, slotLabel, untilLabel, type TaskExtra } from '@/lib/tasks';
import { defaultKind, findType } from '@/lib/leave';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { actionHr } from '@/lib/auth';
import { audit, dbNow, getSettings } from '@/lib/data';
import { getDay, upsertDay, liveLeaveOn, rid, carryCandidates, carryTask, relinkRequests, withCarry } from '@/lib/day';
import { shortName } from '@/lib/names';
import { addD } from '@/lib/time';
import { computeLate, gameSet, holidayName, isWorkday } from '@/lib/rules';
import { fmtShort, hm2m, isoAt, keyOf as keyOfNow } from '@/lib/time';
import { notifyPerson } from '@/lib/notify';
import type { LeaveKind, Mode, Priority, TaskStatus } from '@/lib/db/schema';
import { minsOf, tLabel } from '@/lib/time';

type R = { ok?: string; error?: string };
const person = async (id: number) => (await db.select().from(t.people).where(eq(t.people.id, id)).limit(1))[0];

/** HR/superadmin assigns a task to one or more people for a day (today or later). */
export async function assignTask(personIds: number[], date: string, text: string, extraIn?: Partial<TaskExtra> & { priority?: Priority; repeatUntil?: string }): Promise<R> {
  const me = await actionHr();
  text = String(text || '').trim().slice(0, 200);
  if (!text) return { error: 'Describe the task first.' };
  const { extra, error } = cleanExtra(extraIn, date);
  if (error) return { error };
  const today = keyOfNow(await dbNow());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addD(today, 90)) return { error: 'Pick today or a day in the next 3 months.' };
  const ids = [...new Set(personIds.map(Number))].filter(Boolean);
  if (!ids.length) return { error: 'Pick who should do it.' };
  const ppl = await db.select().from(t.people).where(and(inArray(t.people.id, ids), eq(t.people.status, 'active')));
  if (!ppl.length) return { error: 'Pick who should do it.' };
  const at = new Date().toISOString();
  const repeatUntil = String(extraIn?.repeatUntil || '').trim();
  if (repeatUntil) {
    // Every working day from `date` to `repeatUntil` (e.g. a daily standup). One shared series id; one insert per person.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(repeatUntil) || repeatUntil <= date) return { error: 'Repeat until should be after the first day.' };
    if (repeatUntil > addD(today, 90)) return { error: 'A repeating task can run up to 3 months ahead.' };
    if (extra!.until) return { error: 'A repeating task can’t also run From–To. Pick one.' };
    const s = await getSettings();
    const dates: string[] = [];
    for (let k = date; k <= repeatUntil; k = addD(k, 1)) if (isWorkday(s, k)) dates.push(k);
    if (!dates.length) return { error: 'There are no working days in that range.' };
    const series = rid();
    const base = { text, status: 'todo' as const, assignedBy: me.id, assignedByName: shortName(me.fullName), assignedAt: at, priority: asPriority(extraIn?.priority), ...extra, series, repeatUntil: dates[dates.length - 1] };
    for (const p of ppl) {
      await db.execute(sql`insert into day_logs (person_id, date, plan)
        select ${p.id}, d::date, jsonb_build_array(${JSON.stringify(base)}::jsonb || jsonb_build_object('id', substr(md5(random()::text || d::text), 1, 7)))
        from unnest(${'{' + dates.join(',') + '}'}::date[]) d
        on conflict (person_id, date) do update set plan = day_logs.plan || excluded.plan, updated_at = now()`);
      await notifyPerson(p.id, `${extra!.meeting ? 'New meeting' : 'New task'} from ${shortName(me.fullName)}`, `${text} · every working day until ${fmtShort(base.repeatUntil)}${extra!.from ? ', ' + slotLabel(extra!) : ''}`, '/home#sec-tasks');
    }
    await audit(me.id, 'task.assign', ppl.length === 1 ? ppl[0].id : null, { to: ppl.map((p) => p.id), date, text, ...extra, series, repeatUntil: base.repeatUntil, days: dates.length });
    refresh();
    return { ok: `${extra!.meeting ? 'Meeting' : 'Task'} set for ${ppl.length === 1 ? shortName(ppl[0].fullName) : ppl.length + ' people'} on ${dates.length} working days.` };
  }
  for (const p of ppl) {
    const day = await getDay(p.id, date);
    const plan = [...(day?.plan || []), { id: rid(), text, status: 'todo' as const, assignedBy: me.id, assignedByName: shortName(me.fullName), assignedAt: at, priority: asPriority(extraIn?.priority), ...extra }];
    await upsertDay(p.id, date, { plan });
    await notifyPerson(p.id, `${extra!.meeting ? 'New meeting' : 'New task'} from ${shortName(me.fullName)}`, `${text} · ${date === today ? 'today' : fmtShort(date)}${extra!.from ? ', ' + slotLabel(extra!) : ''}${extra!.until ? ' ' + untilLabel(extra!) : ''}`, '/home#sec-tasks');
  }
  await audit(me.id, 'task.assign', ppl.length === 1 ? ppl[0].id : null, { to: ppl.map((p) => p.id), date, text, ...extra });
  refresh();
  return { ok: ppl.length === 1 ? `Task assigned to ${shortName(ppl[0].fullName)}.` : `Task assigned to ${ppl.length} people.` };
}

export async function withdrawTask(personId: number, date: string, taskId: string): Promise<R> {
  const me = await actionHr();
  const day = await getDay(personId, date);
  const task = day?.plan.find((x) => x.id === taskId);
  if (!task?.assignedBy) return { error: 'That task wasn’t assigned by HR.' };
  if (task.series) {
    // Stops a repeating task: this day and every later day.
    const r = await db.execute(sql`update day_logs set plan = (select coalesce(jsonb_agg(e order by o), '[]'::jsonb) from jsonb_array_elements(plan) with ordinality x(e, o) where e->>'series' is distinct from ${task.series}), updated_at = now()
      where person_id = ${personId} and date >= ${date} and plan @> ${JSON.stringify([{ series: task.series }])}::jsonb`);
    await audit(me.id, 'task.withdraw', personId, { date, text: task.text, series: task.series, days: r.rowCount });
    refresh();
    return { ok: 'Repeating task stopped from this day on.' };
  }
  await upsertDay(personId, date, { plan: day!.plan.filter((x) => x.id !== taskId) });
  await audit(me.id, 'task.withdraw', personId, { date, text: task.text });
  refresh();
  return { ok: 'Task withdrawn.' };
}

/** Spot check: 'no' turns an office check-in into an absence. */
export async function spotCheck(personId: number, k: string, v: 'yes' | 'no' | null): Promise<R> {
  const me = await actionHr();
  await upsertDay(personId, k, { spot: v });
  await audit(me.id, 'day.spot', personId, { k, v });
  refresh();
  return { ok: v ? 'Spot check recorded.' : 'Spot check cleared.' };
}

export async function excuseLate(personId: number, k: string, on: boolean): Promise<R> {
  const me = await actionHr();
  await upsertDay(personId, k, { lateExcused: on });
  await audit(me.id, 'day.excuse', personId, { k, on });
  refresh();
  return { ok: on ? 'Late mark excused.' : 'Excuse removed.' };
}

/** HR correction of check-in/out and mode. Late status is recomputed from the corrected time. */
export async function correctDay(personId: number, k: string, mode: Mode, ci: string, co: string): Promise<R> {
  const me = await actionHr();
  if (!ci) return { error: 'Enter a check-in time.' };
  if (co && hm2m(co) <= hm2m(ci)) return { error: 'Check-out must be after check-in.' };
  const p = await person(personId);
  if (!p) return { error: 'Person not found.' };
  const s = await getSettings();
  const prev = await getDay(personId, k);
  const at = isoAt(k, ci);
  await upsertDay(personId, k, {
    mode, checkInAt: at, checkInSrc: 'hr', checkOutAt: co ? isoAt(k, co) : null, checkOutSrc: co ? 'hr' : null,
    ...computeLate(s, p, k, mode, at), edit: prev?.edit?.status === 'pending' ? { ...prev.edit, status: 'approved', decidedBy: me.id, decidedAt: new Date().toISOString() } : prev?.edit ?? null,
  });
  await audit(me.id, 'day.correct', personId, { k, mode, ci, co, prev: prev ? { in: prev.checkInAt, out: prev.checkOutAt, mode: prev.mode } : null });
  refresh();
  return { ok: 'Correction saved.' };
}

/** HR-4: convert an absence to leave. */
export async function markAbsenceLeave(personId: number, k: string, planned: boolean, kind?: LeaveKind): Promise<R> {
  const me = await actionHr();
  const s = await getSettings();
  if (!kind || !findType(s, kind)) kind = defaultKind(s);
  if (await liveLeaveOn(personId, k)) return { error: 'There’s already leave on that day.' };
  const now = (await dbNow()).toISOString();
  await db.insert(t.leaves).values({
    personId, date: k, half: false, kind, reason: 'Marked by HR', appliedAt: now, status: 'approved',
    source: planned ? 'hr' : 'employee', decidedBy: me.id, decidedAt: now,
  });
  await audit(me.id, 'leave.mark', personId, { k, planned, kind });
  refresh();
  return { ok: planned ? 'Marked as approved leave.' : 'Marked as unplanned leave.' };
}

/** LV-6 / v2 P1: approve or reject a leave request, with an optional comment. */
export async function decideLeave(ids: number[], approve: boolean, comment = ''): Promise<R> {
  const me = await actionHr();
  if (!ids.length) return {};
  const rows = await db.select().from(t.leaves).where(and(inArray(t.leaves.id, ids), eq(t.leaves.status, 'pending')));
  if (!rows.length) return { error: 'Already decided.' };
  const now = (await dbNow()).toISOString();
  await db.update(t.leaves).set({ status: approve ? 'approved' : 'rejected', decidedBy: me.id, decidedAt: now, hrComment: comment.trim().slice(0, 300) || null })
    .where(inArray(t.leaves.id, rows.map((r) => r.id)));
  await audit(me.id, approve ? 'leave.approve' : 'leave.reject', rows[0].personId, { ids: rows.map((r) => r.id), comment });
  const byPerson = new Map<number, string[]>();
  rows.forEach((r) => byPerson.set(r.personId, [...(byPerson.get(r.personId) || []), r.date]));
  for (const [pid, ds] of byPerson) {
    await notifyPerson(pid, `Leave ${approve ? 'approved' : 'rejected'}`, `${ds.length > 1 ? ds.length + ' days from ' : ''}${fmtShort(ds.sort()[0])}${comment ? ' · HR: ' + comment : ''}`, '/leave');
  }
  refresh();
  return { ok: approve ? 'Leave approved.' : 'Leave rejected. They’ve been told.' };
}

/** HR-5: accept a past-day edit, or reject it and restore what was there before. */
export async function decideEdit(personId: number, k: string, approve: boolean): Promise<R> {
  const me = await actionHr();
  const day = await getDay(personId, k);
  if (!day?.edit || day.edit.status !== 'pending') return { error: 'Nothing to review.' };
  const decided = { ...day.edit, status: approve ? 'approved' as const : 'rejected' as const, decidedBy: me.id, decidedAt: new Date().toISOString() };
  if (approve) await upsertDay(personId, k, { edit: decided });
  else await upsertDay(personId, k, { ...(day.edit.prev || {}), edit: decided } as Parameters<typeof upsertDay>[2]);
  await audit(me.id, approve ? 'edit.approve' : 'edit.reject', personId, { k, reason: day.edit.reason });
  if (!approve) await notifyPerson(personId, 'Attendance change not accepted', `Your change to ${fmtShort(k)} was reverted by HR.`, '/attendance');
  refresh();
  return { ok: approve ? 'Change accepted.' : 'Change rejected and reverted.' };
}

/**
 * HR clocks someone in or out for today (forgot, no phone, at the front desk…).
 * Time defaults to now and can't be in the future. Late marks follow the normal rules. Marked as done by HR.
 */
export async function hrClock(personId: number, action: 'in' | 'out', opts: { mode?: Mode; time?: string; note?: string } = {}): Promise<R> {
  const me = await actionHr();
  const p = await person(personId);
  if (!p || p.status !== 'active') return { error: 'Person not found.' };
  const now = await dbNow();
  const today = keyOfNow(now), name = shortName(p.fullName);
  const time = String(opts.time || '').trim();
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: 'Enter the time like 10:05.' };
  // A minute or two ahead is just a device clock running fast: use now.
  if (time && hm2m(time) > minsOf(now) + 5) return { error: 'That time hasn’t happened yet.' };
  const at = time && hm2m(time) <= minsOf(now) ? isoAt(today, time) : now.toISOString();
  const day = await getDay(personId, today);
  if (action === 'in') {
    const modes: Mode[] = p.type === 'remote' ? ['remote', 'office', 'meeting'] : ['office', 'wfh', 'meeting'];
    const mode = opts.mode && modes.includes(opts.mode) ? opts.mode : modes[0];
    const note = String(opts.note || '').trim().slice(0, 120);
    if (mode === 'meeting' && !note) return { error: 'Say where the meeting or event is.' };
    if (day?.checkInAt) return { error: `${name} is already clocked in today.` };
    const lv = await liveLeaveOn(personId, today);
    if (lv && !lv.half) return { error: `${name} is on leave today. Cancel the leave first.` };
    const s = await getSettings();
    if (!isWorkday(s, today) && !gameSet(s).has(today)) return { error: `${holidayName(s, today) ? 'Today is a holiday' : 'Today isn’t a working day'}, so clock-in is closed.` };
    const plan = withCarry(day?.plan || [], (await carryCandidates(personId, today)).items);
    await upsertDay(personId, today, { mode, checkInAt: at, checkInSrc: 'hr', meetingNote: mode === 'meeting' ? note : null, plan, intent: null, ...computeLate(s, p, today, mode, at) });
    await relinkRequests(today, plan);
    await audit(me.id, 'day.hrclock', personId, { action, at, mode });
    await notifyPerson(personId, 'Clocked in by HR', `${shortName(me.fullName)} clocked you in at ${tLabel(at)}.`, '/home');
    refresh();
    return { ok: `${name} clocked in at ${tLabel(at)}.` };
  }
  if (!day?.checkInAt) return { error: `${name} hasn’t clocked in today.` };
  if (day.checkOutAt) return { error: `${name} has already clocked out.` };
  if (Date.parse(at) <= Date.parse(day.checkInAt)) return { error: 'Clock-out must be after the clock-in time.' };
  await upsertDay(personId, today, { checkOutAt: at, checkOutSrc: 'hr' });
  await audit(me.id, 'day.hrclock', personId, { action, at });
  await notifyPerson(personId, 'Clocked out by HR', `${shortName(me.fullName)} clocked you out at ${tLabel(at)}. Add your day’s summary on Home.`, '/home');
  refresh();
  return { ok: `${name} clocked out at ${tLabel(at)}.` };
}

/** HR moves a task on someone's board (Team tasks). */
export async function hrSetTaskStatus(personId: number, date: string, taskId: string, status: TaskStatus): Promise<R> {
  const me = await actionHr();
  if (!['todo', 'doing', 'hold', 'blocked', 'done'].includes(status)) return { error: 'Unknown status.' };
  const day = await getDay(personId, date);
  const task = day?.plan.find((x) => x.id === taskId);
  if (!task) return { error: 'That task is no longer there. Refresh the page.' };
  await upsertDay(personId, date, { plan: day!.plan.map((x) => (x.id === taskId ? { ...x, status } : x)) });
  await audit(me.id, 'task.status', personId, { date, text: task.text, from: task.status, to: status });
  refresh();
  return {};
}

/** HR edits any task on someone's list: wording, priority and note. Audited with the before and after. */
export async function hrEditTask(personId: number, date: string, taskId: string, input: { text?: string; priority?: Priority; note?: string }): Promise<R> {
  const me = await actionHr();
  const day = await getDay(personId, date);
  const task = day?.plan.find((x) => x.id === taskId);
  if (!task) return { error: 'That task is no longer there. Refresh the page.' };
  const text = String(input.text ?? task.text).trim().slice(0, 200);
  if (!text) return { error: 'The task can’t be empty.' };
  const note = input.note === undefined ? task.note : String(input.note).trim().slice(0, 1000);
  const next = { ...task, text, priority: asPriority(input.priority ?? task.priority), ...(note ? { note } : { note: undefined }) };
  await upsertDay(personId, date, { plan: day!.plan.map((x) => (x.id === taskId ? next : x)) });
  await audit(me.id, 'task.edit', personId, { date, before: { text: task.text, priority: task.priority, note: task.note }, after: { text, priority: next.priority, note } });
  if (text !== task.text) await notifyPerson(personId, 'Task updated', `${shortName(me.fullName)} changed a task: ${text}`, '/home#sec-tasks');
  refresh();
  return { ok: 'Task updated.' };
}

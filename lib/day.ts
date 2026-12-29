import 'server-only';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { db, t } from './db';
import type { DayLog } from './data';
import type { Task } from './db/schema';

/** Copy of an open task for carry-over; keeps who assigned it. */
export const carryTask = (x: Task): Task => ({
  id: Math.random().toString(36).slice(2, 9), text: x.text, status: x.status, carried: true,
  ...(x.priority ? { priority: x.priority } : {}),
  ...(x.assignedBy ? { assignedBy: x.assignedBy, assignedByName: x.assignedByName, assignedAt: x.assignedAt } : {}),
  // Keep a multi-day task's end date, link and note. Times and meetings belong to their own day, so they don't carry.
  ...(x.until ? { until: x.until } : {}), ...(x.link ? { link: x.link } : {}), ...(x.note ? { note: x.note } : {}),
  ...(x.requestId ? { requestId: x.requestId, requestedByName: x.requestedByName } : {}),
});

/** After carrying tasks to a new day, point their requests at the new copy so requesters see live status. */
export async function relinkRequests(date: string, tasks: Task[]) {
  for (const x of tasks) if (x.requestId) await db.update(t.taskRequests).set({ taskDate: date, taskId: x.id }).where(eq(t.taskRequests.id, x.requestId));
}

export type DayPatch = Partial<Omit<typeof t.dayLogs.$inferInsert, 'personId' | 'date'>>;

export async function getDay(personId: number, date: string): Promise<DayLog | null> {
  const r = await db.select().from(t.dayLogs).where(and(eq(t.dayLogs.personId, personId), eq(t.dayLogs.date, date))).limit(1);
  return r[0] || null;
}

export async function upsertDay(personId: number, date: string, patch: DayPatch) {
  await db.insert(t.dayLogs).values({ personId, date, ...patch })
    .onConflictDoUpdate({ target: [t.dayLogs.personId, t.dayLogs.date], set: { ...patch, updatedAt: new Date() } });
}

/** The live (pending/approved) leave on a date, if any. */
export async function liveLeaveOn(personId: number, date: string) {
  const r = await db.select().from(t.leaves)
    .where(and(eq(t.leaves.personId, personId), eq(t.leaves.date, date), inArray(t.leaves.status, ['pending', 'approved']))).limit(1);
  return r[0] || null;
}

/** HOME-6: open tasks from the most recent earlier day that had a plan. */
/**
 * Open tasks to bring into `before`. Looks back to the last day the person actually worked (clocked in),
 * and also picks up open tasks from any later days without a clock-in (a weekend note, a task HR assigned
 * on a leave day). Without this, one finished task on a Saturday hid Friday's whole open list.
 */
export async function carryCandidates(personId: number, before: string) {
  const r = await db.select({ date: t.dayLogs.date, plan: t.dayLogs.plan, checkInAt: t.dayLogs.checkInAt }).from(t.dayLogs)
    .where(and(eq(t.dayLogs.personId, personId), lt(t.dayLogs.date, before),
      sql`(jsonb_array_length(${t.dayLogs.plan}) > 0 or ${t.dayLogs.checkInAt} is not null)`))
    .orderBy(desc(t.dayLogs.date)).limit(31);
  const days: typeof r = [];
  for (const d of r) { days.push(d); if (d.checkInAt) break; }
  if (!days.some((d) => d.checkInAt)) days.splice(1); // never clocked in: just the latest day, as before
  const withPlan = days.filter((d) => d.plan.length);
  if (!withPlan.length) return { from: null as string | null, items: [] as Task[] };
  const seen = new Set<string>(), items: Task[] = [];
  for (const d of withPlan) for (const x of d.plan) { // newest day first, so its copy of a task wins
    const key = x.text.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (x.status !== 'done' && carries(x)) items.push(x);
  }
  return { from: withPlan[withPlan.length - 1].date as string | null, items };
}

/** Meetings, timed slots and repeating tasks belong to their own day; only plain work (or a From–To task) moves on. */
export const carries = (x: Task) => !x.series && (!!x.until || (!x.meeting && !x.from));

/** Today's list plus carried-over tasks, unless they were already brought in. Skips anything already on the list. */
export function withCarry(plan: Task[], items: Task[]): Task[] {
  if (plan.some((x) => x.carried)) return plan;
  const have = new Set(plan.map((x) => x.text.trim().toLowerCase()));
  return [...plan, ...items.filter((x) => !have.has(x.text.trim().toLowerCase())).map(carryTask)];
}

/** Snapshot of the columns a past-day edit may change, so HR can reject (revert) it. */
export const snapshot = (d: DayLog | null) => d ? {
  mode: d.mode, checkInAt: d.checkInAt, checkInSrc: d.checkInSrc, checkOutAt: d.checkOutAt, checkOutSrc: d.checkOutSrc,
  meetingNote: d.meetingNote, eod: d.eod, lateMins: d.lateMins, lateStatus: d.lateStatus, intent: d.intent,
} : {
  mode: null, checkInAt: null, checkInSrc: null, checkOutAt: null, checkOutSrc: null, meetingNote: null, eod: null, lateMins: null, lateStatus: null, intent: null,
};

export const rid = () => Math.random().toString(36).slice(2, 9);

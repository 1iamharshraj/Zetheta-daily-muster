import 'server-only';
import { and, eq, gte, lte, inArray, ne, sql } from 'drizzle-orm';
import { cache } from 'react';
import { db, t } from './db';
import { withDefaults, type Settings } from './settings';
import type { Days, DayRec, LeaveLite } from './rules';
import { byName, shortName } from './names';
import { nextBirthday } from './birthday';
import { keyOf } from './time';

export type Person = typeof t.people.$inferSelect;
export type DayLog = typeof t.dayLogs.$inferSelect;
export type Week = typeof t.weeks.$inferSelect;
export type HrRecord = typeof t.hrRecords.$inferSelect;

/** IST "today" from the database clock (R1: never trust the device). */
export const dbNow = cache(async () => {
  const r = await db.execute<{ now: string }>(sql`select now()::text as now`);
  return new Date(r.rows[0].now);
});
export const today = cache(async () => keyOf(await dbNow()));

export const getSettings = cache(async (): Promise<Settings> => {
  const r = await db.select().from(t.appConfig).where(eq(t.appConfig.key, 'settings')).limit(1);
  return withDefaults(r[0]?.value as Partial<Settings>);
});

export const getConfig = async <T,>(key: string, fallback: T): Promise<T> => {
  const r = await db.select().from(t.appConfig).where(eq(t.appConfig.key, key)).limit(1);
  return (r[0]?.value as T) ?? fallback;
};
export const setConfig = async (key: string, value: unknown) => {
  await db.insert(t.appConfig).values({ key, value }).onConflictDoUpdate({ target: t.appConfig.key, set: { value, updatedAt: new Date() } });
};

/** Everyone, sorted A–Z by display name. Strips secrets. */
export const getPeople = cache(async () => {
  const rows = await db.select().from(t.people);
  return rows.map(publicPerson).sort(byName);
});
export type PublicPerson = ReturnType<typeof publicPerson>;
export function publicPerson(p: Person) {
  const { passwordHash, totpSecret, ...rest } = p;
  return { ...rest, hasAccount: !!passwordHash };
}
export const team = async () => (await getPeople()).filter((p) => p.status === 'active');

const toLeave = (l: typeof t.leaves.$inferSelect): LeaveLite => ({
  id: l.id, half: l.half, kind: l.kind, appliedAt: l.appliedAt, status: l.status, source: l.source, reason: l.reason,
});

/** Day records (logs + live leave merged) for a set of people in a date range. */
export async function loadDays(personIds: number[], from: string, to: string) {
  const out = new Map<number, Days>();
  personIds.forEach((id) => out.set(id, {}));
  if (!personIds.length) return out;
  const [logs, lvs] = await Promise.all([
    db.select().from(t.dayLogs).where(and(inArray(t.dayLogs.personId, personIds), gte(t.dayLogs.date, from), lte(t.dayLogs.date, to))),
    db.select().from(t.leaves).where(and(inArray(t.leaves.personId, personIds), gte(t.leaves.date, from), lte(t.leaves.date, to), inArray(t.leaves.status, ['pending', 'approved']))),
  ]);
  for (const l of logs) out.get(l.personId)![l.date] = { ...(l as unknown as DayRec), date: l.date };
  for (const l of lvs) {
    const m = out.get(l.personId)!;
    m[l.date] = { ...(m[l.date] || { date: l.date }), leave: toLeave(l) };
  }
  return out;
}

export async function getLeaves(personIds: number[], from: string, to: string, statuses?: string[]) {
  if (!personIds.length) return [];
  const conds = [inArray(t.leaves.personId, personIds), gte(t.leaves.date, from), lte(t.leaves.date, to)];
  if (statuses) conds.push(inArray(t.leaves.status, statuses as never[]));
  return db.select().from(t.leaves).where(and(...conds)).orderBy(t.leaves.date);
}

export async function getWeeks(personIds: number[], monday: string) {
  if (!personIds.length) return new Map<number, Week>();
  const rows = await db.select().from(t.weeks).where(and(inArray(t.weeks.personId, personIds), eq(t.weeks.monday, monday)));
  return new Map(rows.map((w) => [w.personId, w]));
}

/** hr_records without the encrypted bank/ID column (that's read only through lib/secure.ts). */
const HR_COLS = { personId: t.hrRecords.personId, personal: t.hrRecords.personal, job: t.hrRecords.job, updatedAt: t.hrRecords.updatedAt };
export async function getHr(personId: number) {
  const r = await db.select(HR_COLS).from(t.hrRecords).where(eq(t.hrRecords.personId, personId)).limit(1);
  return r[0] || null;
}
export async function getAllHr() {
  const r = await db.select(HR_COLS).from(t.hrRecords);
  return new Map(r.map((x) => [x.personId, x]));
}

export async function audit(actorId: number | null, action: string, targetId: number | null, detail?: unknown) {
  await db.insert(t.auditLog).values({ actorId, action, targetId, detail: detail ?? null });
}

export const notMe = (id: number) => ne(t.people.id, id);

/** Tasks HR assigned, between two dates, for some or all people. */
export async function getAssigned(from: string, to: string, personId?: number) {
  const conds = [gte(t.dayLogs.date, from), lte(t.dayLogs.date, to), sql`exists (select 1 from jsonb_array_elements(${t.dayLogs.plan}) e where e ? 'assignedBy')`];
  if (personId) conds.push(eq(t.dayLogs.personId, personId));
  const rows = await db.select({ personId: t.dayLogs.personId, date: t.dayLogs.date, plan: t.dayLogs.plan }).from(t.dayLogs).where(and(...conds));
  const all = rows.flatMap((r) => r.plan.filter((x) => x.assignedBy).map((x) => ({ personId: r.personId, date: r.date, id: x.id, text: x.text, status: x.status, by: x.assignedByName || 'HR', from: x.from, to: x.to, meeting: x.meeting, link: x.link, note: x.note, until: x.until, priority: x.priority, series: x.series, repeatUntil: x.repeatUntil })))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // A repeating task shows once per person: today's copy, else the next one, else the last.
  const now = await today(), pick = new Map<string, (typeof all)[number]>();
  for (const x of all) {
    if (!x.series) continue;
    const k = x.personId + ':' + x.series, cur = pick.get(k);
    if (!cur || (cur.date < now && x.date > cur.date)) pick.set(k, x);
  }
  return all.filter((x) => !x.series || pick.get(x.personId + ':' + x.series) === x);
}

/** Active people's birthdays: today, and the next `days` days. Only day and month leave the server. */
export async function getBirthdays(today: string, days = 30) {
  const rows = await db.select({ id: t.people.id, fullName: t.people.fullName, photo: t.people.photo, dob: sql<string | null>`${t.hrRecords.personal}->>'dob'` })
    .from(t.people).innerJoin(t.hrRecords, eq(t.hrRecords.personId, t.people.id)).where(eq(t.people.status, 'active'));
  const last = keyOf(Date.parse(today + 'T12:00:00Z') + days * 864e5);
  return rows.flatMap((r) => {
    const date = nextBirthday(r.dob, today);
    return date && date <= last ? [{ id: r.id, name: shortName(r.fullName), photo: r.photo, date }] : [];
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name)));
}

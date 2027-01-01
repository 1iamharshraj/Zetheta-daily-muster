import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { getLeaves, loadDays, type getSettings } from '@/lib/data';
import { leavePlanned, monthSummary } from '@/lib/rules';
import { typeName } from '@/lib/leave';
import { addD, addMonth, monthOf } from '@/lib/time';
import { shortName } from '@/lib/names';

export type LeaveReq = { ids: number[]; personId: number; name: string; photo: string | null; from: string; to: string; n: number; half: boolean; kind: string; reason: string; planned: boolean };
export type EditRow = { personId: number; name: string; photo: string | null; k: string; reason: string };
export type Absence = { personId: number; name: string; photo: string | null; k: string; kind: 'absent' | 'unplanned'; label: string };
export type Upcoming = { id: number; personId: number; name: string; photo: string | null; k: string; half: boolean; kind: string; reason: string; planned: boolean };
type P = Parameters<typeof monthSummary>[1] & { id: number; fullName: string; photo: string | null };
type S = Awaited<ReturnType<typeof getSettings>>;

/** Pending leave, grouped by person + application so a multi-day request is one row. */
export async function leaveRequests(s: S, ppl: P[], today: string): Promise<LeaveReq[]> {
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const pending = await getLeaves(ppl.map((p) => p.id), addD(today, -60), addD(today, 400), ['pending']);
  const groups = new Map<string, typeof pending>();
  pending.forEach((l) => { const g = `${l.personId}|${l.appliedAt}|${l.kind}|${l.half}`; groups.set(g, [...(groups.get(g) || []), l]); });
  return [...groups.values()].map((ls) => ({
    ids: ls.map((l) => l.id), personId: ls[0].personId, name: shortName(byId.get(ls[0].personId)?.fullName || ''), photo: byId.get(ls[0].personId)?.photo || null,
    from: ls[0].date, to: ls[ls.length - 1].date, n: ls.length, half: ls[0].half, kind: typeName(s, ls[0].kind), reason: ls[0].reason,
    planned: leavePlanned(ls[0], ls[0].date, s),
  })).sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** Past-day attendance edits waiting for HR. */
export async function editRequests(ppl: P[]): Promise<EditRow[]> {
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const rows = (await db.execute<{ person_id: number; date: string; reason: string | null }>(sql`
    select person_id, date::text as date, edit->>'reason' as reason from day_logs where edit->>'status' = 'pending' order by date desc`)).rows;
  return rows.filter((r) => byId.has(r.person_id)).map((r) => {
    const p = byId.get(r.person_id)!;
    return { personId: p.id, name: shortName(p.fullName), photo: p.photo, k: r.date, reason: r.reason || '' };
  });
}

/** Absences with no leave, and unplanned leave, over the last 30 days (newest first). */
export async function absenceList(s: S, ppl: P[], today: string): Promise<Absence[]> {
  const daysMap = await loadDays(ppl.map((p) => p.id), addMonth(monthOf(today), -1) + '-01', today);
  const out: Absence[] = [];
  for (const p of ppl) {
    const days = daysMap.get(p.id)!;
    for (const ym of [addMonth(monthOf(today), -1), monthOf(today)]) {
      monthSummary(s, p, days, ym, today).cells.forEach((c) => {
        if (c.k < addD(today, -30) || c.k >= today) return;
        const lv = c.rec?.leave && ['approved', 'pending'].includes(c.rec.leave.status) ? c.rec.leave : null;
        if (c.i.absent && !lv) out.push({ personId: p.id, name: shortName(p.fullName), photo: p.photo, k: c.k, kind: 'absent', label: c.rec?.spot === 'no' ? 'Not in office at spot check' : 'No check-in, no leave' });
        else if (lv && c.i.unplanned) out.push({ personId: p.id, name: shortName(p.fullName), photo: p.photo, k: c.k, kind: 'unplanned', label: `${lv.half ? 'Half day' : 'Full day'} · ${typeName(s, lv.kind)}${lv.reason ? ' · ' + lv.reason : ''}` });
      });
    }
  }
  return out.sort((a, b) => (a.k > b.k ? -1 : 1));
}

/** Approved leave in the next 60 days, plus the count of people off today. */
export async function upcomingLeave(s: S, ppl: P[], today: string): Promise<{ upcoming: Upcoming[]; onLeave: number }> {
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const lvs = await getLeaves(ppl.map((p) => p.id), today, addD(today, 60), ['approved', 'pending']);
  return {
    onLeave: lvs.filter((l) => l.date === today && !l.half).length,
    upcoming: lvs.filter((l) => l.status === 'approved').map((l) => ({
      id: l.id, personId: l.personId, name: shortName(byId.get(l.personId)?.fullName || ''), photo: byId.get(l.personId)?.photo || null,
      k: l.date, half: l.half, kind: typeName(s, l.kind), reason: l.reason, planned: leavePlanned(l, l.date, s),
    })),
  };
}

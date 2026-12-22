/**
 * The rules engine (PRD §7). Pure functions, ported from v1 so behaviour matches the pilot.
 * Used by every screen and by the CSV registers so they can never disagree.
 */
import type { Settings } from './settings';
import type { Mode, Task, LateStatus, LeaveKind, LeaveStatus, Target, WorkType } from './db/schema';
import { MODES } from './constants';
import { findType, paidTypes } from './leave';
import { addD, dim, dow, hm2m, keyOf, minsOf, addMonth } from './time';

export type PersonLite = { id: number; type: WorkType };
export type LeaveLite = { id?: number; half: boolean; kind: LeaveKind; appliedAt: string; status: LeaveStatus; source: 'employee' | 'hr'; reason?: string };
export type DayRec = {
  date: string;
  mode?: Mode | null; intent?: Mode | null;
  checkInAt?: string | null; checkInSrc?: string | null; checkOutAt?: string | null; checkOutSrc?: string | null;
  meetingNote?: string | null; blocker?: { text: string; resolved?: boolean; at?: string } | null;
  lateMins?: number | null; lateStatus?: LateStatus | null; lateExcused?: boolean;
  plan?: Task[]; eod?: string | null; metrics?: Record<string, number>;
  spot?: 'yes' | 'no' | null; edit?: { status: string } | null;
  leave?: LeaveLite | null;
};
export type Days = Record<string, DayRec>;

export const isWorkday = (s: Settings, k: string) => (s.workdays || [1, 2, 3, 4, 5]).includes(dow(k)) && !holidaySet(s).has(k);
export const holidaySet = (s: Settings) => new Set((s.holidays || []).map((h) => String(h).slice(0, 10)));
export const holidayName = (s: Settings, k: string) => {
  const h = (s.holidays || []).find((x) => String(x).slice(0, 10) === k);
  return h ? String(h).slice(10).trim() || 'Holiday' : '';
};
export const gameSet = (s: Settings) => new Set((s.gamesdays || []).map((h) => String(h).slice(0, 10)));

/**
 * R9: applied at least one day before = planned. HR-entered leave (approving an absence) counts as planned,
 * and so do leave types HR marks as needing no notice (e.g. medical).
 */
export const leavePlanned = (lv: LeaveLite | null | undefined, k: string, s?: Pick<Settings, 'leaveTypes'>) => {
  if (!lv) return true;
  if (lv.source === 'hr') return true;
  if (s && findType(s, lv.kind)?.noNotice) return true;
  return lv.appliedAt ? keyOf(lv.appliedAt) < k : false;
};
/** Pending and approved leave both count (pending reserves the balance until HR decides). */
export const liveLeave = (lv: LeaveLite | null | undefined) => (lv && (lv.status === 'approved' || lv.status === 'pending') ? lv : null);

/**
 * R2/R4: computed when a check-in is written and stored on the day, so a later change to the
 * grace period doesn't rewrite last month's late marks.
 */
export function computeLate(s: Settings, p: PersonLite, k: string, mode: Mode | null | undefined, checkInAt: string | null | undefined): { lateMins: number | null; lateStatus: LateStatus | null } {
  if (!checkInAt) return { lateMins: null, lateStatus: null };
  const m = minsOf(checkInAt) - hm2m(s.officeStart);
  if (p.type === 'part' || mode === 'meeting' || !isWorkday(s, k) || gameSet(s).has(k)) return { lateMins: Math.max(0, m), lateStatus: 'exempt' };
  if ((mode === 'wfh' && !s.lateAppliesToWfh) || (mode === 'remote' && !s.lateAppliesToRemote)) return { lateMins: Math.max(0, m), lateStatus: 'exempt' };
  if (m <= +s.graceMin) return { lateMins: Math.max(0, m), lateStatus: 'none' };
  return { lateMins: m, lateStatus: m > +s.severeLateMin ? 'severe' : 'late' };
}

export function lateInfo(s: Settings, p: PersonLite | null, rec: DayRec | null | undefined) {
  const z = { late: false, severe: false, mins: 0, excused: false };
  if (!rec || !rec.checkInAt || !p || p.type === 'part') return z;
  const lv = liveLeave(rec.leave);
  if (lv && lv.half) return z;
  const st = rec.lateStatus ?? computeLate(s, p, rec.date, rec.mode, rec.checkInAt).lateStatus;
  const mins = rec.lateMins ?? Math.max(0, minsOf(rec.checkInAt) - hm2m(s.officeStart));
  if (st !== 'late' && st !== 'severe') return { ...z, mins: Math.max(0, mins) };
  if (rec.lateExcused) return { ...z, mins, excused: true };
  return { late: true, severe: st === 'severe', mins, excused: false };
}

export type DayInfo = ReturnType<typeof dayInfo>;

export function dayInfo(s: Settings, p: PersonLite | null, k: string, rec: DayRec | null | undefined, today: string) {
  const i = {
    label: '', mcls: '', cls: '', leave: 0, half: false, unplanned: false, leavePending: false, leaveKind: '' as LeaveKind,
    absent: 0, late: false, severe: false, lateMins: 0, excusedLate: false, mode: null as Mode | null,
    office: false, wfh: false, remote: false, meeting: false, hours: 0, ot: 0, worked: false, eodMissing: false,
    tasks: [0, 0] as [number, number], planned: false, manual: false, edited: false,
  };
  if (rec?.plan) i.tasks = [rec.plan.filter((x) => x.status === 'done').length, rec.plan.length];
  const wd = isWorkday(s, k), lv = liveLeave(rec?.leave), gd = gameSet(s).has(k);
  if (lv) {
    i.leave = lv.half ? 0.5 : 1; i.half = lv.half; i.unplanned = !leavePlanned(lv, k, s);
    i.leaveKind = lv.kind || 'casual'; i.leavePending = lv.status === 'pending';
  }
  if (rec?.checkInAt) {
    i.worked = true;
    i.mode = rec.mode && MODES[rec.mode] ? rec.mode : 'office';
    i.office = i.mode === 'office'; i.wfh = i.mode === 'wfh'; i.remote = i.mode === 'remote'; i.meeting = i.mode === 'meeting';
    const li = lateInfo(s, p, rec);
    i.late = li.late && !li.severe; i.severe = li.severe; i.lateMins = li.mins; i.excusedLate = li.excused;
    if (rec.checkOutAt) i.hours = Math.max(0, (Date.parse(rec.checkOutAt) - Date.parse(rec.checkInAt)) / 36e5);
    i.ot = Math.max(0, i.hours - (+s.dailyMaxHours || 9));
    if (k < today && !gd && !(rec.eod && rec.eod.trim())) i.eodMissing = true;
    i.label = MODES[i.mode].label; i.mcls = 'm-' + i.mode; i.cls = i.severe ? 'bad' : i.late ? 'warn' : MODES[i.mode].cls;
    if (gd) { i.label = 'Gamesday'; i.mcls = 'm-game'; }
  }
  if (lv && !lv.half) {
    i.label = i.unplanned ? 'Unplanned leave' : 'Leave'; i.mcls = 'm-leave'; i.cls = i.unplanned ? 'bad' : 'info';
  } else if (!rec?.checkInAt) {
    if (holidaySet(s).has(k)) { i.label = 'Holiday'; i.mcls = 'm-hol'; i.cls = 'mute'; }
    else if (!wd) { i.mcls = 'm-off'; i.cls = 'mute'; }
    else if (k > today && rec?.intent && MODES[rec.intent]) { i.label = MODES[rec.intent].label + ' · plan'; i.mcls = 'm-' + rec.intent + ' plan'; i.planned = true; }
    else if (k < s.goLive || k > today) { if (gd) { i.label = 'Gamesday'; i.mcls = 'm-game'; } }
    else if (k === today) { i.label = gd ? 'Gamesday' : 'Not in yet'; i.mcls = gd ? 'm-game' : 'm-pending'; i.cls = 'mute'; }
    else if (gd) { i.label = 'Gamesday'; i.mcls = 'm-game'; }
    else if (p && p.type !== 'part') { i.label = 'Absent'; i.mcls = 'm-absent'; i.cls = 'bad'; i.absent = lv ? 0.5 : 1; }
  }
  // Spot check: an office check-in when the person wasn't there counts as absent.
  if (rec?.spot === 'no') {
    i.label = 'Not in office'; i.mcls = 'm-absent'; i.cls = 'bad'; i.absent = 1; i.office = false; i.late = false; i.severe = false; i.hours = 0; i.ot = 0;
  }
  i.manual = !!(rec?.checkInAt && rec.checkInSrc === 'manual');
  i.edited = !!(rec?.edit && rec.edit.status === 'pending');
  if (i.half) {
    i.label = 'Half day' + (i.label && i.mcls !== 'm-pending' ? ' · ' + i.label : '');
    if (!i.mcls || i.mcls === 'm-pending' || i.mcls === 'm-off') i.mcls = 'm-half';
    if (!i.cls || i.cls === 'mute') i.cls = i.unplanned ? 'bad' : 'info';
  }
  return i;
}

export type MonthSummary = ReturnType<typeof monthSummary>;

export function monthSummary(s: Settings, p: PersonLite | null, days: Days, ym: string, today: string) {
  const n = dim(ym);
  const r = {
    lateMarks: 0, severe: 0, eodMissing: 0, leave: 0, unplanned: 0, absent: 0, office: 0, wfh: 0, remote: 0, meeting: 0,
    hours: 0, hoursDays: 0, tDone: 0, tAll: 0, worked: 0, eodDone: 0, metrics: {} as Record<string, number>,
    cells: [] as { k: string; i: DayInfo; rec?: DayRec }[],
    /** Leave taken so far this month, by leave type id. */
    lv: {} as Record<string, number>, otHours: 0, otDays: 0,
    eodMarks: 0, totalMarks: 0, halfDays: 0, used: 0,
    /** Leave booked for later this month (pending or approved). It already comes off the balance. */
    booked: 0, bk: {} as Record<string, number>,
  };
  for (let d = 1; d <= n; d++) {
    const k = `${ym}-${String(d).padStart(2, '0')}`, rec = days[k], i = dayInfo(s, p, k, rec, today);
    r.cells.push({ k, i, rec });
    if (rec?.metrics) for (const m in rec.metrics) r.metrics[m] = (r.metrics[m] || 0) + (+rec.metrics[m] || 0);
    r.tDone += i.tasks[0]; r.tAll += i.tasks[1];
    if (k < s.goLive) continue; // R13: practice period
    if (k > today) {
      // Booked leave reserves the balance as soon as it's applied for (pending or approved).
      if (i.leave) { r.booked += i.leave; r.bk[i.leaveKind] = (r.bk[i.leaveKind] || 0) + i.leave; }
      continue;
    }
    if (i.late) r.lateMarks++;
    if (i.severe) r.severe++;
    if (i.eodMissing) r.eodMissing++;
    r.leave += i.leave;
    if (i.leave && i.unplanned) r.unplanned += i.leave;
    r.absent += i.absent;
    if (i.leave) r.lv[i.leaveKind] = (r.lv[i.leaveKind] || 0) + i.leave;
    if (i.ot > 0.01) { r.otHours += i.ot; r.otDays++; }
    if (i.office) r.office++;
    if (i.wfh) r.wfh++;
    if (i.remote) r.remote++;
    if (i.meeting) r.meeting++;
    if (i.worked) { r.worked++; if (rec?.eod && rec.eod.trim()) r.eodDone++; }
    if (i.hours) { r.hours += i.hours; r.hoursDays++; }
  }
  if (p?.type === 'part') { r.lateMarks = 0; r.severe = 0; r.eodMissing = 0; }
  r.eodMarks = Math.floor(r.eodMissing / 3); // R5
  r.totalMarks = r.lateMarks + r.eodMarks;
  r.halfDays = Math.floor(r.totalMarks / Math.max(1, +s.latesPerHalfDay)) + r.severe; // R3 + R4
  r.used = r.leave + r.absent + r.halfDays * 0.5;
  return r;
}

export type YearSummary = ReturnType<typeof yearSummary>;

/** Leave taken by type that is paid (everything except LWP), for payroll. */
export const paidLeave = (ms: Pick<MonthSummary, 'lv'>) => Object.entries(ms.lv).reduce((a, [k, n]) => (k === 'lwp' ? a : a + n), 0);

/**
 * R8/R15: leave-year balances per configured leave type. Late-mark cuts and absences come out of the
 * types marked "absorb", in list order; whatever is left, and any type taken beyond its days, is LWP.
 * Leave of a type that no longer exists also counts as LWP.
 */
export function yearSummary(s: Settings, p: PersonLite | null, days: Days, today: string, openingEL = 0) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7), sm = +s.leaveYearStartMonth || 4;
  let ym = `${m >= sm ? y : y - 1}-${String(sm).padStart(2, '0')}`;
  const taken: Record<string, number> = {};
  let charge = 0, used = 0;
  // Past months count what happened; later months of the leave year add only booked leave.
  const end = addMonth(ym, 11);
  while (ym <= end) {
    const ms = monthSummary(s, p, days, ym, today);
    for (const src of [ms.lv, ms.bk]) for (const k in src) taken[k] = (taken[k] || 0) + src[k];
    charge += ms.absent + ms.halfDays * 0.5; used += ms.used;
    ym = addMonth(ym, 1);
  }
  const defs = paidTypes(s);
  const rows = defs.map((t) => ({ id: t.id, name: t.name, code: t.code, active: t.active, absorb: t.absorb, ent: (+t.days || 0) + (t.id === 'earned' ? +openingEL || 0 : 0), u: taken[t.id] || 0 }));
  let lwp = taken.lwp || 0, rem = charge;
  for (const k in taken) if (k !== 'lwp' && !defs.some((t) => t.id === k)) lwp += taken[k];
  for (const r of rows) if (r.absorb) { const c = Math.min(rem, Math.max(0, r.ent - r.u)); r.u += c; rem -= c; }
  lwp += rem;
  for (const r of rows) lwp += Math.max(0, r.u - r.ent);
  const types = rows.map((r) => ({ id: r.id, name: r.name, code: r.code, active: r.active, ent: r.ent, used: Math.min(r.u, r.ent), bal: Math.max(0, r.ent - r.u) }));
  const by = Object.fromEntries(types.map((t) => [t.id, t]));
  return { used, charge, types, by, lwp, balance: types.reduce((a, t) => a + t.bal, 0) };
}

/** "3 casual · 18 earned · 7 medical" */
export const balanceLine = (yr: Pick<YearSummary, 'types'>, short = false) =>
  yr.types.filter((t) => t.active || t.bal < t.ent).map((t) => `${+t.bal.toFixed(1)} ${short ? t.code : t.name.replace(/\s*leave$/i, '').toLowerCase()}`).join(' · ');

export function weekSummary(s: Settings, p: PersonLite | null, days: Days, mon: string, today: string) {
  const w = { office: 0, wfh: 0, hours: 0, metrics: {} as Record<string, number>, days: [] as { k: string; i: DayInfo; rec?: DayRec }[] };
  for (let j = 0; j < 7; j++) {
    const k = addD(mon, j), rec = days[k], i = dayInfo(s, p, k, rec, today);
    w.days.push({ k, i, rec });
    // R10: Meeting/Event and Gamesday count as office days.
    if (i.office || i.meeting || (i.worked && gameSet(s).has(k))) w.office++;
    else if (i.wfh || i.remote) w.wfh++;
    w.hours += i.hours;
    if (rec?.metrics) for (const m in rec.metrics) w.metrics[m] = (w.metrics[m] || 0) + (+rec.metrics[m] || 0);
  }
  return w;
}

export const tDone = (x: Target, wk: { metrics: Record<string, number> }) => (x.metric ? wk.metrics[x.metric] || 0 : +x.done || 0);
export function tPct(tg: Target[] | undefined, wk: { metrics: Record<string, number> }) {
  if (!tg || !tg.length) return null;
  return Math.round((100 * tg.reduce((a, x) => a + Math.min(1, tDone(x, wk) / Math.max(1, +x.goal || 1)), 0)) / tg.length);
}

/** Last day to load so leave booked later in the leave year is counted. */
export const leaveYearEnd = (s: Settings, today: string) => addD(leaveYearStart(s, today), 366);

/** Months of the current leave year up to today, for loading data. */
export const leaveYearStart = (s: Settings, today: string) => {
  const y = +today.slice(0, 4), m = +today.slice(5, 7), sm = +s.leaveYearStartMonth || 4;
  return `${m >= sm ? y : y - 1}-${String(sm).padStart(2, '0')}-01`;
};

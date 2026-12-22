import { describe, it, expect } from 'vitest';
import { DEFAULTS, type Settings } from '../lib/settings';
import { computeLate, dayInfo, monthSummary, yearSummary, type Days, type DayRec } from '../lib/rules';
import { isoAt, parseDmy } from '../lib/time';
import { shortName, renameFirst } from '../lib/names';
import { paidTypes } from '../lib/leave';
import { withDefaults } from '../lib/settings';

const s: Settings = { ...DEFAULTS, goLive: '2026-11-16' };
const hybrid = { id: 1, type: 'hybrid' as const };
const part = { id: 2, type: 'part' as const };
const TODAY = '2026-11-30';
const CL = s.leaveTypes.find((t) => t.id === 'casual')!.days;
const EL = s.leaveTypes.find((t) => t.id === 'earned')!.days;

function checkIn(k: string, hm: string, mode: DayRec['mode'] = 'office', p = hybrid): DayRec {
  const at = isoAt(k, hm);
  return { date: k, mode, checkInAt: at, eod: 'done', ...computeLate(s, p, k, mode, at) };
}

describe('late marks (R2-R4)', () => {
  it('AC3: 10:16 on an office day is a late mark; 10:15 is not', () => {
    expect(computeLate(s, hybrid, '2026-11-17', 'office', isoAt('2026-11-17', '10:16')).lateStatus).toBe('late');
    expect(computeLate(s, hybrid, '2026-11-17', 'office', isoAt('2026-11-17', '10:15')).lateStatus).toBe('none');
  });
  it('AC3: the 3rd late mark in a month costs half a day of casual leave', () => {
    const days: Days = {};
    for (const k of ['2026-11-17', '2026-11-18', '2026-11-19']) days[k] = checkIn(k, '10:20');
    // fill other working days with on-time check-ins so they are not absent
    for (let d = 16; d <= 30; d++) { const k = `2026-11-${d}`; if (!days[k]) days[k] = checkIn(k, '09:50'); }
    const ms = monthSummary(s, hybrid, days, '2026-11', TODAY);
    expect(ms.lateMarks).toBe(3);
    expect(ms.halfDays).toBe(1);
    const y = yearSummary(s, hybrid, days, TODAY);
    expect(y.by.casual.bal).toBe(7.5);
  });
  it('AC4: 11:01 is severe and costs half a day on its own', () => {
    const days: Days = {};
    for (let d = 16; d <= 30; d++) { const k = `2026-11-${d}`; days[k] = checkIn(k, d === 17 ? '11:01' : '09:50'); }
    const ms = monthSummary(s, hybrid, days, '2026-11', TODAY);
    expect(ms.severe).toBe(1);
    expect(ms.halfDays).toBe(1);
  });
  it('part-time and meeting days are exempt', () => {
    expect(computeLate(s, part, '2026-11-17', 'office', isoAt('2026-11-17', '12:00')).lateStatus).toBe('exempt');
    expect(computeLate(s, hybrid, '2026-11-17', 'meeting', isoAt('2026-11-17', '12:00')).lateStatus).toBe('exempt');
  });
  it('stored late status wins over current settings (rule changes do not rewrite history)', () => {
    const rec = checkIn('2026-11-17', '10:20');
    const looser = { ...s, graceMin: 30 };
    expect(dayInfo(looser, hybrid, '2026-11-17', rec, TODAY).late).toBe(true);
  });
});

describe('absence (R7, R13)', () => {
  it('AC5: a working day with no check-in or leave is absent and costs 1 casual day', () => {
    const days: Days = {};
    for (let d = 16; d <= 30; d++) { const k = `2026-11-${d}`; if (d !== 18) days[k] = checkIn(k, '09:50'); }
    expect(dayInfo(s, hybrid, '2026-11-18', undefined, TODAY).label).toBe('Absent');
    expect(yearSummary(s, hybrid, days, TODAY).by.casual.bal).toBe(7);
  });
  it('nothing counts before go-live', () => {
    expect(dayInfo(s, hybrid, '2026-11-13', undefined, TODAY).absent).toBe(0);
  });
  it('weekends are not absent', () => {
    expect(dayInfo(s, hybrid, '2026-11-21', undefined, TODAY).absent).toBe(0);
  });
  it('rejected leave does not cover the day', () => {
    const rec: DayRec = { date: '2026-11-18', leave: { half: false, kind: 'casual', appliedAt: isoAt('2026-11-10', '10:00'), status: 'rejected', source: 'employee' } };
    expect(dayInfo(s, hybrid, '2026-11-18', rec, TODAY).label).toBe('Absent');
  });
  it('planned leave applied the day before is planned; same day is unplanned', () => {
    const lv = (applied: string) => ({ date: '2026-11-18', leave: { half: false, kind: 'casual' as const, appliedAt: isoAt(applied, '09:00'), status: 'approved' as const, source: 'employee' as const } });
    expect(dayInfo(s, hybrid, '2026-11-18', lv('2026-11-17'), TODAY).unplanned).toBe(false);
    expect(dayInfo(s, hybrid, '2026-11-18', lv('2026-11-18'), TODAY).unplanned).toBe(true);
  });
});

describe('dates and names', () => {
  it('AC8: 31-02-2001 is rejected, 05-04-2001 parses', () => {
    expect(parseDmy('31-02-2001')).toBeNull();
    expect(parseDmy('05-04-2001')).toBe('2001-04-05');
  });
  it('AC11 / NAME-1: display names keep titles', () => {
    expect(shortName('Krishna Rakesh Mehta')).toBe('Krishna');
    expect(shortName('Dr. Krish Mehta')).toBe('Dr. Krish');
    expect(shortName('CA Suketu Shah')).toBe('CA Suketu');
  });
  it('NAME-4: renaming keeps the surname', () => {
    expect(renameFirst('Dr. Krish Mehta', 'Krishna')).toBe('Krishna Mehta');
    expect(renameFirst('Krish Mehta', 'Krishna')).toBe('Krishna Mehta');
  });
});

describe('booked leave (R8)', () => {
  it('leave booked for later in the leave year comes off the balance now, but is not "taken"', () => {
    const days: Days = {};
    for (let d = 16; d <= 30; d++) { const k = `2026-11-${d}`; days[k] = checkIn(k, '09:50'); }
    const lv = (k: string, kind: 'casual' | 'earned' = 'casual') => ({ half: false, kind, appliedAt: isoAt('2026-11-25', '12:00'), status: 'pending' as const, source: 'employee' as const });
    days['2026-12-08'] = { date: '2026-12-08', leave: lv('2026-12-08') };
    days['2027-01-12'] = { date: '2027-01-12', leave: lv('2027-01-12', 'earned') };
    const y = yearSummary(s, hybrid, days, TODAY);
    expect(y.by.casual.bal).toBe(CL - 1);
    expect(y.by.earned.bal).toBe(EL - 1);
    const dec = monthSummary(s, hybrid, days, '2026-12', TODAY);
    expect(dec.leave).toBe(0);
    expect(dec.booked).toBe(1);
  });
  it('nothing counts before go-live', () => {
    const days: Days = { '2026-11-10': { date: '2026-11-10', leave: { half: false, kind: 'casual', appliedAt: isoAt('2026-11-01', '12:00'), status: 'approved', source: 'employee' } } };
    for (let d = 16; d <= 30; d++) { const k = `2026-11-${d}`; days[k] = checkIn(k, '09:50'); }
    expect(yearSummary(s, hybrid, days, TODAY).by.casual.bal).toBe(CL);
  });
});

describe('leave types (configurable)', () => {
  const month = () => { const d: Days = {}; for (let x = 16; x <= 30; x++) { const k = `2026-11-${x}`; d[k] = checkIn(k, '09:50'); } return d; };
  const lv = (kind: string, applied: string, status: 'pending' | 'approved' = 'approved') => ({ half: false, kind, appliedAt: isoAt(applied, '09:00'), status, source: 'employee' as const });
  it('defaults include medical leave', () => {
    expect(paidTypes(s).map((t) => t.id)).toEqual(['casual', 'earned', 'medical']);
  });
  it('old saved settings (casualLeave/earnedLeave numbers) carry over', () => {
    const o = withDefaults({ casualLeave: 10, earnedLeave: 12 } as unknown as Partial<Settings>);
    expect(o.leaveTypes.find((t) => t.id === 'casual')!.days).toBe(10);
    expect(o.leaveTypes.find((t) => t.id === 'earned')!.days).toBe(12);
    expect(o.leaveTypes.some((t) => t.id === 'medical')).toBe(true);
  });
  it('same-day medical leave comes off the medical balance and is not unplanned', () => {
    const d = month();
    d['2026-11-24'] = { date: '2026-11-24', leave: lv('medical', '2026-11-24') };
    const y = yearSummary(s, hybrid, d, TODAY);
    expect(y.by.medical.bal).toBe(y.by.medical.ent - 1);
    expect(y.by.casual.bal).toBe(CL);
    expect(dayInfo(s, hybrid, '2026-11-24', d['2026-11-24'], TODAY).unplanned).toBe(false);
    expect(monthSummary(s, hybrid, d, '2026-11', TODAY).unplanned).toBe(0);
  });
  it('same-day casual leave is still unplanned', () => {
    const d = month();
    d['2026-11-24'] = { date: '2026-11-24', leave: lv('casual', '2026-11-24') };
    expect(dayInfo(s, hybrid, '2026-11-24', d['2026-11-24'], TODAY).unplanned).toBe(true);
  });
  it('absences never come out of medical leave (it does not cover cuts)', () => {
    const d = month();
    const s2: Settings = { ...s, leaveTypes: s.leaveTypes.map((t) => (t.id === 'medical' ? t : { ...t, days: 0 })) };
    delete d['2026-11-18'];
    const y = yearSummary(s2, hybrid, d, TODAY);
    expect(y.by.medical.bal).toBe(y.by.medical.ent);
    expect(y.lwp).toBe(1);
  });
  it('a custom type has its own balance; going over it is leave without pay', () => {
    const s2: Settings = { ...s, leaveTypes: [...s.leaveTypes, { id: 'bereavement', name: 'Bereavement leave', code: 'BL', days: 1, absorb: false, noNotice: true, note: '', active: true }] };
    const d = month();
    d['2026-11-24'] = { date: '2026-11-24', leave: lv('bereavement', '2026-11-20') };
    d['2026-11-25'] = { date: '2026-11-25', leave: lv('bereavement', '2026-11-20') };
    const y = yearSummary(s2, hybrid, d, TODAY);
    expect(y.by.bereavement.bal).toBe(0);
    expect(y.lwp).toBe(1);
  });
  it('leave of a type that was removed counts as leave without pay', () => {
    const d = month();
    d['2026-11-24'] = { date: '2026-11-24', leave: lv('gone', '2026-11-20') };
    expect(yearSummary(s, hybrid, d, TODAY).lwp).toBe(1);
  });
  it('cuts follow the list order of types that cover them', () => {
    const d = month();
    delete d['2026-11-18'];
    const s2: Settings = { ...s, leaveTypes: [s.leaveTypes[1], s.leaveTypes[0], s.leaveTypes[2]] };
    const y = yearSummary(s2, hybrid, d, TODAY);
    expect(y.by.earned.bal).toBe(EL - 1);
    expect(y.by.casual.bal).toBe(CL);
  });
});

describe('late marks by work mode', () => {
  it('work from home has no late marks by default; office and remote still do', () => {
    const at = isoAt('2026-11-17', '10:40');
    expect(computeLate(s, hybrid, '2026-11-17', 'wfh', at).lateStatus).toBe('exempt');
    expect(computeLate(s, hybrid, '2026-11-17', 'office', at).lateStatus).toBe('late');
    expect(computeLate(s, hybrid, '2026-11-17', 'remote', at).lateStatus).toBe('late');
  });
  it('HR can switch WFH late marks back on, or Remote off', () => {
    const at = isoAt('2026-11-17', '10:40');
    expect(computeLate({ ...s, lateAppliesToWfh: true }, hybrid, '2026-11-17', 'wfh', at).lateStatus).toBe('late');
    expect(computeLate({ ...s, lateAppliesToRemote: false }, hybrid, '2026-11-17', 'remote', at).lateStatus).toBe('exempt');
  });
  it('old saved setting (one switch for both) keeps Remote as it was', () => {
    expect(withDefaults({ lateAppliesToWfh: true } as Partial<Settings>).lateAppliesToRemote).toBe(true);
    expect(withDefaults({ lateAppliesToWfh: false } as Partial<Settings>).lateAppliesToRemote).toBe(false);
  });
});

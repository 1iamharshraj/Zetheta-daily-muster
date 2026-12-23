import { paidTypes, DEFAULT_LEAVE_TYPES, type LeaveType } from './leave';
import type { FestivalSetting } from './festival';

export type Settings = {
  officeStart: string; graceMin: number; latesPerHalfDay: number; severeLateMin: number;
  planBy: string; eodBy: string; officeDaysPerWeek: number; weeklyHours: number;
  dailyMaxHours: number; weeklyMaxHours: number;
  leaveYearStartMonth: number; goLive: string;
  /** Late marks on work-from-home days. */
  lateAppliesToWfh: boolean;
  /** Late marks on Remote days (remote workers). */
  lateAppliesToRemote: boolean;
  workdays: number[];
  /** 'YYYY-MM-DD Name' */
  holidays: string[];
  /** 'YYYY-MM-DD' */
  gamesdays: string[];
  reminders: { email: boolean; push: boolean };
  /** Employees may add their own daily tasks (besides assigned and requested work). */
  selfTasks: boolean;
  /** Leave types HR configures (LWP is built in and not listed). */
  leaveTypes: LeaveType[];
  /** Fun memes at clock-in/out, finished tasks, blockers. HR can switch them off for everyone. */
  memes: boolean;
  /** Festival look (snow and colours at Christmas…): 'auto' by date, 'off', or one festival always on. */
  festival: FestivalSetting;
  /** Happy-birthday greeting on the day, and a note to the team. */
  birthdays: boolean;
};

export const DEFAULTS: Settings = {
  officeStart: '10:00', graceMin: 15, latesPerHalfDay: 3, severeLateMin: 60,
  planBy: '10:15', eodBy: '19:00', officeDaysPerWeek: 3, weeklyHours: 40,
  dailyMaxHours: 9, weeklyMaxHours: 48,
  leaveYearStartMonth: 4, goLive: '2026-11-16', lateAppliesToWfh: false, lateAppliesToRemote: true,
  workdays: [1, 2, 3, 4, 5], holidays: [], gamesdays: [],
  reminders: { email: true, push: true },
  memes: true,
  festival: 'auto',
  birthdays: true,
  selfTasks: true,
  leaveTypes: DEFAULT_LEAVE_TYPES,
};

/** Older saved settings had casualLeave/earnedLeave numbers instead of leaveTypes: carry those over. */
export const withDefaults = (v: Partial<Settings> | null | undefined): Settings => {
  const raw = (v || {}) as Partial<Settings> & { casualLeave?: number; earnedLeave?: number };
  const { casualLeave: _c, earnedLeave: _e, ...rest } = raw;
  // lateAppliesToWfh used to cover Remote days too: keep Remote as it was until HR changes it.
  const lateAppliesToRemote = raw.lateAppliesToRemote ?? raw.lateAppliesToWfh ?? DEFAULTS.lateAppliesToRemote;
  return { ...DEFAULTS, ...rest, lateAppliesToRemote, leaveTypes: paidTypes(raw) };
};

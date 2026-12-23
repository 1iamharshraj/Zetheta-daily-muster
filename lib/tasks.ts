/** Extra details on an assigned task: time slot, meeting link, note, reminder. Shared by client and server. */
import { addD, fmtShort, hm2m, m2label } from './time';

export type TaskExtra = {
  /** 'HH:MM' (IST). Optional; `to` needs `from`. */
  from?: string; to?: string;
  /** Meeting (call, review…) rather than a piece of work: changes the label and reminder wording. */
  meeting?: boolean;
  /** http(s) link, e.g. Google Meet / Zoom / a doc. */
  link?: string;
  note?: string;
  /** Minutes before `from` to send a reminder; -1 = none. Only used when `from` is set. */
  remind?: number;
  /** Last day (YYYY-MM-DD) for a task that runs over several days. It stays on the list (carried over) until done. */
  until?: string;
};

export const REMIND_OPTS: { v: number; l: string }[] = [
  { v: -1, l: 'No reminder' }, { v: 0, l: 'At the start time' }, { v: 5, l: '5 min before' }, { v: 10, l: '10 min before' },
  { v: 15, l: '15 min before' }, { v: 30, l: '30 min before' }, { v: 60, l: '1 hour before' },
];
export const DEFAULT_REMIND = 10;

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A link we're happy to make clickable: http or https only, nothing else (no javascript:, data:…). */
export function safeLink(v: string) {
  const s = v.trim();
  if (!s) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}

/** Validate what the assign form sent. */
export function cleanExtra(x: Partial<TaskExtra> | undefined, date?: string): { extra?: TaskExtra; error?: string } {
  const e: TaskExtra = {};
  const until = String(x?.until || '').trim();
  if (until && until !== date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || (date && until < date)) return { error: 'The end date should be on or after the start date.' };
    if (date && until > addD(date, 90)) return { error: 'The end date can be up to 3 months after the start.' };
    e.until = until;
  }
  const from = String(x?.from || '').trim(), to = String(x?.to || '').trim();
  if (from && !HM.test(from)) return { error: 'Start time doesn’t look right.' };
  if (to && !HM.test(to)) return { error: 'End time doesn’t look right.' };
  if (to && !from) return { error: 'Add a start time too.' };
  if (from && to && hm2m(to) <= hm2m(from)) return { error: 'End time should be after the start time.' };
  if (from) e.from = from;
  if (to) e.to = to;
  if (x?.meeting) e.meeting = true;
  const link = safeLink(String(x?.link || ''));
  if (link === null) return { error: 'The link should be a web address starting with https://' };
  if (link) e.link = link.slice(0, 500);
  const note = String(x?.note || '').trim().slice(0, 1000);
  if (note) e.note = note;
  if (from) {
    const r = Number(x?.remind ?? DEFAULT_REMIND);
    e.remind = REMIND_OPTS.some((o) => o.v === r) ? r : DEFAULT_REMIND;
  }
  if (e.meeting && !from) return { error: 'A meeting needs a start time.' };
  if (e.until && from) return { error: 'Times and meetings are for one day. Remove the end date or the time.' };
  return { extra: e };
}

/** "until Fri, 26 Dec", or "". */
export const untilLabel = (x: TaskExtra) => (x.until ? 'until ' + fmtShort(x.until) : '');

/** "11:00 AM – 11:30 AM", or "" when no time is set. */
export const slotLabel = (x: TaskExtra) => (x.from ? m2label(hm2m(x.from)) + (x.to ? ' – ' + m2label(hm2m(x.to)) : '') : '');

/** Minute of the day (IST) the reminder is due, or null for none. */
export function remindAtMin(x: TaskExtra) {
  if (!x.from || x.remind === undefined || x.remind < 0) return null;
  return Math.max(0, hm2m(x.from) - x.remind);
}

export function reminderText(x: TaskExtra & { text: string }) {
  const when = x.remind ? `in ${x.remind >= 60 ? x.remind / 60 + ' hour' : x.remind + ' min'}` : 'now';
  return {
    title: x.meeting ? `Meeting ${when}: ${x.text}` : `Starting ${when}: ${x.text}`,
    body: [slotLabel(x), x.link ? 'Link: ' + x.link : '', x.note || ''].filter(Boolean).join(' · ').slice(0, 300),
  };
}

/* ---------- priority ---------- */
import type { Priority } from './db/schema';

export const PRIORITIES: { k: Priority; l: string; c: string }[] = [
  { k: 'high', l: 'High', c: 'bad' }, { k: 'medium', l: 'Medium', c: 'warn' }, { k: 'low', l: 'Low', c: 'mute' },
];
export const DEFAULT_PRIORITY: Priority = 'medium';
export const asPriority = (v: unknown): Priority => (v === 'high' || v === 'low' ? v : 'medium');
const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
export const prioRank = (x: { priority?: Priority }) => RANK[asPriority(x.priority)];
export const prioOf = (x: { priority?: Priority }) => PRIORITIES[prioRank(x)];

export type TaskSort = 'priority' | 'added';
/** High first, then Medium, then Low; ties keep the order they were added. Finished tasks go to the end. */
export function sortTasks<T extends { priority?: Priority; status?: string }>(list: T[], by: TaskSort = 'priority'): T[] {
  if (by === 'added') return list;
  return list.map((x, i) => ({ x, i }))
    .sort((a, b) => (+(a.x.status === 'done') - +(b.x.status === 'done')) || (prioRank(a.x) - prioRank(b.x)) || (a.i - b.i))
    .map((o) => o.x);
}

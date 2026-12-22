/**
 * Leave types are configured by HR in Settings → Leave types and stored in settings.leaveTypes.
 * 'lwp' (leave without pay) is built in: it is always there, unlimited and unpaid.
 * Pure module: safe on client and server.
 */
export type LeaveType = {
  /** Stable key stored on each leave row (leaves.kind). Never changes once created. */
  id: string;
  name: string;
  /** Short code for registers, e.g. CL. */
  code: string;
  /** Days per leave year. */
  days: number;
  /** Late-mark cuts and absences are taken from this type (in list order) before they become LWP. */
  absorb: boolean;
  /** Can be taken on the day without counting as unplanned (e.g. medical). */
  noNotice: boolean;
  /** Shown when applying, e.g. "Medical certificate needed for 3 or more days". */
  note: string;
  /** Inactive types stay in history and balances but can't be applied for. */
  active: boolean;
};

export const LWP: LeaveType = { id: 'lwp', name: 'Leave without pay', code: 'LWP', days: 0, absorb: false, noNotice: false, note: '', active: true };

export const DEFAULT_LEAVE_TYPES: LeaveType[] = [
  { id: 'casual', name: 'Casual leave', code: 'CL', days: 8, absorb: true, noNotice: false, note: '', active: true },
  { id: 'earned', name: 'Earned leave', code: 'EL', days: 18, absorb: true, noNotice: false, note: '', active: true },
  { id: 'medical', name: 'Medical leave', code: 'ML', days: 7, absorb: false, noNotice: true, note: 'Medical certificate needed for 3 or more days in a row.', active: true },
];

type WithTypes = { leaveTypes?: LeaveType[] | null; casualLeave?: number; earnedLeave?: number };

/** Configured types (without LWP), migrating the old casualLeave/earnedLeave numbers if needed. */
export function paidTypes(s: WithTypes): LeaveType[] {
  if (Array.isArray(s.leaveTypes) && s.leaveTypes.length) return s.leaveTypes.filter((t) => t.id !== 'lwp');
  return DEFAULT_LEAVE_TYPES.map((t) =>
    t.id === 'casual' && s.casualLeave != null ? { ...t, days: +s.casualLeave } : t.id === 'earned' && s.earnedLeave != null ? { ...t, days: +s.earnedLeave } : t);
}

/** All types including LWP last. */
export const allTypes = (s: WithTypes): LeaveType[] => [...paidTypes(s), LWP];

/** Types someone can apply for now. */
export const applyTypes = (s: WithTypes): LeaveType[] => allTypes(s).filter((t) => t.active);

export const findType = (s: WithTypes, id: string | null | undefined): LeaveType | undefined => allTypes(s).find((t) => t.id === id);

export const typeName = (s: WithTypes, id: string | null | undefined) => findType(s, id)?.name || 'Leave';
export const typeCode = (s: WithTypes, id: string | null | undefined) => findType(s, id)?.code || 'L';

/** Default kind for a new request: the first active type. */
export const defaultKind = (s: WithTypes) => applyTypes(s)[0]?.id || 'lwp';

/** Lowercase slug from a name, unique among existing ids. */
export function newTypeId(name: string, taken: string[]): string {
  const base = name.toLowerCase().replace(/leave/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'leave';
  let id = base, n = 2;
  while (taken.includes(id) || id === 'lwp') id = `${base}-${n++}`;
  return id;
}

const short = (t: LeaveType) => t.name.replace(/\s*leave$/i, '').toLowerCase();

/** "casual leave first, then earned leave" — where late-mark cuts and absences are taken from. */
export function absorbText(s: WithTypes) {
  const a = paidTypes(s).filter((t) => t.absorb).map((t) => t.name.toLowerCase());
  if (!a.length) return 'leave without pay straight away';
  return a.map((x, i) => (i === 0 ? x + (a.length > 1 ? ' first' : '') : 'then ' + x)).join(', ');
}

/** "8 casual + 18 earned + 7 medical days" */
export const entText = (s: WithTypes) => paidTypes(s).filter((t) => t.active).map((t) => `${t.days} ${short(t)}`).join(' + ') + ' days';

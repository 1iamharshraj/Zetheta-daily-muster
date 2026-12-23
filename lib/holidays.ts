/** Holidays are kept in settings as 'YYYY-MM-DD Name'. */
export type Holiday = { date: string; name: string };

export const toHoliday = (h: string): Holiday => ({ date: String(h).slice(0, 10), name: String(h).slice(10).trim() || 'Holiday' });
export const fromHoliday = (h: Holiday) => `${h.date} ${h.name.trim() || 'Holiday'}`;

/**
 * National holidays on fixed dates, offered as a one-click start.
 * Festivals that follow the lunar calendar (Holi, Diwali, Ganesh Chaturthi, Eid…) move every year,
 * so HR adds those from the official list.
 */
export const fixedHolidays = (year: number): Holiday[] => [
  { date: `${year}-01-26`, name: 'Republic Day' },
  { date: `${year}-05-01`, name: 'Maharashtra Day' },
  { date: `${year}-08-15`, name: 'Independence Day' },
  { date: `${year}-10-02`, name: 'Gandhi Jayanti' },
  { date: `${year}-12-25`, name: 'Christmas' },
];

/** Sorted, one entry per date (the later one wins), names trimmed. Returns an error for a bad row. */
export function cleanHolidays(list: Holiday[]): { out?: Holiday[]; error?: string } {
  const m = new Map<string, Holiday>();
  for (const h of list || []) {
    const date = String(h?.date || '').trim();
    const name = String(h?.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!date && !name) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z')) || new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) !== date)
      return { error: `${name || 'A holiday'}: pick a real date.` };
    if (!name) return { error: `The holiday on ${date.slice(8)}-${date.slice(5, 7)}-${date.slice(0, 4)} needs a name.` };
    m.set(date, { date, name });
  }
  if (m.size > 200) return { error: 'Up to 200 holidays.' };
  return { out: [...m.values()].sort((a, b) => (a.date < b.date ? -1 : 1)) };
}

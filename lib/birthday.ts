/** Birthdays from the date of birth in the HR record ('YYYY-MM-DD'). Only day and month are ever shown. */

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The date this year (of `today`) the birthday falls on. 29 Feb is celebrated on 28 Feb in other years. */
export function birthdayIn(dob: string, year: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(dob || '')) return null;
  let md = dob.slice(5, 10);
  if (md === '02-29' && !isLeap(year)) md = '02-28';
  return `${year}-${md}`;
}

export const isBirthday = (dob: string | undefined | null, today: string) => !!dob && birthdayIn(dob, +today.slice(0, 4)) === today;

/** Next birthday on or after today. */
export function nextBirthday(dob: string | undefined | null, today: string): string | null {
  if (!dob) return null;
  const y = +today.slice(0, 4);
  const b = birthdayIn(dob, y);
  if (!b) return null;
  return b >= today ? b : birthdayIn(dob, y + 1);
}

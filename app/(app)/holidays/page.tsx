import { requireUser } from '@/lib/auth';
import { getSettings, today as getToday } from '@/lib/data';
import { toHoliday } from '@/lib/holidays';
import { Topbar } from '@/components/Shell';
import { HolidaysClient } from './HolidaysClient';

/** Everyone sees the year's holidays; HR can edit the list here. */
export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  const me = await requireUser();
  const [s, today, sp] = await Promise.all([getSettings(), getToday(), searchParams]);
  const cur = +today.slice(0, 4);
  const y = sp.y && /^\d{4}$/.test(sp.y) && Math.abs(+sp.y - cur) <= 3 ? +sp.y : cur;
  return (
    <>
      <Topbar title="Holidays" />
      <HolidaysClient year={y} today={today} all={s.holidays.map(toHoliday)} workdays={s.workdays} hr={me.sessionRole === 'hr'} />
    </>
  );
}

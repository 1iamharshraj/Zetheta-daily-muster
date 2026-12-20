import { fmtLong } from '@/lib/time';

/** Before go-live nothing counts (R13), so every number reads 0. Say so instead of looking broken. */
export function PracticeNote({ goLive, today, hr }: { goLive: string; today: string; hr?: boolean }) {
  if (today >= goLive) return null;
  return (
    <p className="note practice" role="note">
      <b>Practice period.</b> The muster starts counting on <b>{fmtLong(goLive)}</b>. Until then, clock-ins, leave and late marks are{' '}
      saved but not counted, so {hr ? 'team totals and balances' : 'your totals and balance'} stay at zero.
    </p>
  );
}

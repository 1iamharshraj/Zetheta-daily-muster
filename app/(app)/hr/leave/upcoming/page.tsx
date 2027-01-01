import { requireHr } from '@/lib/auth';
import { today as getToday, getSettings, getPeople } from '@/lib/data';
import { leaveRequests, upcomingLeave, absenceList } from '@/lib/hrqueue';
import { Topbar } from '@/components/Shell';
import { UpcomingList, AbsenceList } from '../../HrDeskLists';
import { LeaveTabs } from '../tabs';

export default async function HrLeaveUpcoming() {
  await requireHr();
  const [today, s, all] = await Promise.all([getToday(), getSettings(), getPeople()]);
  const ppl = all.filter((p) => p.status === 'active');
  const [requests, { upcoming }, absences] = await Promise.all([leaveRequests(s, ppl, today), upcomingLeave(s, ppl, today), absenceList(s, ppl, today)]);
  return (
    <>
      <Topbar title="Team leave" />
      <main id="app" className="anim">
        <LeaveTabs waiting={requests.length} />
        <div className="two" style={{ alignItems: 'start' }}>
          <UpcomingList upcoming={upcoming} />
          <AbsenceList absences={absences} />
        </div>
      </main>
    </>
  );
}

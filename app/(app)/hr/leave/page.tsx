import { requireHr } from '@/lib/auth';
import { today as getToday, getSettings, getPeople } from '@/lib/data';
import { leaveRequests } from '@/lib/hrqueue';
import { Topbar } from '@/components/Shell';
import { LeaveRequests } from '../HrDeskLists';
import { LeaveTabs } from './tabs';

export default async function HrLeave() {
  await requireHr();
  const [today, s, all] = await Promise.all([getToday(), getSettings(), getPeople()]);
  const requests = await leaveRequests(s, all.filter((p) => p.status === 'active'), today);
  return (
    <>
      <Topbar title="Team leave" />
      <main id="app" className="anim">
        <LeaveTabs waiting={requests.length} />
        <LeaveRequests requests={requests} />
      </main>
    </>
  );
}

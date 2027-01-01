import { SubNav } from '@/components/SubNav';
import { Icon } from '@/components/Icon';

/** Header shared by the three Leave pages: title, register download and the tabs. */
export function LeaveTabs({ waiting }: { waiting: number }) {
  return (
    <>
      <div className="toolbar"><div><h2>Team leave</h2><p className="muted">Decide requests, see who’s off, and check what everyone has left.</p></div>
        <a className="btn sm" href="/api/registers/leave"><Icon n="dl" /> Leave register</a></div>
      <SubNav label="Leave sections" items={[
        { h: '/hr/leave', l: 'Requests', n: waiting },
        { h: '/hr/leave/upcoming', l: 'Upcoming & absences' },
        { h: '/hr/leave/balances', l: 'Balances' },
      ]} />
    </>
  );
}

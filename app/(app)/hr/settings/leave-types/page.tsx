import Link from 'next/link';
import { requireHr } from '@/lib/auth';
import { getSettings, getPeople } from '@/lib/data';
import { Topbar } from '@/components/Shell';
import { LeaveTypesForm } from '../SettingsClient';
import { SettingsTabs } from '../shared';

export default async function LeaveTypesPage() {
  await requireHr();
  const [s, all] = await Promise.all([getSettings(), getPeople()]);
  return (
    <>
      <Topbar title="Settings" />
      <main id="app" className="anim">
        <SettingsTabs pending={all.filter((p) => p.status === 'pending').length} />
        <div className="toolbar"><h2>Leave types</h2><Link className="btn sm" href="/hr/leave/balances">Leave balances</Link></div>
        <LeaveTypesForm key={JSON.stringify(s.leaveTypes)} types={s.leaveTypes} />
      </main>
    </>
  );
}

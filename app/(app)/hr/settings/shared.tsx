import { getPeople } from '@/lib/data';
import { shortName } from '@/lib/names';
import { SubNav } from '@/components/SubNav';

export async function settingsPeople() {
  const all = await getPeople();
  const people = all.filter((p) => p.status !== 'pending').map((p) => ({
    id: p.id, name: shortName(p.fullName), fullName: p.fullName, role: p.role, email: p.email || '', empNo: p.empNo, type: p.type,
    active: p.status === 'active', metrics: p.metrics, isHr: p.isHr, isSuperadmin: p.isSuperadmin, hasAccount: p.hasAccount, totpOn: p.totpOn,
    lastSignIn: p.lastSignIn ? p.lastSignIn.toISOString() : null,
  }));
  const pending = all.filter((p) => p.status === 'pending').map((p) => ({ id: p.id, name: p.fullName, email: p.email || '', empNo: p.empNo }));
  return { people, pending };
}

export function SettingsTabs({ pending = 0 }: { pending?: number }) {
  return <SubNav label="Settings sections" items={[
    { h: '/hr/settings', l: 'Rules & reminders' },
    { h: '/hr/settings/leave-types', l: 'Leave types' },
    { h: '/hr/settings/team', l: 'Team', n: pending },
    { h: '/hr/settings/accounts', l: 'Accounts' },
  ]} />;
}

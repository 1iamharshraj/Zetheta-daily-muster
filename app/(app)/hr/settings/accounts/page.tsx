import { requireHr } from '@/lib/auth';
import { Topbar } from '@/components/Shell';
import { Accounts } from '../SettingsClient';
import { SettingsTabs, settingsPeople } from '../shared';

export default async function AccountsPage() {
  const me = await requireHr();
  const { people, pending } = await settingsPeople();
  return (
    <>
      <Topbar title="Settings" />
      <main id="app" className="anim">
        <SettingsTabs pending={pending.length} />
        <Accounts people={people.filter((p) => p.hasAccount)} meId={me.id} superadmin={me.isSuperadmin} />
      </main>
    </>
  );
}

import { requireHr } from '@/lib/auth';
import { Topbar } from '@/components/Shell';
import { Roster, Pending } from '../SettingsClient';
import { SettingsTabs, settingsPeople } from '../shared';

export default async function TeamSettingsPage() {
  const me = await requireHr();
  const { people, pending } = await settingsPeople();
  return (
    <>
      <Topbar title="Settings" />
      <main id="app" className="anim">
        <SettingsTabs pending={pending.length} />
        {pending.length > 0 && <Pending pending={pending} free={people.filter((p) => !p.hasAccount && p.active).map((p) => ({ id: p.id, name: p.name }))} />}
        <Roster people={people} meId={me.id} superadmin={me.isSuperadmin} />
      </main>
    </>
  );
}

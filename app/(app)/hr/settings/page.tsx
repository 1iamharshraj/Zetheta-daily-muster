import Link from 'next/link';
import { requireHr } from '@/lib/auth';
import { getSettings, getPeople } from '@/lib/data';
import { dmy } from '@/lib/time';
import { emailEnabled, pushEnabled } from '@/lib/notify';
import { Topbar } from '@/components/Shell';
import { RulesForm } from './SettingsClient';
import { SettingsTabs } from './shared';

export default async function SettingsPage() {
  await requireHr();
  const [s, all] = await Promise.all([getSettings(), getPeople()]);
  return (
    <>
      <Topbar title="Settings" />
      <main id="app" className="anim">
        <SettingsTabs pending={all.filter((p) => p.status === 'pending').length} />
        <div className="toolbar"><h2>Rules &amp; reminders</h2><Link className="btn sm" href="/rules">See the rules as the team sees them</Link></div>
        <RulesForm s={{ ...s, goLive: dmy(s.goLive), gamesdays: s.gamesdays.map(dmy) }}
          channels={{ email: emailEnabled(), push: pushEnabled() }} />
      </main>
    </>
  );
}

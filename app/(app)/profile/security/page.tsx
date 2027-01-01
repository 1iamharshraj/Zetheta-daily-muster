import { requireUser } from '@/lib/auth';
import { Topbar } from '@/components/Shell';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { PushToggle } from '@/components/PushToggle';
import { ProfileHead } from '../tabs';

export default async function ProfileSecurityPage() {
  const me = await requireUser();
  return (
    <>
      <Topbar title="My profile" />
      <main id="app" className="anim">
        <ProfileHead me={me} />
        <div className="two">
          <section className="card"><div className="sec-h"><h3>Reminders on this device</h3></div><PushToggle /></section>
          <section className="card"><div className="sec-h"><h3>Change password</h3></div><ChangePasswordForm /></section>
        </div>
      </main>
    </>
  );
}

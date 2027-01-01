import { requireUser } from '@/lib/auth';
import { getHr } from '@/lib/data';
import { Topbar } from '@/components/Shell';
import { ProfileForm } from '@/components/ProfileForm';
import { ProfileHead } from './tabs';

export default async function ProfilePage() {
  const me = await requireUser();
  const hr = await getHr(me.id);
  return (
    <>
      <Topbar title="My profile" />
      <main id="app" className="anim">
        <ProfileHead me={me} />
        <ProfileForm mode="self" personId={me.id} empNo={me.empNo} email={me.email || ''} fullName={me.fullName} photo={me.photo}
          personal={hr?.personal || {}} job={hr?.job || {}} />
      </main>
    </>
  );
}

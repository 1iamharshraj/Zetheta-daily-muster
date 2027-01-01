import { requireUser } from '@/lib/auth';
import { maskedIds } from '@/lib/secure';
import { Topbar } from '@/components/Shell';
import { IdsForm } from '@/components/IdsForm';
import { ProfileHead } from '../tabs';

export default async function ProfileBankPage() {
  const me = await requireUser();
  const ids = await maskedIds(me.id);
  return (
    <>
      <Topbar title="My profile" />
      <main id="app" className="anim">
        <ProfileHead me={me} />
        <IdsForm masked={ids.masked} ready={ids.ready} hr={false} />
      </main>
    </>
  );
}

import { shortName } from '@/lib/names';
import { SubNav } from '@/components/SubNav';

export function ProfileHead({ me }: { me: { fullName: string; empNo: string; email: string | null } }) {
  return (
    <>
      <div className="toolbar"><div>
        <h2 className="nmh">{shortName(me.fullName)}<span className="eno-tag">{me.empNo}</span></h2>
        {me.email && <span className="role">{me.email}</span>}
      </div></div>
      <SubNav label="Profile sections" items={[
        { h: '/profile', l: 'Personal details' },
        { h: '/profile/bank', l: 'Bank & IDs' },
        { h: '/profile/security', l: 'Password & reminders' },
      ]} />
    </>
  );
}

import { notFound } from 'next/navigation';
import { requireHr } from '@/lib/auth';
import { getPeople, getHr } from '@/lib/data';
import { Topbar } from '@/components/Shell';
import { ProfileForm } from '@/components/ProfileForm';
import { RecordHead } from './tabs';

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  await requireHr();
  const { id } = await params;
  const p = (await getPeople()).find((x) => x.id === +id);
  if (!p) notFound();
  const hr = await getHr(p.id);
  return (
    <>
      <Topbar title="Employee record" />
      <main id="app" className="anim">
        <RecordHead p={p} />
        <ProfileForm mode="hr" personId={p.id} empNo={p.empNo} email={p.email || ''} fullName={p.fullName} photo={p.photo}
          personal={hr?.personal || {}} job={hr?.job || {}} />
      </main>
    </>
  );
}

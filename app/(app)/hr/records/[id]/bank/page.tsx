import { notFound } from 'next/navigation';
import { requireHr } from '@/lib/auth';
import { getPeople } from '@/lib/data';
import { maskedIds } from '@/lib/secure';
import { Topbar } from '@/components/Shell';
import { IdsForm } from '@/components/IdsForm';
import { RecordHead } from '../tabs';

export default async function RecordBankPage({ params }: { params: Promise<{ id: string }> }) {
  await requireHr();
  const { id } = await params;
  const p = (await getPeople()).find((x) => x.id === +id);
  if (!p) notFound();
  const ids = await maskedIds(p.id);
  return (
    <>
      <Topbar title="Employee record" />
      <main id="app" className="anim">
        <RecordHead p={p} />
        <IdsForm personId={p.id} masked={ids.masked} ready={ids.ready} hr />
      </main>
    </>
  );
}

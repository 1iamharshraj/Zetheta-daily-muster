import { requireHr } from '@/lib/auth';
import { getPeople } from '@/lib/data';
import { editRequests } from '@/lib/hrqueue';
import { Topbar } from '@/components/Shell';
import { EditsList } from '../HrDeskLists';

export default async function HrEdits() {
  await requireHr();
  const edits = await editRequests((await getPeople()).filter((p) => p.status === 'active'));
  return (
    <>
      <Topbar title="Attendance edits" />
      <main id="app" className="anim">
        <div className="toolbar"><div><h2>Attendance edits</h2><p className="muted">Past-day changes people made to their own times. Accept to keep the change, or reject to put back what was there.</p></div></div>
        <EditsList edits={edits} />
      </main>
    </>
  );
}

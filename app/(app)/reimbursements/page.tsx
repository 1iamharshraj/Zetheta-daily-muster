import { desc, eq } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { today as getToday } from '@/lib/data';
import { Topbar } from '@/components/Shell';
import { ClaimsClient } from './ClaimsClient';
import { claimCols } from '@/lib/claimsdb';


export default async function ReimbursementsPage() {
  const me = await requireUser();
  const [today, mine] = await Promise.all([getToday(),
    db.select(claimCols).from(t.reimbursements).where(eq(t.reimbursements.personId, me.id)).orderBy(desc(t.reimbursements.createdAt)).limit(100)]);
  return (
    <>
      <Topbar title="Reimbursements" />
      <main id="app" className="anim">
        <ClaimsClient mine={mine.map((c) => ({ ...c, name: '' }))} today={today} />
      </main>
    </>
  );
}

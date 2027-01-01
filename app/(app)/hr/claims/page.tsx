import { desc, inArray, or, gte } from 'drizzle-orm';
import { requireHr } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { today as getToday, getPeople } from '@/lib/data';
import { shortName } from '@/lib/names';
import { addD } from '@/lib/time';
import { Topbar } from '@/components/Shell';
import { claimCols } from '@/lib/claimsdb';
import { ClaimsReview } from '../../reimbursements/ClaimsClient';

export default async function HrClaims() {
  const me = await requireHr();
  const today = await getToday();
  const [all, ppl] = await Promise.all([
    // Everything still open, plus what was decided in the last 90 days.
    db.select(claimCols).from(t.reimbursements)
      .where(or(inArray(t.reimbursements.status, ['pending', 'approved']), gte(t.reimbursements.createdAt, addD(today, -90))))
      .orderBy(desc(t.reimbursements.createdAt)).limit(300),
    getPeople(),
  ]);
  const nm = new Map(ppl.map((p) => [p.id, shortName(p.fullName)]));
  return (
    <>
      <Topbar title="Reimbursement claims" />
      <main id="app" className="anim">
        <div className="toolbar"><div><h2>Reimbursement claims</h2><p className="muted">Approve or reject each claim against its bill, then mark it paid once the money is sent.</p></div></div>
        <ClaimsReview meId={me.id} review={all.filter((c) => c.status !== 'cancelled').map((c) => ({ ...c, name: nm.get(c.personId) || '' }))} />
      </main>
    </>
  );
}

import { desc, eq, inArray, or, gte } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { today as getToday, getPeople } from '@/lib/data';
import { shortName } from '@/lib/names';
import { addD } from '@/lib/time';
import { Topbar } from '@/components/Shell';
import { ClaimsClient, type Claim } from './ClaimsClient';

// Everything but the receipt itself, which is only sent by /api/receipts/[id].
const cols = {
  id: t.reimbursements.id, personId: t.reimbursements.personId, spentOn: t.reimbursements.spentOn, amountPaise: t.reimbursements.amountPaise,
  category: t.reimbursements.category, note: t.reimbursements.note, status: t.reimbursements.status, hrNote: t.reimbursements.hrNote,
  decidedAt: t.reimbursements.decidedAt, paidAt: t.reimbursements.paidAt, createdAt: t.reimbursements.createdAt,
};

export default async function ReimbursementsPage() {
  const me = await requireUser();
  const hr = me.sessionRole === 'hr';
  const today = await getToday();
  const [mine, all, ppl] = await Promise.all([
    db.select(cols).from(t.reimbursements).where(eq(t.reimbursements.personId, me.id)).orderBy(desc(t.reimbursements.createdAt)).limit(100),
    // HR: everything still open, plus what was decided in the last 90 days.
    hr ? db.select(cols).from(t.reimbursements)
      .where(or(inArray(t.reimbursements.status, ['pending', 'approved']), gte(t.reimbursements.createdAt, addD(today, -90))))
      .orderBy(desc(t.reimbursements.createdAt)).limit(300) : Promise.resolve([]),
    hr ? getPeople() : Promise.resolve([]),
  ]);
  const nm = new Map(ppl.map((p) => [p.id, shortName(p.fullName)]));
  const asClaim = (c: (typeof mine)[number]): Claim => ({ ...c, name: nm.get(c.personId) || '' });
  return (
    <>
      <Topbar title="Reimbursements" />
      <main id="app" className="anim">
        <ClaimsClient mine={mine.map(asClaim)} review={hr ? all.filter((c) => c.status !== 'cancelled').map(asClaim) : null} today={today} meId={me.id} />
      </main>
    </>
  );
}

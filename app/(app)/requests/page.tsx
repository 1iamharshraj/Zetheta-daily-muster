import { and, desc, eq, gte, or } from 'drizzle-orm';
import { requireUser } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { today as getToday, getPeople } from '@/lib/data';
import { getDay } from '@/lib/day';
import { addD } from '@/lib/time';
import { shortName } from '@/lib/names';
import { Topbar } from '@/components/Shell';
import { RequestsClient, type Req } from './RequestsClient';

export default async function RequestsPage() {
  const me = await requireUser();
  const [today, ppl] = await Promise.all([getToday(), getPeople()]);
  const names = new Map(ppl.map((p) => [p.id, shortName(p.fullName)]));
  const rows = await db.select().from(t.taskRequests)
    .where(and(or(eq(t.taskRequests.toId, me.id), eq(t.taskRequests.fromId, me.id)), gte(t.taskRequests.createdAt, addD(today, -60))))
    .orderBy(desc(t.taskRequests.createdAt));
  // For accepted requests, show the live status of the task on the recipient's list.
  const reqs: Req[] = await Promise.all(rows.map(async (r) => {
    let taskStatus: string | null = null;
    if (r.status === 'accepted' && r.taskDate && r.taskId) {
      const d = await getDay(r.toId, r.taskDate);
      taskStatus = d?.plan.find((x) => x.id === r.taskId)?.status ?? 'removed';
    }
    return {
      id: r.id, incoming: r.toId === me.id, from: names.get(r.fromId) || '—', to: names.get(r.toId) || '—',
      text: r.text, note: r.note, wantedBy: r.wantedBy, status: r.status, reply: r.reply, taskDate: r.taskDate, taskStatus,
    };
  }));
  const team = ppl.filter((p) => p.status === 'active' && p.id !== me.id).map((p) => ({ id: p.id, name: shortName(p.fullName), role: p.role }));
  return (
    <>
      <Topbar title="Requests" />
      <main id="app" className="anim">
        <RequestsClient reqs={reqs} team={team} today={today} />
      </main>
    </>
  );
}

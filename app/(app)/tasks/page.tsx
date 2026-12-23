import { and, eq, inArray } from 'drizzle-orm';
import { requireHr } from '@/lib/auth';
import { db, t } from '@/lib/db';
import { team, today as getToday } from '@/lib/data';
import { addD } from '@/lib/time';
import { shortName } from '@/lib/names';
import { Topbar, AutoRefresh } from '@/components/Shell';
import { TeamTasks, type TeamTask } from './TeamTasks';

/** HR: everyone's tasks for a day, as a board or a list. */
export default async function TeamTasksPage({ searchParams }: { searchParams: Promise<{ d?: string; p?: string }> }) {
  await requireHr();
  const [today, ppl, sp] = await Promise.all([getToday(), team(), searchParams]);
  const d = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) && sp.d >= addD(today, -120) && sp.d <= addD(today, 90) ? sp.d : today;
  const ids = ppl.map((p) => p.id);
  const logs = ids.length ? await db.select({ personId: t.dayLogs.personId, plan: t.dayLogs.plan }).from(t.dayLogs).where(and(eq(t.dayLogs.date, d), inArray(t.dayLogs.personId, ids))) : [];
  const byId = new Map(ppl.map((p) => [p.id, p]));
  const tasks: TeamTask[] = logs.flatMap((l) => {
    const p = byId.get(l.personId)!;
    return (l.plan || []).map((x) => ({ personId: p.id, name: shortName(p.fullName), photo: p.photo, task: x }));
  });
  return (
    <>
      <Topbar title="Team tasks" />
      <AutoRefresh seconds={45} />
      <TeamTasks d={d} today={today} tasks={tasks} people={ppl.map((p) => ({ id: p.id, name: shortName(p.fullName) }))} only={sp.p ? +sp.p : 0} />
    </>
  );
}

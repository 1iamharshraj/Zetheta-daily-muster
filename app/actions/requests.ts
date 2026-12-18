'use server';
import { refresh } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { db, t } from '@/lib/db';
import { actionUser } from '@/lib/auth';
import { audit, dbNow } from '@/lib/data';
import { getDay, upsertDay, rid } from '@/lib/day';
import { notifyPerson } from '@/lib/notify';
import { shortName } from '@/lib/names';
import { addD, fmtShort, keyOf } from '@/lib/time';

type R = { ok?: string; error?: string };

/** Ask a teammate for a piece of work. */
export async function requestWork(toId: number, text: string, wantedBy: string, note: string): Promise<R> {
  const me = await actionUser();
  text = String(text || '').trim().slice(0, 200);
  note = String(note || '').trim().slice(0, 300);
  if (!text) return { error: 'Describe what you need.' };
  if (+toId === me.id) return { error: 'Pick a teammate, not yourself.' };
  const today = keyOf(await dbNow());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(wantedBy) || wantedBy < today || wantedBy > addD(today, 90)) return { error: 'Pick today or a day in the next 3 months.' };
  const to = (await db.select().from(t.people).where(and(eq(t.people.id, +toId), eq(t.people.status, 'active'))).limit(1))[0];
  if (!to) return { error: 'Pick a teammate.' };
  await db.insert(t.taskRequests).values({ fromId: me.id, toId: to.id, text, note, wantedBy });
  await notifyPerson(to.id, `${shortName(me.fullName)} asked you for something`, `${text} · by ${wantedBy === today ? 'today' : fmtShort(wantedBy)}`, '/requests');
  refresh();
  return { ok: `Request sent to ${shortName(to.fullName)}. You’ll be told when they accept or decline.` };
}

/** Accept: the work goes onto my task list for the day it's wanted (today if that's already past). */
export async function acceptRequest(id: number): Promise<R> {
  const me = await actionUser();
  const r = (await db.select().from(t.taskRequests).where(and(eq(t.taskRequests.id, id), eq(t.taskRequests.toId, me.id), eq(t.taskRequests.status, 'pending'))).limit(1))[0];
  if (!r) return { error: 'That request is no longer waiting.' };
  const from = (await db.select().from(t.people).where(eq(t.people.id, r.fromId)).limit(1))[0];
  const now = await dbNow(), today = keyOf(now);
  const date = r.wantedBy < today ? today : r.wantedBy;
  const taskId = rid();
  const day = await getDay(me.id, date);
  await upsertDay(me.id, date, { plan: [...(day?.plan || []), { id: taskId, text: r.text, status: 'todo', requestId: r.id, requestedByName: shortName(from?.fullName || '') }] });
  await db.update(t.taskRequests).set({ status: 'accepted', taskDate: date, taskId, decidedAt: now.toISOString() }).where(eq(t.taskRequests.id, id));
  await notifyPerson(r.fromId, `${shortName(me.fullName)} accepted your request`, `${r.text} · on their list for ${date === today ? 'today' : fmtShort(date)}`, '/requests');
  refresh();
  return { ok: `Added to your tasks for ${date === today ? 'today' : fmtShort(date)}.` };
}

export async function declineRequest(id: number, reply: string): Promise<R> {
  const me = await actionUser();
  reply = String(reply || '').trim().slice(0, 300);
  if (!reply) return { error: 'Say briefly why, so they can plan around it.' };
  const r = (await db.select().from(t.taskRequests).where(and(eq(t.taskRequests.id, id), eq(t.taskRequests.toId, me.id), eq(t.taskRequests.status, 'pending'))).limit(1))[0];
  if (!r) return { error: 'That request is no longer waiting.' };
  await db.update(t.taskRequests).set({ status: 'declined', reply, decidedAt: (await dbNow()).toISOString() }).where(eq(t.taskRequests.id, id));
  await notifyPerson(r.fromId, `${shortName(me.fullName)} declined your request`, `${r.text} · ${reply}`, '/requests');
  refresh();
  return { ok: 'Declined. They’ve been told why.' };
}

/** The requester withdraws a request that hasn't been answered yet. */
export async function cancelRequest(id: number): Promise<R> {
  const me = await actionUser();
  const r = await db.update(t.taskRequests).set({ status: 'cancelled', decidedAt: (await dbNow()).toISOString() })
    .where(and(eq(t.taskRequests.id, id), eq(t.taskRequests.fromId, me.id), eq(t.taskRequests.status, 'pending'))).returning();
  if (!r.length) return { error: 'Only a request that’s still waiting can be withdrawn.' };
  await audit(me.id, 'request.cancel', r[0].toId, { text: r[0].text });
  refresh();
  return { ok: 'Request withdrawn.' };
}

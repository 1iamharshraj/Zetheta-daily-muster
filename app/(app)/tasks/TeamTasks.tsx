'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Avatar, Bar, Chip, Modal, useAction } from '@/components/ui';
import { TaskBoard, useTaskView, ViewSwitch } from '@/components/TaskBoard';
import { TaskExtras } from '@/components/TaskExtras';
import { AssignTask } from '@/components/AssignTask';
import { hrEditTask, hrSetTaskStatus } from '@/app/actions/hr';
import { EditBtn, PrioChip, SortSelect, TaskEditModal, useTaskSort } from '@/components/TaskEdit';
import { sortTasks } from '@/lib/tasks';
import { TSTAT } from '@/lib/constants';
import { addD, fmtLong } from '@/lib/time';
import type { Task, TaskStatus } from '@/lib/db/schema';

export type TeamTask = { personId: number; name: string; photo: string | null; task: Task };

const subOf = (x: Task) => (x.assignedBy ? `from ${x.assignedByName || 'HR'}` : x.requestId ? `requested by ${x.requestedByName}` : 'own task');

export function TeamTasks({ d, today, tasks, people, only }: { d: string; today: string; tasks: TeamTask[]; people: { id: number; name: string }[]; only: number }) {
  const [view, setView] = useTaskView('team');
  const [who, setWho] = useState(only);
  const [assign, setAssign] = useState(false);
  const router = useRouter();
  const { run } = useAction();
  const [sort, setSort] = useTaskSort('team');
  const [editing, setEditing] = useState<TeamTask | null>(null);
  const shown = sortTasks((who ? tasks.filter((x) => x.personId === who) : tasks).map((x) => ({ ...x, priority: x.task.priority, status: x.task.status })), sort);
  const done = shown.filter((x) => x.task.status === 'done').length;
  const move = (x: TeamTask, s: TaskStatus) => run(() => hrSetTaskStatus(x.personId, d, x.task.id, s));
  const nav = (k: string) => router.push(`/tasks?d=${k}${who ? '&p=' + who : ''}`);
  const groups = people.map((p) => ({ p, list: shown.filter((x) => x.personId === p.id) })).filter((g) => g.list.length);
  const idle = who ? [] : people.filter((p) => !tasks.some((x) => x.personId === p.id));
  return (
    <main id="app" className="anim">
      <div className="toolbar">
        <div><h2>Team tasks</h2><span className="role">{fmtLong(d)}{d === today ? ' · today' : ''}</span></div>
        <div className="row gap wrap">
          <button className="btn sm" onClick={() => nav(addD(d, -1))}>← Previous day</button>
          {d === today ? <button className="btn sm" disabled>Today</button> : <button className="btn sm" onClick={() => nav(today)}>Today</button>}
          <button className="btn sm" onClick={() => nav(addD(d, 1))}>Next day →</button>
          <input type="date" aria-label="Pick a day" className="sm" value={d} onChange={(e) => e.target.value && nav(e.target.value)} />
        </div>
      </div>
      <section className="card">
        <div className="sec-h">
          <h3>{shown.length ? `${done} of ${shown.length} completed` : 'No tasks'}</h3>
          <div className="row gap wrap">
            <select aria-label="Whose tasks" name="tt-who" value={who} onChange={(e) => setWho(+e.target.value)}>
              <option value={0}>Everyone</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <SortSelect v={sort} set={setSort} />
            <ViewSwitch v={view} set={setView} />
            {d >= today && <button className="btn sm primary" onClick={() => setAssign(true)}>+ Assign a task</button>}
          </div>
        </div>
        {shown.length > 0 && <Bar v={done} max={shown.length} />}
        {shown.length > 0 && <div className="tsum">{(Object.keys(TSTAT) as TaskStatus[]).map((k) => [k, shown.filter((x) => x.task.status === k).length] as const).filter(([, n]) => n).map(([k, n]) => <Chip key={k} c={TSTAT[k].c}>{n} {TSTAT[k].l.toLowerCase()}</Chip>)}</div>}
        {!shown.length ? <p className="hint">{d < today ? 'No tasks were recorded that day.' : 'Nothing planned yet. Assign tasks and they show up here.'}</p>
          : view === 'board' ? (
            <TaskBoard cards={shown.map((x) => ({ key: x.personId + ':' + x.task.id, task: x.task, who: who ? undefined : { name: x.name, photo: x.photo }, sub: subOf(x.task) }))}
              onMove={(c, s) => { const x = shown.find((y) => y.personId + ':' + y.task.id === c.key); if (x) move(x, s); }}
              onEdit={(c) => setEditing(shown.find((y) => y.personId + ':' + y.task.id === c.key) || null)} sort={sort} />
          ) : (
            <div className="tlist">
              {groups.map(({ p, list }) => {
                const dn = list.filter((x) => x.task.status === 'done').length;
                return (
                  <div key={p.id} className="tl-g">
                    <div className="tl-h"><Avatar name={p.name} photo={list[0]?.photo} /><Link className="link" href={`/team/${p.id}`}><b>{p.name}</b></Link><span className="count">{dn}/{list.length} completed</span></div>
                    {list.map((x) => (
                      <div key={x.task.id} className={'trow s-' + x.task.status}>
                        <span className="ttx"><PrioChip p={x.task.priority} /> {x.task.text}<EditBtn onClick={() => setEditing(x)} label={`Edit ${x.task.text}`} />{x.task.carried && <> <em className="carried">carried over</em></>} <em className="carried">{subOf(x.task)}</em><TaskExtras x={x.task} /></span>
                        <select className={'stsel s-' + x.task.status} aria-label={`Status of ${x.task.text}`} value={x.task.status} onChange={(e) => move(x, e.target.value as TaskStatus)}>
                          {(Object.keys(TSTAT) as TaskStatus[]).map((k) => <option key={k} value={k}>{TSTAT[k].l}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        {idle.length > 0 && <p className="note">No tasks: {idle.map((p) => p.name).join(', ')}.</p>}
      </section>
      {editing && <TaskEditModal task={editing.task} withNote onSave={(v) => hrEditTask(editing.personId, d, editing.task.id, v)} onClose={() => setEditing(null)} />}
      {assign && (
        <Modal title="Assign a task" onClose={() => setAssign(false)} wide>
          <AssignTask people={people} today={today} fixed={who ? people.find((p) => p.id === who) : undefined} />
        </Modal>
      )}
    </main>
  );
}

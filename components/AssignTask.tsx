'use client';
import { useState } from 'react';
import { Chip, useAction } from './ui';
import { assignTask, withdrawTask } from '@/app/actions/hr';
import { TSTAT } from '@/lib/constants';
import { addD, fmtShort } from '@/lib/time';
import type { TaskStatus } from '@/lib/db/schema';
import { DEFAULT_REMIND, REMIND_OPTS, slotLabel, untilLabel, type TaskExtra } from '@/lib/tasks';
import { TaskExtras } from './TaskExtras';
import { EditBtn, PrioChip, PrioSelect, TaskEditModal } from './TaskEdit';
import { DEFAULT_PRIORITY } from '@/lib/tasks';
import { hrEditTask } from '@/app/actions/hr';
import type { Priority } from '@/lib/db/schema';

/** HR/superadmin: assign a task to one person (fixed) or pick several. */
export function AssignTask({ people, today, fixed }: { people: { id: number; name: string }[]; today: string; fixed?: { id: number; name: string } }) {
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [sel, setSel] = useState<number[]>(fixed ? [fixed.id] : []);
  const [more, setMore] = useState(false);
  const [until, setUntil] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [repeatUntil, setRepeatUntil] = useState('');
  const [prio, setPrio] = useState<Priority>(DEFAULT_PRIORITY);
  const blank: TaskExtra = { from: '', to: '', meeting: false, link: '', note: '', remind: DEFAULT_REMIND };
  const [x, setX] = useState<TaskExtra>(blank);
  const setK = <K extends keyof TaskExtra>(k: K, v: TaskExtra[K]) => setX((o) => ({ ...o, [k]: v }));
  const { run, pending } = useAction();
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const submit = () => run(() => assignTask(sel, date, text, { ...(more ? x : {}), ...(repeat ? { repeatUntil } : { until }), priority: prio }), () => { setText(''); setPrio(DEFAULT_PRIORITY); setX(blank); setMore(false); setUntil(''); setRepeat(false); setRepeatUntil(''); if (!fixed) setSel([]); });
  return (
    <section className="card" id="assign">
      <div className="sec-h"><h3>Assign a task or meeting{fixed ? ` to ${fixed.name}` : ''}</h3><span className="count">shows on their task list</span></div>
      <div className="form">
        <label className="wide">Task<input type="text" maxLength={200} value={text} placeholder="e.g. Send the MoU draft to Axis Capital"
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} /></label>
        <label>From<input type="date" name="t-date" min={today} max={addD(today, 90)} value={date} onChange={(e) => { setDate(e.target.value); if (until && until < e.target.value) setUntil(''); }} /></label>
        <label>Priority<PrioSelect v={prio} set={setPrio} name="t-prio" /></label>
        {repeat
          ? <label>Repeat until<input type="date" name="t-repeat-until" min={addD(date, 1)} max={addD(today, 90)} value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} /></label>
          : <label>To (optional)<input type="date" name="t-until" min={date} max={addD(date, 90)} value={until} onChange={(e) => setUntil(e.target.value)} /></label>}
        <label className="chk wide"><input type="checkbox" name="t-repeat" checked={repeat} onChange={(e) => { setRepeat(e.target.checked); if (e.target.checked && !repeatUntil) setRepeatUntil(addD(date, 30) > addD(today, 90) ? addD(today, 90) : addD(date, 30)); }} /> Repeat every working day (e.g. a daily standup)</label>
      </div>
      {more ? (
        <div className="form assign-more">
          <label className="chk wide"><input type="checkbox" checked={!!x.meeting} onChange={(e) => setK('meeting', e.target.checked)} /> This is a meeting or call</label>
          <label>From{x.meeting ? '' : ' (optional)'}<input type="time" name="t-from" value={x.from} onChange={(e) => setK('from', e.target.value)} /></label>
          <label>To (optional)<input type="time" name="t-to" value={x.to} disabled={!x.from} onChange={(e) => setK('to', e.target.value)} /></label>
          <label>Reminder<select name="t-remind" value={x.remind} disabled={!x.from} onChange={(e) => setK('remind', +e.target.value)}>
            {REMIND_OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></label>
          <label className="wide">Link (optional)<input type="url" name="t-link" maxLength={500} value={x.link} placeholder="Meeting link, doc or sheet: https://meet.google.com/…" onChange={(e) => setK('link', e.target.value)} /></label>
          <label className="wide">Note (optional)<textarea name="t-note" rows={3} maxLength={1000} value={x.note} placeholder="Agenda, what to prepare, who to contact…" onChange={(e) => setK('note', e.target.value)} /></label>
        </div>
      ) : <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(true)}>+ Time, meeting link or note</button>}
      {!fixed && (
        <div className="mets" role="group" aria-label="Assign to">
          <label style={{ fontWeight: 600 }}><input type="checkbox" checked={sel.length === people.length && people.length > 0} onChange={(e) => setSel(e.target.checked ? people.map((p) => p.id) : [])} />Everyone</label>
          {people.map((p) => <label key={p.id}><input type="checkbox" checked={sel.includes(p.id)} onChange={() => toggle(p.id)} />{p.name}</label>)}
        </div>
      )}
      <div className="row end gap">
        <span className="note">{repeat && repeatUntil ? `Every working day from ${date === today ? 'today' : fmtShort(date)} to ${fmtShort(repeatUntil)} (holidays and weekly offs skipped)` : until && until !== date ? `From ${date === today ? 'today' : fmtShort(date)} ${untilLabel({ until })}; it stays on their list until done` : date === today ? 'For today' : `For ${fmtShort(date)}`}{more && x.from ? `, ${slotLabel(x)}` : ''}. They’re notified{more && x.from && x.remind! >= 0 ? ' now and again before it starts' : ''}; they update its status but can’t delete it. Assign tomorrow’s work by the evening so it’s waiting when they clock in.</span>
        <button className="btn primary" disabled={pending || !text.trim() || !sel.length || (repeat && !repeatUntil)} onClick={submit}>Assign{sel.length > 1 ? ` to ${sel.length}` : ''}</button>
      </div>
    </section>
  );
}

export type AssignedRow = { personId: number; name: string; date: string; id: string; text: string; status: TaskStatus; by: string; priority?: Priority; series?: string; repeatUntil?: string } & TaskExtra;

/** Tracker of tasks HR assigned, with live status from the employee. */
export function AssignedList({ rows, today, title = 'Assigned tasks', showName = true }: { rows: AssignedRow[]; today: string; title?: string; showName?: boolean }) {
  const { run, pending } = useAction();
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<AssignedRow | null>(null);
  const open = rows.filter((r) => r.status !== 'done');
  const shown = all ? rows : open;
  return (
    <section className="card"><div className="sec-h"><h3>{title}</h3>
      <span className="row gap"><span className="count">{open.length} open · {rows.length - open.length} done</span>
        {rows.length !== open.length && <button className="btn sm" onClick={() => setAll(!all)}>{all ? 'Open only' : 'Show done'}</button>}</span></div>
      {shown.length ? (
        <ul className="mini">{shown.map((r) => (
          <li key={r.personId + r.date + r.id}>
            <span>{showName && <b>{r.name} · </b>}<PrioChip p={r.priority} /> {r.text}<EditBtn onClick={() => setEditing(r)} label={`Edit ${r.text}`} /> <span className="muted">· {r.date === today ? 'today' : fmtShort(r.date)}{r.from ? ' ' + slotLabel(r) : ''}{r.until ? ' ' + untilLabel(r) : ''}{r.repeatUntil ? ` · every working day until ${fmtShort(r.repeatUntil)}` : ''} · from {r.by}</span>
              <TaskExtras x={r} compact />
              {!r.series && (r.until || r.date) < today && r.status !== 'done' && <> <Chip c="warn">overdue</Chip></>}</span>
            <span className="row gap"><Chip c={TSTAT[r.status].c}>{TSTAT[r.status].l}</Chip>
              {r.status !== 'done' && <button className="link" disabled={pending} onClick={() => { if (r.series && !confirm(`Stop “${r.text}” for ${r.name} from ${r.date === today ? 'today' : fmtShort(r.date)} on?`)) return; run(() => withdrawTask(r.personId, r.date, r.id)); }}>{r.series ? 'Stop repeating' : 'Withdraw'}</button>}</span>
          </li>
        ))}</ul>
      ) : <p className="hint">{rows.length ? 'Everything assigned is done.' : 'No tasks assigned yet.'}</p>}
      {editing && <TaskEditModal task={{ ...editing, status: editing.status }} withNote onSave={(v) => hrEditTask(editing.personId, editing.date, editing.id, v)} onClose={() => setEditing(null)} />}
    </section>
  );
}

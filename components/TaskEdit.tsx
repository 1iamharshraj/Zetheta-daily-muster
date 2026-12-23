'use client';
import { useEffect, useState } from 'react';
import { Modal, useAction, type ActionResult } from './ui';
import { Icon } from './Icon';
import { PRIORITIES, asPriority, prioOf, type TaskSort } from '@/lib/tasks';
import type { Priority, Task } from '@/lib/db/schema';

/** Small High / Medium / Low label (tasks without one count as Medium). */
export function PrioChip({ p }: { p?: Priority }) {
  const x = prioOf({ priority: p });
  return <span className={'prio p-' + x.k} title={`${x.l} priority`}>{x.l}</span>;
}

export function PrioSelect({ v, set, name = 'prio', label = 'Priority' }: { v: Priority; set: (p: Priority) => void; name?: string; label?: string }) {
  return (
    <select className="prio-sel" name={name} aria-label={label} value={v} onChange={(e) => set(asPriority(e.target.value))}>
      {PRIORITIES.map((x) => <option key={x.k} value={x.k}>{x.l} priority</option>)}
    </select>
  );
}

/** The pencil next to a task name. */
export function EditBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="tedit" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={label} title="Edit"><Icon n="edit" /></button>;
}

/**
 * Edit a task's wording, priority and (for HR) note.
 * `lockText` is for tasks someone else gave you: the wording stays theirs, only the priority changes.
 */
export function TaskEditModal({ task, lockText, withNote, onSave, onClose }: {
  task: Task; lockText?: string; withNote?: boolean;
  onSave: (v: { text: string; priority: Priority; note?: string }) => Promise<ActionResult>; onClose: () => void;
}) {
  const [text, setText] = useState(task.text);
  const [priority, setPriority] = useState<Priority>(asPriority(task.priority));
  const [note, setNote] = useState(task.note || '');
  const { run, pending } = useAction();
  const save = () => run(() => onSave({ text, priority, ...(withNote ? { note } : {}) }), onClose);
  return (
    <Modal title="Edit task" onClose={onClose}>
      <div className="form">
        <label className="wide">Task
          <input type="text" name="te-text" maxLength={200} value={text} readOnly={!!lockText} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
        </label>
        {lockText && <p className="note wide">{lockText}</p>}
        <label>Priority<PrioSelect v={priority} set={setPriority} name="te-prio" /></label>
        {withNote && <label className="wide">Note (optional)<textarea name="te-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      </div>
      <div className="row end gap">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" name="te-save" disabled={pending || !text.trim()} onClick={save}>Save</button>
      </div>
    </Modal>
  );
}

/** Sort by priority (default) or keep the order tasks were added; remembered on this device. */
export function useTaskSort(place: string): [TaskSort, (v: TaskSort) => void] {
  const k = 'tasksort:' + place;
  const [v, setV] = useState<TaskSort>('priority');
  useEffect(() => { try { const s = localStorage.getItem(k); if (s === 'priority' || s === 'added') setV(s); } catch { /* ignore */ } }, [k]);
  return [v, (x) => { setV(x); try { localStorage.setItem(k, x); } catch { /* ignore */ } }];
}

export function SortSelect({ v, set }: { v: TaskSort; set: (v: TaskSort) => void }) {
  return (
    <select className="sort-sel" name="task-sort" aria-label="Sort tasks" value={v} onChange={(e) => set(e.target.value === 'added' ? 'added' : 'priority')}>
      <option value="priority">Sort: Priority</option>
      <option value="added">Sort: Order added</option>
    </select>
  );
}

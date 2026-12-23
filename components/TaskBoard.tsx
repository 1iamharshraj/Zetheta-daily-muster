'use client';
import { useEffect, useState } from 'react';
import { Avatar } from './ui';
import { TaskExtras } from './TaskExtras';
import { TSTAT } from '@/lib/constants';
import type { Task, TaskStatus } from '@/lib/db/schema';
import { sortTasks, type TaskSort } from '@/lib/tasks';
import { EditBtn, PrioChip } from './TaskEdit';

export type TaskView = 'list' | 'board';

/** List or Board, remembered on this device per place (home, team). */
export function useTaskView(place: string): [TaskView, (v: TaskView) => void] {
  const k = 'taskview:' + place;
  const [v, setV] = useState<TaskView>('list');
  useEffect(() => { try { const s = localStorage.getItem(k); if (s === 'board' || s === 'list') setV(s); } catch { /* ignore */ } }, [k]);
  return [v, (x) => { setV(x); try { localStorage.setItem(k, x); } catch { /* ignore */ } }];
}

export function ViewSwitch({ v, set }: { v: TaskView; set: (v: TaskView) => void }) {
  return (
    <div className="vsw" role="radiogroup" aria-label="Task view">
      {(['list', 'board'] as TaskView[]).map((x) => (
        <button key={x} type="button" role="radio" aria-checked={v === x} className={v === x ? 'on' : ''} onClick={() => set(x)}>{x === 'list' ? 'List' : 'Board'}</button>
      ))}
    </div>
  );
}

export const COLS: { k: TaskStatus; l: string }[] = [
  { k: 'todo', l: 'To do' }, { k: 'doing', l: 'In progress' }, { k: 'hold', l: 'On hold' }, { k: 'blocked', l: 'Blocked' }, { k: 'done', l: 'Done' },
];

export type BoardCard = {
  key: string; task: Task;
  who?: { name: string; photo: string | null };
  /** Small label under the text, e.g. "from Suketu". */
  sub?: string;
};

/**
 * Kanban board: one column per status. Drag a card to another column, or change its status from the menu
 * on the card (phones and keyboards). Finished tasks sit in Done; unfinished ones stay where they are and carry over.
 */
export function TaskBoard({ cards, onMove, onEdit, readOnly, sort = 'priority', empty = 'Nothing here' }: {
  cards: BoardCard[]; onMove?: (c: BoardCard, s: TaskStatus) => void; onEdit?: (c: BoardCard) => void; readOnly?: boolean; sort?: TaskSort; empty?: string;
}) {
  // Optimistic: show the move at once; the server refresh then confirms it.
  const [moved, setMoved] = useState<Record<string, TaskStatus>>({});
  const [over, setOver] = useState<TaskStatus | null>(null);
  useEffect(() => { setMoved({}); }, [cards]);
  const st = (c: BoardCard) => moved[c.key] || c.task.status;
  const move = (c: BoardCard, s: TaskStatus) => {
    if (readOnly || !onMove || st(c) === s) return;
    setMoved((m) => ({ ...m, [c.key]: s }));
    onMove(c, s);
  };
  return (
    <div className="kanban" role="list" aria-label="Task board">
      {COLS.map((col) => {
        // Highest priority at the top of each column.
        const list = sortTasks(cards.filter((c) => st(c) === col.k).map((c) => ({ ...c, priority: c.task.priority })), sort);
        return (
          <section key={col.k} className={`kcol k-${col.k}${over === col.k ? ' over' : ''}`} role="listitem" aria-label={`${col.l}: ${list.length}`}
            onDragOver={(e) => { if (readOnly) return; e.preventDefault(); setOver(col.k); }}
            onDragLeave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); setOver(null); const c = cards.find((x) => x.key === e.dataTransfer.getData('text/plain')); if (c) move(c, col.k); }}>
            <h4><span className={'kdot ' + TSTAT[col.k].c} />{col.l}<span className="kn">{list.length}</span></h4>
            <div className="kcards">
              {list.map((c) => (
                <article key={c.key} className={'kcard s-' + st(c)} draggable={!readOnly}
                  onDragStart={(e) => { e.dataTransfer.setData('text/plain', c.key); e.dataTransfer.effectAllowed = 'move'; }}>
                  {c.who && <div className="kwho"><Avatar name={c.who.name} photo={c.who.photo} /><b>{c.who.name}</b></div>}
                  <div className="ktx"><PrioChip p={c.task.priority} /> {c.task.text}{onEdit && <EditBtn onClick={() => onEdit(c)} label={`Edit ${c.task.text}`} />}</div>
                  {(c.sub || c.task.carried) && <div className="ksub">{[c.task.carried ? 'carried over' : '', c.sub].filter(Boolean).join(' · ')}</div>}
                  <TaskExtras x={c.task} />
                  {!readOnly && (
                    <select className={'stsel s-' + st(c)} aria-label={`Status of ${c.task.text}`} value={st(c)} onChange={(e) => move(c, e.target.value as TaskStatus)}>
                      {COLS.map((x) => <option key={x.k} value={x.k}>{TSTAT[x.k].l}</option>)}
                    </select>
                  )}
                </article>
              ))}
              {!list.length && <p className="kempty">{empty}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

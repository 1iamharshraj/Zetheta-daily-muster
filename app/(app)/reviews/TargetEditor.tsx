'use client';
import { useState } from 'react';
import { Bar, Chip, useAction } from '@/components/ui';
import { addTarget, deleteTarget } from '@/app/actions/week';
import { METRICS } from '@/lib/constants';

type T = { id: string; text: string; metric: string | null; goal: number; cur: number };

/** HR sets a person's weekly targets right on their review card. */
export function TargetEditor({ personId, name, w, targets, metrics }: { personId: number; name: string; w: string; targets: T[]; metrics: string[] }) {
  const [text, setText] = useState('');
  const [metric, setMetric] = useState('');
  const [goal, setGoal] = useState(5);
  const [adding, setAdding] = useState(false);
  const { run, pending } = useAction();
  const add = () => run(() => addTarget(personId, w, text, metric || null, goal), () => { setText(''); setGoal(5); setMetric(''); });
  return (
    <div className="tedit">
      {targets.length ? targets.map((x) => {
        const g = Math.max(1, +x.goal || 1);
        return (
          <div key={x.id}>
            <div className="kv"><span>{x.text}{x.metric && <> <Chip c="info">Auto · {METRICS[x.metric] || x.metric}</Chip></>}</span>
              <span className="row gap">{x.cur}/{g}<button className="x" disabled={pending} aria-label={`Remove target ${x.text}`} onClick={() => run(() => deleteTarget(personId, w, x.id))}>×</button></span></div>
            <Bar v={Math.min(x.cur, g)} max={g} />
          </div>
        );
      }) : <p className="note">No targets set for {name} this week.</p>}
      {adding ? (
        <div className="form tform">
          <label className="wide">Target<input type="text" maxLength={160} value={text} placeholder="e.g. Book 5 employer demos" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} autoFocus /></label>
          <label>Track using<select value={metric} onChange={(e) => setMetric(e.target.value)}>
            <option value="">+ / − (manual)</option>{metrics.filter((m) => METRICS[m]).map((m) => <option key={m} value={m}>{METRICS[m]}</option>)}</select></label>
          <label>Goal<input type="number" min={1} value={goal} onChange={(e) => setGoal(+e.target.value)} /></label>
          <div className="row end gap wide"><button className="link" onClick={() => setAdding(false)}>Done</button><button className="btn primary sm" disabled={pending || !text.trim()} onClick={add}>Add target</button></div>
        </div>
      ) : <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding(true)}>+ Set a target</button>}
    </div>
  );
}

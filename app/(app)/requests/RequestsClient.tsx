'use client';
import { useState } from 'react';
import { Chip, Modal, useAction } from '@/components/ui';
import { requestWork, acceptRequest, declineRequest, cancelRequest } from '@/app/actions/requests';
import { TSTAT } from '@/lib/constants';
import { addD, fmtShort } from '@/lib/time';
import type { TaskStatus } from '@/lib/db/schema';

export type Req = {
  id: number; incoming: boolean; from: string; to: string; text: string; note: string; wantedBy: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled'; reply: string | null; taskDate: string | null; taskStatus: string | null;
};

const when = (k: string, today: string) => (k === today ? 'today' : fmtShort(k));

function StatusChip({ r }: { r: Req }) {
  if (r.status === 'pending') return <Chip c="warn">Waiting</Chip>;
  if (r.status === 'declined') return <Chip c="bad">Declined</Chip>;
  if (r.status === 'cancelled') return <Chip c="mute">Withdrawn</Chip>;
  const ts = r.taskStatus as TaskStatus | 'removed' | null;
  if (ts && ts !== 'removed' && TSTAT[ts]) return <Chip c={TSTAT[ts].c}>Accepted · {TSTAT[ts].l}</Chip>;
  return <Chip c="ok">Accepted</Chip>;
}

function Incoming({ r, today }: { r: Req; today: string }) {
  const [declining, setDeclining] = useState(false);
  const [reply, setReply] = useState('');
  const { run, pending } = useAction();
  return (
    <li className="req">
      <div className="req-main">
        <b>{r.text}</b>
        <small className="muted">from {r.from} · wanted by {when(r.wantedBy, today)}{r.wantedBy < today && r.status === 'pending' ? ' (overdue)' : ''}</small>
        {r.note && <div className="quote">{r.note}</div>}
        {r.reply && <small className="muted">Your reply: {r.reply}</small>}
      </div>
      <div className="req-act">
        {r.status === 'pending' ? (declining ? (
          <div className="row gap wrap">
            <input type="text" maxLength={300} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Why? e.g. Fully booked this week" aria-label="Reason for declining" autoFocus />
            <button className="btn sm" disabled={pending} onClick={() => run(() => declineRequest(r.id, reply))}>Send</button>
            <button className="link" onClick={() => setDeclining(false)}>Back</button>
          </div>
        ) : (
          <div className="row gap">
            <button className="btn primary sm" disabled={pending} onClick={() => run(() => acceptRequest(r.id))}>Accept</button>
            <button className="btn sm" disabled={pending} onClick={() => setDeclining(true)}>Decline</button>
          </div>
        )) : <StatusChip r={r} />}
      </div>
    </li>
  );
}

function Outgoing({ r, today }: { r: Req; today: string }) {
  const { run, pending } = useAction();
  return (
    <li className="req">
      <div className="req-main">
        <b>{r.text}</b>
        <small className="muted">to {r.to} · wanted by {when(r.wantedBy, today)}{r.taskDate ? ` · on their list for ${when(r.taskDate, today)}` : ''}</small>
        {r.reply && <small className="muted">{r.to}: {r.reply}</small>}
      </div>
      <div className="req-act row gap">
        <StatusChip r={r} />
        {r.status === 'pending' && <button className="link" disabled={pending} onClick={() => run(() => cancelRequest(r.id))}>Withdraw</button>}
      </div>
    </li>
  );
}

export function RequestsClient({ reqs, team, today }: { reqs: Req[]; team: { id: number; name: string; role: string }[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [by, setBy] = useState(today);
  const [note, setNote] = useState('');
  const { run, pending } = useAction();
  const incoming = reqs.filter((r) => r.incoming);
  const outgoing = reqs.filter((r) => !r.incoming);
  const waiting = incoming.filter((r) => r.status === 'pending');
  return (
    <>
      <div className="toolbar">
        <div><h2>Requests</h2><p className="muted">Ask a teammate for something you need, and answer what others ask of you.</p></div>
        <button className="btn primary" onClick={() => setOpen(true)}>+ Request work</button>
      </div>
      <div className="two" style={{ alignItems: 'start' }}>
        <section className="card" id="incoming">
          <div className="sec-h"><h3>Asked of you</h3>{waiting.length ? <Chip c="warn">{waiting.length} waiting</Chip> : <span className="count">all answered</span>}</div>
          {incoming.length ? <ul className="reqs">{[...waiting, ...incoming.filter((r) => r.status !== 'pending')].map((r) => <Incoming key={r.id} r={r} today={today} />)}</ul>
            : <p className="hint">Nobody has asked you for anything yet. Accepted requests go straight onto your task list.</p>}
        </section>
        <section className="card" id="outgoing">
          <div className="sec-h"><h3>You asked</h3><span className="count">{outgoing.filter((r) => r.status === 'pending').length} waiting</span></div>
          {outgoing.length ? <ul className="reqs">{outgoing.map((r) => <Outgoing key={r.id} r={r} today={today} />)}</ul>
            : <p className="hint">Need something from a colleague? Tap “Request work”. You’ll see when they accept it and how it’s going.</p>}
        </section>
      </div>
      {open && (
        <Modal title="Request work from a teammate" onClose={() => setOpen(false)}>
          <div className="form">
            <label className="wide">Who<select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Pick a teammate…</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role ? ` · ${p.role}` : ''}</option>)}</select></label>
            <label className="wide">What do you need?<input type="text" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Updated demo deck for the HDFC call" /></label>
            <label>Needed by<input type="date" min={today} max={addD(today, 90)} value={by} onChange={(e) => setBy(e.target.value)} /></label>
            <label className="wide">Details <span className="muted">(optional)</span><textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Context, links, format…" /></label>
          </div>
          <div className="row end gap">
            <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn primary" disabled={pending || !to || !text.trim()} onClick={() => run(() => requestWork(+to, text, by, note), () => { setOpen(false); setTo(''); setText(''); setNote(''); setBy(today); })}>Send request</button>
          </div>
        </Modal>
      )}
    </>
  );
}

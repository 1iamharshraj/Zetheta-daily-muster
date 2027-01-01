'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Avatar, Chip, useAction } from '@/components/ui';
import { decideLeave, decideEdit, markAbsenceLeave } from '@/app/actions/hr';
import { fmtShort } from '@/lib/time';
import type { LeaveReq, EditRow, Absence, Upcoming } from '@/lib/hrqueue';

const Empty = ({ t, s }: { t: string; s: string }) => (
  <div className="empty-ok" role="status"><span className="eo-dot" aria-hidden>✓</span><div><b>{t}</b><small>{s}</small></div></div>
);

function Request({ r }: { r: LeaveReq }) {
  const [c, setC] = useState('');
  const { run, pending } = useAction();
  const when = `${fmtShort(r.from)}${r.n > 1 ? ` – ${fmtShort(r.to)}` : ''}`;
  return (
    <li className="qrow">
      <Avatar name={r.name} photo={r.photo} size="sm" />
      <div className="q-main">
        <div className="q-top"><Link href={`/team/${r.personId}?m=${r.from.slice(0, 7)}`} className="q-name">{r.name}</Link>
          <Chip c={r.planned ? 'info' : 'bad'}>{r.planned ? 'Planned' : 'Unplanned'}</Chip></div>
        <div className="q-when">{when} <span className="muted">· {r.n > 1 ? `${r.n} working days` : r.half ? 'Half day' : 'Full day'} · {r.kind}</span></div>
        {r.reason && <p className="q-note">{r.reason}</p>}
      </div>
      <div className="q-act">
        <input className="q-c" type="text" maxLength={300} placeholder="Comment (optional)" value={c} onChange={(e) => setC(e.target.value)} aria-label={`Comment for ${r.name}`} />
        <button className="btn primary sm" disabled={pending} onClick={() => run(() => decideLeave(r.ids, true, c))}>Approve</button>
        <button className="btn sm" disabled={pending} onClick={() => run(() => decideLeave(r.ids, false, c))}>Reject</button>
      </div>
    </li>
  );
}

export function LeaveRequests({ requests }: { requests: LeaveReq[] }) {
  return (
    <section className="card" id="requests"><div className="sec-h"><h3>Waiting for a decision</h3><span className="count">{requests.length ? `${requests.length} waiting · soonest first` : 'all decided'}</span></div>
      {requests.length ? <ul className="qlist">{requests.map((r) => <Request key={r.ids.join(',')} r={r} />)}</ul>
        : <Empty t="No leave waiting for a decision" s="New requests show up here, with a count in the menu and a notification." />}
    </section>
  );
}

export function EditsList({ edits }: { edits: EditRow[] }) {
  const { run, pending } = useAction();
  return (
    <section className="card" id="edits"><div className="sec-h"><h3>Waiting for review</h3><span className="count">{edits.length ? `${edits.length} waiting · Reject puts back what was there before` : 'all reviewed'}</span></div>
      {edits.length ? <ul className="qlist">{edits.map((x) => (
        <li key={x.personId + x.k} className="qrow"><Avatar name={x.name} photo={x.photo} size="sm" />
          <div className="q-main">
            <div className="q-top"><Link href={`/team/${x.personId}?m=${x.k.slice(0, 7)}`} className="q-name">{x.name}</Link></div>
            <div className="q-when">{fmtShort(x.k)} <span className="muted">· past-day edit</span></div>
            {x.reason && <p className="q-note">{x.reason}</p>}
          </div>
          <div className="q-act">
            <Link className="btn sm" href={`/team/${x.personId}?m=${x.k.slice(0, 7)}`}>See the day</Link>
            <button className="btn primary sm" disabled={pending} onClick={() => run(() => decideEdit(x.personId, x.k, true))}>Accept</button>
            <button className="btn sm" disabled={pending} onClick={() => run(() => decideEdit(x.personId, x.k, false))}>Reject</button>
          </div>
        </li>
      ))}</ul> : <Empty t="No attendance edits to review" s="When someone changes a past day’s times, it waits here for you." />}
    </section>
  );
}

export function UpcomingList({ upcoming }: { upcoming: Upcoming[] }) {
  return (
    <section className="card"><div className="sec-h"><h3>Upcoming leave</h3><span className="count">approved · next 60 days</span></div>
      {upcoming.length ? <ul className="pulse">{upcoming.map((x) => (
        <li key={x.id} className="pr"><Avatar name={x.name} photo={x.photo} size="sm" />
          <span className="pn"><b>{x.name}</b><small>{fmtShort(x.k)} · {x.half ? 'Half day' : 'Full day'} · {x.kind}{x.reason ? ' · ' + x.reason : ''}</small></span>
          <span className="pr-r"><Chip c={x.planned ? 'info' : 'bad'}>{x.planned ? 'Planned' : 'Unplanned'}</Chip></span><span />
        </li>
      ))}</ul> : <p className="hint">No approved leave in the next 60 days.</p>}
    </section>
  );
}

export function AbsenceList({ absences }: { absences: Absence[] }) {
  const { run, pending } = useAction();
  const [all, setAll] = useState(false);
  return (
    <section className="card"><div className="sec-h"><h3>Unplanned leave &amp; absences</h3><span className="count">last 30 days · newest first</span></div>
      {absences.length ? (<>
        <ul className="pulse">{(all ? absences : absences.slice(0, 15)).map((x) => (
          <li key={x.personId + x.k} className="pr"><Avatar name={x.name} photo={x.photo} size="sm" />
            <span className="pn"><b>{x.name}</b><small>{fmtShort(x.k)} · {x.label}</small></span>
            <span className="pr-r">
              <Chip c="bad">{x.kind === 'absent' ? 'Absent' : 'Unplanned'}</Chip>
              {x.kind === 'absent' && <button className="btn sm" disabled={pending} onClick={() => run(() => markAbsenceLeave(x.personId, x.k, true))}>Mark approved leave</button>}
            </span><span />
          </li>
        ))}</ul>
        {absences.length > 15 && !all && <button className="btn sm" onClick={() => setAll(true)}>Show all {absences.length}</button>}
      </>) : <p className="hint">Nothing unplanned in the last 30 days.</p>}
    </section>
  );
}

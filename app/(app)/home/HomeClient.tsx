'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Topbar } from '@/components/Shell';
import { Icon } from '@/components/Icon';
import { Bar, Chip, Modal, PBar, useAction } from '@/components/ui';
import { LeaveModal } from '@/components/LeaveModal';
import { PracticeNote } from '@/components/PracticeNote';
import { MemeHost, showMeme, useClockInMeme } from '@/components/Memes';
import { TaskExtras } from '@/components/TaskExtras';
import { NotifyNudge } from '@/components/TaskReminders';
import { BirthdayCelebration, TreeArt } from '@/components/Celebrate';
import { TaskBoard, useTaskView, ViewSwitch } from '@/components/TaskBoard';
import type { Festival } from '@/lib/festival';
import { EditBtn, PrioChip, PrioSelect, SortSelect, TaskEditModal, useTaskSort } from '@/components/TaskEdit';
import { DEFAULT_PRIORITY, sortTasks } from '@/lib/tasks';
import type { Priority } from '@/lib/db/schema';
import { clockIn, clockOut, saveSummary, addTask, editTask, setTaskStatus, deleteTask, carryOver, setBlocker, resolveBlocker } from '@/app/actions/day';
import { TSTAT, modeLabel } from '@/lib/constants';
import { fmtLong, fmtShort, hm2m, hrs, kd, m2label, minsOf, num, tLabel, TZ } from '@/lib/time';
import type { Settings } from '@/lib/settings';
import type { Mode, Task, TaskStatus } from '@/lib/db/schema';

type D = {
  first: string; empNo: string; role: string; type: 'hybrid' | 'remote' | 'part'; metrics: string[];
  bday: { mine: boolean; others: string[] };
  fest: Festival | null;
  s: Settings; today: string; serverNow: number; nowMins: number; tag: string;
  /** Days since the previous clock-in (0 if none). */
  awayDays: number;
  /** Set on weekly offs and holidays: what today is, and the next working day. */
  off: { what: string; next: string } | null;
  rec: null | {
    mode: Mode | null; intent: Mode | null; checkInAt: string | null; checkOutAt: string | null; meetingNote: string | null;
    plan: Task[]; eod: string | null; metrics: Record<string, number>; blocker: { text: string; resolved?: boolean } | null;
    spot: 'yes' | 'no' | null; lateStatus: string | null; lateMins: number | null; lateExcused: boolean;
  };
  leave: null | { half: boolean; status: string; planned: boolean };
  carry: { from: string | null; count: number };
  goals: { pct: number | null; comment: string; items: { text: string; done: number; goal: number }[] };
  glance: { totalMarks: number; halfDays: number; balance: number; split: string; lwp: number; office: number; worked: number; hours: number };
  coming: { k: string; name: string; sub: string }[];
  profilePct: number;
  selfTasks: boolean;
  requestsWaiting: number;
};

const fTS = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });

/** Server-corrected clock that ticks every second. */
function useNow(serverNow: number) {
  const skew = useMemo(() => serverNow - Date.now(), [serverNow]);
  const [n, setN] = useState(() => new Date(serverNow));
  useEffect(() => { const id = setInterval(() => setN(new Date(Date.now() + skew)), 1000); return () => clearInterval(id); }, [skew]);
  return { now: n, skew };
}

function HeroArt({ hr }: { hr: number }) {
  if (hr >= 6 && hr < 17) {
    return (
      <div className="hello-art" aria-hidden="true"><svg viewBox="0 0 120 120">
        <g className="sunray" stroke="#FFD27A" strokeWidth="4" strokeLinecap="round" opacity=".9">
          {Array.from({ length: 12 }, (_, i) => { const a = (i * 30 * Math.PI) / 180; const r = (n: number) => Math.round(n * 100) / 100; return <line key={i} x1={r(60 + Math.cos(a) * 34)} y1={r(60 + Math.sin(a) * 34)} x2={r(60 + Math.cos(a) * 48)} y2={r(60 + Math.sin(a) * 48)} />; })}
        </g>
        <circle cx="60" cy="60" r="24" fill="#FAA719" /><circle cx="60" cy="60" r="24" fill="url(#sg)" />
        <defs><radialGradient id="sg" cx=".35" cy=".35"><stop offset="0" stopColor="#FFE3A3" /><stop offset="1" stopColor="#F47625" stopOpacity=".2" /></radialGradient></defs>
      </svg></div>
    );
  }
  return (
    <div className="hello-art" aria-hidden="true"><svg viewBox="0 0 120 120">
      <path d="M74 26a34 34 0 1 0 20 52A28 28 0 0 1 74 26z" fill="#FFE3A3" />
      <circle className="twinkle" cx="28" cy="30" r="2.6" fill="#fff" /><circle className="twinkle" cx="100" cy="22" r="2" fill="#fff" /><circle className="twinkle" cx="20" cy="86" r="2.2" fill="#fff" />
    </svg></div>
  );
}

export function HomeClient({ d }: { d: D }) {
  const { s, rec, today } = d;
  const { now } = useNow(d.serverNow);
  const { run, pending, toast } = useAction();
  const router = useRouter();
  const fun = s.memes !== false;
  // On your birthday the greeting is the only pop-up.
  useClockInMeme(fun && !d.bday.mine, today, s.officeStart, +s.graceMin, rec?.checkInAt ? rec : null, d.awayDays);
  const modes: Mode[] = d.type === 'remote' ? ['remote', 'office', 'meeting'] : ['office', 'wfh', 'meeting'];
  const [note, setNote] = useState(rec?.meetingNote || '');
  const [ask, setAsk] = useState(false); // "Where are you working today?" pop-up
  const [wrap, setWrap] = useState(false);
  const [leave, setLeave] = useState(false);
  const [blk, setBlk] = useState(false);
  const noteRef = useRef<HTMLInputElement>(null);
  const fullLeave = !!(d.leave && !d.leave.half);
  const nowM = minsOf(now), hr = Math.floor(nowM / 60);
  const hi = d.bday.mine ? 'Happy birthday' : d.fest ? d.fest.greet : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';

  // Clock in always asks where you are (nothing pre-picked), so nobody lands on Office or Remote by mistake.
  const doClockIn = () => setAsk(true);
  const clockInAs = (mode: Mode) => {
    if (mode === 'meeting' && !note.trim()) { noteRef.current?.focus(); toast('Say where the meeting or event is, then tap Clock in.'); return; }
    run(() => clockIn(mode, note), () => setTimeout(() => { document.getElementById('sec-tasks')?.scrollIntoView({ block: 'start' }); document.getElementById('newtask')?.focus({ preventScroll: true }); setAsk(false); }, 350));
  };

  let cta: React.ReactNode = null;
  if (!fullLeave) {
    if (!rec?.checkInAt && d.off) cta = null;
    else if (!rec?.checkInAt) cta = <button className="btn primary sm" onClick={doClockIn} disabled={pending}><Icon n="clock" /> Clock in</button>;
    else if (!rec.checkOutAt) cta = <button className="btn sm out" onClick={() => setWrap(true)}><Icon n="clock" /> Clock out</button>;
    else cta = <button className="btn sm" onClick={() => setLeave(true)}>Apply leave</button>;
  }

  return (
    <>
      <Topbar title="Home">{cta}</Topbar>
      <main id="app" className="anim">
        <section className="hello">
          <div><h2>{hi}, {d.first}{d.bday.mine ? ' 🎂' : ''}</h2><p className="hrole">{d.empNo}{d.role ? ' · ' + d.role : ''}</p></div>
          <span className="chip">{fmtLong(today)}{d.tag ? ' · ' + d.tag : ''}</span>
          {d.fest?.id === 'christmas' ? <TreeArt /> : <HeroArt hr={hr} />}
        </section>
        <PracticeNote goLive={d.s.goLive} today={today} />
        {d.bday.mine && <BirthdayCelebration name={d.first} today={today} />}
        {d.bday.others.length > 0 && (
          <div className="homeband bday-band"><span>🎂 It’s {listNames(d.bday.others)}’s birthday today. Send your wishes!</span></div>
        )}
        {d.requestsWaiting > 0 && (
          <Link className="homeband" href="/requests#incoming"><span>{d.requestsWaiting} teammate request{d.requestsWaiting > 1 ? 's' : ''} waiting for your answer</span><span>Review →</span></Link>
        )}
        <div className="quick">
          <Link className="qa" href="/attendance"><Icon n="cal" /><span>My attendance</span></Link>
          <a className="qa" href="#" onClick={(e) => { e.preventDefault(); setLeave(true); }}><Icon n="leave" /><span>Apply leave</span></a>
          <Link className="qa" href="/goals"><Icon n="goal" /><span>Weekly goals</span></Link>
          <Link className="qa" href="/rules"><Icon n="book" /><span>Rules</span></Link>
        </div>
        <div className="home">
          <div className="a-clock">
            <ClockCard d={d} now={now} onClockIn={doClockIn} onWrap={() => setWrap(true)} pending={pending} />
          </div>
          <div className="a-main">
            {!fullLeave && <TasksCard d={d} nowM={nowM} />}
            <GoalsMini d={d} />
          </div>
          <div className="a-side">
            {d.profilePct < 100 && (
              <button type="button" className="card flagbtn" onClick={() => router.push('/profile')}>
                <Icon n="user" /><span><b>Your profile is {d.profilePct}% complete</b><PBar pct={d.profilePct} /><small>Needed for the statutory register of employees. Takes 2 minutes.</small></span>
              </button>
            )}
            {!fullLeave && (rec?.blocker?.text && !rec.blocker.resolved ? (
              <section className="card">
                <div className="sec-h"><h3><Icon n="flag" /> Your blocker</h3></div>
                <div className="blocker">{rec.blocker.text}</div>
                <p className="hint">The senior can see this.</p>
                <div className="row gap"><button className="btn sm" onClick={() => run(resolveBlocker)}>Mark resolved</button><button className="btn sm" onClick={() => setBlk(true)}>Edit</button></div>
              </section>
            ) : (
              <button type="button" className="card flagbtn" onClick={() => setBlk(true)}>
                <Icon n="flag" /><span><b>Stuck on something?</b><small>Flag a blocker and the senior sees it right away.</small></span>
              </button>
            ))}
            <Glance d={d} />
            <section className="card">
              <div className="sec-h"><h3>Coming up</h3></div>
              {d.coming.length ? (
                <ul className="upc">{d.coming.map((c) => (
                  <li key={c.k + c.name}><span className="dbadge"><b>{+c.k.slice(8)}</b><small>{kd(c.k).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'short' })}</small></span>
                    <span><b>{c.name}</b><small>{fmtShort(c.k)} · {c.sub}</small></span></li>
                ))}</ul>
              ) : (<><p className="hint">No holidays or leave coming up.</p><button className="btn" onClick={() => setLeave(true)}>Apply leave</button></>)}
            </section>
          </div>
        </div>
        {fun && <MemeHost />}
      </main>
      {ask && <ClockInModal d={d} now={now} modes={modes} note={note} setNote={setNote} noteRef={noteRef} pending={pending} onPick={clockInAs} onClose={() => setAsk(false)} />}
      {wrap && <WrapModal d={d} onClose={() => setWrap(false)} />}
      {leave && <LeaveModal s={s} today={today} onClose={() => setLeave(false)} goToLeave />}
      {blk && <BlockerModal initial={rec?.blocker && !rec.blocker.resolved ? rec.blocker.text : ''} onClose={() => setBlk(false)} />}
    </>
  );
}

const listNames = (a: string[]) => (a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

function lateChip(d: D) {
  const r = d.rec!;
  if (d.type === 'part') return null;
  if ((r.lateStatus === 'late' || r.lateStatus === 'severe') && r.lateExcused) return <Chip c="info">Late · excused</Chip>;
  if (r.lateStatus === 'severe') return <Chip c="bad">Late {r.lateMins} min · half day</Chip>;
  if (r.lateStatus === 'late') return <Chip c="warn">Late {r.lateMins} min</Chip>;
  return <Chip c="ok">On time</Chip>;
}
const spotChip = (sp: string | null) => (sp === 'yes' ? <Chip c="ok">Spot check: in office</Chip> : sp === 'no' ? <Chip c="bad">Spot check: not in office</Chip> : null);

const MODE_PICK: Record<Mode, { l: string; sub: string; ic: string }> = {
  office: { l: 'Office', sub: 'I’m at the office', ic: '🏢' },
  remote: { l: 'Remote', sub: 'Working remotely today', ic: '🌐' },
  wfh: { l: 'Work from home', sub: 'Working from home today', ic: '🏠' },
  meeting: { l: 'Meeting / Event', sub: 'Out at a meeting, demo or event', ic: '🤝' },
};

function ClockInModal({ d, now, modes, note, setNote, noteRef, pending, onPick, onClose }: {
  d: D; now: Date; modes: Mode[]; note: string; setNote: (v: string) => void; noteRef: React.RefObject<HTMLInputElement | null>;
  pending: boolean; onPick: (m: Mode) => void; onClose: () => void;
}) {
  const [meet, setMeet] = useState(false);
  const st = hm2m(d.s.officeStart), ge = st + +d.s.graceMin, m = minsOf(now);
  return (
    <Modal title="Where are you working today?" onClose={onClose}>
      <div className="pickmode" role="group" aria-label="Where are you working today?">
        {modes.map((x) => (
          <button key={x} type="button" name="pick-mode" data-mode={x} className={'pm' + (meet && x === 'meeting' ? ' on' : '')} disabled={pending}
            onClick={() => { if (x === 'meeting') { setMeet(true); setTimeout(() => noteRef.current?.focus(), 30); } else onPick(x); }}>
            <span className="pm-ic" aria-hidden>{MODE_PICK[x].ic}</span><b>{MODE_PICK[x].l}</b><small>{MODE_PICK[x].sub}</small>
          </button>
        ))}
      </div>
      {meet && (
        <div className="pm-meet">
          <input ref={noteRef} type="text" name="meeting-note" maxLength={120} placeholder="Where and with whom? e.g. Demo at KJSIM with the TPO" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onPick('meeting')} />
          <button className="btn primary" name="meeting-go" disabled={pending} onClick={() => onPick('meeting')}>{pending ? 'Clocking in…' : 'Clock in · Meeting'}</button>
        </div>
      )}
      <p className={'cl-hint' + (d.type !== 'part' && m > ge ? ' late' : '')}>
        {d.type === 'part' ? 'Part-time: clock in on the days you work.' : m <= ge ? `On time if you clock in before ${m2label(ge)}. No late mark for meetings and events.` : `Clocking in now counts as late (+${m - st} min), except for meetings and events.`}
      </p>
    </Modal>
  );
}

function ClockCard({ d, now, onClockIn, onWrap, pending }: {
  d: D; now: Date; onClockIn: () => void; onWrap: () => void; pending: boolean;
}) {
  const { s, rec } = d;
  const st = hm2m(s.officeStart), ge = st + +s.graceMin, eb = hm2m(s.eodBy);
  if (d.leave && !d.leave.half) {
    return (
      <section className="card clock"><div className="eyebrow">Today</div><div className="big-state">You’re on leave</div>
        <div className="row center">{d.leave.status === 'pending' ? <Chip c="mute">Awaiting HR approval</Chip> : <Chip c={d.leave.planned ? 'info' : 'bad'}>{d.leave.planned ? 'Planned leave' : 'Unplanned leave'}</Chip>}</div>
        <p className="cl-hint">Enjoy your day. Nothing to do here.</p></section>
    );
  }
  if (!rec?.checkInAt && d.off) {
    return (
      <section className="card clock" id="sec-checkin"><div className="eyebrow">Today</div><div className="big-state">Day off · {d.off.what}</div>
        <p className="cl-hint">Clock-in is closed on days off. It opens again on <b>{fmtLong(d.off.next)}</b> at {m2label(st)}.</p></section>
    );
  }
  if (!rec?.checkInAt) {
    const m = minsOf(now);
    return (
      <section className="card clock" id="sec-checkin">
        <div className="eyebrow">Work hours · {m2label(st)} – {m2label(eb)}</div>
        <div className="bigclock">{fTS.format(now).toUpperCase()}</div>
        <button className="btn primary xl" onClick={onClockIn} disabled={pending}><Icon n="clock" /> {pending ? 'Clocking in…' : 'Clock in'}</button>
        {d.type === 'part' ? <p className="cl-hint">Part-time: clock in on the days you work.</p>
          : <p className={'cl-hint' + (m > ge ? ' late' : '')}>{m <= ge ? `On time if you clock in before ${m2label(ge)}` : `Clocking in now counts as late (+${m - st} min)`}</p>}
      </section>
    );
  }
  if (!rec.checkOutAt) {
    const sec = Math.max(0, Math.floor((now.getTime() - Date.parse(rec.checkInAt)) / 1000));
    const el = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map((x) => String(x).padStart(2, '0')).join(':');
    const full = Math.max(1, (+s.weeklyHours || 40) / 5);
    return (
      <section className="card clock on" id="sec-checkin">
        <div className="eyebrow">Clocked in · {modeLabel(rec.mode)}</div>
        <div className="bigclock">{el}</div>
        <div className="row gap wrap center"><Chip c="mute">In at {tLabel(rec.checkInAt)}</Chip>{lateChip(d)}{spotChip(rec.spot)}</div>
        {rec.meetingNote && <p className="cl-hint">At: {rec.meetingNote}</p>}
        <div><div className="bar"><i style={{ width: Math.min(100, Math.round((100 * sec) / 3600 / full)) + '%' }} /></div>
          <p className="cl-hint" style={{ marginTop: 4 }}>progress through an {Math.round(full)}-hour day</p></div>
        <button className="btn xl out" onClick={onWrap}><Icon n="clock" /> Clock out</button>
        <p className="cl-hint">You’ll write a 2–3 line summary of your day first.</p>
      </section>
    );
  }
  return (
    <section className="card clock" id="sec-checkin">
      <div className="eyebrow">Day complete</div>
      <div className="bigclock">{hrs((Date.parse(rec.checkOutAt) - Date.parse(rec.checkInAt)) / 36e5)}</div>
      <div className="row gap wrap center"><Chip c="mute">In {tLabel(rec.checkInAt)}</Chip><Chip c="mute">Out {tLabel(rec.checkOutAt)}</Chip>{lateChip(d)}</div>
      <button className="link" style={{ alignSelf: 'center' }} onClick={onWrap}>View or edit today’s summary</button>
    </section>
  );
}

function TasksCard({ d, nowM }: { d: D; nowM: number }) {
  const plan = d.rec?.plan || [];
  const [text, setText] = useState('');
  const { run, pending } = useAction();
  const pb = hm2m(d.s.planBy);
  const cnt: Partial<Record<TaskStatus, number>> = {};
  plan.forEach((x) => { cnt[x.status] = (cnt[x.status] || 0) + 1; });
  const done = cnt.done || 0;
  const [prio, setPrio] = useState<Priority>(DEFAULT_PRIORITY);
  const add = () => { const v = text.trim(); if (!v) return; setText(''); run(() => addTask(v, prio), () => { setPrio(DEFAULT_PRIORITY); document.getElementById('newtask')?.focus(); }); };
  const [view, setView] = useTaskView('home');
  const [sort, setSort] = useTaskSort('home');
  const [editing, setEditing] = useState<Task | null>(null);
  const list = sortTasks(plan, sort);
  const lockOf = (x: Task) => (x.assignedBy ? `${x.assignedByName || 'HR'} assigned this task, so only its priority can be changed here.` : x.requestId ? `${x.requestedByName || 'A teammate'} requested this task, so only its priority can be changed here.` : undefined);
  const setStatus = (x: Task, v: TaskStatus) => run(() => setTaskStatus(x.id, v), () => { if (v === 'done' && x.status !== 'done') showMeme('done', plan.every((y) => y.id === x.id || y.status === 'done') ? 'Every task done today!' : `Done: ${x.text}`); });
  return (
    <section className="card" id="sec-tasks">
      <div className="sec-h"><h3>Today’s tasks</h3>
        {plan.length > 0 && <span className="row gap"><SortSelect v={sort} set={setSort} /><ViewSwitch v={view} set={setView} /></span>}
        {!plan.length ? (d.rec?.checkInAt && nowM > pb ? <Chip c="warn">Overdue · due {m2label(pb)}</Chip> : <Chip c="mute">Plan by {m2label(pb)}</Chip>)
          : <Chip c={done === plan.length ? 'ok' : 'mute'}>{done} of {plan.length} completed</Chip>}
      </div>
      {plan.length ? (<>
        <Bar v={done} max={plan.length} />
        <div className="tsum">{(Object.keys(TSTAT) as TaskStatus[]).filter((k) => cnt[k]).map((k) => <Chip key={k} c={TSTAT[k].c}>{cnt[k]} {TSTAT[k].l.toLowerCase()}</Chip>)}</div>
        {plan.some((x) => x.from && x.status !== 'done') && <NotifyNudge />}
        {view === 'board' ? <TaskBoard cards={list.map((x) => ({ key: x.id, task: x, sub: x.assignedBy ? `from ${x.assignedByName || 'HR'}` : x.requestId ? `requested by ${x.requestedByName}` : undefined }))} onMove={(c, v) => setStatus(c.task, v)} onEdit={(c) => setEditing(c.task)} sort={sort} /> : (
        <div className="ttab" role="table" aria-label="Today’s tasks">
          <div className="trow th" role="row"><span className="tn">#</span><span className="ttx">Task</span><span>Status</span><span /></div>
          {list.map((x, j) => (
            <div key={x.id} className={'trow s-' + x.status}>
              <span className="tn">{j + 1}</span>
              <span className="ttx"><PrioChip p={x.priority} /> {x.text}<EditBtn onClick={() => setEditing(x)} label={`Edit task ${j + 1}`} />{x.carried && <> <em className="carried">carried over</em></>}{x.assignedBy && <> <em className="carried assigned">from {x.assignedByName || 'HR'}</em></>}{x.requestId && <> <em className="carried requested">requested by {x.requestedByName}</em></>}<TaskExtras x={x} /></span>
              <select className={'stsel s-' + x.status} value={x.status} aria-label={`Status of task ${j + 1}`} onChange={(e) => setStatus(x, e.target.value as TaskStatus)}>
                {(Object.keys(TSTAT) as TaskStatus[]).map((k) => <option key={k} value={k}>{TSTAT[k].l}</option>)}
              </select>
              {x.assignedBy || x.requestId ? <span className="x" aria-hidden="true" title={x.assignedBy ? 'Assigned by HR, so it can’t be removed' : 'You accepted this request, so it stays on your list'} /> : <button className="x" onClick={() => run(() => deleteTask(x.id))} aria-label={`Remove task ${j + 1}`}>×</button>}
            </div>
          ))}
        </div>)}
      </>) : <p className="hint">{d.selfTasks ? 'What will you work on today? Add each task below, then keep its status up to date through the day.' : 'Your tasks come from HR and from requests you accept. Nothing assigned for today yet.'}</p>}
      {d.selfTasks && <div className="add">
        <input id="newtask" type="text" maxLength={200} placeholder="Type a task and press Enter" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <PrioSelect v={prio} set={setPrio} name="newtask-prio" />
        <button className="btn primary" onClick={add} disabled={pending}>Add task</button>
      </div>}
      {editing && <TaskEditModal task={editing} lockText={lockOf(editing)} onSave={(v) => editTask(editing.id, v)} onClose={() => setEditing(null)} />}
      {d.carry.count > 0 && !plan.some((x) => x.carried) && (
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => run(carryOver)}>+ Bring {d.carry.count} open task{d.carry.count > 1 ? 's' : ''} from {fmtShort(d.carry.from!)}</button>
      )}
    </section>
  );
}

function GoalsMini({ d }: { d: D }) {
  const g = d.goals;
  return (
    <section className="card">
      <div className="sec-h"><h3>This week’s goals</h3><Link className="btn sm" href="/goals">Open goals</Link></div>
      {g.items.length ? (<>
        <div className="pctrow"><span className="pct">{g.pct}%</span><span className="muted">achieved so far</span></div>
        {g.items.map((x, i) => (<div key={i}><div className="kv"><span>{x.text}</span><span>{x.done}/{x.goal}</span></div><Bar v={Math.min(x.done, x.goal)} max={x.goal} /></div>))}
      </>) : (<>
        <p className="hint">HR hasn’t set your targets for this week yet.</p>
      </>)}
      {g.comment && <div className="quote"><b>Senior:</b> {g.comment}</div>}
    </section>
  );
}

function Glance({ d }: { d: D }) {
  const s = d.s, g = d.glance, router = useRouter();
  if (d.type === 'part') {
    return (
      <section className="card"><div className="sec-h"><h3>This week</h3><Link className="btn sm" href="/attendance">View attendance</Link></div>
        <dl className="stats"><div><dt>Days worked</dt><dd>{g.worked}</dd></div><div><dt>Hours</dt><dd>{Math.round(g.hours)}</dd></div></dl></section>
    );
  }
  const N = Math.max(1, +s.latesPerHalfDay), cur = g.totalMarks % N, od = +s.officeDaysPerWeek;
  return (
    <section className="card"><div className="sec-h"><h3>At a glance</h3><Link className="btn sm" href="/attendance">View attendance</Link></div>
      <dl className="stats">
        <div className={(cur ? 'warnv ' : '') + 'clickable'} onClick={() => router.push('/rules')} title={`Every ${N} late marks in a month cut half a day of leave.`}>
          <dt>Late marks</dt><dd>{g.totalMarks}<span className="lmdots" aria-hidden="true">{Array.from({ length: N }, (_, j) => (j < cur ? '●' : '○')).join('')}</span></dd>
          <small>{g.totalMarks ? `${N - cur} more = half-day cut` : 'this month'}</small></div>
        <div className={(g.lwp ? 'badv ' : '') + 'clickable'} onClick={() => router.push('/leave')}>
          <dt>Leave left</dt><dd>{num(g.balance)}</dd><small>{g.split}{g.lwp ? ' · ' + num(g.lwp) + ' unpaid' : ''}</small></div>
        {d.type === 'hybrid'
          ? <div className={g.office < od ? 'warnv' : ''}><dt>Office days</dt><dd>{g.office}/{od}</dd><small>this week · events count</small></div>
          : <div><dt>Days worked</dt><dd>{g.worked}</dd><small>this week</small></div>}
        <div><dt>Hours</dt><dd>{Math.round(g.hours)}/{s.weeklyHours}</dd><small>this week</small></div>
      </dl>
    </section>
  );
}

function WrapModal({ d, onClose }: { d: D; onClose: () => void }) {
  const rec = d.rec!;
  const plan = rec.plan || [], dn = plan.filter((x) => x.status === 'done').length, out = !!rec.checkOutAt;
  const [sum, setSum] = useState(rec.eod || '');
  const { run, pending } = useAction();
  const ok = sum.trim().length >= 10;
  return (
    <Modal title={out ? 'Today’s summary' : 'Wrap up your day'} onClose={onClose}>
      {plan.length > 0 && <p className="muted">You finished {dn} of {plan.length} tasks today.{dn < plan.length ? ' Unfinished ones can be carried over tomorrow in one tap.' : ''}</p>}
      <label className="fl">What did you get done, and what carries over to tomorrow?
        <textarea rows={5} maxLength={1200} value={sum} onChange={(e) => setSum(e.target.value)} placeholder="e.g. Called 14 employers, booked 2 demos (HDFC Sec, Axis). Pending: MoU draft for Kotak." />
      </label>
      <div className="row end gap wrap">
        <span className="note">{ok ? 'Ready when you are.' : 'Write at least a sentence.'}</span>
        {out ? <button className="btn primary" disabled={pending || !ok} onClick={() => run(() => saveSummary(sum), onClose)}>Save summary</button>
          : <button className="btn primary" disabled={pending || !ok} onClick={() => run(() => clockOut(sum), () => { onClose(); const nm = minsOf(new Date()), eod = hm2m(d.s.eodBy); if (d.type !== 'part' && nm < eod) showMeme('early', `Clocked out before ${m2label(eod)}. Enjoy the evening!`, 'out:' + d.today); else if (nm > eod + 120) showMeme('lateOut', `It’s ${m2label(nm)}. Go home!`, 'out:' + d.today); else showMeme('out', 'Clocked out. See you tomorrow!', 'out:' + d.today); })}>Submit &amp; clock out</button>}
      </div>
    </Modal>
  );
}

function BlockerModal({ initial, onClose }: { initial: string; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const { run, pending } = useAction();
  return (
    <Modal title="Flag a blocker" onClose={onClose}>
      <label className="fl">What’s stopping you, and who or what are you waiting on?
        <textarea rows={4} maxLength={400} value={v} onChange={(e) => setV(e.target.value)} placeholder="e.g. Need the updated demo deck from Shama before the HDFC call." />
      </label>
      <div className="row end gap"><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={pending} onClick={() => run(() => setBlocker(v), () => { onClose(); showMeme('blocker', 'Blocker flagged. Your senior can see it now.'); })}>Flag it</button></div>
    </Modal>
  );
}

'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Chip, useAction } from '@/components/ui';
import { saveHolidays } from '@/app/actions/settings';
import { fixedHolidays, type Holiday } from '@/lib/holidays';
import { dow, fmtMonth, kd } from '@/lib/time';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const daysTo = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function HolidaysClient({ year, today, all, workdays, hr }: { year: number; today: string; all: Holiday[]; workdays: number[]; hr: boolean }) {
  const [edit, setEdit] = useState(false);
  const list = all.filter((h) => h.date.startsWith(String(year)));
  const next = all.find((h) => h.date >= today);
  const onWorkday = list.filter((h) => workdays.includes(dow(h.date))).length;
  const months = [...new Set(list.map((h) => h.date.slice(0, 7)))];
  return (
    <main id="app" className="anim">
      <div className="toolbar">
        <div><h2>Holidays {year}</h2><span className="role">{list.length ? `${list.length} holiday${list.length > 1 ? 's' : ''} · ${onWorkday} on working days` : 'None set yet'}</span></div>
        <div className="row gap">
          <Link className="btn sm" href={`/holidays?y=${year - 1}`}>← {year - 1}</Link>
          <Link className="btn sm" href={`/holidays?y=${year + 1}`}>{year + 1} →</Link>
          {hr && !edit && <button className="btn sm primary" onClick={() => setEdit(true)}>Edit holidays</button>}
        </div>
      </div>
      {next && (
        <section className="card hol-next">
          <span className="dbadge"><b>{+next.date.slice(8)}</b><small>{kd(next.date).toLocaleDateString('en-IN', { timeZone: 'UTC', month: 'short' })}</small></span>
          <span><span className="eyebrow">Next holiday</span><b>{next.name}</b><small>{WD[dow(next.date)]}, {kd(next.date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}</small></span>
          <Chip c="info">{next.date === today ? 'Today' : daysTo(today, next.date) === 1 ? 'Tomorrow' : `in ${daysTo(today, next.date)} days`}</Chip>
        </section>
      )}
      {edit ? <HolidayEditor year={year} all={all} onDone={() => setEdit(false)} /> : list.length ? (
        <section className="card">
          {months.map((m) => (
            <div key={m} className="hol-m">
              <h3>{fmtMonth(m)}</h3>
              <ul className="upc">{list.filter((h) => h.date.startsWith(m)).map((h) => (
                <li key={h.date} className={h.date < today ? 'past' : ''}>
                  <span className="dbadge"><b>{+h.date.slice(8)}</b><small>{WD[dow(h.date)]}</small></span>
                  <span><b>{h.name}</b><small>{workdays.includes(dow(h.date)) ? 'Office closed · no clock-in' : 'Falls on a weekly off'}{h.date < today ? ' · past' : h.date === today ? ' · today' : ''}</small></span>
                </li>
              ))}</ul>
            </div>
          ))}
        </section>
      ) : (
        <section className="card empty-state"><h3>No holidays for {year} yet</h3><p className="muted">{hr ? 'Tap Edit holidays to add them. You can start from the national holidays.' : 'HR adds the holiday list here.'}</p></section>
      )}
      <p className="note">On a holiday, clock-in is closed and nobody is marked absent. Leave isn’t needed for holidays.</p>
    </main>
  );
}

function HolidayEditor({ year, all, onDone }: { year: number; all: Holiday[]; onDone: () => void }) {
  const others = all.filter((h) => !h.date.startsWith(String(year)));
  const [rows, setRows] = useState<(Holiday & { k: string })[]>(() => all.filter((h) => h.date.startsWith(String(year))).map((h) => ({ ...h, k: h.date })));
  const { run, pending, toast } = useAction();
  const set = (i: number, p: Partial<Holiday>) => setRows((o) => o.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const add = () => setRows((o) => [...o, { date: '', name: '', k: 'n' + Date.now() }]);
  const addFixed = () => {
    const have = new Set(rows.map((r) => r.date));
    const extra = fixedHolidays(year).filter((h) => !have.has(h.date));
    if (!extra.length) { toast('The national holidays are already in the list.'); return; }
    setRows((o) => [...o, ...extra.map((h) => ({ ...h, k: h.date }))].sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1));
  };
  return (
    <section className="card" id="hol-edit">
      <div className="sec-h"><h3>Edit holidays for {year}</h3><span className="count">clock-in is closed on these days</span></div>
      <div className="hol-rows">
        {rows.map((r, i) => (
          <div className="hol-row" key={r.k}>
            <input type="date" aria-label="Date" name="hol-date" min={`${year}-01-01`} max={`${year}-12-31`} value={r.date} onChange={(e) => set(i, { date: e.target.value })} />
            <input type="text" aria-label="Holiday name" name="hol-name" maxLength={60} placeholder="e.g. Diwali (Lakshmi Puja)" value={r.name} onChange={(e) => set(i, { name: e.target.value })} />
            <button className="btn sm" aria-label={`Remove ${r.name || 'holiday'}`} onClick={() => setRows((o) => o.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        {!rows.length && <p className="note">No holidays in {year} yet.</p>}
      </div>
      <div className="row gap wrap">
        <button className="btn sm" onClick={add}>+ Add a holiday</button>
        <button className="btn sm" onClick={addFixed}>+ National holidays ({year})</button>
      </div>
      <p className="note">The national holidays button adds Republic Day, Maharashtra Day, Independence Day, Gandhi Jayanti and Christmas. Festivals like Holi, Diwali, Ganesh Chaturthi and Eid change date every year: add them from the official list.</p>
      <div className="row end gap">
        <button className="btn" onClick={onDone}>Cancel</button>
        <button className="btn primary" disabled={pending} onClick={() => {
          if (rows.some((r) => r.date && !r.date.startsWith(String(year)))) { toast(`Keep every date in ${year}. Switch year to edit other years.`); return; }
          run(() => saveHolidays([...others, ...rows.map(({ date, name }) => ({ date, name }))]), onDone);
        }}>Save holidays</button>
      </div>
    </section>
  );
}

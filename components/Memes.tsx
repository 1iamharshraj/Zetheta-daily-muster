'use client';
import { useEffect, useState } from 'react';

/** A bit of fun at a few moments in the day. Shown in a corner card that never blocks anything. */
const MEMES = {
  late15: { src: '/late-15.jpg', alt: 'Kermit: trying to sneak into work 15 minutes late unnoticed' },
  late30: { src: '/late-30.jpg', alt: 'Leaving the house at 8:15 hoping to make it to work by 8:00' },
  done: { src: '/task-done.jpg', alt: 'Success kid' },
  early: { src: '/early-out.jpg', alt: 'SpongeBob: ight imma head out' },
  out: { src: '/clock-out.jpg', alt: 'Grabbing the coat and heading out the door the moment the day ends' },
  lateOut: { src: '/late-out.jpg', alt: 'You’re still here? It’s over! Go home! Go!' },
  blocker: { src: '/blocker.jpg', alt: 'This is fine: a dog sipping coffee in a room on fire' },
  ontime: { src: '/on-time.jpg', alt: 'White Rabbit: whew, right on schedule!' },
  back: { src: '/back.jpg', alt: 'Kid: wait a minute, who are you?' },
} as const;
export type MemeKind = keyof typeof MEMES;
type Pending = { kind: MemeKind; text: string; once?: string };
type W = { __memeShow?: (m: Pending) => void; __memeQ?: Pending[] };

/** Show a meme from anywhere on the page. `once` = at most once per key (e.g. per day).
 *  If the card isn't mounted yet it waits in a queue; if memes are off (no card) nothing shows. */
export function showMeme(kind: MemeKind, text: string, once?: string) {
  if (typeof window === 'undefined') return;
  const w = window as W, m = { kind, text, once };
  if (w.__memeShow) w.__memeShow(m);
  else (w.__memeQ ||= []).push(m);
}

export function MemeHost() {
  const [m, setM] = useState<{ kind: MemeKind; text: string; n: number } | null>(null);
  useEffect(() => {
    const w = window as W;
    const show = (x: Pending) => {
      if (x.once) { if (localStorage.getItem('meme:' + x.once)) return; localStorage.setItem('meme:' + x.once, '1'); }
      setM({ kind: x.kind, text: x.text, n: Date.now() });
    };
    w.__memeShow = show;
    (w.__memeQ || []).splice(0).forEach(show);
    return () => { if (w.__memeShow === show) delete w.__memeShow; };
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setTimeout(() => setM(null), 9000);
    return () => clearTimeout(t);
  }, [m]);
  if (!m) return null;
  const x = MEMES[m.kind];
  return (
    <div className="meme anim" role="status" key={m.n} data-meme={m.kind}>
      <button className="x" aria-label="Close" onClick={() => setM(null)}>×</button>
      <img src={x.src} alt={x.alt} />
      <p>{m.text}</p>
    </div>
  );
}

/** After clocking in: back after 7+ days away gets "who are you?"; 15–30 min late gets one meme, more than 30 another; just inside the grace period, "right on schedule".
 *  Once a day; nothing on exempt (WFH) or excused days. `on` = memes switched on in Settings. */
export function useClockInMeme(on: boolean, date: string, start: string, graceMin: number,
  r: { checkInAt: string | null; lateStatus: string | null; lateMins: number | null; lateExcused: boolean } | null, awayDays = 0) {
  const mins = r?.lateMins || 0;
  const late = !!r && (r.lateStatus === 'late' || r.lateStatus === 'severe') && !r.lateExcused && mins >= 15;
  const inM = r?.checkInAt ? istMin(r.checkInAt) : -1, st = hm(start);
  const close = !!r && r.lateStatus === 'none' && inM > st && inM <= st + graceMin;
  useEffect(() => {
    if (!on) return;
    {
      if (r && awayDays >= 7) showMeme('back', `First clock-in in ${awayDays} days. Welcome back!`, 'in:' + date);
      else if (late) showMeme(mins > 30 ? 'late30' : 'late15', mins > 30 ? `Clocked in ${mins} min late. Half the morning’s gone!` : `Clocked in ${mins} min late. We noticed.`, 'in:' + date);
      else if (close) showMeme('ontime', 'Whew! In with minutes to spare.', 'in:' + date);
    }
  }, [on, late, close, mins, date, awayDays, !!r]); // eslint-disable-line react-hooks/exhaustive-deps
}

const hm = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
const istMin = (iso: string) => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)).split(':').map(Number);
  return h * 60 + m;
};

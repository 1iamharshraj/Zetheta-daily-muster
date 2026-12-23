'use client';
import { useEffect, useState } from 'react';

const COLORS = ['#F47625', '#FAA719', '#175F7F', '#2E9E6B', '#D6336C', '#7A5AF8'];

/** Falling confetti pieces (deterministic, so server and client agree). */
function Confetti({ n = 60 }: { n?: number }) {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length],
          animationDelay: `${((i * 13) % 30) / 10}s`, animationDuration: `${3 + ((i * 7) % 20) / 10}s`,
          transform: `rotate(${(i * 47) % 360}deg)`, width: 6 + (i % 3) * 2, height: 10 + (i % 4) * 2,
        }} />
      ))}
    </div>
  );
}

/** "Happy birthday" after login on the day: shown once per day on this device, then a small banner stays on Home. */
export function BirthdayCelebration({ name, today }: { name: string; today: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const k = 'bday:' + today;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { /* private mode: still show */ }
    setOpen(true);
  }, [today]);
  if (!open) return null;
  return (
    <div className="overlay bday-ov" role="dialog" aria-modal="true" aria-labelledby="bday-t" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <Confetti />
      <div className="sheet bday-card">
        <div className="bday-cake" aria-hidden="true">🎂</div>
        <h2 id="bday-t">Happy birthday, {name}!</h2>
        <p>Wishing you a wonderful year ahead, from everyone at Zetheta.</p>
        <button className="btn primary" autoFocus onClick={() => setOpen(false)}>Thank you!</button>
      </div>
    </div>
  );
}

/** Snowfall for the Christmas look. Hidden for people who prefer reduced motion. */
export function Snow({ n = 36 }: { n?: number }) {
  return (
    <div className="snow" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 29 + 7) % 100}%`, animationDelay: `${-((i * 17) % 120) / 10}s`,
          animationDuration: `${9 + ((i * 11) % 80) / 10}s`, opacity: 0.35 + ((i * 7) % 6) / 10, fontSize: 8 + ((i * 5) % 10),
        }}>{i % 3 ? '•' : '❄'}</i>
      ))}
    </div>
  );
}

export function TreeArt() {
  return (
    <div className="hello-art" aria-hidden="true"><svg viewBox="0 0 120 120">
      <polygon points="60,10 70,30 50,30" fill="#FFD27A" />
      <polygon points="60,18 88,58 32,58" fill="#1F7A4D" />
      <polygon points="60,38 96,84 24,84" fill="#2E9E6B" />
      <polygon points="60,58 104,108 16,108" fill="#1F7A4D" />
      <rect x="53" y="106" width="14" height="10" rx="2" fill="#8B5A2B" />
      {[[48, 52, '#F44'], [70, 50, '#FFD27A'], [40, 78, '#FFD27A'], [62, 72, '#F44'], [80, 80, '#5AC8FA'], [52, 96, '#5AC8FA'], [30, 100, '#F44'], [76, 100, '#FFD27A']].map(([x, y, c], i) => (
        <circle key={i} className="twinkle" cx={x as number} cy={y as number} r="3.4" fill={c as string} />
      ))}
      <path d="M60 4l2.4 5 5.4.6-4 3.7 1.1 5.3L60 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z" fill="#FAA719" />
    </svg></div>
  );
}

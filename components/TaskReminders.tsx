'use client';
import { useEffect, useState } from 'react';

/** at / until: minutes since IST midnight (reminder time; last minute worth showing it). */
export type ReminderItem = { key: string; at: number; until: number; title: string; body: string; url: string };

const istMin = () => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  return h * 60 + m;
};

async function show(it: ReminderItem) {
  const seen = 'rem:' + it.key;
  if (localStorage.getItem(seen)) return;
  localStorage.setItem(seen, '1');
  const opts = { body: it.body, icon: '/icon-192.png', badge: '/icon-192.png', tag: 'task-' + it.key, data: { url: it.url } };
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/sw.js') : undefined;
  if (reg) await reg.showNotification(it.title, opts);
  else new Notification(it.title, opts);
}

/**
 * While any muster tab is open, shows today's task and meeting reminders on time, without the server.
 * The server also pushes them (cron, every few minutes) for closed tabs; both use the same tag,
 * so the browser shows one notification, not two.
 */
export function TaskReminders({ items }: { items: ReminderItem[] }) {
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !items.length) return;
    // Forget reminders from earlier days.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith('rem:') && !items.some((x) => 'rem:' + x.key === k) && k.slice(4, 14) < items[0].key.slice(0, 10)) localStorage.removeItem(k);
    }
    const now = istMin();
    const timers = items.map((it) => {
      const wait = it.at - now;
      if (now > it.until) return 0; // already started: skip
      return window.setTimeout(() => { show(it).catch(() => {}); }, Math.max(0, wait * 60000 - new Date().getSeconds() * 1000));
    });
    return () => timers.forEach((t) => t && clearTimeout(t));
  }, [items]);
  return null;
}

/** Shown on the task list when something today has a time but this browser hasn't allowed notifications. */
export function NotifyNudge() {
  const [perm, setPerm] = useState<string>('granted');
  useEffect(() => { setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission); }, []);
  if (perm !== 'default') return null;
  return (
    <p className="note nudge">You have timed tasks or meetings today.{' '}
      <button type="button" className="link" onClick={async () => { setPerm(await Notification.requestPermission()); location.reload(); }}>Allow notifications</button> to get a reminder before each one.</p>
  );
}

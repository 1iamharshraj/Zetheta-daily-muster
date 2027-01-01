'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Modal } from './ui';
import { markGuideSeen } from '@/app/actions/auth';
import { m2label, hm2m } from '@/lib/time';
import type { Settings } from '@/lib/settings';

export const openGuide = () => window.dispatchEvent(new Event('muster:guide'));

/** HOME-13: first-time guide. Opens automatically once, and from the Help button. */
export function Guide({ autoOpen, s, hr, remote }: { autoOpen: boolean; s: Settings; hr: boolean; remote: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (autoOpen) setTimeout(() => setOpen(true), 500);
    const f = () => setOpen(true);
    window.addEventListener('muster:guide', f);
    return () => window.removeEventListener('muster:guide', f);
  }, [autoOpen]);
  if (!open) return null;
  const close = () => { setOpen(false); if (autoOpen) markGuideSeen(); };
  const ge = hm2m(s.officeStart) + +s.graceMin;
  return (
    <Modal title="How the muster works" onClose={close}>
      <p className="muted">It takes under two minutes a day.</p>
      {hr && (<>
        <h3>HR pages</h3><ul>
          <li><b>HR desk</b>: what’s waiting for you, who’s off this week, and records to complete.</li>
          <li><b>Team leave</b>, <b>Attendance edits</b> and <b>Claims</b>: one page each, with a count in the menu. Leave has tabs for requests, upcoming leave and absences, and balances.</li>
          <li><b>Team tasks</b>: assign tasks and meetings and see everyone’s progress.</li>
          <li><b>Settings</b>: tabs for Rules &amp; reminders, Leave types, Team (and new registrations) and Accounts.</li>
          <li><b>Team</b> (HR only): who’s working right now, the attendance sheet, and Weekly reviews, where you set each person’s targets and give feedback.</li>
          <li><b>Employee records</b>: the register of employees; add employment details and appointment-letter dates.</li>
          <li><b>Attendance sheet</b> and <b>Compliance</b>: monthly registers to download, and the statutory checklist.</li>
          <li><b>On someone’s page</b>: excuse a late mark, record a spot check or correct a time.</li>
          <li>To switch between HR and Employee, log out and sign in again choosing the other role.</li>
        </ul>
      </>)}
      <h3>Your day</h3><ol>
        <li><b>Clock in</b> on <b>Home</b>. Pick where you’re working ({remote ? 'Remote' : 'Office or Home'}, or Meeting / Event for demos and college visits), then tap Clock in. After {m2label(ge)} it’s a late mark{!remote && !s.lateAppliesToWfh ? ' (not on work-from-home days)' : ''}.</li>
        <li><b>Start on today’s tasks</b> straight away: HR assigns work the evening before and accepted requests are already there{s.selfTasks !== false ? <>. Add anything of your own by {m2label(hm2m(s.planBy))}</> : ''}.</li>
        <li><b>As you work</b>, update each task’s status and tap + on your numbers. Stuck? Tap <b>Stuck on something?</b> to flag a blocker.</li>
        <li><b>Clock out</b> by {m2label(hm2m(s.eodBy))}. You’ll write 2–3 lines on what you did first.</li>
      </ol>
      <h3>The menu</h3><ul>
        <li><b>Home</b>: clock in/out, tasks and numbers for today.</li>
        <li><b>My attendance</b>: your month as a calendar. Tap any day to fix or plan it.</li>
        <li><b>Leave</b>: your balance, and the Apply leave button. HR approves each request.</li>
        <li><b>Weekly goals</b>: the targets HR set for you. Update progress, write a Friday self-review and read the feedback.</li>
        <li><b>Requests</b>: ask a teammate for something you need, and accept or decline what others ask of you.</li>
      </ul>
      <h3>Good to know</h3><ul>
        <li>Your attendance, tasks, goals and personal details are visible only to you and HR.</li>
        <li>{s.latesPerHalfDay} late marks in a month = half a day of leave cut. Apply leave at least a day ahead so it counts as planned.</li>
      </ul>
      <div className="row end gap">
        <Link className="btn" href="/rules" onClick={close}>Read the full rules</Link>
        <button className="btn primary" onClick={close}>Got it</button>
      </div>
    </Modal>
  );
}

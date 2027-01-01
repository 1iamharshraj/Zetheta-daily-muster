'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { Avatar, Modal, PBar } from './ui';
import { signOut } from '@/app/actions/auth';
import { TZ } from '@/lib/time';
import { openGuide } from './Guide';
import { ThemeSwitch } from './ThemeSwitch';
import { SIDE_COOKIE, type Theme } from '@/lib/theme';

export type ShellMe = { name: string; empNo: string; photo: string | null; role: 'employee' | 'hr'; pct: number; superadmin?: boolean };
const roleLabel = (me: ShellMe) => (me.role === 'hr' ? (me.superadmin ? 'Superadmin' : 'HR') : 'Employee');

export type DayState = 'none' | 'in' | 'out' | 'leave';
type Link_ = { h: string; l: string; i: IconName };
type Group = { g: string; items: Link_[] };
const groups = (hr: boolean): Group[] => [
  { g: 'My space', items: [{ h: '/home', l: 'Home', i: 'home' }, { h: '/attendance', l: 'My attendance', i: 'cal' }, { h: '/leave', l: 'Leave', i: 'leave' }, { h: '/goals', l: 'Weekly goals', i: 'goal' }, { h: '/requests', l: 'Requests', i: 'chat' }, { h: '/reimbursements', l: 'Reimbursements', i: 'receipt' }, { h: '/holidays', l: 'Holidays', i: 'star' }] },
  // Other people's attendance, sheets and reviews are for HR/superadmins only.
  ...(hr ? [{ g: 'Team', items: [{ h: '/team', l: 'Team overview', i: 'pulse' as IconName }, { h: '/tasks', l: 'Team tasks', i: 'board' as IconName }, { h: '/sheet', l: 'Attendance sheet', i: 'table' as IconName }, { h: '/reviews', l: 'Weekly reviews', i: 'goal' as IconName }] }] : []),
  ...(hr ? [{ g: 'HR', items: [{ h: '/hr', l: 'HR desk', i: 'flag' as IconName }, { h: '/hr/leave', l: 'Team leave', i: 'leave' as IconName }, { h: '/hr/edits', l: 'Attendance edits', i: 'edit' as IconName }, { h: '/hr/claims', l: 'Claims', i: 'receipt' as IconName }, { h: '/hr/records', l: 'Employee records', i: 'folder' as IconName }, { h: '/hr/compliance', l: 'Compliance', i: 'shield' as IconName }, { h: '/hr/settings', l: 'Settings', i: 'gear' as IconName }] }] : []),
  { g: 'More', items: [{ h: '/policies', l: 'Policies & manual', i: 'folder' }, { h: '/rules', l: 'Rules', i: 'book' }] },
];
const bnav = (hr: boolean): Link_[] => hr
  ? [{ h: '/home', l: 'Home', i: 'home' }, { h: '/team', l: 'Team', i: 'pulse' }, { h: '/hr', l: 'HR desk', i: 'flag' }, { h: '/sheet', l: 'Sheet', i: 'table' }]
  : [{ h: '/home', l: 'Home', i: 'home' }, { h: '/attendance', l: 'Attendance', i: 'cal' }, { h: '/leave', l: 'Leave', i: 'leave' }, { h: '/requests', l: 'Requests', i: 'chat' }];

const isCur = (path: string, h: string) => (h === '/hr' ? path === '/hr' : path === h || path.startsWith(h + '/'));
const STATE: Record<DayState, [string, string]> = { none: ['Not in', 'warn'], in: ['In', 'ok'], out: ['Done', 'mute'], leave: ['Leave', 'info'] };

function MeCard({ me, path }: { me: ShellMe; path: string }) {
  return (
    <Link className="sb-me" href="/profile" aria-current={path === '/profile' || path.startsWith('/profile/') ? 'page' : undefined} title={`${me.pct < 100 ? 'Complete' : 'View'} my profile · ${me.pct}% complete`}>
      <Avatar name={me.name} photo={me.photo} />
      <span className="sb-me-t">
        <b>{me.name}</b>
        <span className="sb-tags"><small className="eno">{me.empNo}</small><small className={'sb-role r-' + roleLabel(me).toLowerCase()}>{roleLabel(me)}</small></span>
        {me.pct < 100 && <span className="sb-pct"><PBar pct={me.pct} /><small>{me.pct}%</small></span>}
      </span>
      <Icon n="edit" c="arr" />
    </Link>
  );
}

/** Badge counts keyed by menu link, e.g. { '/hr/leave': 2 }. */
export type Badges = Partial<Record<string, number>>;
const TIPS: Record<string, (n: number) => string> = {
  '/requests': (n) => `${n} request${n > 1 ? 's' : ''} waiting for your answer`,
  '/policies': (n) => `${n} document${n > 1 ? 's' : ''} to read and acknowledge`,
  '/hr/leave': (n) => `${n} leave request${n > 1 ? 's' : ''} to decide`,
  '/hr/edits': (n) => `${n} attendance edit${n > 1 ? 's' : ''} to review`,
  '/hr/claims': (n) => `${n} claim${n > 1 ? 's' : ''} to decide`,
  '/hr/settings': (n) => `${n} new registration${n > 1 ? 's' : ''} to confirm`,
};
const HR_LINKS = ['/hr/leave', '/hr/edits', '/hr/claims', '/hr/settings'];

function NavLinks({ items, path, state, badges }: { items: Link_[]; path: string; state: DayState; badges: Badges }) {
  return (
    <>{items.map((x) => (
      <Link key={x.h} className="nv" href={x.h} aria-current={isCur(path, x.h) ? 'page' : undefined} title={x.l}>
        <Icon n={x.i} /><span>{x.l}</span>
        {x.h === '/home' && <span className={'nd ' + STATE[state][1]} title={`Today: ${STATE[state][0]}`}>{STATE[state][0]}</span>}
        {!!badges[x.h] && <span className="nb" title={TIPS[x.h]?.(badges[x.h]!)}>{badges[x.h]! > 99 ? '99+' : badges[x.h]}</span>}
      </Link>
    ))}</>
  );
}

function Foot({ me, theme }: { me: ShellMe; theme: Theme }) {
  return (
    <div className="sbfoot">
      <ThemeSwitch initial={theme} />
      <div className="sb-out">
        <span className="rolesw"><span>Logged in as</span><b>{roleLabel(me)}</b></span>
        <button type="button" className="nv logout" onClick={() => signOut()} title="Log out" aria-label="Log out"><Icon n="out" /><span className="lo-t">Log out</span></button>
      </div>
    </div>
  );
}

export function Shell({ me, state = 'none', badges = {}, theme = 'system', rail: railInit = false, children }: { me: ShellMe; state?: DayState; badges?: Badges; theme?: Theme; rail?: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const hrTotal = HR_LINKS.reduce((n, h) => n + (badges[h] || 0), 0);
  // Long menus scroll: keep the current page's link in view after navigating.
  useEffect(() => { document.querySelector('.side .nv[aria-current="page"]')?.scrollIntoView({ block: 'center' }); }, [path]);
  const [more, setMore] = useState(false);
  const [rail, setRail] = useState(railInit);
  const toggleRail = () => {
    const v = !rail;
    setRail(v);
    document.cookie = `${SIDE_COOKIE}=${v ? 'rail' : 'open'}; path=/; max-age=31536000; samesite=lax`;
  };
  const hr = me.role === 'hr';
  const gs = groups(hr);
  return (
    <div className={'app' + (rail ? ' rail' : '')}>
      <aside className="side" aria-label="Main menu">
        <div className="sb-head">
          <Link href="/home" className="sb-brand" title="Daily Muster"><img className="logo" src="/logo.svg" alt="" /><span><b>Daily Muster</b><small>Zetheta Algorithms</small></span></Link>
          <button type="button" className="sb-toggle" onClick={toggleRail} aria-expanded={!rail} aria-label={rail ? 'Open the menu' : 'Close the menu'} title={rail ? 'Open the menu' : 'Close the menu'}><Icon n="panel" /></button>
        </div>
        <MeCard me={me} path={path} />
        <nav className="sb-nav">
          {gs.map((g) => (
            <div key={g.g} className="sb-grp"><div className="ng">{g.g}</div><NavLinks items={g.items} path={path} state={state} badges={badges} /></div>
          ))}
        </nav>
        <Foot me={me} theme={theme} />
      </aside>
      <div className="body">{children}</div>
      <nav className="bnav" aria-label="Main menu">
        {bnav(hr).map((x) => (
          <Link key={x.h} href={x.h} aria-current={isCur(path, x.h) ? 'page' : undefined}>
            <Icon n={x.i} /><span>{x.l}</span>
            {x.h === '/hr' && hrTotal > 0 && <span className="nb" title={`${hrTotal} waiting for HR`}>{hrTotal}</span>}
            {x.h === '/requests' && !!badges['/requests'] && <span className="nb">{badges['/requests']}</span>}
          </Link>
        ))}
        <a href="#" onClick={(e) => { e.preventDefault(); setMore(true); }}><Icon n="menu" /><span>More</span></a>
      </nav>
      {more && (
        <Modal title="Menu" onClose={() => setMore(false)}>
          <nav className="mmenu" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setMore(false); }}>
            <MeCard me={me} path={path} />
            {gs.map((g) => <div key={g.g} className="sb-grp"><div className="ng">{g.g}</div><NavLinks items={g.items} path={path} state={state} badges={badges} /></div>)}
            <Foot me={me} theme={theme} />
          </nav>
        </Modal>
      )}
    </div>
  );
}

const fT = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
const fL = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'short' });

/** Top bar with page title, live date/time and the page's single primary CTA. */
export function Topbar({ title, children, skew = 0 }: { title: string; children?: React.ReactNode; skew?: number }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const f = () => setNow(new Date(Date.now() + skew));
    f();
    const id = setInterval(f, 15000);
    return () => clearInterval(id);
  }, [skew]);
  return (
    <header className="topbar"><div className="tb-in">
      <div className="tb-title"><span className="mbrand">Zetheta <b>Muster</b></span><h1>{title}</h1></div>
      <div className="row gap"><span className="tb-date">{now ? `${fL.format(now)} · ${fT.format(now).toUpperCase()}` : ''}</span>{children}<button className="btn sm helpb" type="button" onClick={openGuide}>Help</button></div>
    </div></header>
  );
}

/** Re-fetch server data periodically and when the tab regains focus (live team views). */
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const busy = () => {
      const a = document.activeElement;
      return (!!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || !!document.querySelector('.overlay');
    };
    const tick = () => { if (document.visibilityState === 'visible' && !busy()) router.refresh(); };
    const id = setInterval(tick, seconds * 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [router, seconds]);
  return null;
}

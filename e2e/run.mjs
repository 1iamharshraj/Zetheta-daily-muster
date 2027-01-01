/**
 * End-to-end test of every feature, against a LOCAL demo database. Never point this at production.
 *
 *   DATABASE_URL=postgres://postgres:muster@localhost:54329/muster npm run db:seed -- --force
 *   DATABASE_URL=postgres://postgres:muster@localhost:54329/muster CRON_SECRET=dev-secret DATA_KEY=dev-only-data-key-0123456789abcdef0123456789 npm run dev
 *   npm run test:e2e
 *
 * Uses a cached Chromium from ~/Library/Caches/ms-playwright (or PW_CHROMIUM=/path/to/chrome).
 * Screenshots go to e2e/out/.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';

const U = process.env.E2E_URL || 'http://localhost:3000';
const DB = process.env.E2E_DATABASE_URL || 'postgres://postgres:muster@localhost:54329/muster';
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'out');
const PHOTO = path.join(path.dirname(new URL(import.meta.url).pathname), 'photo.png');
const CRON = process.env.CRON_SECRET || 'dev-secret';
fs.mkdirSync(OUT, { recursive: true });
if (/neon\.tech/.test(DB)) throw new Error('Refusing to run e2e against Neon.');

function chromePath() {
  if (process.env.PW_CHROMIUM) return process.env.PW_CHROMIUM;
  const dir = path.join(process.env.HOME, 'Library/Caches/ms-playwright');
  for (const d of fs.existsSync(dir) ? fs.readdirSync(dir).sort().reverse() : []) {
    for (const rel of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-mac/headless_shell']) {
      const p = path.join(dir, d, rel);
      if (d.startsWith('chromium_headless_shell') && fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

/* ---------- helpers ---------- */
const db = new pg.Client({ connectionString: DB });
await db.connect();
const q = async (sql, args = []) => (await db.query(sql, args)).rows;
const one = async (sql, args = []) => (await q(sql, args))[0];
const pid = async (name) => (await one('select id from people where full_name ilike $1 order by id limit 1', [name + '%'])).id;
const istToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const addD = (k, n) => { const t = new Date(k + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dow = (k) => new Date(k + 'T00:00:00Z').getUTCDay();
const nextWorkday = (k, n = 1) => { let x = k; for (let i = 0; i < n; ) { x = addD(x, 1); if (dow(x) % 6) i++; } return x; };
const fmtShort = (k) => new Date(k + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const dmy = (k) => `${k.slice(8)}-${k.slice(5, 7)}-${k.slice(0, 4)}`;

function totp(secret, t = Date.now()) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/\s/g, '')) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const b = Buffer.alloc(8); b.writeUInt32BE(Math.floor(t / 30000), 4);
  const h = crypto.createHmac('sha1', key).update(b).digest(), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
}

const results = [];
let section = '';
const sec = (s) => { section = s; console.log('\n## ' + s); };
const ok = (name, cond, detail = '') => {
  results.push({ section, name, pass: !!cond, detail: String(detail ?? '') });
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${detail !== '' && detail != null ? '  — ' + String(detail).slice(0, 140) : ''}`);
};
const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, 'threw: ' + e.message.split('\n')[0]); } };

const browser = await chromium.launch({ executablePath: chromePath() });
const pageErrors = [];
const timings = [];
async function newPage(width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  // Next dev-only profiling bug (performance.measure with a negative start); never happens in production builds.
  p.on('pageerror', (e) => { if (!/cannot have a negative time stamp/.test(e.message)) pageErrors.push(`${p.url()}: ${e.message}`); });
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|webpack-hmr|_next\/webpack/.test(m.text())) pageErrors.push(`${p.url()}: console: ${m.text()}`); });
  return p;
}
async function toast(p, timeout = 8000) {
  await p.waitForFunction(() => { const t = document.querySelector('#toast'); return t && !t.hidden && t.textContent && t.textContent !== window.__lt; }, null, { timeout }).catch(() => {});
  const t = (await p.textContent('#toast').catch(() => '')) || '';
  await p.evaluate((x) => { window.__lt = x; }, t).catch(() => {});
  return t;
}
async function go(p, url) {
  const t0 = Date.now();
  await p.goto(U + url);
  await p.waitForLoadState('networkidle').catch(() => {});
  timings.push({ url, ms: Date.now() - t0 });
}
const secrets = {};
async function login(id, { role = 'employee', pw = 'muster-dev-1', width = 1280 } = {}) {
  const p = await newPage(width);
  await go(p, '/signin');
  if (role === 'hr') await p.click('button[role=radio]:has-text("HR")');
  await p.fill('input[name=email]', id);
  await p.fill('input[name=password]', pw);
  await p.click('button.btn.primary.xl');
  await p.waitForURL((u) => !u.pathname.startsWith('/signin') || u.pathname === '/signin/verify', { timeout: 15000 }).catch(() => {});
  if (role === 'hr' && p.url().includes('/signin/verify')) {
    const key = await p.locator('code.key').textContent().catch(() => null);
    if (key) secrets[id] = key.replace(/\s/g, '');
    await p.fill('input[name=code]', totp(secrets[id]));
    await p.click('button.btn.primary.xl');
    await p.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 15000 }).catch(() => {});
  }
  await p.waitForLoadState('networkidle').catch(() => {});
  return p;
}
const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }).catch(() => {});
const codeOf = async (name) => (await one('select emp_no from people where full_name ilike $1 order by id limit 1', [name + '%'])).emp_no;
const rowFor = async (p, name) => p.locator('.rrow', { has: p.locator(`input[aria-label="Employee code"][value="${await codeOf(name)}"]`) });
const closeGuide = async (p) => { if (await p.locator('.sheet:has-text("How the muster works")').count()) await p.click('.sheet button:has-text("Got it")'); };

/* =================================================================== */
const ids = {};
for (const n of ['Suketu', 'Harsh', 'Sagar', 'Krish', 'Shama', 'Aditya', 'Chitra', 'Kavi', 'Khushi', 'Puneet', 'Radhika', 'Vritee']) ids[n] = await pid(n);
const sunday = dow(istToday) === 0 || dow(istToday) === 6;
// The suite needs one HR account without superadmin rights (the real roster makes all HR superadmins).
await q('update people set is_superadmin=false where id=$1', [ids.Krish]);
// The demo seed checks everyone in today on a weekday. These four clock in during the suite, so start them fresh.
await q('delete from day_logs where date=$1 and person_id = any($2)', [istToday, [ids.Kavi, ids.Puneet, ids.Khushi, ids.Vritee]]);

sec('1. Sign-in, registration and access');
await step('auth', async () => {
  let p = await newPage();
  await go(p, '/home');
  ok('Signed-out visit to /home goes to sign-in', p.url().includes('/signin'), p.url());
  ok('Sign-in page has Employee/HR toggle above email', (await p.locator('.modes + input, .modes ~ label input[name=email]').count()) > 0);
  await p.fill('input[name=email]', 'puneet@example.com'); await p.fill('input[name=password]', 'wrong-password'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.err'); ok('Wrong password is refused', /Wrong/.test(await p.textContent('.err')), await p.textContent('.err'));
  await p.click('button[role=radio]:has-text("HR")'); await p.fill('input[name=password]', 'muster-dev-1'); await p.click('button.btn.primary.xl');
  await p.waitForFunction(() => /HR access/.test(document.querySelector('.err')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok('Employee choosing HR is refused', /HR access/.test(await p.textContent('.err')), await p.textContent('.err'));
  ok('Help panel sits beside the sign-in form (no popover)', (await p.locator('.auth-help').isVisible()) && await p.evaluate(() => { const f = document.querySelector('.auth-card').getBoundingClientRect(), h = document.querySelector('.auth-help').getBoundingClientRect(); return h.left >= f.right - 1; }));
  ok('"Forgot password?" link is next to the password box', (await p.locator('.auth-card a[href="/signin/forgot"]').count()) === 1);
  await p.click('button.link:has-text("Create your password")');
  ok('Sign-up: employee code says when to fill it, and help explains each field', /only if HR gave you one/.test(await p.textContent('.auth-card')) && /Employee code/.test(await p.textContent('.auth-help')) && !/\(optional\)/.test(await p.textContent('.auth-card')));
  await p.fill('input[name=email]', 'someone@yahoo.com'); await p.fill('input[name=name]', 'Yahoo Person'); await p.fill('input[name=password]', 'longenough1'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.err'); ok('Registration from a non-allowed domain is refused', /zetheta\.com|Gmail/.test(await p.textContent('.err')), await p.textContent('.err'));
  await p.fill('input[name=email]', 'puneet@example.com'); await p.fill('input[name=password]', 'longenough1'); await p.click('button.btn.primary.xl');
  await p.waitForFunction(() => /already has an account/.test(document.querySelector('.err')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok('Typed email and name survive a failed attempt', (await p.inputValue('input[name=name]')) === 'Yahoo Person');
  ok('Registering an email that already has an account is refused', /already has an account/.test(await p.textContent('.err')));
  await p.fill('input[name=email]', 'meera.test@gmail.com'); await p.fill('input[name=name]', 'Dr. Meera Iyer'); await p.fill('input[name=password]', 'short'); await p.click('button.btn.primary.xl');
  await p.waitForFunction(() => /8 characters/.test(document.querySelector('.err')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok('Short password is refused', /8 characters/.test(await p.textContent('.err')));
  await p.fill('input[name=password]', 'meera-pass-1'); await p.click('button.btn.primary.xl');
  await p.waitForURL('**/pending', { timeout: 15000 }).catch(() => {});
  const txt = await p.textContent('body');
  const seq = (await one("select last_value from emp_no_seq")).last_value;
  ok('AC1: new sign-up gets the next ZET code and waits for HR', p.url().endsWith('/pending') && txt.includes('ZET-' + String(seq).padStart(3, '0')), txt.match(/ZET-\d+/)?.[0]);
  await go(p, '/team'); ok('Pending account cannot open the app', p.url().endsWith('/pending'));

  p = await login('ZET-' + String((await one('select emp_no from people where id=$1', [ids.Aditya])).emp_no.slice(4)));
  ok('Sign-in with employee code works', p.url().endsWith('/home'), p.url());
  await closeGuide(p);
  await p.click('.side button.logout'); await p.waitForURL('**/signin').catch(() => {});
  ok('Log out returns to sign-in', p.url().includes('/signin'));
  await go(p, '/home'); ok('After log out, /home needs sign-in again', p.url().includes('/signin'));
  const r = await p.request.get(U + '/api/registers/employees'); ok('Registers API refuses signed-out requests', r.status() === 403, r.status());
  const c = await p.request.get(U + '/api/cron/reminders'); ok('Reminders endpoint refuses calls without the secret', c.status() === 401, c.status());

  const h = await login('krish@example.com', { role: 'hr' });
  ok('First HR sign-in shows QR + manual key, then accepts the code', h.url().endsWith('/home') && !!secrets['krish@example.com'], h.url());
  const h2 = await newPage(); await go(h2, '/signin'); await h2.click('button[role=radio]:has-text("HR")');
  await h2.fill('input[name=email]', 'krish@example.com'); await h2.fill('input[name=password]', 'muster-dev-1'); await h2.click('button.btn.primary.xl');
  await h2.waitForURL('**/signin/verify');
  ok('Second HR sign-in asks only for the code (no QR)', (await h2.locator('.qr').count()) === 0);
  await h2.fill('input[name=code]', '000000'); await h2.click('button.btn.primary.xl'); await h2.waitForSelector('.err');
  ok('Wrong authenticator code is refused', /didn’t match/.test(await h2.textContent('.err')));
});

sec('1b. Forgot password, days off, practice period, sidebar');
await step('forgot', async () => {
  const p = await newPage();
  await go(p, '/signin/forgot');
  await p.fill('input[name=email]', 'nobody@example.com'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.note[role=status]', { timeout: 10000 }).catch(() => {});
  const generic = await p.textContent('.auth-card');
  ok('Forgot password: unknown account gets the same answer (no account probing)', /HR has been told|reset link/.test(generic));
  await go(p, '/signin/forgot');
  await p.fill('input[name=email]', 'aditya@example.com'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.note[role=status]', { timeout: 10000 }).catch(() => {});
  ok('Forgot password: request is recorded for HR', !!(await one("select 1 from audit_log where action='password.resetRequest' and target_id=$1", [ids.Aditya])));
  // The emailed link: build one the way the server does and use it.
  const row = await one('select password_hash from people where id=$1', [ids.Aditya]);
  const exp = Date.now() + 10 * 60000;
  const sig = crypto.createHmac('sha256', process.env.AUTH_SECRET || CRON).update(`${ids.Aditya}.${exp}.${row.password_hash}`).digest('base64url');
  const tok = `${ids.Aditya}.${exp}.${sig}`;
  await go(p, '/signin/reset?t=' + encodeURIComponent(tok.slice(0, -2) + 'xx'));
  await p.fill('input[name=password]', 'aditya-new-1'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.err', { timeout: 8000 }).catch(() => {});
  ok('Reset link with a bad signature is refused', /expired|already used/.test((await p.textContent('.auth-card')) || ''));
  await go(p, '/signin/reset?t=' + encodeURIComponent(tok));
  await p.fill('input[name=password]', 'aditya-new-1'); await p.click('button.btn.primary.xl');
  await p.waitForURL((u) => u.searchParams.get('reset') === '1', { timeout: 10000 }).catch(() => {});
  ok('Reset link sets a new password and returns to sign-in', /Password changed/.test(await p.textContent('.auth-card')));
  await go(p, '/signin/reset?t=' + encodeURIComponent(tok));
  await p.fill('input[name=password]', 'aditya-new-2'); await p.click('button.btn.primary.xl');
  await p.waitForSelector('.err', { timeout: 8000 }).catch(() => {});
  ok('The same reset link can’t be used twice', /expired|already used/.test((await p.textContent('.auth-card')) || ''));
  const c = await login('aditya@example.com', { pw: 'aditya-new-1' });
  ok('Signing in with the new password works', c.url().endsWith('/home'), c.url());
  await q('update people set password_hash=$1 where id=$2', [row.password_hash, ids.Aditya]);
  // Put a fresh request on the HR desk for section 8.
  await q("insert into audit_log (actor_id, action, target_id) values (null, 'password.resetRequest', $1)", [ids.Kavi]);

  // Days off: clock-in is closed on weekly offs and holidays.
  const s0 = (await one("select value from app_config where key='settings'")).value;
  await q("update app_config set value=$1 where key='settings'", [{ ...s0, workdays: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== dow(istToday)), gamesdays: [] }]);
  const k = await login('kavi@example.com'); await closeGuide(k);
  ok('Home shows "Day off" instead of Clock in on a weekly off', /Day off/.test(await k.textContent('#sec-checkin')) && (await k.locator('.clock button:has-text("Clock in")').count()) === 0 && (await k.locator('.topbar button:has-text("Clock in")').count()) === 0);
  await go(k, '/attendance');
  ok('Days off can’t be filled in on the calendar', (await k.locator(`.cd.ed[title^="${fmtShort(istToday)}"]`).count()) === 0);
  await q("update app_config set value=$1 where key='settings'", [{ ...s0, holidays: [istToday + ' Test holiday'], workdays: [0, 1, 2, 3, 4, 5, 6], gamesdays: [] }]);
  await go(k, '/home');
  ok('Holiday shows its name and no Clock in', /Test holiday/.test(await k.textContent('#sec-checkin')));
  // Practice period: everything reads 0 until go-live; say so.
  await q("update app_config set value=$1 where key='settings'", [{ ...s0, goLive: addD(istToday, 3) }]);
  await go(k, '/attendance'); ok('Before go-live, My attendance explains why the numbers are 0', await k.locator('.note.practice').isVisible());
  await go(k, '/leave'); ok('Before go-live, Leave explains it too', await k.locator('.note.practice').isVisible());
  await q("update app_config set value=$1 where key='settings'", [s0]);
  await go(k, '/home'); ok('After go-live the practice note is gone', (await k.locator('.note.practice').count()) === 0);

  // Sidebar closes to an icon rail and remembers it.
  const w0 = await k.evaluate(() => document.querySelector('.side').getBoundingClientRect().width);
  await k.click('.sb-toggle'); await k.waitForFunction(() => document.querySelector('.side').getBoundingClientRect().width < 90, null, { timeout: 3000 }).catch(() => {});
  const w1 = await k.evaluate(() => document.querySelector('.side').getBoundingClientRect().width);
  ok('Sidebar can be closed to icons', w0 > 200 && w1 < 90, `${w0} → ${w1}`);
  await go(k, '/leave');
  ok('Closed sidebar stays closed on the next page', (await k.locator('.app.rail').count()) === 1);
  await k.click('.sb-toggle'); await k.waitForTimeout(300);
  await k.waitForFunction(() => document.querySelector('.side').getBoundingClientRect().width > 200, null, { timeout: 3000 }).catch(() => {});
  ok('Sidebar opens again', (await k.evaluate(() => document.querySelector('.side').getBoundingClientRect().width)) > 200);

  // Profile: the required star sits on the label line.
  await go(k, '/profile');
  ok('Profile: required * is inline with its label', await k.evaluate(() => getComputedStyle(document.querySelector('.fl .req')).display === 'inline'));
  ok('Profile: boxes in a row line up', await k.evaluate(() => { const ins = [...document.querySelectorAll('.form6 > label.fl')].slice(1, 3).map((l) => l.querySelector('input,select').getBoundingClientRect().top); return Math.abs(ins[0] - ins[1]) < 2; }));
});

// The rest of the suite clocks in today. On a weekend, make today a Gamesday so clock-in is open.
const sBase = (await one("select value from app_config where key='settings'")).value;
if (sunday) await q("update app_config set value=$1 where key='settings'", [{ ...sBase, gamesdays: [...(sBase.gamesdays || []), istToday] }]);

sec('2. Employee day: clock, tasks, numbers, blocker');
let P; // Puneet
await step('day', async () => {
  // put an unfinished task on Puneet's last working day so carry-over can be tested
  // The day before that has no clock-in and only a finished task (like a Saturday note); carry-over must look past it.
  const [gap, last] = await q("select date::text d, check_in_at, check_out_at, plan from day_logs where person_id=$1 and date < $2 and jsonb_array_length(plan)>0 order by date desc limit 2", [ids.Puneet, istToday]);
  await q("update day_logs set plan='[{\"id\":\"c1\",\"text\":\"Follow up with HDFC TPO\",\"status\":\"doing\"},{\"id\":\"c2\",\"text\":\"Old finished task\",\"status\":\"done\"}]' where person_id=$1 and date=$2", [ids.Puneet, last.d]);
  await q("update day_logs set check_in_at=null, check_out_at=null, plan='[{\"id\":\"g1\",\"text\":\"Weekend note\",\"status\":\"done\"}]' where person_id=$1 and date=$2", [ids.Puneet, gap.d]);
  P = await login('puneet@example.com'); await closeGuide(P);
  ok('Home greets by first name with code · role', /Puneet/.test(await P.textContent('.hello h2')) && /ZET-\d+/.test(await P.textContent('.hello .hrole')));
  ok('Quick actions show 4 tiles', (await P.locator('.quick .qa').count()) === 4);
  ok('Topbar CTA is Clock in', (await P.locator('.topbar button:has-text("Clock in")').count()) === 1);
  await P.click('.clock button.btn.primary.xl'); await P.waitForSelector('.sheet .pickmode');
  ok('Clock in asks where you are working, with nothing picked yet', /Where are you working today/.test(await P.textContent('.sheet')) && (await P.locator('.sheet button[name=pick-mode]').count()) === 3 && (await P.locator('.sheet .pm.on').count()) === 0);
  await P.click('.sheet button[name=pick-mode][data-mode=meeting]'); await P.click('.sheet button[name=meeting-go]');
  ok('Meeting/Event needs a note', /Say where/.test(await toast(P)));
  await P.click('.sheet button[name=pick-mode][data-mode=office]');
  const t1 = await toast(P); ok('Clock in (server time) works', /Clocked in at/.test(t1), t1);
  await P.waitForSelector('.clock.on');
  ok('Clocked-in card shows mode, timer and In-at chip', /Clocked in · Office/.test(await P.textContent('.clock .eyebrow')) && /In at/.test(await P.textContent('.clock')));
  ok(sunday ? 'Weekend check-in shows On time (no late marks on non-working days)' : 'Late chip shown', /On time|Late/.test(await P.textContent('.clock')));
  ok('Unfinished task carried over automatically at clock-in', /Follow up with HDFC TPO/.test(await P.textContent('#sec-tasks')) && /carried over/.test(await P.textContent('#sec-tasks')));
  ok('Finished tasks are not carried', !/Old finished task/.test(await P.textContent('#sec-tasks')));
  ok('Carry-over looks past a day with no clock-in to the last day worked', /Follow up with HDFC TPO/.test(await P.textContent('#sec-tasks')) && !/Weekend note/.test(await P.textContent('#sec-tasks')));
  await q('update day_logs set check_in_at=$3, check_out_at=$4, plan=$5::jsonb where person_id=$1 and date=$2', [ids.Puneet, gap.d, gap.check_in_at, gap.check_out_at, JSON.stringify(gap.plan)]);
  for (const t of ['Post 3 LinkedIn updates', 'Message 20 students', 'Call TPO at NMIMS']) { await P.fill('#newtask', t); await P.keyboard.press('Enter'); await P.waitForTimeout(700); }
  await P.waitForFunction(() => document.querySelectorAll('.trow:not(.th)').length >= 4);
  ok('Tasks are added with Enter', (await P.locator('.trow:not(.th)').count()) === 4);
  await P.selectOption('.trow:not(.th) >> nth=1 >> select', 'done'); await P.waitForTimeout(800);
  await P.selectOption('.trow:not(.th) >> nth=2 >> select', 'blocked'); await P.waitForTimeout(800);
  ok('Task status changes save (Completed, Blocked)', (await P.locator('.trow.s-done').count()) === 1 && (await P.locator('.trow.s-blocked').count()) === 1);
  ok('Progress shows "x of y completed"', /1 of 4 completed/.test(await P.textContent('#sec-tasks')));
  await P.click('.trow:not(.th) >> nth=3 >> button.x'); await P.waitForTimeout(800);
  ok('Task can be removed', (await P.locator('.trow:not(.th)').count()) === 3);
  ok('Home has no daily numbers card', (await P.locator('#sec-numbers').count()) === 0);
  await P.click('button:has-text("Stuck on something?")'); await P.fill('.sheet textarea', 'Waiting for the student list from Shama'); await P.click('.sheet button:has-text("Flag it")');
  ok('Blocker can be flagged', /Blocker flagged/.test(await toast(P)));
  await P.waitForSelector('.blocker'); ok('Blocker card shows the text', /student list/.test(await P.textContent('.blocker')));
  await P.click('button:has-text("Mark resolved")'); ok('Blocker can be resolved', /resolved/.test(await toast(P)));
  ok('Profile reminder card shows while profile is incomplete', /Your profile is \d+% complete/.test(await P.textContent('.a-side')));
  ok('At a glance and Coming up cards render', /At a glance/.test(await P.textContent('.a-side')) && /Coming up/.test(await P.textContent('.a-side')));
  await P.click('.topbar button:has-text("Clock out")'); await P.fill('.sheet textarea', 'too short');
  ok('AC6: Clock out disabled until a real summary is written', await P.isDisabled('.sheet button.btn.primary'));
  await P.fill('.sheet textarea', 'Posted 3 updates, messaged 20 students. Waiting on NMIMS TPO.'); await P.click('.sheet button.btn.primary');
  ok('Clock out with summary', /Clocked out/.test(await toast(P)));
  await P.waitForSelector('.meme', { timeout: 5000 }).catch(() => {});
  ok('Clocking out shows a meme (on time, early, or 2+ hours late depending on the hour)', (await P.locator('.meme[data-meme="out"], .meme[data-meme="early"], .meme[data-meme="lateOut"]').count()) === 1);
  await P.waitForSelector('.clock .eyebrow:has-text("Day complete")'); ok('Day complete card shows hours and in/out', /Out/.test(await P.textContent('.clock')));
  await P.click('button:has-text("View or edit today’s summary")'); await P.fill('.sheet textarea', 'Posted 3 updates, messaged 20 students. NMIMS call moved to Monday.'); await P.click('.sheet button:has-text("Save summary")');
  ok('Summary can be edited after clock out', /Summary saved/.test(await toast(P)));
  const d = await one('select check_in_src, check_out_src, eod, late_status from day_logs where person_id=$1 and date=$2', [ids.Puneet, istToday]);
  ok('DB: times stamped by server, summary stored, late status frozen', d.check_in_src === 'server' && d.check_out_src === 'server' && /NMIMS/.test(d.eod) && d.late_status, JSON.stringify(d));
  await shot(P, 'employee-home');
});

sec('3. Leave');
const L1 = nextWorkday(istToday, 5), L2 = nextWorkday(istToday, 7), LH = nextWorkday(istToday, 10), LM = nextWorkday(istToday, 3);
await step('leave', async () => {
  await go(P, '/leave');
  ok('Balances show casual / earned / medical / LWP / upcoming', (await P.locator('.strip > div').count()) === 5 && /Medical leave left/.test(await P.textContent('.strip')));
  const apply = async (from, to, half, kind, reason) => {
    await P.click('main .toolbar button:has-text("Apply leave")');
    await P.fill('.sheet input[type=date] >> nth=0', from);
    if (half) await P.selectOption('.sheet select >> nth=0', 'half'); else await P.fill('.sheet input[type=date] >> nth=1', to);
    await P.selectOption('.sheet select >> nth=1', kind);
    await P.fill('.sheet input[placeholder="Optional"]', reason);
    await P.click('.sheet button:has-text("Apply leave")');
    return toast(P);
  };
  let t = await apply(L1, L2, false, 'casual', 'Family wedding');
  const n = (t.match(/for (\d+) working day/) || [])[1];
  ok('Multi-day leave counts working days only (weekend skipped)', +n === 3, t);
  t = await apply(LH, LH, true, 'earned', 'Doctor visit'); ok('Half-day earned leave', /1 working day/.test(t), t);
  t = await apply(L1, L1, false, 'casual', 'again'); ok('Overlapping leave is refused', /already have leave/.test(t), t);
  await go(P, '/leave');
  await P.click('main .toolbar button:has-text("Apply leave")');
  await P.fill('.sheet input[type=date] >> nth=0', nextWorkday(istToday, 1)); // tomorrow may be a weekend
  await P.selectOption('.sheet select >> nth=1', 'medical');
  ok('Medical leave shows its note and needs no notice', /certificate/i.test(await P.textContent('.sheet')) && /doesn’t count as unplanned/.test(await P.textContent('.sheet')));
  await P.keyboard.press('Escape');
  t = await apply(LM, LM, false, 'medical', 'Fever'); ok('Medical leave can be applied', /1 working day/.test(t), t);
  ok('DB: stored as medical leave', (await one('select kind from leaves where person_id=$1 and date=$2', [ids.Puneet, LM])).kind === 'medical');
  await go(P, '/leave');
  ok('Medical balance drops by the booked day (6 / 7)', /6\s*\/\s*7\s*Medical leave left/.test(await P.textContent('.strip')), await P.textContent('.strip'));
  await go(P, '/leave');
  ok('Upcoming list shows requests as "Awaiting HR"', (await P.locator('.mini li:has-text("Awaiting HR")').count()) >= 4);
  await P.locator('.mini li', { hasText: fmtShort(LH) }).locator('button:has-text("Cancel")').click();
  ok('Future leave can be cancelled', /cancelled/.test(await toast(P)));
  await P.click('main .toolbar button:has-text("Apply leave")'); await P.fill('.sheet input[type=date] >> nth=0', addD(istToday, -2)); await P.click('.sheet button:has-text("Apply leave")');
  ok('Leave in the past is refused', /today or a later/.test(await toast(P)));
  await P.keyboard.press('Escape');
});

sec('4. My attendance calendar and day editor');
const absentDay = (await one("select d::date::text d from generate_series($1::date - 14, $1::date - 1, '1 day') d where extract(isodow from d) < 6 and not exists (select 1 from day_logs where person_id=$2 and date=d::date) and not exists (select 1 from leaves where person_id=$2 and date=d::date and status in ('pending','approved')) order by d desc limit 1", [istToday, ids.Puneet]))?.d;
await step('attendance', async () => {
  await go(P, '/attendance');
  ok('Calendar renders a month with weekday headers', (await P.locator('.calg .wd').count()) === 7 && (await P.locator('button.cd').count()) >= 28);
  ok('KPI strip has 6 tiles', (await P.locator('.strip > div').count()) === 6);
  if (absentDay && absentDay.slice(0, 7) !== istToday.slice(0, 7)) await go(P, `/attendance?m=${absentDay.slice(0, 7)}`); // early in the month it's last month
  ok('Absent day shown in red', absentDay && (await P.locator(`button.cd.m-absent[title^="${fmtShort(absentDay)}"]`).count()) === 1, absentDay);
  await P.click(`button.cd[title^="${fmtShort(absentDay)}"]`);
  await P.click('.sheet .edopts button:has-text("Office")');
  await P.fill('.sheet label:has-text("Started at") input', '10:40'); await P.fill('.sheet label:has-text("Finished at") input', '18:30');
  await P.click('.sheet button:has-text("Save")');
  ok('Past-day edit needs a reason', /reason/.test(await toast(P)));
  await P.fill('.sheet label:has-text("Reason for the change") input', 'Forgot to clock in; was in office');
  await P.fill('.sheet label:has-text("What did you do that day?") textarea', 'Student outreach and follow-ups');
  await P.click('.sheet button:has-text("Save")');
  ok('Past-day edit saves and is flagged to HR', /HR can see/.test(await toast(P)));
  await P.waitForTimeout(800);
  const cell = P.locator(`button.cd[title^="${fmtShort(absentDay)}"]`);
  ok('Edited day shows Office, ✎ and late edge', /Office/.test(await cell.textContent()) && /✎/.test(await cell.textContent()) && /late/.test(await cell.getAttribute('class')));
  const fut = nextWorkday(istToday, 3);
  await go(P, `/attendance?m=${fut.slice(0, 7)}`); // near month end it's next month; early in the month we may be on last month
  await P.click(`button.cd[title^="${fmtShort(fut)}"]`); await P.click('.sheet .edopts button:has-text("Work from home")'); await P.click('.sheet button:has-text("Save")');
  ok('Future day can be planned', /plan/.test(await toast(P)));
  await P.waitForTimeout(600);
  ok('Planned day shows "WFH · plan" (dashed)', /WFH · plan/.test(await P.locator(`button.cd[title^="${fmtShort(fut)}"]`).textContent()));
  await go(P, '/attendance');
  ok('Day log table lists recorded days', (await P.locator('.tbl tbody tr').count()) > 3);
  await P.click('main a:has-text("Previous")'); await P.waitForURL(/\?m=/, { timeout: 10000 }).catch(() => {});
  ok('Previous month navigation', /\?m=/.test(P.url()));
  await go(P, '/attendance');
  await shot(P, 'employee-attendance');
});

sec('5. Weekly goals (targets set by HR)');
await step('goals', async () => {
  await go(P, '/goals');
  ok('Employees can’t add targets themselves', (await P.locator('#tg-text, button:has-text("Add target")').count()) === 0 && /set by HR/.test(await P.textContent('main')));
  const hq = await login('krish@example.com', { role: 'hr' });
  await go(hq, '/reviews');
  const card = hq.locator('.pc', { hasText: 'Puneet' });
  await card.locator('button:has-text("+ Set a target")').click();
  await card.locator('.tform input[type=text]').fill('Run 2 webinars'); await card.locator('.tform input[type=number]').fill('2'); await card.locator('.tform button:has-text("Add target")').click(); await hq.waitForTimeout(900);
  await card.locator('.tform input[type=text]').fill('Send 60 LinkedIn messages'); await card.locator('.tform input[type=number]').fill('60'); await card.locator('.tform button:has-text("Add target")').click(); await hq.waitForTimeout(900);
  ok('HR sets a person’s weekly targets on Weekly reviews', /Run 2 webinars/.test(await card.textContent()) && /60 LinkedIn/.test(await card.textContent()) && (await card.locator('.tform select').count()) === 0);
  await hq.click('main a:has-text("Next")'); await hq.waitForURL(/\?w=/, { timeout: 10000 }).catch(() => {});
  ok('HR can plan next week’s targets', (await hq.locator('.pc button:has-text("+ Set a target")').count()) > 0);
  await go(P, '/goals');
  const t = P.locator('.target', { hasText: 'Run 2 webinars' });
  ok('Employee sees the targets HR set', (await t.count()) === 1);
  ok('Employee can’t remove a target', (await t.locator('button.x').count()) === 0);
  await t.locator('button[aria-label=Increase]').click(); await P.waitForTimeout(700); await t.locator('button[aria-label=Increase]').click(); await P.waitForTimeout(700); await t.locator('button[aria-label=Decrease]').click(); await P.waitForTimeout(900);
  ok('Employee updates progress on a manual target', /1\/2/.test(await t.textContent()));
  ok('Every target is updated with + / − (no auto targets)', /0\/60/.test(await P.locator('.target', { hasText: '60 LinkedIn' }).textContent()));
  await P.fill('main textarea', 'Good week for outreach; need the student list earlier.'); await P.click('button:has-text("Save review")');
  ok('Self-review saves', /Review saved/.test(await toast(P)));
  await go(hq, '/reviews');
  await hq.locator('.pc', { hasText: 'Puneet' }).locator('button[aria-label="Remove target Run 2 webinars"]').click(); await hq.waitForTimeout(900);
  ok('HR can remove a target', !/Run 2 webinars/.test(await hq.locator('.pc', { hasText: 'Puneet' }).textContent()));
  await P.click('main a:has-text("Next")'); await P.waitForURL(/\?w=/, { timeout: 10000 }).catch(() => {}); ok('Week navigation', /\?w=/.test(P.url()));
});

sec('6. My profile');
await step('profile', async () => {
  await go(P, '/profile');
  const fl = (label, i = 0) => P.locator('label.fl', { has: P.locator(`span:text-is("${label}"), span:has-text("${label}")`) }).nth(i);
  await P.setInputFiles('input[type=file]', PHOTO);
  ok('Photo upload (resized to 192px JPEG)', /Photo updated/.test(await toast(P)));
  await P.waitForSelector('.side .sb-me .av.ph img');
  ok('Photo appears on the sidebar avatar', (await P.locator('.side .sb-me img').count()) === 1);
  const photo = await one('select length(photo) n, left(photo, 23) h from people where id=$1', [ids.Puneet]);
  ok('Stored photo is a small JPEG', photo.h === 'data:image/jpeg;base64,' && photo.n < 80000, photo.n + ' bytes');
  await fl('Full name').locator('input').fill('Puneet Rao');
  await fl('Gender').locator('select').selectOption('Male');
  await fl('Date of birth').locator('input').fill('31022001'); await P.click('main button:has-text("Save profile")');
  ok('AC8: impossible date refused', /Date of birth/.test(await toast(P)));
  await fl('Date of birth').locator('input').fill('05042001');
  ok('AC8: digits auto-format to dd-mm-yyyy', (await fl('Date of birth').locator('input').inputValue()) === '05-04-2001');
  await fl('Highest qualification').locator('input').fill('B.Com');
  await fl('Mobile number').locator('input').fill('9876543210');
  const addr = { 'Flat / House no.': '12B', 'Area / Locality': 'Andheri West', 'City / Town / Village': 'Mumbai', 'District': 'Mumbai Suburban' };
  for (const [k, v] of Object.entries(addr)) await fl(k, 0).locator('input').fill(v);
  await fl('State / UT', 0).locator('select').selectOption('Maharashtra');
  await fl('PIN code', 0).locator('input').fill('40005'); await P.click('main button:has-text("Save profile")');
  ok('AC9: 5-digit PIN blocks save', /PIN/.test(await toast(P)));
  await fl('PIN code', 0).locator('input').fill('400058');
  await P.check('label.chk:has-text("Same as permanent") input');
  ok('AC10: "Same as permanent" mirrors and freezes every field incl. State and PIN',
    (await fl('PIN code', 1).locator('input').inputValue()) === '400058' && (await fl('State / UT', 1).locator('select').inputValue()) === 'Maharashtra' && await fl('PIN code', 1).locator('input').evaluate((e) => e.readOnly));
  await fl('Area / Locality', 0).locator('input').fill('Andheri East');
  ok('PRF-5: present address stays in sync live', (await fl('Area / Locality', 1).locator('input').inputValue()) === 'Andheri East');
  await P.locator('label.fl:has(> span:text-is("Name")) input').first().fill('Rekha Rao');
  await P.locator('label.fl:has(> span:text-is("Relationship")) select').first().selectOption('Parent');
  await P.locator('label.fl:has(> span:text-is("Contact number")) input').first().fill('9820012345');
  await P.click('main button:has-text("Save profile")');
  ok('Profile saves', /Profile saved/.test(await toast(P)));
  await P.waitForTimeout(800);
  ok('Profile reaches 100% complete', /Profile 100% complete/.test(await P.textContent('.pcomp')), (await P.textContent('.pc-top')));
  const rec = await one("select personal->>'presentAddr' a, personal->>'dob' dob from hr_records where person_id=$1", [ids.Puneet]);
  ok('PRF-6: one-line address composed; DOB stored as a date', /12B, Andheri East, Mumbai, Mumbai Suburban district, Maharashtra, India - 400058/.test(rec.a) && rec.dob === '2001-04-05', rec.a);
  ok('Employment details are read-only (locks)', (await P.locator('.rov .lk').count()) >= 10);
  await fl('Full name').locator('input').fill('Dr. Puneet Rao'); await P.click('main button:has-text("Save profile")'); await toast(P); await P.waitForTimeout(800);
  ok('AC11: title kept in display name ("Dr. Puneet")', (await P.textContent('.side .sb-me b')) === 'Dr. Puneet');
  await P.click('.subnav a:has-text("Password & reminders")'); await P.waitForURL(/\/profile\/security/);
  ok('Profile tabs: Password & reminders is its own page', (await P.locator('.subnav a[aria-current=page]').textContent()) === 'Password & reminders');
  await P.fill('input[name=current]', 'nope'); await P.fill('input[name=password]', 'new-password-1'); await P.click('button:has-text("Change password")');
  await P.waitForSelector('.err'); ok('Change password needs the current one', /current password/.test(await P.textContent('.err')));
  await P.fill('input[name=current]', 'muster-dev-1'); await P.fill('input[name=password]', 'new-password-1'); await P.click('button:has-text("Change password")');
  ok('Password changed', /Password changed/.test(await toast(P)));
  const p2 = await login('puneet@example.com', { pw: 'new-password-1' }); ok('New password works', p2.url().endsWith('/home'));
  ok('Push toggle explains when the server has no push keys', /Allow notifications|Allowed in this browser|Turn on reminders|can’t show|blocked/.test(await P.textContent('main')));
  await shot(P, 'employee-profile');
});

sec('7. Privacy: employees see only their own data');
await step('privacy', async () => {
  await go(P, '/home');
  ok('No Team section in an employee’s menu', (await P.locator('.side .ng:text-is("Team")').count()) === 0 && (await P.locator('.side a[href="/team"], .side a[href="/sheet"], .side a[href="/reviews"]').count()) === 0);
  for (const u of ['/team', '/sheet', '/reviews', `/team/${ids.Krish}`, '/hr', '/hr/leave', '/hr/leave/upcoming', '/hr/leave/balances', '/hr/edits', '/hr/claims', '/hr/records', '/hr/settings', '/hr/settings/team', '/hr/settings/accounts', '/hr/compliance', `/hr/records/${ids.Krish}`, `/hr/records/${ids.Krish}/bank`]) {
    await go(P, u); ok(`Employee is kept out of ${u}`, P.url().endsWith('/home'), P.url());
  }
  const r = await P.request.get(U + '/api/registers/employees'); ok('AC7: employee gets 403 from registers', r.status() === 403);
  await go(P, '/rules'); ok('Rules page shows the 7 sections from settings', (await P.locator('.rules h3').count()) === 7 && /10:15 AM/.test(await P.textContent('.rules')));
  ok('Rules say records are private to you and HR', /visible only to you and HR/.test(await P.textContent('.rules')));
  await shot(P, 'employee-menu');
});

sec('8. HR: desk, team leave, attendance edits');
let H;
await step('hr-desk', async () => {
  H = await login('krish@example.com', { role: 'hr' }); await closeGuide(H);
  ok('Logged in as HR', (await H.textContent('.rolesw b')) === 'HR');
  await go(H, '/hr');
  const tileN = async (label) => +(await H.locator('.strip.tiles .tile', { hasText: label }).locator('b').textContent());
  ok('HR desk: 5 count tiles that link to their pages, and the "Needs a decision" list', (await H.locator('.strip.tiles a.tile').count()) === 5 && /Needs a decision/.test(await H.textContent('main')));
  ok('HR desk no longer lists leave requests, edits or balances itself', (await H.locator('#requests, #edits').count()) === 0 && !/Leave balances/.test(await H.textContent('main')));
  ok('Forgot-password requests show on the HR to-do list, by name', /password reset \(Kavi\)/.test(await H.textContent('main')), (await H.textContent('main')).match(/[^.]*password reset[^.]*/)?.[0]);
  const lv0 = await tileN('Leave to decide');
  const sideLeave = +(await H.locator('.side a.nv[href="/hr/leave"] .nb').textContent().catch(() => '0'));
  ok('Team leave menu item shows the same count as the desk tile', sideLeave === lv0, `${sideLeave} vs ${lv0}`);
  await H.click('.strip.tiles .tile:has-text("Leave to decide")'); await H.waitForURL(/\/hr\/leave$/);
  ok('Leave tile opens the Team leave page on the Requests tab', (await H.locator('.subnav a[aria-current=page]').textContent()).startsWith('Requests'));
  const req = H.locator('#requests li', { hasText: 'Family wedding' });
  ok('Multi-day request shows as one row', (await req.count()) >= 1 && /3 working days/.test(await req.first().textContent()), await req.first().textContent());
  await req.first().locator('input').fill('Enjoy the wedding'); await req.first().locator('button:has-text("Approve")').click();
  ok('Approve leave with comment', /approved/i.test(await toast(H)));
  await H.waitForTimeout(500);
  const lv1 = +((await H.locator('.side a.nv[href="/hr/leave"] .nb').textContent().catch(() => '0')) || 0);
  ok('Menu count drops straight after approving', lv1 === lv0 - 1, `${lv0} → ${lv1}`);
  const st = await q("select status, hr_comment from leaves where person_id=$1 and date between $2 and $3", [ids.Puneet, L1, L2]);
  ok('All days of the request approved with the comment', st.length === 3 && st.every((x) => x.status === 'approved' && x.hr_comment === 'Enjoy the wedding'));
  await go(H, '/hr/edits');
  const ed = H.locator('#edits li', { hasText: 'Puneet' });
  ok('Attendance edits page lists the past-day edit with reason', (await ed.count()) === 1 && /Forgot to clock in/.test(await ed.textContent()));
  await ed.locator('button:has-text("Accept")').click(); ok('Edit accepted', /accepted/.test(await toast(H)));
  await go(H, '/hr/leave/upcoming');
  ok('Upcoming & absences tab shows the approved wedding leave', (await H.locator('section:has-text("Upcoming leave") li', { hasText: 'Puneet' }).count()) >= 3);
  const abs = H.locator('section:has-text("Unplanned leave") li', { hasText: 'Absent' }).first();
  if (await abs.count()) { await abs.locator('button:has-text("Mark approved leave")').click(); ok('Absence converted to approved leave', /approved leave/.test(await toast(H))); }
  await go(H, '/hr/leave/balances');
  ok('Balances tab: leave balances table', (await H.locator('section:has-text("Leave balances") tbody tr').count()) >= 15);
  const p = await login('puneet@example.com', { pw: 'new-password-1' }); await go(p, '/leave');
  ok('Employee sees Approved + HR comment', /Approved/.test(await p.textContent('main')) && /Enjoy the wedding/.test(await p.textContent('main')));
  // reject flow
  await p.click('main .toolbar button:has-text("Apply leave")'); await p.fill('.sheet input[type=date] >> nth=0', LH); await p.click('.sheet button:has-text("Apply leave")'); await toast(p);
  await go(H, '/hr/leave'); const r2 = H.locator('#requests li', { hasText: 'Puneet' }).first();
  await r2.locator('input').fill('Quarter-end, please move it'); await r2.locator('button:has-text("Reject")').click();
  ok('Reject leave', /rejected/i.test(await toast(H)));
  await go(p, '/leave'); ok('Employee sees Rejected with reason', /Rejected/.test(await p.textContent('main')) && /Quarter-end/.test(await p.textContent('main')));
  await shot(H, 'hr-desk');
});

sec('9. HR: team controls, reviews, records, registers');
await step('hr-team', async () => {
  // a fresh office check-in today for spot check
  const a = await login('khushi@example.com'); await closeGuide(a); await a.click('.clock button.btn.primary.xl'); await a.click('.sheet button[name=pick-mode][data-mode=office]'); await toast(a);
  await go(H, '/team');
  const row = H.locator('.pulse li', { hasText: 'Khushi' });
  ok('HR sees spot-check buttons on office check-ins', (await row.locator('.spot:has-text("Spot check")').count()) === 1);
  await row.locator('button:has-text("Not in")').click(); ok('Spot check "Not in" recorded', /Spot check/.test(await toast(H)));
  await H.waitForTimeout(800); ok('Spot check turns the day into "Not in office"', /Not in office/.test(await H.locator('.pulse li', { hasText: 'Khushi' }).textContent()));
  ok('HR sees "Needs your attention"', /Needs your attention/.test(await H.textContent('main')));
  await go(H, `/team/${ids.Krish}`);
  const ex = H.locator('button:has-text("Excuse late mark")').first();
  if (await ex.count()) { await ex.click(); ok('Excuse a late mark', /excused/.test(await toast(H))); }
  const d = H.locator('.dayrow').first();
  await d.locator('summary:has-text("Correct check-in")').click();
  await d.locator('label:has-text("In") input').fill('09:45'); await d.locator('label:has-text("Out") input').fill('18:15'); await d.locator('button:has-text("Save correction")').click();
  ok('HR corrects check-in/out time', /Correction saved/.test(await toast(H)));
  await H.waitForTimeout(800); ok('Corrected day marked "Corrected by HR"', /Corrected by HR/.test(await H.textContent('.dayrow >> nth=0')));
  await go(H, '/reviews');
  const card = H.locator('.pc', { hasText: 'Puneet' });
  await card.locator('button:has-text("Needs a push")').click(); await toast(H);
  await card.locator('textarea').fill('Strong outreach. Book 2 demos next week.'); await card.locator('button:has-text("Send feedback")').click();
  ok('Weekly feedback sent', /Feedback sent/.test(await toast(H)));
  const p = await login('puneet@example.com', { pw: 'new-password-1' }); await go(p, '/goals');
  ok('Employee sees status + feedback on Weekly goals', /Needs a push/.test(await p.textContent('main')) && /Book 2 demos/.test(await p.textContent('main')));
  await go(p, '/home'); ok('Home goals card shows the senior’s comment', /Book 2 demos/.test(await p.textContent('main')));
  await go(H, '/hr/records');
  ok('Records table lists everyone with profile %', (await H.locator('tbody tr').count()) >= 15 && /100%/.test(await H.textContent('tbody')));
  await go(H, `/hr/records/${ids.Puneet}`);
  const jf = (l) => H.locator('label.fl', { hasText: l }).first();
  await jf('Designation').locator('input').fill('Student Marketing Executive');
  await jf('Date of joining').locator('input').fill('30022025'); await H.click('button:has-text("Save record")');
  ok('Bad joining date refused', /Date of joining/.test(await toast(H)));
  await jf('Date of joining').locator('input').fill('01062025'); await jf('Appointment letter date').locator('input').fill('01062025');
  await jf('Monthly wages').locator('input').fill('25000'); await jf('Employment type').locator('select').selectOption('Permanent');
  await H.click('button:has-text("Save record")'); ok('Employment details saved', /Record saved/.test(await toast(H)));
  await go(H, '/hr/records'); ok('Appointment letter shows "Issued 01-06-2025"', /Issued 01-06-2025/.test(await H.locator('tr', { hasText: 'Puneet' }).textContent()));
  for (const k of ['employees', 'muster', 'attendance', 'leave', 'payroll']) {
    const r = await H.request.get(U + '/api/registers/' + k);
    const body = await r.text();
    const cd = r.headers()['content-disposition'] || '';
    let extra = true;
    if (k === 'employees') extra = /Dr\. Puneet Rao/.test(body) && /05-04-2001/.test(body) && /Student Marketing Executive/.test(body) && /400058/.test(body);
    if (k === 'muster') extra = /Codes: P office/.test(body);
    if (k === 'attendance') extra = /Corrected by HR|Entered by employee/.test(body) && /\d{2}-\d{2}-\d{4}/.test(body);
    if (k === 'leave') extra = /Casual leave entitled/.test(body);
    ok(`AC13: ${k} register downloads as CSV with full names / dd-mm-yyyy`, r.status() === 200 && /\.csv/.test(cd) && extra, cd);
  }
  await shot(H, 'hr-records');
});

sec('9b. Task assignment and themes');
await step('assign', async () => {
  await go(H, '/hr');
  ok('HR desk no longer shows the assign form or assigned list', (await H.locator('#assign').count()) === 0 && !/Assigned tasks/.test(await H.textContent('main')));
  await go(H, '/tasks'); await H.click('button:has-text("+ Assign a task")');
  const card = H.locator('.sheet #assign');
  await card.locator('input[type=text]').fill('Send the MoU draft to Axis Capital');
  await card.locator('label', { hasText: 'Puneet' }).locator('input').check();
  await card.locator('label', { hasText: 'Khushi' }).locator('input').check();
  await card.locator('button:has-text("Assign")').click();
  ok('HR assigns a task to two people', /assigned to 2 people/.test(await toast(H)));
  await go(H, `/team/${ids.Puneet}`);
  await H.locator('#assign input[type=text]').fill('Prepare the NMIMS demo deck'); await H.locator('#assign button:has-text("Assign")').click();
  ok('HR assigns from the person page', /assigned to/.test(await toast(H)));
  const p = await login('puneet@example.com', { pw: 'new-password-1' });
  const row = p.locator('.trow', { hasText: 'Send the MoU draft' });
  ok('Assigned task shows on the employee’s list with "from Krish"', (await row.count()) === 1 && /from Krish/.test(await row.textContent()));
  ok('Employee can’t delete an assigned task', (await row.locator('button.x').count()) === 0);
  await row.locator('select').selectOption('done'); await p.waitForTimeout(900);
  await go(H, `/team/${ids.Puneet}`);
  const AL = 'section:has-text("Tasks assigned to")';
  ok('HR sees the employee’s status on the assigned task', /open/.test(await H.textContent(AL)) && (await H.locator(`${AL} li`, { hasText: 'Prepare the NMIMS' }).count()) === 1);
  await H.click(`${AL} button:has-text("Show done")`);
  ok('Completed assigned task listed as Completed', /Completed/.test(await H.locator(`${AL} li`, { hasText: 'MoU' }).textContent()));
  await H.locator(`${AL} li`, { hasText: 'Prepare the NMIMS' }).locator('button:has-text("Withdraw")').click();
  ok('HR can withdraw an assigned task', /withdrawn/.test(await toast(H)));
  ok('Menu badges sit on the page that needs action, not on HR desk', (await H.locator('.side a.nv[href="/hr"] .nb').count()) === 0 && (await H.locator('.side a.nv .nb').evaluateAll((els) => els.every((e) => ['/requests', '/policies', '/hr/leave', '/hr/edits', '/hr/claims', '/hr/settings'].includes(e.closest('a').getAttribute('href'))))));
  // themes
  await H.click('.side .thsw button:has-text("Dark")'); await H.waitForTimeout(300);
  ok('Dark mode switch applies instantly', (await H.getAttribute('html', 'data-theme')) === 'dark');
  await H.reload(); await H.waitForLoadState('networkidle');
  ok('Dark mode is remembered (server-rendered, no flash)', (await H.getAttribute('html', 'data-theme')) === 'dark');
  await H.click('.side .thsw button:has-text("Auto")'); await H.waitForTimeout(300);
  ok('Auto follows the device', (await H.getAttribute('html', 'data-theme')) === null);
  ok('Home shows today’s status in the sidebar', /Not in|In|Done|Leave/.test(await p.textContent('.side .nd')));
});

sec('9c. Requests between teammates, and the self-tasks switch');
await step('requests', async () => {
  const p = await login('puneet@example.com', { pw: 'new-password-1' });
  await go(p, '/requests');
  const send = async (who, text) => {
    await p.click('button:has-text("+ Request work")');
    await p.selectOption('.sheet select', { label: who });
    await p.fill('.sheet input[type=text]', text);
    await p.fill('.sheet textarea', 'Needed for the HDFC call on Friday');
    await p.click('.sheet button:has-text("Send request")');
    return toast(p);
  };
  ok('Employee requests work from a teammate', /Request sent to Khushi/.test(await send('Khushi', 'Updated demo deck for HDFC')));
  await send('Khushi', 'Student list for NMIMS'); await send('Khushi', 'Logo files in SVG');
  ok('"You asked" lists the requests as Waiting', (await p.locator('#outgoing li:has-text("Waiting")').count()) === 3);
  await p.locator('#outgoing li', { hasText: 'Logo files' }).locator('button:has-text("Withdraw")').click();
  ok('Requester can withdraw a waiting request', /withdrawn/.test(await toast(p)));
  const k = await login('khushi@example.com'); await closeGuide(k);
  ok('Recipient sees a Home banner for waiting requests', /2 teammate requests waiting/.test(await k.textContent('main')));
  ok('Sidebar badge on Requests', (await k.textContent('.side a[href="/requests"] .nb')) === '2');
  await go(k, '/requests');
  const inc = (t) => k.locator('#incoming li', { hasText: t });
  await inc('Student list').locator('button:has-text("Decline")').click();
  await inc('Student list').locator('button:has-text("Send")').click();
  ok('Declining needs a reason', /why/.test(await toast(k)));
  await inc('Student list').locator('input').fill('Puneet has that list already'); await inc('Student list').locator('button:has-text("Send")').click();
  ok('Recipient declines with a reason', /Declined/.test(await toast(k)));
  await inc('Updated demo deck').locator('button:has-text("Accept")').click();
  ok('Recipient accepts', /Added to your tasks/.test(await toast(k)));
  await go(k, '/home');
  const row = k.locator('.trow', { hasText: 'Updated demo deck' });
  ok('Accepted request is on the recipient’s task list, tagged "requested by"', (await row.count()) === 1 && /requested by (Dr\. )?Puneet/.test(await row.textContent()));
  ok('Accepted request can’t be deleted from the list', (await row.locator('button.x').count()) === 0);
  await row.locator('select').selectOption('doing'); await k.waitForTimeout(900);
  await go(p, '/requests');
  ok('Requester sees live status of the task', /Accepted · In progress/.test(await p.locator('#outgoing li', { hasText: 'Updated demo deck' }).textContent()));
  ok('Requester sees the decline reason', /has that list already/.test(await p.locator('#outgoing li', { hasText: 'Student list' }).textContent()));
  const rq = await one("select status, task_date::text, task_id from task_requests where text='Updated demo deck for HDFC'");
  ok('DB: accepted request linked to the task', rq.status === 'accepted' && !!rq.task_id, JSON.stringify(rq));
  // self-tasks switch
  await go(H, '/hr/settings');
  await H.locator('label.chk', { hasText: 'Employees can add their own daily tasks' }).locator('input').uncheck(); await H.click('button:has-text("Save rules")'); await toast(H);
  await go(k, '/home');
  ok('With self-tasks off, employees have no "Add task" box', (await k.locator('#newtask').count()) === 0);
  await go(H, '/hr/settings');
  await H.locator('label.chk', { hasText: 'Employees can add their own daily tasks' }).locator('input').check(); await H.click('button:has-text("Save rules")'); await toast(H);
  await go(k, '/home'); ok('Turning it back on restores the box', (await k.locator('#newtask').count()) === 1);
});

sec('10. HR: compliance and settings');
await step('hr-settings', async () => {
  await go(H, '/hr/compliance');
  ok('Headcount strip and checklist', /employees on the team list/.test(await H.textContent('main')) && (await H.locator('.citem').count()) >= 10);
  const item = H.locator('.citem', { hasText: 'Name board in Marathi' });
  await item.locator('select').selectOption('done'); await toast(H);
  await item.locator('input[placeholder="dd-mm-yyyy"]').fill('10112026'); await item.locator('input[placeholder^="e.g."]').fill('Board installed at reception'); await H.click('h3:has-text("Applies to you now")'); await toast(H);
  await H.reload(); await H.waitForLoadState('networkidle');
  const it2 = H.locator('.citem', { hasText: 'Name board in Marathi' });
  ok('Compliance status, date and note persist', (await it2.locator('select').inputValue()) === 'done' && (await it2.locator('input[placeholder="dd-mm-yyyy"]').inputValue()) === '10-11-2026' && /reception/.test(await it2.locator('input[placeholder^="e.g."]').inputValue()));
  await go(H, '/hr/settings');
  const hol = nextWorkday(istToday, 12);
  await H.locator('label', { hasText: 'Grace period' }).locator('input').fill('20');
  await H.click('button:has-text("Save rules")');
  ok('Rules saved', /Rules saved/.test(await toast(H)));
  await go(H, '/holidays?y=' + hol.slice(0, 4)); await H.click('button:has-text("Edit holidays")');
  await H.click('button:has-text("Add a holiday")');
  await H.locator('.hol-row').last().locator('input[type=date]').fill(hol); await H.locator('.hol-row').last().locator('input[name="hol-name"]').fill('Test Festival');
  await H.click('button:has-text("Save holidays")');
  ok('Holiday added on the Holidays page', /Holidays saved/.test(await toast(H)));
  await go(H, '/rules'); ok('Rules page reflects new grace period (10:20 AM)', /10:20 AM/.test(await H.textContent('.rules')));
  await go(H, '/attendance?m=' + hol.slice(0, 7)); ok('Holiday appears on calendars', /Holiday/.test(await H.locator(`button.cd[title^="${fmtShort(hol)}"]`).textContent()));
  await go(H, '/hr/settings'); await H.locator('label', { hasText: 'Grace period' }).locator('input').fill('15'); await H.click('button:has-text("Save rules")'); await toast(H);
  // leave types
  await go(H, '/hr/settings/leave-types');
  const ltRows = () => H.locator('#leave-types .lt-row:not(.lt-head):not(.lt-fixed)');
  ok('Leave types card lists casual, earned and medical, plus built-in LWP', (await ltRows().count()) === 3 && /Leave without pay/.test(await H.textContent('#leave-types .lt-fixed')));
  await H.click('#leave-types button:has-text("Add leave type")');
  const nw = ltRows().nth(3);
  await nw.locator('input[aria-label="Leave type name"]').fill('Bereavement leave');
  await nw.locator('input[aria-label="Code"]').fill('ml'); await nw.locator('input[aria-label="Days per year"]').fill('3');
  await nw.locator('input[aria-label="No notice needed"]').check();
  await H.click('#leave-types button:has-text("Save leave types")');
  ok('Duplicate leave code refused', /ML is already used/.test(await toast(H)));
  await nw.locator('input[aria-label="Code"]').fill('BL');
  await ltRows().nth(2).locator('input[aria-label="Days per year"]').fill('10');
  await H.click('#leave-types button:has-text("Save leave types")');
  ok('HR adds a leave type and changes medical days', /Leave types saved/.test(await toast(H)));
  const lts = (await one("select value->'leaveTypes' lt from app_config where key='settings'")).lt;
  ok('DB: new type stored with a stable id', lts.some((x) => x.id === 'bereavement' && x.code === 'BL' && x.days === 3 && x.noNotice) && lts.find((x) => x.id === 'medical').days === 10, JSON.stringify(lts));
  await go(H, '/rules'); ok('Rules page lists the new type', /Bereavement leave \(BL\): 3 days/.test(await H.textContent('.rules')));
  P = await login('puneet@example.com', { pw: 'new-password-1' }); await closeGuide(P);
  await go(P, '/leave');
  ok('Employee sees the new balance and the new medical total', /3\s*\/\s*3\s*Bereavement leave left/.test(await P.textContent('.strip')) && /\/\s*10\s*Medical leave left/.test(await P.textContent('.strip')), P.url() + ' ' + (await P.textContent('.strip').catch(() => 'no strip')));
  await P.click('main .toolbar button:has-text("Apply leave")');
  await P.waitForSelector('.sheet select');
  ok('New type is offered when applying', (await P.locator('.sheet select >> nth=1').locator('option[value="bereavement"]').count()) === 1); await P.keyboard.press('Escape');
  await go(H, '/hr/settings/leave-types');
  await ltRows().nth(2).locator('button[aria-label^="Remove"]').click(); await H.click('#leave-types button:has-text("Save leave types")');
  ok('A type already used (medical) can’t be removed', /already been used/.test(await toast(H)));
  await go(H, '/hr/settings/leave-types');
  await ltRows().nth(3).locator('input[aria-label="Offered"]').uncheck(); await H.click('#leave-types button:has-text("Save leave types")'); await toast(H);
  await go(P, '/leave'); await P.click('main .toolbar button:has-text("Apply leave")');
  await P.waitForSelector('.sheet select');
  ok('Retired type is no longer offered', (await P.locator('.sheet select >> nth=1').locator('option[value="bereavement"]').count()) === 0); await P.keyboard.press('Escape');
  await go(H, '/hr/settings/leave-types');
  await ltRows().nth(3).locator('button[aria-label^="Remove"]').click(); await ltRows().nth(2).locator('input[aria-label="Days per year"]').fill('7');
  await H.click('#leave-types button:has-text("Save leave types")');
  ok('An unused type can be removed', /Leave types saved/.test(await toast(H)) && !(await one("select value->'leaveTypes' lt from app_config where key='settings'")).lt.some((x) => x.id === 'bereavement'));
  // add person -> registers with that email -> linked automatically
  await go(H, '/hr/settings/team');
  await H.click('button:has-text("Add person")');
  await H.locator('.sheet label', { hasText: 'Full name' }).locator('input').fill('Tanvi Desai');
  await H.locator('.sheet label', { hasText: 'Role' }).locator('input').fill('College Marketing');
  await H.locator('.sheet label', { hasText: 'Email' }).locator('input').fill('tanvi@example.com');
  await H.click('.sheet button:has-text("Add person")');
  const t = await toast(H); ok('Add person gets the next code', /added as ZET-\d+/.test(t), t);
  const r = await newPage(); await go(r, '/signin'); await r.click('button.link:has-text("Create your password")');
  await r.fill('input[name=email]', 'tanvi@example.com'); await r.fill('input[name=name]', 'Tanvi Desai'); await r.fill('input[name=password]', 'tanvi-pass-1'); await r.click('button.btn.primary.xl');
  await r.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 15000 }).catch(() => {});
  ok('Person added by HR links automatically on first sign-in (no pending)', r.url().endsWith('/home'), r.url());
  // pending registration from section 1: approve
  await go(H, '/hr/settings/team');
  const pend = H.locator('#pending li', { hasText: 'Meera' });
  await pend.locator('input[aria-label=Role]').fill('Content Writer'); await pend.locator('button:has-text("Add to team")').click();
  ok('Approve a pending registration', /added to the team/.test(await toast(H)));
  const m = await login('meera.test@gmail.com', { pw: 'meera-pass-1' }); ok('Approved person can now use the app', m.url().endsWith('/home'));
  // pending → link to existing (Chitra has no login)
  const reg = await newPage(); await go(reg, '/signin'); await reg.click('button.link:has-text("Create your password")');
  await reg.fill('input[name=email]', 'chitra.personal@gmail.com'); await reg.fill('input[name=name]', 'Chitra N'); await reg.fill('input[name=password]', 'chitra-pass-1'); await reg.click('button.btn.primary.xl');
  await reg.waitForURL('**/pending', { timeout: 15000 }).catch(() => {});
  await go(H, '/hr/settings/team');
  const pc = H.locator('#pending li', { hasText: 'Chitra N' });
  await pc.locator('select[aria-label^="Link"]').selectOption({ label: 'Chitra' }); await pc.locator('button:has-text("Link")').click();
  ok('Link a registration to an existing roster entry', /Linked/.test(await toast(H)));
  const c = await login('chitra.personal@gmail.com', { pw: 'chitra-pass-1' }); ok('Linked person signs in to their existing record', c.url().endsWith('/home') && /Chitra/.test(await c.textContent('.sb-me b')));
  // rename (NAME-4) and deactivate
  await go(H, '/hr/settings/team');
  let rr = await rowFor(H, 'Vritee');
  await rr.locator('input[aria-label="Display name"]').fill('Vriti'); await rr.locator('button:has-text("Save")').click(); await toast(H);
  ok('NAME-4: rename in Settings changes the display name', (await one('select full_name from people where id=$1', [ids.Vritee])).full_name === 'Vriti');
  rr = await rowFor(H, 'Kavi');
  await rr.locator('label:has-text("Active") input').uncheck(); await rr.locator('button:has-text("Save")').click(); await toast(H);
  const k = await newPage(); await go(k, '/signin'); await k.fill('input[name=email]', 'kavi@example.com'); await k.fill('input[name=password]', 'muster-dev-1'); await k.click('button.btn.primary.xl');
  await k.waitForSelector('.err'); ok('Deactivated person can’t sign in', /closed/.test(await k.textContent('.err')));
  await go(H, '/team'); ok('Deactivated person leaves the team list', !/Kavi/.test(await H.textContent('.pulse')));
  // HR (not superadmin) limits
  await go(H, '/hr/settings/team');
  rr = await rowFor(H, 'Radhika');
  await rr.locator('button:has-text("More")').click();
  ok('HR can’t grant HR access', await rr.locator('label:has-text("HR access") input').isDisabled());
  await go(H, '/hr/settings/accounts');
  ok('HR can’t reset a superadmin’s login', /managed by a superadmin/.test(await H.textContent('#accounts li:has-text("Suketu")')));
  await H.locator('#accounts li', { hasText: 'Aditya' }).locator('button:has-text("Reset password")').click();
  await H.waitForSelector('.temp-pw'); const temp = (await H.textContent('.temp-pw')).trim(); await H.click('.sheet button:has-text("Done")');
  ok('HR resets an employee password (12-char temp)', temp.length === 12);
  const ad = await login('aditya@example.com', { pw: temp }); await ad.waitForURL('**/change-password', { timeout: 10000 }).catch(() => {}); ok('Temp password forces a new password', ad.url().includes('/change-password'));
  await ad.fill('input[name=password]', 'aditya-new-1'); await ad.click('button:has-text("Change password")');
  await ad.waitForURL('**/home').catch(() => {}); ok('After choosing a new password, lands on Home', ad.url().endsWith('/home'));
  await shot(H, 'hr-settings');
});

sec('11. Superadmin');
await step('superadmin', async () => {
  const S = await login('harsh@example.com', { role: 'hr' }); await closeGuide(S);
  ok('Logged in as Superadmin', (await S.textContent('.rolesw b')) === 'Superadmin');
  ok('Superadmin has their own clock card', (await S.locator('#sec-checkin').count()) === 1);
  await go(S, '/hr/settings/team');
  const rr = await rowFor(S, 'Radhika');
  await rr.locator('button:has-text("More")').click(); await rr.locator('label:has-text("HR access") input').check(); await rr.locator('button:has-text("Save")').click();
  ok('Superadmin grants HR access', /Saved/.test(await toast(S)));
  const rd = await login('radhika@example.com', { role: 'hr' }); ok('New HR person can sign in as HR (QR setup)', rd.url().endsWith('/home') && (await rd.textContent('.rolesw b')) === 'HR');
  const me = await rowFor(S, 'Harsh');
  await me.locator('button:has-text("More")').click(); ok('Superadmin can’t remove their own superadmin access', await me.locator('label:has-text("Superadmin") input').isDisabled());
  await go(S, '/hr/settings/accounts');
  await S.locator('#accounts li', { hasText: 'Krish' }).locator('button:has-text("Reset 2-step")').click();
  ok('Superadmin resets someone’s 2-step verification', /2-step verification reset/.test(await toast(S)));
  delete secrets['krish@example.com'];
  const k2 = await login('krish@example.com', { role: 'hr' }); ok('After reset, HR scans a new QR code', k2.url().endsWith('/home') && !!secrets['krish@example.com']);
  S.once('dialog', (d) => d.accept());
  await S.locator('#accounts li', { hasText: 'Shama' }).locator('button:has-text("Unlink")').click();
  ok('Superadmin unlinks a login', /Unlinked/.test(await toast(S)));
  const sh = await newPage(); await go(sh, '/signin'); await sh.fill('input[name=email]', 'shama@example.com'); await sh.fill('input[name=password]', 'muster-dev-1'); await sh.click('button.btn.primary.xl');
  await sh.waitForSelector('.err'); ok('Unlinked person must create a new password', /haven’t set a password/.test(await sh.textContent('.err')));
  const imp = await newPage(); await go(imp, '/signin'); await imp.click('button.link:has-text("Create your password")');
  await imp.fill('input[name=email]', 'imposter@gmail.com'); await imp.fill('input[name=name]', 'Shama'); await imp.fill('input[name=code]', (await one('select emp_no from people where id=$1', [ids.Shama])).emp_no); await imp.fill('input[name=password]', 'imposter-123'); await imp.click('button.btn.primary.xl');
  await imp.waitForSelector('.err'); ok('Nobody can claim an HR account with code + name', /linked by email only/.test(await imp.textContent('.err')));
  const audit = await q("select action, count(*)::int n from audit_log group by 1 order by 1");
  ok('Audit log records HR actions', audit.length >= 10, audit.map((a) => `${a.action}:${a.n}`).join(' '));
});

sec('12. Reminders (cron)');
await step('cron', async () => {
  const s0 = (await one("select value from app_config where key='settings'")).value;
  // Make "now" fall after every deadline: start 01:00, plan by 01:30, summary by 02:00; today a working day.
  const nowM = (() => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number); return h * 60 + m; })();
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const s1 = { ...s0, workdays: [0, 1, 2, 3, 4, 5, 6], goLive: addD(istToday, -30), officeStart: hm(Math.max(0, nowM - 120)), graceMin: 0, planBy: hm(Math.max(0, nowM - 60)), eodBy: hm(Math.max(0, nowM - 30)) };
  await q("update app_config set value=$1 where key='settings'", [s1]);
  await q("delete from reminder_log");
  const P2 = await login('vritee@example.com'); await closeGuide(P2); await P2.click('.clock button.btn.primary.xl'); await P2.click('.sheet button[name=pick-mode][data-mode=office]'); await toast(P2); // checked in, no tasks, not out
  let r = await (await fetch(U + '/api/cron/reminders', { headers: { authorization: 'Bearer ' + CRON } })).json();
  ok('Cron sends check-in reminders to people not clocked in', r.sent?.some((x) => x.endsWith(':checkin')), (r.sent || []).length + ' sent');
  ok('Cron sends "add tasks" and "clock out" reminders', r.sent?.some((x) => x.endsWith(':plan')) && r.sent?.some((x) => x.endsWith(':eod')), JSON.stringify(r).slice(0, 200));
  r = await (await fetch(U + '/api/cron/reminders?key=' + CRON)).json();
  ok('Second run sends nothing new (once a day each)', Array.isArray(r.sent) && r.sent.length === 0, JSON.stringify(r));
  await q("update app_config set value=$1 where key='settings'", [s0]);
});

sec('12b. Bank, PAN and Aadhaar (encrypted)');
await step('ids', async () => {
  const KEY = crypto.createHash('sha256').update(process.env.DATA_KEY || 'dev-only-data-key-0123456789abcdef0123456789').digest();
  const openSealed = (x) => { const b = Buffer.from(x.slice(3), 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString()); };
  const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  const vOk = (n) => { let c = 0; n.split('').reverse().map(Number).forEach((d, i) => { c = VD[c][VP[i % 8][d]]; }); return c === 0; };
  let AAD = ''; for (let d = 0; d <= 9; d++) if (vOk('49876543210' + d)) AAD = '49876543210' + d;
  const PAN = 'KHUSH1234K', ACCT = '50100987654321', BAD_AAD = AAD.slice(0, 11) + ((+AAD[11] + 1) % 10);
  const kid = await pid('Khushi');
  await q('update hr_records set secure=null where person_id=$1', [kid]);
  await q("delete from audit_log where action like 'ids.%'");

  const k = await login('khushi@example.com'); await closeGuide(k);
  await go(k, '/profile/bank');
  const S = '#bank-ids';
  ok('Profile has an encrypted "Bank and ID details" section', await k.locator(S).isVisible() && /Encrypted/.test(await k.textContent(S)));
  ok('Old "don’t enter Aadhaar" note is gone', !(await k.content()).includes('Don’t enter Aadhaar'));
  await k.fill(S + ' input[name="id-pan"]', 'ABC123');
  await k.click(S + ' button:has-text("Save bank and ID details")');
  ok('Bad PAN is refused', /PAN should be 10/.test(await toast(k)));
  await k.fill(S + ' input[name="id-pan"]', PAN.toLowerCase());
  await k.fill(S + ' input[name="id-aadhaar"]', BAD_AAD);
  await k.click(S + ' button:has-text("Save bank and ID details")');
  ok('Aadhaar with a typo (checksum) is refused', /typo/.test(await toast(k)));
  await k.fill(S + ' input[name="id-aadhaar"]', AAD.replace(/(\d{4})(?=\d)/g, '$1 '));
  await k.fill(S + ' input[name="id-bankHolder"]', 'Khushi Test');
  await k.selectOption(S + ' select', 'Savings');
  await k.fill(S + ' input[name="id-bankAcct"]', ACCT);
  ok('A new account number asks to be typed twice', await k.locator(S + ' input[name="id-bankAcct2"]').isVisible());
  await k.fill(S + ' input[name="id-bankAcct2"]', ACCT.slice(0, -1) + '0');
  await k.fill(S + ' input[name="id-ifsc"]', 'hdfc0001234');
  await k.fill(S + ' input[name="id-bankName"]', 'HDFC Bank');
  await k.fill(S + ' input[name="id-bankBranch"]', 'Andheri East');
  await k.click(S + ' button:has-text("Save bank and ID details")');
  ok('Mismatched account numbers are refused', /don’t match/.test(await toast(k)));
  await k.fill(S + ' input[name="id-bankAcct2"]', ACCT);
  await k.click(S + ' button:has-text("Save bank and ID details")');
  ok('Employee saves bank, PAN and Aadhaar', /saved/i.test(await toast(k)));

  const row = await one('select secure from hr_records where person_id=$1', [kid]);
  ok('Stored encrypted (no PAN, Aadhaar or account number in the database)', row?.secure?.startsWith('v1.') && ![PAN, AAD, ACCT, 'HDFC'].some((x) => row.secure.includes(x)));
  const dec = openSealed(row.secure);
  ok('Decrypts with DATA_KEY to what was typed (normalised)', dec.pan === PAN && dec.aadhaar === AAD && dec.bankAcct === ACCT && dec.ifsc === 'HDFC0001234' && dec.acctType === 'Savings');
  ok('Audit log records which fields changed, not the values', await (async () => { const a = await one("select detail from audit_log where action='ids.save' and target_id=$1", [kid]); return a && a.detail.fields.includes('pan') && !JSON.stringify(a.detail).includes(PAN); })());

  await go(k, '/profile/bank');
  const html = await k.content();
  ok('Page sends only masked numbers to the browser', ![PAN, AAD, ACCT].some((x) => html.includes(x)) && html.includes('XXXX XXXX ' + AAD.slice(-4)) && html.includes('XXXXXX' + PAN.slice(-4)));
  ok('Bank name and IFSC are shown as saved', (await k.inputValue(S + ' input[name="id-ifsc"]')) === 'HDFC0001234');
  await k.fill(S + ' input[name="id-bankBranch"]', 'Powai');
  await k.click(S + ' button:has-text("Save bank and ID details")'); await toast(k);
  const dec2 = openSealed((await one('select secure from hr_records where person_id=$1', [kid])).secure);
  ok('Saving without retyping keeps the masked numbers', dec2.pan === PAN && dec2.aadhaar === AAD && dec2.bankAcct === ACCT && dec2.bankBranch === 'Powai');
  await k.click(S + ' button:has-text("Show full numbers")');
  await k.waitForFunction((v) => document.querySelector('#bank-ids input[name="id-pan"]')?.value === v, PAN, { timeout: 5000 }).catch(() => {});
  ok('"Show full numbers" reveals them', (await k.inputValue(S + ' input[name="id-pan"]')) === PAN);
  ok('Viewing full numbers is audited', !!(await one("select 1 from audit_log where action='ids.view' and actor_id=$1 and target_id=$1", [kid])));
  await k.click(S + ' button:has-text("Hide numbers")');
  ok('"Hide numbers" clears them from the screen', (await k.inputValue(S + ' input[name="id-pan"]')) === '');

  const h = await login('krish@example.com', { role: 'hr' });
  await go(h, '/hr/records');
  const tr = h.locator('tr', { hasText: await codeOf('Khushi') });
  ok('Records list shows Bank & ID status', (await tr.textContent()).includes('Bank, PAN, Aadhaar') && (await h.content()).includes('Bank &amp; ID'));
  await go(h, '/hr/records/' + kid + '/bank');
  ok('HR sees the masked numbers on the employee record', (await h.content()).includes('XXXXXX' + PAN.slice(-4)) && !(await h.content()).includes(PAN));
  await h.click(S + ' button:has-text("Show full numbers")');
  await h.waitForFunction((v) => document.querySelector('#bank-ids input[name="id-aadhaar"]')?.value === v, AAD, { timeout: 5000 }).catch(() => {});
  ok('HR can reveal, and that is audited under HR’s name', (await h.inputValue(S + ' input[name="id-aadhaar"]')) === AAD && !!(await one("select 1 from audit_log where action='ids.view' and actor_id=$1 and target_id=$2", [await pid('Krish'), kid])));
  await h.fill(S + ' input[name="id-aadhaar"]', '');
  await h.click(S + ' button:has-text("Save bank and ID details")'); await toast(h);
  const dec3 = openSealed((await one('select secure from hr_records where person_id=$1', [kid])).secure);
  ok('HR can remove a number (reveal, clear, save)', dec3.aadhaar === '' && dec3.pan === PAN);

  const v = await login('vritee@example.com'); await closeGuide(v);
  await go(v, '/profile/bank');
  ok('Another employee sees none of it', !(await v.content()).includes(PAN.slice(-4) + '<') && !(await v.content()).includes('KHUSH'));
  await go(v, '/hr/records/' + kid + '/bank');
  ok('Employees can’t open employee records', !v.url().includes('/hr/records'));
});

sec('12c. Meetings and timed tasks, reminders, and the fun bits');
await step('timed', async () => {
  const vid = ids.Vritee; // renamed to "Vriti" in section 11, so look up by id
  const vCode = (await one('select emp_no from people where id=$1', [vid])).emp_no;
  const nowM = (() => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return h * 60 + m; })();
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const late = nowM > 23 * 60 + 30; // too close to midnight for a slot later today
  const H2 = await login('krish@example.com', { role: 'hr' });
  await go(H2, `/team/${vid}`);
  const A = H2.locator('#assign');
  await A.locator('button:has-text("Time, meeting link or note")').click();
  ok('Assign form has time, meeting, link and note fields', await A.locator('input[name="t-from"]').isVisible() && await A.locator('textarea[name="t-note"]').isVisible() && await A.locator('input[name="t-link"]').isVisible());
  await A.locator('input[type=text]').first().fill('Weekly sync with Axis');
  await A.locator('label:has-text("This is a meeting") input').check();
  await A.locator('button:has-text("Assign")').click();
  ok('A meeting without a start time is refused', /needs a start time/.test(await toast(H2)));
  // Several days: From + To dates.
  const until = nextWorkday(istToday, 3);
  await A.locator('input[name="t-until"]').fill(until);
  await A.locator('input[name="t-from"]').fill('10:00');
  await A.locator('button:has-text("Assign")').click();
  ok('A meeting time with an end date is refused (meetings are one day)', /one day/.test(await toast(H2)));
  await A.locator('input[name="t-from"]').fill('');
  await A.locator('label:has-text("This is a meeting") input').uncheck();
  await A.locator('input[type=text]').first().fill('Prepare the Q1 placement report');
  await A.locator('button:has-text("Assign")').click();
  ok('HR assigns a task over several days (From–To)', /assigned to/i.test(await toast(H2)));
  const multi = (await one('select plan from day_logs where person_id=$1 and date=$2', [vid, istToday])).plan.find((x) => x.text === 'Prepare the Q1 placement report');
  ok('Saved on the start date with its end date', multi?.until === until);
  await H2.waitForFunction(() => /Prepare the Q1 placement report[^]*until/.test(document.querySelector('main')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
  ok('HR tracker shows "until …"', /Prepare the Q1 placement report[^]*until/.test(await H2.textContent('main')));
  await A.locator('button:has-text("Time, meeting link or note")').click().catch(() => {});
  await A.locator('input[type=text]').first().fill('Weekly sync with Axis');
  await A.locator('label:has-text("This is a meeting") input').check();
  if (!late) {
    await A.locator('input[name="t-from"]').fill(hhmm(nowM + 5));
    await A.locator('input[name="t-to"]').fill(hhmm(nowM + 2));
    await A.locator('button:has-text("Assign")').click();
    ok('End before start is refused', /after the start/.test(await toast(H2)));
    await A.locator('input[name="t-to"]').fill(hhmm(Math.min(nowM + 35, 23 * 60 + 59)));
    await A.locator('input[name="t-link"]').fill('javascript:alert(1)');
    await A.locator('button:has-text("Assign")').click();
    ok('A non-web link (javascript:) is refused', /web address/.test(await toast(H2)));
    await A.locator('input[name="t-link"]').fill('meet.google.com/abc-defg-hij');
    await A.locator('textarea[name="t-note"]').fill('Bring the pipeline numbers.\nAgenda in the doc.');
    await A.locator('select[name="t-remind"]').selectOption('10');
    await A.locator('button:has-text("Assign")').click();
    ok('HR assigns a meeting with time, link and note', /assigned to Vrit/i.test(await toast(H2)));
    const saved = (await one('select plan from day_logs where person_id=$1 and date=$2', [vid, istToday])).plan.find((x) => x.text === 'Weekly sync with Axis');
    ok('Saved with slot, meeting flag, https link, note and reminder', saved && saved.from === hhmm(nowM + 5) && saved.meeting === true && saved.link === 'https://meet.google.com/abc-defg-hij' && /pipeline/.test(saved.note) && saved.remind === 10);

    const V = await login('vritee@example.com'); await closeGuide(V);
    const row = V.locator('.trow', { hasText: 'Weekly sync with Axis' });
    ok('Employee sees "Meeting · time" on the task', /Meeting · \d/.test(await row.textContent()));
    ok('Employee gets a Join button that opens the link in a new tab', (await row.locator('a.tlink').getAttribute('href')) === 'https://meet.google.com/abc-defg-hij' && (await row.locator('a.tlink').getAttribute('target')) === '_blank' && /Join/.test(await row.locator('a.tlink').textContent()));
    ok('Employee sees the note', /Bring the pipeline numbers/.test(await row.textContent()));
    // Headless Chrome reports "denied"; act like a browser that hasn't been asked yet.
    await V.addInitScript(() => { if (window.Notification) Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); });
    await V.reload(); await V.waitForSelector('.nudge', { timeout: 5000 }).catch(() => {});
    ok('Task list offers to allow notifications', await V.locator('.nudge button:has-text("Allow notifications")').isVisible());
    await go(H2, `/team/${vid}`);
    ok('HR sees the time on the person’s day and in the tracker', /Meeting/.test(await H2.textContent('main')));

    await q("delete from reminder_log where kind like 'task:%'");
    let r = await (await fetch(U + '/api/cron/reminders', { headers: { authorization: 'Bearer ' + CRON } })).json();
    ok('Cron sends the meeting reminder when it’s due', (r.sent || []).includes(vCode + ':task'), JSON.stringify(r).slice(0, 200));
    r = await (await fetch(U + '/api/cron/reminders', { headers: { authorization: 'Bearer ' + CRON } })).json();
    ok('…and only once', !(r.sent || []).some((x) => x.endsWith(':task')));

    // Open tab shows the reminder itself (granted permission; fake the clock by making it due now).
    const ctx = V.context();
    await ctx.grantPermissions(['notifications'], { origin: U });
    await V.addInitScript(() => {
      window.__notes = [];
      const N = function (t, o) { window.__notes.push(t); }; N.permission = 'granted'; N.requestPermission = async () => 'granted';
      window.Notification = N;
      navigator.serviceWorker.getRegistration = async () => undefined;
    });
    await V.reload(); await V.waitForTimeout(1500);
    ok('Open tab shows the reminder (once, via the browser)', (await V.evaluate(() => window.__notes)).some((t) => /Meeting in 10 min: Weekly sync/.test(t)));
    await V.reload(); await V.waitForTimeout(1200);
    ok('Reloading doesn’t show it again', !(await V.evaluate(() => window.__notes)).length);

    await row.locator('select').selectOption('done');
    await V.waitForSelector('.meme[data-meme="done"]', { timeout: 8000 }).catch(() => {});
    ok('Marking a task done shows the "Success" meme', (await V.locator('.meme[data-meme="done"] img[src="/task-done.jpg"]').count()) === 1, 'meme shown: ' + ((await V.locator('.meme').getAttribute('data-meme').catch(() => null)) || 'none'));
    await V.click('.meme .x');
    ok('Meme closes with ×', !(await V.locator('.meme').count()));
  }

  // Repeating task (a daily standup): one copy per working day, shown once to HR, stopped from a day on.
  await go(H2, `/team/${vid}`);
  await A.locator('input[type=text]').first().fill('Daily standup test');
  await A.locator('input[name="t-repeat"]').check();
  await A.locator('input[name="t-repeat-until"]').fill(addD(istToday, 14));
  await A.locator('button:has-text("Assign")').click();
  ok('HR sets a task to repeat every working day', /on \d+ working days/.test(await toast(H2)));
  const st = (await one("select value from app_config where key='settings'")).value;
  const copies = await q("select date::text d from day_logs, jsonb_array_elements(plan) e where person_id=$1 and e->>'text'='Daily standup test' order by 1", [vid]);
  const wd = st.workdays || [1, 2, 3, 4, 5], hol = new Set((st.holidays || []).map((h) => String(h).slice(0, 10)));
  ok('…one copy on each working day, none on days off', copies.length >= 6 && copies.every((c) => wd.includes(new Date(c.d + 'T12:00:00Z').getUTCDay()) && !hol.has(c.d)), copies.length + ' copies');
  await go(H2, `/team/${vid}`);
  const li = H2.locator('.mini li', { hasText: 'Daily standup test' });
  ok('…and shows once in HR’s tracker with its end date', (await li.count()) === 1 && /every working day until/.test(await li.textContent()));
  H2.once('dialog', (d) => d.accept());
  await li.locator('button:has-text("Stop repeating")').click();
  ok('Stop repeating removes it from that day on', /stopped/.test(await toast(H2)) && (await q("select 1 from day_logs, jsonb_array_elements(plan) e where person_id=$1 and e->>'text'='Daily standup test'", [vid])).length === 0);

  // Late memes: 20 min late → Kermit; 40 min → running. Once a day each; not when excused.
  const V2 = await login('vritee@example.com'); await closeGuide(V2);
  const setLate = (mins, ex = false) => q("update day_logs set late_status='late', late_mins=$2, late_excused=$3 where person_id=$1 and date=$4", [vid, mins, ex, istToday]);
  const clearMemes = () => V2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('meme:')).forEach((k) => localStorage.removeItem(k)));
  // Clocked in yesterday, so the "back after a long break" meme doesn't take over.
  await q("insert into day_logs (person_id, date, check_in_at, mode) values ($1, $2::date - 1, ($2::date - 1)::timestamptz + interval '4 hours', 'office') on conflict (person_id, date) do update set check_in_at = coalesce(day_logs.check_in_at, excluded.check_in_at)", [vid, istToday]);
  await setLate(20); await clearMemes(); await go(V2, '/home');
  await V2.waitForSelector('.meme[data-meme="late15"]', { timeout: 8000 }).catch(() => {});
  const memeNow = async () => `shown: ${(await V2.locator('.meme').getAttribute('data-meme').catch(() => null)) || 'none'}; day: ${JSON.stringify(await one('select late_status, late_mins, late_excused, check_in_at is not null as in_ from day_logs where person_id=$1 and date=$2', [vid, istToday]))}`;
  ok('15–30 min late shows the Kermit meme', (await V2.locator('.meme[data-meme="late15"]').count()) === 1, await memeNow());
  await go(V2, '/home'); await V2.waitForTimeout(800);
  ok('…only once a day', !(await V2.locator('.meme').count()));
  await setLate(40); await clearMemes(); await go(V2, '/home');
  await V2.waitForSelector('.meme', { timeout: 5000 }).catch(() => {});
  ok('More than 30 min late shows the running meme', (await V2.locator('.meme[data-meme="late30"] img[src="/late-30.jpg"]').count()) === 1);
  await setLate(10); await clearMemes(); await go(V2, '/home'); await V2.waitForTimeout(800);
  ok('Under 15 min late: no meme', !(await V2.locator('.meme').count()));
  await setLate(40, true); await clearMemes(); await go(V2, '/home'); await V2.waitForTimeout(800);
  ok('Excused late: no meme', !(await V2.locator('.meme').count()));
  await q("update day_logs set late_status='exempt', late_mins=45, late_excused=false where person_id=$1 and date=$2", [vid, istToday]);
  await clearMemes(); await go(V2, '/home'); await V2.waitForTimeout(800);
  ok('Work-from-home (exempt): no meme', !(await V2.locator('.meme').count()));

  // Clocking out early (before the summary time) → SpongeBob.
  const s0 = (await one("select value from app_config where key='settings'")).value;
  await q("update app_config set value=$1 where key='settings'", [{ ...s0, eodBy: '23:59' }]);
  await clearMemes(); await go(V2, '/home');
  await V2.click('.topbar button:has-text("Clock out")');
  await V2.fill('.sheet textarea', 'Ran the weekly sync with Axis and sent the pipeline numbers to the team.');
  await V2.click('.sheet button.btn.primary');
  await V2.waitForSelector('.meme', { timeout: 6000 }).catch(() => {});
  ok('Clocking out early shows "Ight imma head out"', (await V2.locator('.meme[data-meme="early"] img[src="/early-out.jpg"]').count()) === 1);
  // Clocking out more than 2 hours after the summary time → "Go home".
  if (nowM > 125) {
    await q("update app_config set value=$1 where key='settings'", [{ ...s0, eodBy: '00:00' }]);
    await q('update day_logs set check_out_at=null where person_id=$1 and date=$2', [vid, istToday]);
    await clearMemes(); await go(V2, '/home');
    await V2.click('.topbar button:has-text("Clock out")');
    await V2.fill('.sheet textarea', 'Ran the weekly sync with Axis and sent the pipeline numbers to the team.');
    await V2.click('.sheet button.btn.primary');
    await V2.waitForSelector('.meme', { timeout: 6000 }).catch(() => {});
    ok('Clocking out late shows "Go home"', (await V2.locator('.meme[data-meme="lateOut"] img[src="/late-out.jpg"]').count()) === 1);
  }
  await q("update app_config set value=$1 where key='settings'", [s0]);

  // Just inside the grace period → "Right on schedule".
  const [sh, sm] = s0.officeStart.split(':').map(Number);
  const inAt = `${istToday}T${String(sh).padStart(2, '0')}:${String(sm + 1).padStart(2, '0')}:00+05:30`;
  await q("update day_logs set check_in_at=$3, late_status='none', late_mins=0, late_excused=false where person_id=$1 and date=$2", [vid, istToday, inAt]);
  await clearMemes(); await go(V2, '/home');
  await V2.waitForSelector('.meme', { timeout: 5000 }).catch(() => {});
  ok('Clocking in inside the grace period shows "Right on schedule"', (await V2.locator('.meme[data-meme="ontime"] img[src="/on-time.jpg"]').count()) === 1);

  // Flagging a blocker → "This is fine".
  await q('update day_logs set blocker=null, check_out_at=null where person_id=$1 and date=$2', [vid, istToday]);
  await go(V2, '/home');
  await V2.click('button:has-text("Stuck on something?")'); await V2.fill('.sheet textarea', 'Waiting on the Axis contract from legal'); await V2.click('.sheet button:has-text("Flag it")');
  await V2.waitForSelector('.meme[data-meme="blocker"]', { timeout: 6000 }).catch(() => {});
  ok('Flagging a blocker shows "This is fine"', (await V2.locator('.meme[data-meme="blocker"] img[src="/blocker.jpg"]').count()) === 1);

  // Back after 7+ days away → "Who are you?". Hide recent clock-ins, keep one 10 days ago.
  await q("update day_logs set check_in_at = null where person_id=$1 and date < $2 and date >= $2::date - 9", [vid, istToday]);
  await q("insert into day_logs (person_id, date, check_in_at, mode) values ($1, $2::date - 10, ($2::date - 10)::timestamptz + interval '5 hours', 'office') on conflict (person_id, date) do update set check_in_at = excluded.check_in_at", [vid, istToday]);
  await clearMemes(); await go(V2, '/home');
  await V2.waitForSelector('.meme[data-meme="back"]', { timeout: 8000 }).catch(() => {});
  ok('Back after 7+ days away shows "Wait a minute, who are you?"', (await V2.locator('.meme[data-meme="back"] img[src="/back.jpg"]').count()) === 1, await memeNow());

  // HR switch: Fun memes off → nothing shows.
  await go(H2, '/hr/settings');
  ok('Settings has a "Fun memes" switch, on by default', await H2.locator('input[name="memes"]').isChecked());
  await H2.locator('input[name="memes"]').uncheck();
  await H2.click('button:has-text("Save rules")'); await toast(H2);
  ok('HR turns memes off', (await one("select value->>'memes' m from app_config where key='settings'")).m === 'false');
  await setLate(40); await clearMemes(); await go(V2, '/home'); await V2.waitForTimeout(1000);
  ok('With memes off, a late clock-in shows nothing', !(await V2.locator('.meme').count()));
  await V2.click('button:has-text("Resolved")').catch(() => {});
  await q('update day_logs set blocker=null where person_id=$1 and date=$2', [vid, istToday]); await go(V2, '/home');
  await V2.click('button:has-text("Stuck on something?")'); await V2.fill('.sheet textarea', 'Still waiting on legal'); await V2.click('.sheet button:has-text("Flag it")');
  await toast(V2); await V2.waitForTimeout(600);
  ok('…and neither does flagging a blocker', !(await V2.locator('.meme').count()));
  await q("update app_config set value=$1 where key='settings'", [{ ...(await one("select value from app_config where key='settings'")).value, memes: true }]);
});

sec('12d. Holidays, birthdays, Christmas look, HR clock-in/out and task boards');
await step('festive', async () => {
  const H = await login('krish@example.com', { role: 'hr' });
  const E = await login('puneet@example.com', { pw: 'new-password-1' });
  const year = istToday.slice(0, 4);
  const settings = async () => (await one("select value from app_config where key='settings'")).value;

  // Holidays page: everyone can see it, only HR can edit.
  await go(E, '/holidays');
  ok('Employees have a Holidays page in the menu', await E.locator('.side a[href="/holidays"]').count() > 0 && /Holidays/.test(await E.textContent('main h2')));
  ok('…without an edit button', !(await E.locator('button:has-text("Edit holidays")').count()));
  await go(H, '/hr/settings');
  ok('Settings links to the Holidays page instead of a text box', await H.locator('a[href="/holidays"]').count() > 0 && !(await H.locator('textarea[placeholder*="Christmas"]').count()));
  await go(H, '/holidays');
  await H.click('button:has-text("Edit holidays")');
  await H.click('button:has-text("National holidays")');
  ok('National holidays button adds 5 rows', (await H.locator('.hol-row').count()) >= 5);
  await H.click('button:has-text("Add a holiday")');
  await H.locator('.hol-row').last().locator('input[type=date]').fill(`${year}-11-11`);
  await H.click('button:has-text("Save holidays")');
  ok('A holiday without a name is refused', /needs a name/.test(await toast(H)));
  await H.locator('.hol-row').last().locator('input[name="hol-name"]').fill('Company day');
  await H.click('button:has-text("Save holidays")');
  ok('HR saves the holiday list', /Holidays saved/.test(await toast(H)));
  const hol = (await settings()).holidays;
  ok('Saved in settings (Christmas and the extra day)', hol.includes(`${year}-12-25 Christmas`) && hol.includes(`${year}-11-11 Company day`), hol.join(', '));
  await go(E, '/holidays');
  ok('Employees see the list', /Christmas/.test(await E.textContent('main')) && /Republic Day/.test(await E.textContent('main')));
  // Saving the rules form must not wipe the holidays.
  await go(H, '/hr/settings'); await H.click('button:has-text("Save rules")'); await toast(H);
  ok('Saving the rules keeps the holidays', (await settings()).holidays.length === hol.length);

  // Christmas look.
  const fest = async (p) => p.evaluate(() => document.documentElement.getAttribute('data-fest'));
  await H.selectOption('select[name="festival"]', 'christmas'); await H.click('button:has-text("Save rules")'); await toast(H);
  await go(E, '/home');
  ok('Christmas look: snow and festive page', (await fest(E)) === 'christmas' && (await E.locator('.snow i').count()) > 10);
  ok('Home greets with Merry Christmas and a tree', /Merry Christmas/.test(await E.textContent('.hello h2')) && (await E.locator('.hello polygon').count()) > 0);
  await H.selectOption('select[name="festival"]', 'off'); await H.click('button:has-text("Save rules")'); await toast(H);
  await go(E, '/home');
  ok('Festival look off: no snow', !(await fest(E)) && !(await E.locator('.snow').count()));
  await H.selectOption('select[name="festival"]', 'auto'); await H.click('button:has-text("Save rules")'); await toast(H);
  const md = istToday.slice(5);
  await go(E, '/home');
  ok('Automatic: Christmas only from 15 Dec to 1 Jan', ((await fest(E)) === 'christmas') === (md >= '12-15' || md <= '01-01'));

  // Birthdays.
  const pu = ids.Puneet;
  const dob = `1996-${istToday.slice(5)}`;
  await q(`insert into hr_records (person_id, personal) values ($1, jsonb_build_object('dob', $2::text))
           on conflict (person_id) do update set personal = hr_records.personal || jsonb_build_object('dob', $2::text)`, [pu, dob]);
  const E2 = await login('puneet@example.com', { pw: 'new-password-1' });
  await closeGuide(E2);
  await E2.waitForSelector('.bday-card', { timeout: 8000 }).catch(() => {});
  ok('Birthday person sees "Happy birthday" after login', /Happy birthday, .*Puneet!/.test(await E2.locator('.bday-card h2').textContent({ timeout: 3000 }).catch(() => '')));
  ok('…and no meme on top of it', !(await E2.locator('.meme').count()));
  await E2.click('.bday-card button', { timeout: 5000 }).catch(() => {});
  await go(E2, '/home');
  ok('…once a day (not again on reload), and Home says Happy birthday', !(await E2.locator('.bday-card').count()) && /Happy birthday/.test(await E2.textContent('.hello h2', { timeout: 5000 }).catch(() => '')));
  const K = await login('khushi@example.com');
  ok('Teammates see whose birthday it is', /Puneet’s birthday today/.test(await K.textContent('main')));
  const nowM = (() => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return h * 60 + m; })();
  const cr = await (await fetch(`${U}/api/cron/reminders?key=${CRON}`)).json();
  if (nowM >= 9 * 60) {
    ok('Cron sends birthday notifications (to Puneet and the team)', (cr.sent || []).some((x) => /:bday$/.test(x)) && (cr.sent || []).some((x) => /:bday:/.test(x)), JSON.stringify(cr.sent).slice(0, 120));
    const again = await (await fetch(`${U}/api/cron/reminders?key=${CRON}`)).json();
    ok('…only once a day', !(again.sent || []).some((x) => /bday/.test(x)));
  } else ok('Birthday notifications wait until 9:00 (skipped before then)', !(cr.sent || []).some((x) => /bday/.test(x)));
  await go(H, '/hr/settings');
  ok('Settings has a Birthdays switch, on by default', await H.locator('input[name="birthdays"]').isChecked());
  await H.locator('input[name="birthdays"]').uncheck(); await H.click('button:has-text("Save rules")'); await toast(H);
  await go(K, '/home');
  ok('With birthdays off, teammates see nothing', !/birthday today/.test(await K.textContent('main')));
  await H.locator('input[name="birthdays"]').check(); await H.click('button:has-text("Save rules")'); await toast(H);

  // Kanban on Home.
  await q('insert into day_logs (person_id, date, plan) values ($1, $2, $3) on conflict (person_id, date) do update set plan = excluded.plan', [ids.Khushi, istToday, JSON.stringify([
    { id: 'kb1', text: 'Board task one', status: 'todo' }, { id: 'kb2', text: 'Board task two', status: 'todo' }, { id: 'kb3', text: 'Board task three', status: 'doing' }])]);
  await go(K, '/home');
  await K.click('.vsw button:has-text("Board")');
  ok('Home tasks switch to a board with 5 columns', (await K.locator('.kanban .kcol').count()) === 5);
  ok('Cards sit in their status column', (await K.locator('.kcol.k-todo .kcard').count()) === 2 && (await K.locator('.kcol.k-doing .kcard').count()) === 1);
  await K.locator('.kcard:has-text("Board task one") select').selectOption('done');
  await K.waitForTimeout(800);
  const kplan = async () => (await one('select plan from day_logs where person_id=$1 and date=$2', [ids.Khushi, istToday])).plan;
  ok('Changing status on a card saves it (moves to Done)', (await kplan()).find((x) => x.id === 'kb1')?.status === 'done' && (await K.locator('.kcol.k-done .kcard:has-text("Board task one")').count()) === 1);
  // Headless Chrome's mouse drag carries no data, so fire the real drag events with one shared DataTransfer.
  const dt = await K.evaluateHandle(() => new DataTransfer());
  await K.locator('.kcard:has-text("Board task two")').dispatchEvent('dragstart', { dataTransfer: dt });
  await K.locator('.kcol.k-hold').dispatchEvent('dragover', { dataTransfer: dt });
  await K.locator('.kcol.k-hold').dispatchEvent('drop', { dataTransfer: dt });
  await K.waitForTimeout(800);
  ok('Dragging a card to another column saves it', (await kplan()).find((x) => x.id === 'kb2')?.status === 'hold', (await kplan()).find((x) => x.id === 'kb2')?.status);
  await go(K, '/home');
  ok('The board view is remembered', (await K.locator('.kanban').count()) === 1);
  await K.click('.vsw button:has-text("List")');

  // Edit and priority.
  await q(`update day_logs set plan = plan || $3::jsonb where person_id=$1 and date=$2`, [ids.Khushi, istToday, JSON.stringify([{ id: 'as1', text: 'Task from HR', status: 'todo', assignedBy: ids.Krish, assignedByName: 'Krish', priority: 'low' }])]);
  await go(K, '/home');
  await K.fill('#newtask', 'Urgent client call');
  await K.selectOption('select[name="newtask-prio"]', 'high');
  await K.click('#sec-tasks button:has-text("Add task")'); await K.waitForTimeout(900);
  ok('New task saved with its priority', (await kplan()).find((x) => x.text === 'Urgent client call')?.priority === 'high');
  const rows = async () => (await K.locator('#sec-tasks .trow:not(.th) .ttx').allTextContents()).map((x) => x.trim());
  ok('Sorted by priority: High first, done last', /^High\s*Urgent client call/.test((await rows())[0]) && /Board task (one|three)/.test((await rows()).slice(-1)[0]), (await rows()).join(' | ').slice(0, 140));
  await K.selectOption('select[name="task-sort"]', 'added');
  ok('"Order added" keeps the original order', /Board task one/.test((await rows())[0]));
  await K.selectOption('select[name="task-sort"]', 'priority');
  ok('Each task shows an edit button', (await K.locator('#sec-tasks .trow .tedit').count()) === (await kplan()).length);
  await K.locator('#sec-tasks .trow', { hasText: 'Board task two' }).locator('.tedit').click();
  await K.waitForSelector('.sheet:has-text("Edit task")', { timeout: 5000 }).catch(() => {});
  await K.fill('.sheet input[name="te-text"]', 'Board task two (renamed)'); await K.selectOption('.sheet select[name="te-prio"]', 'low');
  await K.click('.sheet button[name="te-save"]');
  ok('Employee edits own task wording and priority', /Task updated/.test(await toast(K)) && (await kplan()).some((x) => x.text === 'Board task two (renamed)' && x.priority === 'low'));
  await K.locator('#sec-tasks .trow', { hasText: 'Task from HR' }).locator('.tedit').click();
  await K.waitForSelector('.sheet:has-text("Edit task")', { timeout: 5000 }).catch(() => {});
  ok('HR’s task: wording locked, priority editable', await K.locator('.sheet input[name="te-text"]').getAttribute('readonly') !== null && /only its priority/.test(await K.textContent('.sheet')));
  await K.selectOption('.sheet select[name="te-prio"]', 'high'); await K.click('.sheet button[name="te-save"]'); await toast(K);
  ok('…its priority is saved', (await kplan()).find((x) => x.id === 'as1')?.priority === 'high');
  await K.click('.vsw button:has-text("Board")');
  ok('Board cards have edit buttons and High sits at the top of its column', (await K.locator('.kcard .tedit').count()) > 0 && /^High/.test((await K.locator('.kcol.k-todo .kcard .ktx').first().textContent()).trim()));
  await K.click('.vsw button:has-text("List")');

  // HR: team tasks.
  await go(H, '/tasks');
  ok('HR has a Team tasks page', await H.locator('.side a[href="/tasks"]').count() > 0 && /completed|No tasks/.test(await H.textContent('main')));
  await H.click('.vsw button:has-text("Board")');
  ok('Team board shows everyone’s cards with names', (await H.locator('.kanban .kcard .kwho').count()) > 0 && (await H.locator('.kcard:has-text("Board task three")').count()) === 1);
  await H.locator('.kcard:has-text("Board task three") select').selectOption('done');
  await H.waitForTimeout(800);
  ok('HR can move someone’s task', (await kplan()).find((x) => x.id === 'kb3')?.status === 'done');
  ok('…and it is audited', !!(await one("select 1 from audit_log where action='task.status' and target_id=$1", [ids.Khushi])));
  await H.click('.vsw button:has-text("List")');
  await H.selectOption('select[name="tt-who"]', String(ids.Khushi));
  ok('List view, filtered to one person', (await H.locator('.tl-g').count()) === 1 && /Board task one/.test(await H.textContent('.tlist')));
  await H.locator('.tl-g .trow', { hasText: 'Urgent client call' }).locator('.tedit').click();
  await H.waitForSelector('.sheet:has-text("Edit task")', { timeout: 5000 }).catch(() => {});
  await H.fill('.sheet input[name="te-text"]', 'Urgent client call (Axis)'); await H.fill('.sheet textarea[name="te-note"]', 'Bring the deck');
  await H.click('.sheet button[name="te-save"]');
  ok('HR edits a task on Team tasks (wording and note)', /Task updated/.test(await toast(H)) && (await kplan()).some((x) => x.text === 'Urgent client call (Axis)' && x.note === 'Bring the deck'));
  ok('…audited', !!(await one("select 1 from audit_log where action='task.edit' and target_id=$1", [ids.Khushi])));
  await H.click('button:has-text("Assign a task")');
  ok('Assign a task opens from Team tasks, with a priority', await H.waitForSelector('.sheet #assign', { timeout: 5000 }).then(() => true, () => false) && await H.locator('.sheet select[name="t-prio"]').count() === 1);
  await H.keyboard.press('Escape');

  // HR clocks someone in and out.
  if (!sunday) {
    await q('delete from day_logs where person_id=$1 and date=$2', [ids.Radhika, istToday]);
    await q("delete from leaves where person_id=$1 and date=$2", [ids.Radhika, istToday]);
    await go(H, '/team');
    const row = H.locator('.pr', { hasText: 'Radhika' }).first();
    await row.locator('button[name="hr-clock"]:has-text("Clock in")').click();
    ok('HR opens Clock in for someone', await H.waitForSelector('.sheet:has-text("Clock in Radhika")', { timeout: 5000 }).then(() => true, () => false));
    await H.fill('.sheet input[name="hc-time"]', '23:59');
    await H.click('.sheet button[name="hc-save"]');
    const t1 = await toast(H);
    if (nowM < 23 * 60 + 50) ok('A future time is refused', /hasn’t happened/.test(t1), t1);
    await H.fill('.sheet input[name="hc-time"]', '00:00'); await H.fill('.sheet input[name="hc-time"]', new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() - 60000)));
    await H.click('.sheet button[name="hc-save"]');
    ok('HR clocks Radhika in', /clocked in at/.test(await toast(H)));
    const r1 = await one('select check_in_src, check_in_at, late_status from day_logs where person_id=$1 and date=$2', [ids.Radhika, istToday]);
    ok('Saved as clocked in by HR, with a late status', r1?.check_in_src === 'hr' && !!r1.check_in_at && !!r1.late_status, JSON.stringify(r1));
    ok('Audited', !!(await one("select 1 from audit_log where action='day.hrclock' and target_id=$1", [ids.Radhika])));
    await go(H, '/team');
    await H.locator('.pr', { hasText: 'Radhika' }).first().locator('button[name="hr-clock"]:has-text("Clock out")').click();
    await H.click('.sheet button[name="hc-save"]');
    ok('HR clocks Radhika out', /clocked out at/.test(await toast(H)));
    ok('Saved as clocked out by HR', (await one('select check_out_src from day_logs where person_id=$1 and date=$2', [ids.Radhika, istToday]))?.check_out_src === 'hr');
    await go(H, '/team');
    ok('No clock button once the day is done', !(await H.locator('.pr', { hasText: 'Radhika' }).first().locator('button[name="hr-clock"]').count()));
  }
  await shot(H, '12d-team-tasks');
});

sec('12e. Reimbursements (bill photo, HR approval, paid) and no overtime');
await step('claims', async () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await q('delete from reimbursements');
  const P = await login('puneet@example.com', { pw: 'new-password-1' }); await closeGuide(P);
  ok('Sidebar has Reimbursements for employees', (await P.locator('a.nv[href="/reimbursements"]').count()) > 0);
  await go(P, '/reimbursements'); await closeGuide(P);
  ok('Reimbursements page says there is no overtime or other extra pay', /no overtime or other extra pay/i.test(await P.locator('main').innerText()));
  await P.click('button[name=c-new]');
  await P.fill('input[name=c-amount]', '450'); await P.selectOption('select[name=c-cat]', 'Travel'); await P.fill('input[name=c-note]', 'Cab to the HDFC meeting');
  ok('Claim can’t be sent without a bill', await P.locator('button[name=c-submit]').isDisabled());
  await P.setInputFiles('input[name=c-file]', { name: 'bill.png', mimeType: 'image/png', buffer: PNG });
  await P.waitForSelector('img.rcpt-prev', { timeout: 8000 }).catch(() => {});
  ok('Bill photo shows a preview before sending', (await P.locator('img.rcpt-prev').count()) === 1);
  await P.click('button[name=c-submit]');
  const t1 = await toast(P); ok('Claim is sent to HR', /Claim for ₹450 sent to HR/.test(t1), t1);
  await P.waitForSelector('#mine li[data-claim]', { timeout: 8000 }).catch(() => {});
  ok('Claim is listed as waiting for HR', /Waiting for HR/.test(await P.locator('#mine').innerText()));
  const c = await one("select id, amount_paise, status, receipt like 'data:image/jpeg;base64,%' as jpg from reimbursements where person_id = (select id from people where email='puneet@example.com')");
  ok('Claim saved with amount in paise and the bill as a JPEG', c && c.amount_paise === 45000 && c.status === 'pending' && c.jpg, JSON.stringify({ ...c }));
  const rr = await P.request.get(U + '/api/receipts/' + c.id);
  ok('Claimant can open their bill', rr.status() === 200 && rr.headers()['content-type'] === 'image/jpeg', rr.status());
  const anon = await newPage(); const ra = await anon.request.get(U + '/api/receipts/' + c.id);
  ok('Bill can’t be opened signed out', ra.status() === 401, ra.status()); await anon.close();
  const K = await login('khushi@example.com'); await closeGuide(K);
  const rk = await K.request.get(U + '/api/receipts/' + c.id);
  ok('Another employee can’t open someone else’s bill', rk.status() === 404, rk.status());
  ok('Employees don’t see the HR review list', (await (await go(K, '/reimbursements'), K.locator('#review')).count()) === 0); await closeGuide(K);

  const H = await login('krish@example.com', { role: 'hr' }); await closeGuide(H);
  await go(H, '/hr'); await closeGuide(H); ok('HR desk to-do lists the claim', /1 reimbursement claim to decide/.test(await H.locator('main').innerText()));
  ok('Claims menu item shows a count', (await H.locator('.side a.nv[href="/hr/claims"] .nb').textContent().catch(() => '')) === '1');
  await go(H, '/reimbursements'); ok('HR’s own Reimbursements page has no review list', (await H.locator('#review').count()) === 0);
  await go(H, '/hr/claims'); await closeGuide(H);
  const row = H.locator(`#review li[data-claim="${c.id}"]`);
  ok('HR sees the claim with amount and name', /₹450 · .*Puneet/.test(await row.innerText()));
  await row.locator('button[name=c-reject]').click(); await row.locator('button:has-text("Send")').click();
  ok('Rejecting needs a reason', /Say briefly why/.test(await toast(H)));
  await row.locator('button:has-text("Back")').click();
  await row.locator('button[name=c-approve]').click();
  ok('HR approves the claim', /Approved/.test(await toast(H)));
  await H.waitForSelector(`#review li[data-claim="${c.id}"] button[name=c-paid]`, { timeout: 8000 }).catch(() => {});
  await H.locator(`#review li[data-claim="${c.id}"] button[name=c-paid]`).click();
  ok('HR marks it paid', /Marked as paid/.test(await toast(H)));
  const c2 = await one('select status, decided_by, paid_at from reimbursements where id=$1', [c.id]);
  ok('Claim is paid, with who decided recorded', c2.status === 'paid' && !!c2.decided_by && !!c2.paid_at, JSON.stringify({ ...c2 }));
  await go(P, '/reimbursements'); await closeGuide(P);
  ok('Employee sees the claim as paid and the total paid to them', /Paid/.test(await P.locator('#mine').innerText()) && /₹450\s*Paid to you/.test(await P.locator('.strip').innerText()));

  // Withdraw a second claim.
  await P.click('button[name=c-new]');
  await P.fill('input[name=c-amount]', '1,299.50'); await P.selectOption('select[name=c-cat]', 'Internet / phone'); await P.fill('input[name=c-note]', 'Mobile data top-up');
  await P.setInputFiles('input[name=c-file]', { name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await P.waitForSelector('img.rcpt-prev', { timeout: 8000 }).catch(() => {});
  await P.click('button[name=c-submit]'); ok('Amount with comma and paise is accepted', /₹1,299\.50/.test(await toast(P)));
  await P.waitForSelector('#mine li:has-text("Withdraw")', { timeout: 8000 }).catch(() => {});
  await P.locator('#mine button:has-text("Withdraw")').first().click();
  ok('Employee can withdraw a claim HR hasn’t decided', /Claim withdrawn/.test(await toast(P)));

  // HR can't decide their own claim.
  await go(H, '/reimbursements'); await closeGuide(H); await H.click('button[name=c-new]');
  await H.fill('input[name=c-amount]', '200'); await H.selectOption('select[name=c-cat]', 'Courier'); await H.fill('input[name=c-note]', 'Courier of documents');
  await H.setInputFiles('input[name=c-file]', { name: 'b.png', mimeType: 'image/png', buffer: PNG });
  await H.waitForSelector('img.rcpt-prev', { timeout: 8000 }).catch(() => {});
  await H.click('button[name=c-submit]'); await toast(H);
  await go(H, '/hr/claims');
  const own = await one("select id from reimbursements where person_id = (select id from people where email='krish@example.com') order by id desc limit 1");
  await H.waitForSelector(`#review li[data-claim="${own.id}"]`, { timeout: 8000 }).catch(() => {});
  const ownRow = H.locator(`#review li[data-claim="${own.id}"]`);
  ok('HR can’t approve their own claim', (await ownRow.locator('button[name=c-approve]').count()) === 0 && /Another HR person decides/.test(await ownRow.innerText()));

  await go(P, '/rules'); await closeGuide(P);
  const rules = await P.locator('main').innerText();
  ok('Rules: no overtime pay, reimbursements are the only extra', /no overtime or other extra pay/i.test(rules) && !/twice the normal rate/.test(rules));
  await go(H, '/team/' + (await one("select id from people where email='puneet@example.com'")).id); await closeGuide(H);
  ok('Person page has no overtime figure', !/Overtime/.test(await H.locator('main').innerText()));
  await q('delete from reimbursements');
});

sec('12f. Policies, procedures, employee manual and POSH');
await step('policies', async () => {
  await q("delete from policy_acks"); await q("delete from policies where slug not in ('posh', 'reimbursement')");
  const poshBody = (await one("select body from policies where slug='posh'")).body;
  await q("update policies set version=1, archived=false, must_ack=true where slug='posh'");
  const P = await login('puneet@example.com', { pw: 'new-password-1' }); await closeGuide(P);
  ok('Sidebar shows 1 policy to acknowledge', (await P.locator('a.nv[href="/policies"] .nb').first().textContent().catch(() => '')) === '1');
  await go(P, '/policies'); await closeGuide(P);
  const list = await P.locator('main').innerText();
  ok('Policies lists POSH (please acknowledge), Reimbursement policy and the attendance rules', /Prevention of Sexual Harassment/.test(list) && /Please acknowledge/.test(list) && /Reimbursement Policy/.test(list) && /Attendance & daily reporting rules/.test(list));
  ok('Employee manual section is there (empty for now)', /Employee manual/.test(list) && /hasn’t been added yet/.test(list));
  ok('Employees can’t add documents', (await P.locator('button[name=p-new]').count()) === 0);
  await go(P, '/policies/posh'); await closeGuide(P);
  const posh = await P.locator('main').innerText();
  ok('POSH policy covers the committee, how to complain, timelines and protections', /Internal Committee/.test(posh) && /within 3 months/.test(posh) && /within 90 days/.test(posh) && /Confidentiality/.test(posh) && /No retaliation/.test(posh) && /interns and trainees/.test(posh));
  ok('POSH headings and lists are formatted', (await P.locator('.md h3').count()) >= 10 && (await P.locator('.md ol li').count()) >= 5);
  ok('Acknowledge needs the "I have read" tick first', await P.locator('button[name=p-ackbtn]').isDisabled());
  await P.check('input[name=p-sure]'); await P.click('button[name=p-ackbtn]');
  ok('Employee acknowledges POSH', /acknowledgement is recorded/.test(await toast(P)));
  await P.waitForSelector('main .note:has-text("You acknowledged this version")', { timeout: 8000 }).catch(() => {});
  ok('Page shows it was acknowledged, badge is gone', /You acknowledged this version/.test(await P.locator('main').innerText()) && (await P.locator('a.nv[href="/policies"] .nb').count()) === 0);

  const H = await login('krish@example.com', { role: 'hr' }); await closeGuide(H);
  await go(H, '/hr'); await closeGuide(H);
  const desk = await H.locator('main').innerText();
  ok('HR desk reminds to name the POSH Internal Committee', /POSH policy: name the Internal Committee/.test(desk));
  ok('HR desk counts who hasn’t acknowledged POSH', /haven’t acknowledged the POSH policy/.test(desk));
  await go(H, '/policies/posh'); await closeGuide(H);
  ok('HR sees who has and hasn’t acknowledged', /Not yet:/.test(await H.locator('#acks').innerText()) && /Puneet/.test(await H.locator('#acks').innerText()));
  await H.click('button[name=p-edit]');
  await H.fill('textarea[name=p-body]', poshBody.replaceAll('[to be named by HR]', 'Test Member').replace('[IC email, to be added by HR]', 'ic@example.com'));
  await H.click('button[name=p-save]');
  ok('Editing POSH asks everyone to acknowledge again', /acknowledge the new version/.test(await toast(H)));
  ok('POSH is now version 2', (await one("select version from policies where slug='posh'")).version === 2);
  await go(H, '/hr'); await closeGuide(H); ok('Committee reminder is gone once names are filled in', !/name the Internal Committee/.test(await H.locator('main').innerText()));
  await go(P, '/home'); await closeGuide(P); ok('Employee is asked again after the change', (await P.locator('a.nv[href="/policies"] .nb').first().textContent().catch(() => '')) === '1');

  await go(H, '/policies'); await closeGuide(H); await H.click('button[name=p-new]');
  await H.fill('input[name=p-title]', 'Employee Handbook'); await H.selectOption('select[name=p-kind]', 'manual');
  await H.fill('input[name=p-summary]', 'How we work');
  await H.fill('textarea[name=p-body]', '## Welcome\nWe are **glad** you are here.\n- First item\n- Second item\n<script>window.__x=1</script>');
  await H.click('button[name=p-save]'); await toast(H);
  await H.waitForURL(/\/policies\/employee-handbook/, { timeout: 10000 }).catch(() => {});
  ok('HR adds the employee manual and lands on it', /\/policies\/employee-handbook/.test(H.url()));
  ok('Manual text is formatted, and HTML is shown as text, not run', (await H.locator('.md h3:has-text("Welcome")').count()) === 1 && (await H.locator('.md b:has-text("glad")').count()) === 1 && (await H.locator('.md ul li').count()) === 2 && /<script>/.test(await H.locator('.md').innerText()) && !(await H.evaluate(() => window.__x)));
  await go(P, '/policies'); await closeGuide(P); ok('Manual shows under Employee manual for everyone', /Employee Handbook/.test(await P.locator('#manual').innerText()));
  await q("delete from policy_acks"); await q("delete from policies where slug not in ('posh', 'reimbursement')");
  await q("update policies set body=$1, version=1 where slug='posh'", [poshBody]);
});

sec('13. Phone layout (390px) and timings');
await step('mobile', async () => {
  const m = await login('puneet@example.com', { pw: 'new-password-1', width: 390 });
  for (const u of ['/home', '/attendance', '/leave', '/goals', '/requests', '/reimbursements', '/policies', '/policies/posh', '/rules', '/profile']) {
    await go(m, u);
    const sw = await m.evaluate(() => document.documentElement.scrollWidth);
    ok(`AC14: ${u} has no horizontal scroll at 390px`, sw <= 390, `scrollWidth ${sw}`);
    await shot(m, 'mobile' + u.replace(/\//g, '-'));
  }
  ok('Bottom bar visible on phones', await m.locator('.bnav').isVisible());
  await m.click('.bnav a:has-text("More")'); await m.waitForSelector('.mmenu', { timeout: 5000 }).catch(() => {}); ok('"More" opens the full menu (9 links, no Team section for employees)', (await m.locator('.mmenu a.nv').count()) === 9 && (await m.locator('.mmenu a[href="/team"]').count()) === 0);
  const hm = await login('krish@example.com', { role: 'hr', width: 390 });
  for (const u of ['/hr', '/team', '/sheet', '/reviews', '/hr/records', '/hr/settings', '/hr/settings/team', '/hr/settings/accounts', '/hr/leave', '/hr/edits', '/hr/claims', '/profile/bank', '/hr/compliance']) { await go(hm, u); const sw = await hm.evaluate(() => document.documentElement.scrollWidth); ok(`AC14: ${u} has no horizontal scroll at 390px`, sw <= 390, `scrollWidth ${sw}`); }
});

if (sunday) await q("update app_config set value=$1 where key='settings'", [sBase]);
/* ---------- report ---------- */
ok('No browser errors on any page', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
await browser.close(); await db.end();
const failed = results.filter((r) => !r.pass);
const byUrl = {};
timings.forEach((t) => { (byUrl[t.url.split('?')[0]] ||= []).push(t.ms); });
const timing = Object.entries(byUrl).map(([u, a]) => [u, Math.round(a.reduce((x, y) => x + y, 0) / a.length), a.length]).sort((a, b) => b[1] - a[1]);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results, timing, pageErrors }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) { console.log('\nFailed:'); failed.forEach((f) => console.log(` ✗ [${f.section}] ${f.name} ${f.detail}`)); }
console.log('\nAverage load time (dev server, local DB):'); timing.forEach(([u, ms, n]) => console.log(`  ${u.padEnd(22)} ${String(ms).padStart(5)} ms  (${n}×)`));
process.exit(failed.length ? 1 : 0);

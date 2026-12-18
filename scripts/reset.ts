/**
 * Start fresh: back up everything, then clear all activity (attendance, leave, goals, requests,
 * audit log, reminders, sessions) and set the go-live date. People, logins, HR records and
 * settings are kept.
 *
 *   npm run reset                          dry run: shows what would be cleared
 *   npm run reset -- --confirm             back up + clear; go-live = next Monday
 *   npm run reset -- --confirm --go-live 2026-12-21
 *   npm run reset -- --confirm --logins    also clear passwords + 2-step (everyone gets new one-time passwords via `npm run roster -- --issue-passwords …`)
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const args = process.argv.slice(2);
const confirm = args.includes('--confirm');
const logins = args.includes('--logins');
const glIdx = args.indexOf('--go-live');
const ist = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const nextMonday = (() => { const d = new Date(ist + 'T00:00:00Z'); const w = d.getUTCDay(); d.setUTCDate(d.getUTCDate() + ((8 - w) % 7 || 7)); return d.toISOString().slice(0, 10); })();
const goLive = glIdx >= 0 ? args[glIdx + 1] : nextMonday;
if (!/^\d{4}-\d{2}-\d{2}$/.test(goLive)) throw new Error('--go-live must be YYYY-MM-DD');

const ACTIVITY = ['day_logs', 'leaves', 'weeks', 'task_requests', 'audit_log', 'reminder_log', 'sessions'];
const ALL = ['people', 'hr_records', 'app_config', 'push_subs', ...ACTIVITY];

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const host = new URL(process.env.DATABASE_URL!).hostname.split('.')[0];
console.log(`Database: ${host}`);
for (const tb of ACTIVITY) console.log(`  ${tb.padEnd(14)} ${(await pool.query(`select count(*) from ${tb}`)).rows[0].count} rows → cleared`);
console.log(`  go-live        → ${goLive}${logins ? '\n  passwords/2FA  → cleared for everyone' : '\n  people, logins, HR records, settings → kept'}`);

if (!confirm) {
  console.log('\nDry run. Add --confirm to do it.');
  await pool.end();
  process.exit(0);
}

// 1. Backup every table to a JSON file (git-ignored).
const dir = path.join(process.cwd(), 'backups');
fs.mkdirSync(dir, { recursive: true });
const dump: Record<string, unknown[]> = {};
for (const tb of ALL) dump[tb] = (await pool.query(`select * from ${tb}`)).rows;
const file = path.join(dir, `muster-${host}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), host, tables: dump }, null, 1));
console.log(`\nBackup written: ${file}`);

// 2. Clear activity and set go-live, in one transaction.
const c = await pool.connect();
try {
  await c.query('begin');
  await c.query(`truncate ${ACTIVITY.join(', ')} restart identity`);
  await c.query(`update app_config set value = jsonb_set(value, '{goLive}', to_jsonb($1::text)), updated_at = now() where key = 'settings'`, [goLive]);
  if (logins) await c.query('update people set password_hash = null, totp_secret = null, totp_on = false, must_change_password = false, last_sign_in = null');
  await c.query('commit');
  console.log(`Done. Activity cleared; rules count from ${goLive}.`);
} catch (e) {
  await c.query('rollback');
  throw e;
} finally {
  c.release();
  await pool.end();
}

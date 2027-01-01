<div align="center">

<img src="public/logo.png" alt="Zetheta" width="72" />

# Zetheta Daily Muster

**Attendance, daily work tracking and statutory HR records for the Zetheta team, in under two minutes a day.**

[![CI](https://github.com/1iamharshraj/Zetheta-daily-muster/actions/workflows/ci.yml/badge.svg)](https://github.com/1iamharshraj/Zetheta-daily-muster/actions/workflows/ci.yml)
[![Reminders](https://github.com/1iamharshraj/Zetheta-daily-muster/actions/workflows/reminders.yml/badge.svg)](https://github.com/1iamharshraj/Zetheta-daily-muster/actions/workflows/reminders.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Postgres-18-4169E1?logo=postgresql&logoColor=white)
![Drizzle](https://img.shields.io/badge/ORM-Drizzle-C5F74F?logo=drizzle&logoColor=black)
![Google Cloud](https://img.shields.io/badge/Hosted-Google%20Cloud%20Mumbai-4285F4?logo=googlecloud&logoColor=white)
<br/>
![Unit tests](https://img.shields.io/badge/unit%20tests-13%20passing-1B7346)
![E2E](https://img.shields.io/badge/end--to--end-360%2F360%20checks-1B7346)
![Mobile](https://img.shields.io/badge/mobile-390px%20ready-175F7F)
![Themes](https://img.shields.io/badge/themes-light%20%7C%20dark%20%7C%20auto-175F7F)
![Region](https://img.shields.io/badge/region-ap--southeast--1%20(Singapore)-F47625)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

[Features](#-features) ·
[Screenshots](#-screenshots) ·
[Architecture](#-architecture) ·
[Getting started](#-getting-started) ·
[Deployment](#-deployment) ·
[Rules engine](#-the-rules-engine) ·
[Security](#-security--privacy) ·
[Testing](#-testing) ·
[Roadmap](#-roadmap)

</div>

---

## Contents

- [Why this exists](#-why-this-exists)
- [Features](#-features)
- [Screenshots](#-screenshots)
- [Roles & permissions](#-roles--permissions)
- [Architecture](#-architecture)
- [Data model](#-data-model)
- [Key flows](#-key-flows)
- [The rules engine](#-the-rules-engine)
- [Tech stack](#-tech-stack)
- [Getting started](#-getting-started)
- [Deployment](#-deployment)
- [Configuration](#-configuration)
- [Operations runbook](#-operations-runbook)
- [Testing](#-testing)
- [Project structure](#-project-structure)
- [Security & privacy](#-security--privacy)
- [Performance](#-performance)
- [Decisions & deviations from the PRD](#-decisions--deviations-from-the-prd)
- [Roadmap](#-roadmap)

---

## 🎯 Why this exists

Zetheta is a small, mostly hybrid team. Earlier tracking (a GitHub tracker, a WhatsApp group, an hourly Excel sheet) failed because it was tedious and easy to ignore. Two problems remained:

1. **Lateness had no consequence.** There was no reliable record of check-in times and no rule turning lateness into leave cuts.
2. **Nobody could see the team's day at a glance**: who is working, what they planned, what's done and what's blocked.

The company also has to keep **statutory registers** (employees, attendance, leave) under the labour codes in force from 21 Nov 2025 and Maharashtra law.

The Daily Muster replaces all of that: **clock in → plan tasks → update as you go → write two lines → clock out**. Rules are applied automatically from the server clock, and HR gets live views, approvals and one-click CSV registers.

> v1 ran as a single-file claude.ai artifact (pilot). This repository is **v2**, the standalone portal built from the PRD.

---

## ✨ Features

<table>
<tr><td valign="top" width="50%">

### 👤 For everyone
- **Clock in / out** on the server clock (IST): a pop-up asks where you're working (Office, WFH or Remote, Meeting/Event with a note), nothing pre-picked. Remote staff can pick Office on days they come in. Closed on weekly offs and holidays
- **Holidays page** for everyone: the year's list by month, the next holiday with a countdown; HR edits it there (one click adds the fixed national holidays)
- **Tasks as a list or a Kanban board** (To do, In progress, On hold, Blocked, Done): drag a card or pick its status; the choice is remembered
- **Priority and editing**: every task has a High / Medium / Low priority and is sorted by it (or by order added); a pencil next to each task edits it (your own: wording and priority; from HR or a teammate: priority only)
- **Forgot password**: self-service reset link by email (30 minutes, single use) when email is set up; HR is always told and sees the request on the HR desk
- **Live clock card**: elapsed timer, late chip, progress through the day
- **Today's tasks**: work **assigned by HR**, **requests accepted** from teammates, and (if HR allows) your own to-dos. Statuses *Not started / In progress / On hold / Blocked / Completed*; unfinished tasks **carry over** automatically
- **Requests**: ask a teammate for work; they accept (it joins their list, tagged *requested by …*) or decline with a reason; you follow its live status
- **Blockers**: flag one, and the senior sees it instantly
- **End-of-day summary** is required before clocking out
- **My attendance**: colour-coded month calendar; tap any day to plan it, fill a missed day or take leave
- **Leave**: a balance per leave type (casual, earned, medical and any HR adds, plus LWP), multi-day or half-day requests, cancel future leave
- **Weekly goals**: targets **set by HR**, updated with +/−; Friday self-review; HR feedback
- **Privacy**: you see only your own attendance, tasks and goals
- **My profile**: register-of-employees fields, photo, addresses, emergency contacts, completion meter
- **Bank, PAN and Aadhaar**: encrypted with AES-256-GCM, shown masked (last 4 only), full numbers revealed on request and audited; PAN, IFSC and Aadhaar (Verhoeff checksum) are validated; the account number is typed twice
- **Reminders** by email and browser push, including a reminder before each meeting or timed task (shown by the open tab on time, and pushed by the server for closed tabs)
- **A little fun**: a meme when you clock in 15+ or 30+ min late or just inside the grace period, finish a task, flag a blocker, or clock out (early, on time, or 2+ hours after the summary time). Once a day, never on WFH or excused days, never blocks the screen; HR can switch memes off in Settings
- **Birthdays**: a *Happy birthday* greeting with confetti after login on the day, teammates see whose birthday it is, upcoming birthdays in *Coming up*, and a morning push to the person and the team (day and month only; HR switch in Settings)
- **Festival look**: Christmas (snow, lights, a festive greeting and tree) shows automatically from 15 Dec to 1 Jan; HR can turn it off or keep it on
- **Light, dark and auto** themes · sidebar closes to an icon rail (remembered) · works on phones (bottom bar + menu)
- **Practice period notice** before go-live explains why every number still reads 0

</td><td valign="top" width="50%">

### 🧑‍💼 For HR & superadmins
- **Team overview** (live): who's in, late, missing or on leave; rings; filters; *Needs your attention*
- **Attendance sheet** (muster roll): people × days, late marks, ½-day flags, output totals, copy to Google Sheets
- **HR desk**: a short inbox. Count tiles (leave to decide, attendance edits, claims, on leave today, absences) that open their page, a *Needs a decision* list, who's off this week, and records to complete
- **Team leave** (HR): tabs for *Requests* (approve/reject with a comment), *Upcoming & absences* (convert an absence to approved leave) and *Balances*
- **Attendance edits** and **Claims** (HR): one page each for past-day edits (reject = revert) and reimbursement claims. Every HR page that needs action has its own count in the menu
- **Assign tasks and meetings** to one person or many, with an optional **time slot** (from/to), **meeting link** (Meet, Zoom, Teams… shown as a *Join* button), **note** and **reminder** (at start, 5/10/15/30/60 min before); track status, withdraw **Repeat every working day** (e.g. a daily standup) until a chosen date; it shows once in the tracker, and *Stop repeating* ends it from that day on. Meetings and timed slots stay on their own day and never carry over.
- **Team tasks**: everyone's tasks for any day as a board or a list, sorted by priority, filter by person, edit a task's wording, priority or note and move its status (audited), assign from the same page
- **Clock someone in or out** from Team overview (forgot, no phone…): pick where they're working and the time; late marks follow the usual rules, the person is notified, and the day shows it was done by HR
- **Spot checks**: "Seen" / "Not in" (Not in = absent)
- **Person pages**: excuse late marks, correct times, full day-by-day history
- **Weekly reviews**: set each person's weekly targets (up to 4 weeks ahead), then status + feedback
- **Employee records**: employment details, appointment letters, profile completeness
- **Leave types** (*Settings → Leave types*): add, rename or retire types; set days per year, a short code, whether they cover late-mark cuts and absences (in list order), whether they need notice, and a note shown when applying. Medical leave ships by default (7 days, no notice needed). LWP is built in
- **CSV registers**: employees, muster roll, attendance, leave (one column set per type), **payroll summary**
- **Policies & manual**: one menu for policies, procedures and the employee manual (text with light formatting, or a PDF). HR adds and edits them; documents marked “must acknowledge” show a badge until each person ticks “I have read and understood”, and editing one asks everyone again. Ships with a **POSH policy and complaint procedure** (POSH Act 2013: Internal Committee, 3-month complaint window, 90-day inquiry, confidentiality, no retaliation, appeal) and the Reimbursement policy. The HR desk reminds HR to name the Internal Committee and shows who hasn’t acknowledged POSH
- **Reimbursements**: anyone claims money spent for work with a photo of the bill, a screenshot or a PDF (shrunk in the browser, kept in the database, opened only by the claimant and HR). HR approves or rejects with a reason on the *Claims* page, then marks it paid; the claimant is notified at each step. No overtime or other extra pay
- **Compliance tracker**: Maharashtra S&E, labour codes, MLWF, PT, ESIC, POSH, EPF… with thresholds
- **Settings**: tabs for *Rules & reminders* (hours, working days, Gamesdays, festival look, birthdays, memes, own tasks, reminder channels), *Leave types*, *Team* (roster and new sign-ups) and *Accounts*
- **My profile**: tabs for *Personal details*, *Bank & IDs* and *Password & reminders*; HR's employee record has the same *Bank & IDs* tab
- **Audit log** of every HR action

</td></tr>
</table>

---

## 📸 Screenshots

| Home (light) | Team overview (dark) |
|---|---|
| ![Home](docs/screenshots/home-light.jpg) | ![Team overview](docs/screenshots/team-dark.jpg) |
| **HR desk** | **Attendance sheet (muster roll)** |
| ![HR desk](docs/screenshots/hr-desk.jpg) | ![Sheet](docs/screenshots/sheet-dark.jpg) |
| **My attendance: calendar & day editor** | **My profile: register of employees** |
| ![Attendance](docs/screenshots/attendance.jpg) | ![Profile](docs/screenshots/profile.jpg) |

<p align="center"><img src="docs/screenshots/mobile-home.jpg" alt="Mobile home" width="260" /><br/><sub>Phone layout (390&nbsp;px), no horizontal scroll on any page</sub></p>

---

## 🔐 Roles & permissions

Everyone clocks in, **including HR and superadmins**. People with HR access choose **HR** at sign-in (plus an authenticator code) to get the extra pages, or **Employee** to use it like anyone else.

| Capability | Employee | HR | Superadmin |
|---|:-:|:-:|:-:|
| Own clock-in, tasks, leave, goals, profile | ✅ | ✅ | ✅ |
| Request work from a teammate; accept / decline requests | ✅ | ✅ | ✅ |
| View Team overview, attendance sheet, weekly reviews, person pages | ❌ | ✅ | ✅ |
| Set weekly targets for people | ❌ | ✅ | ✅ |
| See others' personal records (DOB, addresses, wages…) | ❌ | ✅ | ✅ |
| Approve leave, review edits, spot checks, corrections, assign tasks | ❌ | ✅ | ✅ |
| Employee records, compliance, settings, CSV registers | ❌ | ✅ | ✅ |
| Reset an **employee's** password | ❌ | ✅ | ✅ |
| Give / remove **HR or superadmin** access | ❌ | ❌ | ✅ |
| Reset an HR account's password / 2-step / unlink it | ❌ | ❌ | ✅ |

**Current team** (`scripts/roster-data.ts`)

| Role | People |
|---|---|
| Superadmin | Suketu (ZET-001), Harsh (ZET-002), Sagar (ZET-003), Krish (ZET-004), Shama (ZET-005) |
| Employee | Aditya, Chitra, Kavi, Khushi, Namya, Pranav, Puneet, Radhika, Shashank, Vritee |

Safeguards: there is always at least one superadmin, nobody can remove their own access, and HR/superadmin entries can only be claimed **by email**, never by employee code.

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Client["Browser / phone (PWA)"]
        UI["React 19 client components<br/>Home · Team · HR"]
        SW["Service worker<br/>push notifications"]
    end

    subgraph Server["Google Cloud VM · asia-south1 (Mumbai) · Docker"]
        RSC["Server components<br/>(pages: read data)"]
        SA["Server actions<br/>(every write · session + role checks)"]
        API1["/api/registers/[kind]<br/>CSV registers (HR)"]
        API2["/api/cron/reminders<br/>(secret-protected)"]
        RULES["lib/rules.ts<br/>rules engine (pure)"]
    end

    subgraph Data["Same VM · Docker volume"]
        PG[("PostgreSQL 18<br/>not exposed to the internet")]
    end

    GHA["cron on the VM<br/>every 5 min, 07:30–22:30 IST"]
    SMTP["SMTP<br/>(email reminders)"]
    PUSH["Web Push<br/>(VAPID)"]

    UI -- "navigate" --> RSC
    UI -- "mutations" --> SA
    RSC --> RULES
    API1 --> RULES
    RSC & SA & API1 & API2 -- "Drizzle ORM" --> PG
    GHA -- "Bearer CRON_SECRET" --> API2
    API2 --> SMTP
    API2 --> PUSH
    SA -- "approvals, assigned tasks" --> PUSH
    PUSH --> SW
```

**Principles**

- **The server is the only database client.** There is no client-side database access, so access control lives in one place: `requireUser` / `requireHr` for pages, and `actionUser` / `actionHr` plus superadmin checks for actions.
- **One rules engine.** Every screen and every register uses the same pure functions in `lib/rules.ts`, so numbers can't disagree.
- **Server time only.** Check-in and check-out use the database `now()` in IST; the device clock is never trusted.
- **History is stable.** A late mark is frozen when the check-in is written, so a later rule change can't rewrite last month.
- **Small-team pragmatism.** The team is about 15–20 people, so pages load the whole team's month or leave year in one query, with no caching layers to keep in sync.

---

## 🗃 Data model

```mermaid
erDiagram
    PEOPLE ||--o{ SESSIONS : "signs in"
    PEOPLE ||--o{ DAY_LOGS : "one per day"
    PEOPLE ||--o{ LEAVES : requests
    PEOPLE ||--o{ WEEKS : "weekly goals"
    PEOPLE ||--o| HR_RECORDS : "personal + job"
    PEOPLE ||--o{ PUSH_SUBS : devices
    PEOPLE ||--o{ REMINDER_LOG : "reminded"
    PEOPLE ||--o{ AUDIT_LOG : "acts"
    PEOPLE ||--o{ TASK_REQUESTS : "asks / is asked"

    PEOPLE {
        serial id PK
        text emp_no UK "ZET-NNN, never reused"
        text full_name
        text role
        text type "hybrid | remote | part"
        text_array metrics
        text status "pending | active | left"
        bool is_hr
        bool is_superadmin
        text email UK
        text password_hash "scrypt"
        text totp_secret
        text photo "192px JPEG"
    }
    DAY_LOGS {
        int person_id PK
        date date PK
        text mode "office | wfh | remote | meeting"
        timestamptz check_in_at
        timestamptz check_out_at
        text late_status "frozen at check-in"
        jsonb plan "tasks incl. assignedBy"
        text eod "summary"
        jsonb blocker
        jsonb metrics
        text spot "yes | no"
        jsonb edit "reason, status, prev snapshot"
    }
    LEAVES {
        serial id PK
        int person_id FK
        date date
        bool half
        text kind "leave type id, e.g. casual | earned | medical | lwp"
        text status "pending | approved | rejected | cancelled"
        timestamptz applied_at "planned vs unplanned"
        text hr_comment
    }
    WEEKS {
        int person_id PK
        date monday PK
        jsonb targets
        text self_review
        text senior_status
        text senior_comment
    }
    HR_RECORDS {
        int person_id PK
        jsonb personal "DOB, addresses, emergency contacts"
        jsonb job "designation, DOJ, wages, UAN, appointment letter"
    }
    SESSIONS {
        text id PK "sha256(cookie)"
        int person_id FK
        text role "employee | hr"
        bool mfa_ok
        timestamptz expires_at "12 h"
    }
```

Also: `task_requests` (teammate requests: from, to, text, wanted-by, status, reply, linked task), `app_config` (settings and compliance documents), `audit_log`, `push_subs`, `reminder_log`. Migrations live in [`drizzle/`](drizzle).

---

## 🔁 Key flows

### Sign-in

```mermaid
sequenceDiagram
    autonumber
    actor U as Person
    participant S as Sign-in page
    participant A as Server action
    participant DB as Postgres
    U->>S: Email or ZET code + password (+ Employee/HR)
    S->>A: signIn()
    A->>DB: find person · verify scrypt hash
    alt Employee
        A->>DB: create 12 h session (httpOnly cookie)
        A-->>U: → Home (or Change password if HR reset it)
    else HR / Superadmin
        A->>DB: create session (mfa pending)
        A-->>U: → 2-step page (QR on first use)
        U->>A: 6-digit authenticator code
        A->>DB: verify TOTP · mark session ok
        A-->>U: → Home
    end
```

### A working day

```mermaid
flowchart LR
    A([Clock in<br/>server time]) --> B{After 10:15?}
    B -- no --> C[On time]
    B -- "10:16–11:00" --> D[Late mark]
    B -- "after 11:00" --> E[Half day cut]
    C & D & E --> F[Tasks already waiting:<br/>assigned the evening before<br/>+ carried over + accepted requests]
    F --> G[Update statuses,<br/>blockers]
    G --> H[Summary ≥ 10 chars]
    H --> I([Clock out])
```

### Leave request

```mermaid
stateDiagram-v2
    [*] --> Pending: employee applies<br/>(counts against balance at once)
    Pending --> Approved: HR approves (+ comment)
    Pending --> Rejected: HR rejects (+ comment)
    Pending --> Cancelled: employee cancels
    Approved --> Cancelled: employee cancels (future dates)
    Rejected --> [*]: day counted normally (absent if no check-in)
    Approved --> [*]
    note right of Pending
        applied ≥ 1 day ahead → planned
        on the day → unplanned (flagged)
    end note
```

### Past-day edit review

```mermaid
stateDiagram-v2
    [*] --> Pending: employee edits a past day<br/>(applies now, snapshot saved)
    Pending --> Approved: HR accepts
    Pending --> Rejected: HR rejects → snapshot restored
    Approved --> [*]
    Rejected --> [*]
```

---

## 📐 The rules engine

All in [`lib/rules.ts`](lib/rules.ts), covered by [`tests/rules.test.ts`](tests/rules.test.ts). HR edits every number in **Settings**; the **Rules** page re-renders from those settings.

| # | Rule | Default |
|---|---|---|
| R1 | Times come from the server clock (IST) | — |
| R2 | **Late mark**: check-in after start + grace on a working day (Office; Remote and WFH each switchable, WFH off by default). Part-time and Meeting/Event are exempt | 10:00 + 15 min |
| R3 | Every N late marks in a calendar month = **½ day** leave cut | 3 |
| R4 | Check-in more than X min after start = **½ day** that day | 60 min |
| R5 | Every 3 missed end-of-day summaries = 1 late mark | 3 |
| R6 | Late marks reset monthly; HR can **excuse** one | — |
| R7 | Working day with no check-in and no leave = **absent** (1 day unplanned) | — |
| R8 | Each leave type has its own yearly balance. Cuts and absences consume the types marked *covers cuts*, in list order (default **casual → earned**), then **LWP**; medical leave is never used for cuts. Taking a type beyond its balance is LWP. Leave booked for later in the leave year (pending or approved) comes off the balance at once | — |
| R9 | Leave applied ≥ 1 day ahead = planned. Types marked *no notice needed* (default: medical) are never unplanned | — |
| R10 | Hybrid office target; Meeting/Event and Gamesday count as office | 3 days/week |
| R11 | Weekly maximum hours (no overtime pay) | 48 h |
| R12 | Holidays & Gamesdays are never absent; weekends shaded; clock-in is closed on days off (Gamesdays excepted) | Mon–Fri |
| R13 | Nothing counts before the go-live date (screens say so) | set in Settings |
| R14 | Past-day edits need a reason; HR approves or rejects (revert) | — |
| R15 | Leave year from April; balance = entitlement + EL brought forward − availed | 8 CL · 18 EL |

---

## 🧰 Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router, server actions, Turbopack) | One deployable app; server-side authorisation |
| UI | **React 19**, v1's hand-tuned CSS (Jost, brand tokens, light/dark) | Same look as the pilot; no CSS framework |
| Database | **Postgres 18** in Docker on the same VM | Employee data stays on Zetheta's own server |
| ORM | **Drizzle** + `node-postgres` | Typed SQL, plain migrations |
| Auth | Email/code + **scrypt** passwords, DB sessions, **TOTP** for HR | No third-party identity provider needed |
| Notifications | **Nodemailer** (any SMTP) + **web-push** (VAPID) | Email + browser push |
| Scheduling | **cron** on the VM → `/api/cron/reminders` | Every 5 minutes, on time |
| Tests | **Vitest** (rules) + **Playwright** (199 end-to-end checks) | Rules proven; flows proven |
| Hosting | **Google Compute Engine** e2-small, Mumbai, Docker Compose + Caddy (HTTPS) | Own server, India region |

---

## 🚀 Getting started

**Prerequisites:** Node 20+ (tested on 22 and 25), Docker (for a local Postgres) or a Neon branch.

```bash
git clone https://github.com/1iamharshraj/Zetheta-daily-muster.git
cd Zetheta-daily-muster
npm install

# local database
docker run -d --name muster-pg -e POSTGRES_PASSWORD=muster -e POSTGRES_DB=muster \
  -p 54329:5432 postgres:17-alpine

cp .env.example .env.local
# .env.local → DATABASE_URL=postgres://postgres:muster@localhost:54329/muster

npm run db:migrate
npm run db:seed        # demo copy of the roster with two weeks of history
npm run dev            # http://localhost:3000
```

**Demo logins** (local seed only): `<first name>@example.com` / `muster-dev-1`.
For example `harsh@example.com` (superadmin), `krish@example.com` (HR) or `puneet@example.com` (employee).
HR sign-in asks you to scan a QR code with Google or Microsoft Authenticator the first time.

> ⚠️ `npm run db:seed -- --force` **wipes every table**. Never point it at production.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (rules engine & acceptance criteria) |
| `npm run test:e2e` | End-to-end suite (local DB only, see [Testing](#-testing)) |
| `npm run db:generate` | New migration from `lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Demo data (local only) |
| `npm run roster` | Load the real team into any DB (insert-only, idempotent) |
| `npm run reset` | Back up, then clear all activity and set the go-live date (dry run unless `--confirm`) |

---

## ☁️ Deployment

Muster runs on a Google Cloud VM (project `zetheta-muster`, Mumbai) with Docker Compose: the app, Postgres and Caddy for HTTPS. **Full runbook: [deploy/README.md](deploy/README.md)** (deploying a new version, cron, backups, restore, custom domain).

```mermaid
flowchart LR
    Dev["git push main"] --> GH["GitHub"]
    GH --> CI["CI: typecheck · unit tests · build"]
    Dev --> S["copy code to VM · docker compose up -d --build app"]
    S --> A["app + Postgres + Caddy on the VM"]
    K["cron on the VM"] -->|every 5 min| A
```

1. **Server.** Follow [deploy/README.md](deploy/README.md). The app applies database migrations each time it starts.
2. **People.** `npm run roster -- --email Suketu=<email> --issue-passwords Suketu,Harsh` (run against the server's database) prints one-time passwords. People sign in with their **employee code** and must choose their own password.
3. **Reminders and backups.** Cron on the VM calls `/api/cron/reminders` every 5 minutes (07:30–22:30 IST) and dumps the database nightly. The disk also has a daily snapshot.
4. **Push notifications** (optional). Run `npx web-push generate-vapid-keys`, then set the three VAPID variables.
5. **Email** (optional). Set the SMTP variables, e.g. a Google Workspace app password.
6. **First run.** A superadmin signs in as **HR**, checks *Settings → Rules & reminders* (go-live date) and *Holidays*, and adds emails for anyone who'll sign in with one.

---

## ⚙️ Configuration

| Variable | Required | Description |
|---|:-:|---|
| `DATABASE_URL` | ✅ | Postgres URL. On the server Docker Compose sets it from `DB_PASSWORD` |
| `CRON_SECRET` | ✅ | Long random string; the reminders endpoint requires it |
| `APP_URL` | ✅ | Public URL, used in email links |
| `DATA_KEY` | ✅* | Encrypts bank, PAN and Aadhaar numbers (32+ random characters, e.g. `openssl rand -base64 48`). *Without it that section stays switched off. **Back it up: losing it loses those numbers.** Never change it once data is saved |
| `AUTH_SECRET` | — | Signs password-reset links (falls back to `CRON_SECRET`). Changing it voids open links |
| `HR_EMAILS` | — | Comma-separated emails that get HR the moment they create a password (bootstrap) |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` `MAIL_FROM` | — | Email reminders and notifications |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` `VAPID_SUBJECT` | — | Browser push |

App-level settings (hours, grace, leave, holidays, working days, reminder channels) live in the database and are edited in **Settings**.

---

## 🛠 Operations runbook

| Task | How |
|---|---|
| Add a person | *Settings → Team → Add person* (gets the next ZET code). They choose **First time here?** with that email, or HR issues a one-time password |
| Someone forgot their password | They use **Forgot password?** on the sign-in page (emailed link, if SMTP is set). Otherwise it shows on the HR desk: *Settings → Accounts → Reset password* gives a one-time password, shown once, that they must change |
| HR lost their phone | A superadmin uses *Reset 2-step*; they scan a new QR at the next HR sign-in |
| Someone leaves | Untick **Active** in *Settings → Team* (history is kept; sign-in is blocked) |
| Give HR access | Superadmin: *Settings → Team → More → HR access* |
| Change rules | *Settings → Rules & reminders* (changes don't rewrite past late marks) |
| Change holidays | *Holidays → Edit holidays* |
| Monthly registers | *Employee records* or *Compliance* → download CSVs |
| Check reminders ran | GitHub → *Actions → Reminders* (JSON lists who was reminded) |
| Who changed what | `audit_log` table (every HR action, with before/after) |
| Start fresh (e.g. after a trial week) | `npm run reset -- --confirm --go-live YYYY-MM-DD`: writes a JSON backup to `backups/` first, keeps people and logins |
| Backups | Nightly `pg_dump` on the server (14 days) + daily disk snapshot (14 days); see [deploy/README.md](deploy/README.md) |

---

## 🧪 Testing

| Suite | Command | Covers |
|---|---|---|
| Unit | `npm test` | Late marks, half-day cuts, severe late, absences, leave order, planned/unplanned, frozen late status, date parsing, title-aware names |
| End-to-end | `npm run test:e2e` | **360 checks across 20 sections**: task priority and editing (sorting, own vs HR-assigned, HR edits audited), holidays page (HR edits, national holidays, validation), birthdays (greeting once a day, team note, cron push once, HR switch), Christmas look (forced, off, automatic window), Kanban boards (Home and Team tasks: drag, status menu, view remembered, HR moves audited), HR clock-in/out (future time refused, late status, audited), meetings and multi-day tasks (time, link, note, From–To dates, validation, cron and in-tab reminders sent once), memes (each trigger, once a day, WFH/excused exempt, HR switch), bank/PAN/Aadhaar (validation, stored encrypted, only masked values reach the browser, reveal audited, HR access, employees kept out), configurable leave types (add, duplicate code refused, used type can't be removed, retire), medical leave without notice, forgot-password links (bad, good, reused), days off and holidays, practice-period notice, sidebar rail, profile alignment, privacy (employees kept out of team pages), HR-set targets, requests between teammates, sign-in & 2-step, registration & linking, clock/tasks/numbers/blockers, leave + approvals, calendar editor + edit review, goals, profile validation (AC8–AC11), team pages, HR desk, assignments, spot checks, corrections, records, all six registers (AC13), compliance, settings, roster, superadmin limits, reminders, themes, 390 px layout (AC14), and zero browser errors |
| CI | GitHub Actions on every push | Type-check, unit tests, production build |

Run the end-to-end suite **only against a local database**; it refuses Neon URLs.

```bash
DATABASE_URL=postgres://postgres:muster@localhost:54329/muster npm run db:seed -- --force
DATABASE_URL=postgres://postgres:muster@localhost:54329/muster CRON_SECRET=dev-secret npm run dev
npm run test:e2e        # report + screenshots in e2e/out/
```

PRD acceptance criteria: AC1–AC14 are all covered (AC2 HR 2-step, AC3–AC5 rules, AC6 summary gate, AC7 access via the API, AC8–AC10 profile validation, AC11 titles, AC12 photo, AC13 registers, AC14 phone layout).

---

## 📁 Project structure

```
app/
├─ (auth)/            sign-in, 2-step verification, pending, forced password change
├─ (app)/             signed-in pages (shared shell)
│  ├─ home/  attendance/  leave/  goals/  profile/
│  ├─ team/  team/[id]/  sheet/  reviews/  rules/
│  └─ hr/  hr/records/  hr/compliance/  hr/settings/
├─ actions/           server actions: auth · day · week · hr · profile · settings · push
├─ api/registers/     CSV registers
├─ api/cron/          reminders
├─ v1.css · extra.css design system (v1 tokens + v2 additions, light/dark)
components/           Shell (sidebar), AttendanceView, ProfileForm, AssignTask, ThemeSwitch, ui…
lib/
├─ rules.ts           rules engine (pure, tested)
├─ db/schema.ts       Drizzle schema
├─ auth.ts crypto.ts  sessions, scrypt, TOTP
├─ data.ts day.ts     loaders & day helpers
└─ notify.ts          email + push
scripts/              migrate · seed (demo) · roster (real team)
drizzle/              SQL migrations
e2e/                  end-to-end suite
.github/workflows/    CI + reminders schedule
```

---

## 🛡 Security & privacy

- **Authorisation on the server.** Every page and action checks the session and role. Employees can't reach HR pages or registers (verified in the end-to-end suite via the API, not only the UI).
- **Passwords**: scrypt (N=16384, r=8) with per-user salt; a 1-second delay after each failed attempt.
- **Password reset links**: HMAC-SHA256 over the person, expiry and current password hash, so a link dies after 30 minutes or once used; the same answer is given whether or not an account exists; one request per person per 10 minutes.
- **Sessions**: random 256-bit tokens; only their SHA-256 is stored; httpOnly, `SameSite=Lax`, `Secure` in production; 12-hour expiry; other sessions end on password change.
- **HR 2-step**: TOTP (RFC 6238); superadmins can reset it.
- **Account takeover guards**: HR/superadmin entries link by email only; HR rights are re-checked on every request; there is always at least one superadmin.
- **Server actions**: built-in origin checks (CSRF); input is validated and length-limited.
- **Privacy (DPDP Act 2023)**: personal details are visible only to the person and HR. Bank, PAN and Aadhaar numbers are encrypted at rest with a key kept outside the database (`DATA_KEY`), sent to the browser only masked, and every full view is written to the audit log. Aadhaar is voluntary (the form says so), per the Aadhaar Act.
- **Audit log** of HR actions with before/after.
- **Secrets**: `.env*` and `team-logins.md` are git-ignored; the e2e suite refuses to run against Neon.

---

## ⚡ Performance

Measured during development (15 people, full leave year of data):

| | Value |
|---|---|
| Neon round trip from India (dev machine) | ~45 ms |
| Neon round trip from Vercel `sin1` | ~1–3 ms (same region) |
| Heaviest query (whole team, whole leave year) | ~46 ms from India |
| Page render, local dev server | ~0.6 s (sheet ~1.1 s, dev mode) |
| Neon cold start after auto-suspend | ~1 s on the first request (the 15-min reminders ping keeps it warm during work hours) |

The PRD targets (first load < 3 s on 4G, team overview < 2 s) are comfortably within reach with the server in Mumbai and the database on the same machine.

---

## 🧭 Decisions & deviations from the PRD

| PRD | v2 | Why |
|---|---|---|
| Supabase + RLS | **Neon + server-only DB access** | Same guarantee (AC7) with one access layer |
| Google sign-in | **Email / employee code + password** | Team preference; some staff have no company email |
| Test mode | **Removed** | A security hole in a real portal |
| Leave auto-recorded | **HR approves**; pending counts against the balance | Open question 1, resolved |
| — | **Superadmin** role | Superadmins manage HR access |
| Casual + earned leave only | **Configurable leave types** incl. medical | HR sets policy without a code change |
| — | **Spot checks** kept from v1 | Missing from the PRD |
| — | **HR-assigned tasks** and **teammate requests** | Requested by the team: work is assigned or requested |
| Team pages visible to everyone | **HR / superadmin only** | Employees see only their own records |
| Employees set their own weekly targets | **HR sets targets** | Work should be assigned |
| — | **Payroll summary CSV** | P2 item, cheap with the rules engine |
| Vercel Cron | **cron on the VM** | Runs every 5 minutes on time |

---

## 🗺 Roadmap

**Next up**
- [x] Deploy to Google Cloud (Mumbai) with reminders cron on the server
- [ ] Fill roles and work patterns for every person (*Settings → Team*)
- [ ] Import v1 pilot data (needs a JSON export from the v1 artifact; keep employee codes)

**Improvements found during testing**
- [ ] **Sign-in rate limiting** per account/IP (today: 1 s delay per failed attempt)
- [ ] **Audit log viewer** for HR (data is recorded, but there's no page yet)
- [ ] **Team leave calendar** and **bulk approve** on Team leave
- [ ] **Assigned tasks**: comments
- [ ] **Weekend/holiday check-ins**: decide whether to block them or record them as comp-off
- [ ] **Notification retries** and a delivery log (email/push are fire-and-forget today)
- [ ] **Long-term backups**: nightly `pg_dump` to storage for the 5-year retention requirement (Neon PITR is short)
- [ ] **iOS push** needs the app added to the Home Screen; add an in-app install prompt
- [ ] **Document uploads** (appointment letters, signed policies), PRD P2
- [ ] **Integrations**: Google Calendar (auto Meeting/Event), payroll provider (P3)
- [ ] Accessibility audit (contrast in dark mode, screen-reader pass)

---

<div align="center">
<sub>Built for Zetheta Algorithms Pvt. Ltd. · Andheri (W), Mumbai · Internal use only</sub>
</div>

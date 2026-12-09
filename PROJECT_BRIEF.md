# StudyFlow — PROJECT BRIEF (Stage 1)

_A snapshot of what exists today, before any fixes. Compiled from reading the code and a full hands-on browser session (onboarding → every page)._

---

## 1. WHAT IT IS

StudyFlow is an Arabic-first (RTL) **study-management PWA for school students**. It is a single-page app with hash routing that combines:

- A **dashboard** (greeting, today's timeline, "next up", AI banner, streaks).
- A **weekly/today schedule** grid merging school hours, private lessons, hobbies, and generated study sessions.
- **Tasks** (add/edit/complete, subject + priority).
- **Exams** with a countdown and a "smart plan" generator that creates study sessions ahead of each exam.
- **Pomodoro** focus timer with a session log.
- **Stats** (weekly hours, per-subject chart, streak heatmap, most-neglected subject).
- **Settings** (profile, curriculum, subjects, theme, pomodoro lengths, notifications, demo data, export/import/reset).
- An **AI study assistant** (floating button → modal) that talks to Google Gemini through a small server-side proxy.

It also ships a 7-step **onboarding wizard** and a service worker for offline use. There is no backend database: everything lives in `localStorage`.

Run model: a tiny zero-dependency **Node** static server (`server.js`) that also proxies `POST /api/generate` to the Gemini API. There are two extra deployment shims: a Vercel-style function (`api/generate.js`) and a Cloudflare Worker (`proxy/worker.js` + `proxy/wrangler.toml`).

---

## 2. WHO IT'S FOR

- **Primary user:** Arabic-speaking secondary-school students (the curriculum module is tuned to the Egyptian/secondary system: stages, grades, systems, tracks, terms, and an elective "specialization" subject).
- **Secondary:** any student wanting a lightweight offline planner — but the UI is effectively Arabic-only right now (see §5, language).

All UI copy, `dir="rtl"`, the Cairo/Tajawal fonts, and the red/cream visual identity are built around that audience. README claims a bilingual EN/AR product; the running app does not deliver that (see §5).

---

## 3. WHAT WORKS

Verified by hand in a real browser (Chromium via Playwright), served at `http://localhost:3000`:

- **Boot & shell:** server returns `200`; app loads, registers the service worker, renders the sidebar + bottom nav + AI FAB.
- **Onboarding (all 7 steps):** name → curriculum → auto-subjects → school days → private lessons → hobbies → summary. Completing it sets `profile.onboardingDone` and routes to the dashboard.
- **Curriculum auto-subjects:** choosing _secondary / grade 3 / Arabic / science_ populated 9 subjects automatically.
- **Tasks:** adding "Review chapter 3" (physics, high priority) persists and renders (despite a separate styling bug, §11-BUG-3).
- **Exams (creating):** added an exam with the default date `2026-12-16`; countdown shows "بعد 7 أيام".
- **Pomodoro:** timer counts down (25:00 → 24:47), pause works, session logging path exists.
- **Stats page:** loads and renders cards/charts (with the data-shape caveats in §11-BUG-8).
- **Settings:** loads; light/dark theme toggle works and persists; name/subject/pomodoro controls wired.
- **Demo data:** "Load Demo Data" populates a full dataset and the dashboard renders ("مساء النور، Alex!").
- **Import/export/reset:** code paths exist (export via Blob, import via FileReader, reset behind typing `RESET`).
- **AI assistant:** modal opens and calls the proxy (`ai-assistant.js` → `/api/generate`); actual Gemini round-trip depends on the API key/network (not fully verified, §10).

---

## 4. WHAT'S BROKEN

These are user-visible failures confirmed in the browser. Full root-cause detail is in §11.

- **Finishing onboarding can leave the dashboard completely blank** (crash in `nextUpEvent`). (BUG-1, critical)
- **After ANY modal closes, an invisible overlay eats every click** — the app appears frozen. (BUG-2, critical)
- **The Exams page is unusable once study sessions exist** (undefined `lang`), including the "generate smart plan" action. (BUG-4, critical)
- **The Tasks page throws a `SyntaxError` on priority styling** on add/select/mark-done (recoverable but noisy and can abort handlers). (BUG-3, high)
- **The AI banner button shows a raw i18n key** (`ai.openPlanner`). (BUG-5)
- **The week grid duplicates the school block** as 6 separate cards per day instead of one spanning block. (BUG-6)
- **Stats either ignore demo pomodoro data or mislabel the neglected subject** and show a week header that disagrees with the heatmap. (BUG-8)
- **Onboarding chrome leaks** (sidebar/bottom nav/FAB visible during the wizard). (BUG-7)

---

## 5. WHAT'S CONFUSING

- **Language contradiction.** `index.html` is `lang="ar" dir="rtl"`; `app.js` hard-forces Arabic (`const savedLang = 'ar'`); `storage.js` still defaults `lang: 'en'`; README advertises an EN/AR toggle; **Settings has no language switch.** Product intent is unclear: Arabic-only, or genuinely bilingual?
- **Onboarding length.** `onboarding.js` has `TOTAL_STEPS = 7`; the README describes 6 steps.
- **Two "lesson" concepts.** Onboarding saves private lessons into a separate `privateLessons[]` array, while the rest of the app derives day items from `lessons[]` using `lesson.subject`. This risks lessons appearing on the summary but not (correctly) in the schedule. (§11-BUG-11, unconfirmed end-to-end.)
- **Schedules with no times.** School-day toggles can save `{ going: true }` with no `start`/`end`, which downstream code assumes exist. It is not obvious to the user that they are expected to fill times.
- **Stats "sessions" semantics.** `pomodoro.js` writes `phase`; the demo generator and older data do not. Stats only count `phase === 'focus'`, so identical-looking logs behave differently.
- **Empty-task validation** uses a native `alert()` while the rest of the app uses toasts/inline errors.
- **Subject naming.** Onboarding summary shows English subject names under an Arabic UI; the grammar string "1 دروس خصوصية" is unpluralled.
- **Reset flow** requires typing the literal `RESET` (English) inside an otherwise Arabic UI.

---

## 6. THE CODE

Vanilla JavaScript, no bundler. Each module is an IIFE that attaches a namespace to `window`. Load order is set by `<script>` tags in `index.html`; cross-module calls go through those globals (`state`, `storage`, `i18n`, `components`, `scheduler`, `curriculum`, page UIs like `window.tasksUI`). HTML is built with template literals and `innerHTML` (user text is escaped via local `escHtml` helpers — not a shared utility).

Layout of interest:

- `index.html` — shell, Tailwind CDN config, CSS design tokens, `#app`, `#main-content`, `#modal-container`, fonts.
- `js/app.js` — bootstraps shell, forces Arabic, registers the SW.
- `js/state.js` — hash routing (`state.navigate`), `getItemsForDate`, `occursOn`, streak computation.
- `js/storage.js` — `localStorage` wrapper, default schema, demo data generator (`studyflow_v1`).
- `js/i18n.js` — AR/EN string table, `t()` with `{var}` interpolation, missing-key warning.
- `js/scheduler.js` — `generateStudyPlan(exams)`, conflict detection, day bounds.
- `js/curriculum.js` — stages/grades/systems/tracks/terms and subject resolution.
- `js/notifications.js`, `js/charts.js` — browser notifications, Chart.js helpers.
- `js/ai-assistant.js` — floating button, chat modal, `/api/generate` calls.
- `js/ui/*.js` — `components.js` (nav, modals, toasts, icons, color picker) plus one file per page: `dashboard.js`, `onboarding.js`, `schedule.js`, `tasks.js`, `exams.js`, `pomodoro.js`, `stats.js`, `settings.js`.
- `server.js` — static file server + `POST /api/generate` Gemini proxy (zero deps).
- `api/generate.js`, `proxy/worker.js`, `proxy/wrangler.toml` — alternative deploy targets.
- `sw.js` — cache-first service worker, cache name `studyflow-v15`.
- `manifest.json` — PWA metadata (theme `#C8372D`, background `#FAF7F2`).

Routing: `#dashboard`, `#schedule` (tabs: week / today / manage), `#tasks`, `#exams`, `#pomodoro`, `#stats`, `#settings`. The AI assistant is a modal, not a route.

---

## 7. TECH STACK

- **Language/UI:** vanilla ES6 JS, HTML, Tailwind CSS via CDN (`cdn.tailwindcss.com`), Chart.js via `cdn.jsdelivr.net`, Google Fonts (Cairo, Tajawal). No framework, no bundler.
- **Runtime:** Node.js `v26.3.0`, npm `11.16.0` (Node only runs `server.js`). Python `3.14.2` present but incidental.
- **Dependencies:** **none** installed; **no `package.json`**. Consequently there is **no build, lint, type-check, or test script** (nothing to run). `rg` is not installed on the machine.
- **Persistence:** `localStorage` only, single key `studyflow_v1`.
- **PWA:** service worker + `manifest.json`.
- **AI:** Google Gemini via server-side proxy; key lives in `.env` as `GEMINI_API_KEY=[REDACTED]`, with `ALLOWED_ORIGIN=*`, `PORT=3000`.
- **Platform:** Windows (PowerShell). Start with `node server.js`; browse `http://localhost:3000`.

---

## 8. DATA MODEL

Single JSON object under `localStorage["studyflow_v1"]`:

```
{
  version,
  settings: {
    lang, theme,
    pomodoroWork, pomodoroBreak, pomodoroLongBreak, pomodoroSessionsBeforeLong,
    notificationsEnabled
  },
  profile: {
    name, onboardingDone,
    curriculum: { stage, grade, system, track, elective?, term }
  },
  subjects:   [ { id, name, nameAr, color, notes, source } ],
  schedule:   { <weekday>: { going, start?, end? } },
  lessons:    [ ... ],
  privateLessons: [ { name, ... } ],   // written by onboarding; not in default schema
  hobbies:    [ ... ],
  tasks:      [ { id, title, subjectId, date, time, priority, done, notes, createdAt } ],
  exams:      [ { id, subjectId, date, time, location, importance, notes } ],
  studySessions: [ { id, subjectId, date, start, end, pomodoroCount, isGenerated } ],
  pomodoroLog:   [ { id, subjectId, date, duration, phase, completedAt } ],  // phase NOT always present
  activityDates: [ ... ],
  streaks: { current, longest, lastActiveDate }
}
```

Notes:
- Items are linked to subjects by `subjectId`; display code often maps through a subject map, but some paths compare by `name`.
- `pomodoroLog` entries from the live timer include `phase`; demo/legacy entries omit it (see BUG-8).
- `privateLessons[]` is a schema outsider — onboarding writes it, default data does not define it.

Scheduler constants: pomodoro = 25 min; day window `07:00`–`22:00`; plan horizon 30 days.

---

## 9. RISKY PARTS / DEAD CODE

- **`#modal-container` lifecycle** is fragile: `hideModal()` (in `components.js`) does not clear content, relying on `#modal-container:empty { display:none }`. Any whitespace child defeats it. Multiple screens (`settings.js`, `dashboard.js`, others) also manipulate this container directly, so a single fix must be centralized.
- **Two schedule shapes** (`{going:true}` vs `{going,start,end}`) flow into dashboard/schedule code that assumes times exist.
- **`lang` as a bare variable in `exams.js`** shadowed by a block-scoped `const lang` — a latent ReferenceError coupled to whether `studySessions` exist.
- **`pomodoroLog[].phase` optional** but filtered as mandatory by stats → silent zero/stale results.
- **Color class strings split on spaces** in `tasks.js` (`_applyPriorityStyles`) produce empty tokens → `classList.add` throws.
- **`stats.neglectedMsg` i18n mismatch:** strings use `{name}`, caller passes `{subject}`, so interpolation leaves a literal `{name}`.
- **i18n coverage gaps** (`ai.openPlanner` missing) and hard-coded Arabic strings in some settings UI while other strings use keys.
- **Demo/legacy data** can overlap generated sessions (e.g., a school block and a CS lesson both at 08:00–10:00) — conflict detection exists but demo data is pre-seeded.
- **Deployment drift:** three server implementations (`server.js`, `api/generate.js`, `proxy/worker.js`) must be kept in sync manually.
- **Potential dead/unused code:** `_draftCurriculum` elective path, `pmLog` fallbacks, and some settings branches depend on curriculum variants that may not be reachable for every selection. Not fully traced.

---

## 10. THINGS I COULD NOT VERIFY

- **Real Gemini responses:** the AI modal opened and the request path was exercised, but a successful model round-trip (valid key/network/rate limit) was not confirmed end-to-end.
- **Service worker offline behavior:** registration succeeds; offline reload / cache-update correctness not tested.
- **Browser Notifications:** permission request path exists; actual scheduling/firing of reminders not observed.
- **Import of an externally edited backup:** exporting works; importing a hand-modified file (schema mismatch handling) not tested.
- **Reset (`RESET`) end-to-end:** the confirm UI is wired; a full reset + reload was not completed.
- **Some curriculum branches:** non-science tracks, other grades/systems, electives — only the secondary/grade-3/Arabic/science path was walked.
- **Long-range scheduler output:** `generateStudyPlan` across the full 30-day horizon with many exams was not stress-tested (and is currently blocked by BUG-4 on the Exams page).
- **Cross-browser/device:** tested in one Chromium instance only; mobile layout and Safari/Firefox not checked.

---

## 11. BUGS FOUND (severity-ranked)

**BUG-1 — CRITICAL — Blank dashboard after finishing onboarding without editing times.**
Repro: complete onboarding, don't set school-hour times, finish.
Symptom: dashboard is blank; console `TypeError: Cannot read properties of undefined (reading 'split') at js/ui/dashboard.js:100:31` (inside `nextUpEvent`, called from dashboard `render`).
Root cause: school-day toggles save `schedule[day] = { going: true }` with no `start`/`end`; `dashboard.todayEvents` pushes `start: sched.start` (undefined), and `nextUpEvent` calls `.split(':')` on it.

**BUG-2 — CRITICAL — Invisible full-screen overlay blocks all clicks after any modal closes.**
Repro: open then close any modal (AI assistant, edit subject, add task…).
Symptom: UI appears unresponsive; `#modal-container` is still `display:flex`, full-viewport, with `innerHTML "\n      "`.
Root cause: `components.hideModal()` clears classes/visuals but leaves whitespace text, so the `:empty { display:none }` rule stops matching. Fix belongs in the shared `hideModal`.

**BUG-3 — HIGH — `SyntaxError` in priority styling on Tasks page.**
Repro: open Tasks / change priority / add or complete a task.
Symptom: `Failed to execute 'add' on 'DOMTokenList': The token provided must not be empty.` at `js/ui/tasks.js:378` (`_applyPriorityStyles`).
Root cause: priority color class strings are `.split(' ')` and empty segments passed to `classList.add`.

**BUG-4 — CRITICAL — Exams page broken when study sessions exist.**
Repro: with `studySessions` present, navigate to `#exams`; also click "generate smart plan".
Symptom: `ReferenceError: lang is not defined` at `js/ui/exams.js:344:98`; page doesn't render (URL may stay `#dashboard`).
Root cause: `const lang` is declared block-scoped inside an `else` (~line 168) but referenced later in the study-plan section outside that block.

**BUG-5 — MEDIUM — Raw i18n key on dashboard AI banner.**
Symptom: button label literally `ai.openPlanner`; console `[i18n] Missing key: ai.openPlanner`.
Cause: key absent from `js/i18n.js` (~line 1395); `dashboard.js:211` falls back only when `t()` returns falsy, but it returns the key string.

**BUG-6 — MEDIUM — School block duplicated in week grid.**
Symptom: 08:00–14:00 school shown as six separate "المدرسة" cards per day instead of one spanning block.
Cause: rendering is per hour slot rather than a single event spanning its duration.

**BUG-7 — LOW/UX — Onboarding chrome leaks.**
Symptom: sidebar, bottom nav, and AI FAB are visible during the wizard.
Cause: `renderNav`/shell chrome runs while onboarding is active.

**BUG-8 — MEDIUM — Stats data/labels wrong.**
Symptoms: (a) demo pomodoro logs produce 0 "sessions"/empty hours chart; (b) "أكثر مادة مهملة" shows the literal `{name}`; (c) week header (٥–١١ ديسمبر) disagrees with the heatmap (Dec 3–9).
Causes: (a) stats filter `s.phase === 'focus'` but demo/legacy `pomodoroLog` entries lack `phase`; (b) `stats.neglectedMsg` strings use `{name}` while the caller passes `{subject}`; (c) heatmap renders a rolling "today-6…today" window independent of `weekOffset` used for the header.

**BUG-9 — LOW/UX — Empty task submit uses native `alert("عنوان المهمة مطلوب.")`** instead of the app's toast/inline validation pattern.

**BUG-10 — LOW — Onboarding summary polish.** Subject names shown in English under Arabic UI; "1 دروس خصوصية" not pluralized.

**BUG-11 — UNCONFIRMED — Onboarding private lessons stored in `privateLessons[]` (with `name`) while day-item logic reads `lessons[]` by `subject`.** Risk: lessons may not appear where expected in the schedule. Needs a targeted trace.

**BUG-12 — LOW — Dark-mode contrast.** Sidebar logo is barely visible; some buttons render as solid red blocks (possible contrast/utility-class issues).

**BUG-13 — LOW — Console noise/compat.** Tailwind CDN "should not be used in production" warning; deprecated `apple-mobile-web-app-capable` meta; missing i18n key (BUG-5); demo school block overlaps a CS lesson at 08:00–10:00.

---

## 12. WHAT YOU NEED FROM ME

To proceed beyond Stage 1, I need your decisions on:

1. **Priority & scope for Stage 2:** which bugs to fix first. My recommended order is BUG-1 → BUG-2 → BUG-4 → BUG-3 → BUG-8 (the two "app is frozen/blank" and the "page unusable" issues first), then the rest.
2. **Language intent:** is StudyFlow **Arabic-only** (then remove the EN toggle claims and fix the `lang: 'en'` default drift), or should I **restore a real AR/EN toggle** in Settings? This decision shapes i18n, the docs, and the reset flow.
3. **Onboarding step count:** standardize on 7 (code) and update the README, or change the flow?
4. **Schedules without times:** should school-day toggles require/auto-fill times (e.g., default 08:00–14:00) so downstream code is safe, or should every consumer tolerate missing times?
5. **Private lessons model:** keep `privateLessons[]` and teach the schedule to read it, or migrate onboarding to write into the canonical `lessons[]`?
6. **Pomodoro log contract:** make `phase` mandatory everywhere (including demo data), or make stats treat missing `phase` as focus?
7. **Fixing discipline confirmation:** confirm I should make small, root-cause edits only (no rewrites), keep the current visual identity, and avoid deleting features — and that you'll accept minimal, localized changes even where a broader refactor (e.g., centralizing modal management) would be cleaner.
8. **Verification expectations:** since there are no tests, confirm that browser-based verification via Playwright + a change log is acceptable as the definition of "done" per fix.

_Note: `.env` contains `GEMINI_API_KEY` — value intentionally redacted here; keep it out of any committed files._

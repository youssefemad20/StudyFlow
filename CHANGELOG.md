# Changelog

All notable changes to StudyFlow are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/); versions match the service-worker cache name.

## [v24] — Final run: B7–B10 (ESLint → AI → scheduler → curriculum → a11y → compiled Tailwind)

### Added
- Accessible `showConfirm` dialog replacing every native `confirm()`/`alert()` (8 confirm + 5 alert calls); Promise-based, focus-trapped, Escape cancels, danger styling for destructive actions.
- `tests/confirm-modal.spec.js`, `tests/ai-assistant.spec.js` (mocked API: success, slow, 500/429/empty/offline errors, retry, XSS, huge/long inputs), `tests/scheduler-b8.spec.js`, `tests/curriculum-paths.spec.js`, `tests/b10-ux-a11y-perf.spec.js` (axe, responsive, tap targets, 500-task/200-exam render), `tests/final-pass.spec.js` (fresh + returning users).
- `npm run build:css` script; compiled `css/app.css` (57 KB) via `tailwind.config.js` + `src/tailwind.css`.

### Fixed
- **Deep-link init order:** fresh-load hashes were clobbered to `#dashboard` because settings applied before the initial page was captured; `init()` now captures the deep link first.
- **AI assistant:** 30 s client timeout (AbortController); friendly localized errors for rate-limit/invalid/offline/server failures -- raw upstream text is never shown.
- **Accessibility (axe-clean, 0 violations):** label associations on all form controls (settings curriculum selects, pomodoro steppers, notification toggle, task/schedule/exam/onboarding forms, task checkboxes); muted-text token darkened (`gray-400` → brown-500); subject/event/exam pills darkened with `color-mix` so white text passes; orange priority/countdown/stats-tip text darkened; streak card uses orange-700; `overflow-x: clip` removes the 360 px drawer overflow.
- **Scheduler/curriculum audits:** no bugs found -- planner invariants hold under stress (8/8), and all 64 stage×grade×system×track×term×elective combinations resolve non-empty, unique subjects.

### Changed
- Tailwind is now a **compiled build** (CDN script removed); CSP tightened (no `cdn.tailwindcss.com`, no `'unsafe-eval'`); `css/` added to the static allowlist and SW precache.
- Service-worker cache bumped `studyflow-v19` → … → `studyflow-v24` (steps 7–8: compiled CSS + a11y fixes).

### Verification
- ESLint: **0 errors** (29 `no-shadow` warnings only).
- Full Playwright suite: **115 passed**.
- Lighthouse (localhost): Performance **90** (was 47 with CDN), Accessibility 98, Best Practices 100, SEO 100; TBT 210 ms, CLS 0.
- Perf stress: 500 tasks render in 999 ms; 200 exams in 1025 ms.

## [v19] — Part B: audit hardening & B3–B6

### Fixed
- **B1/B2:** ESLint cleanup (0 errors, 0 unused vars, 0 redeclarations); positive static-file allowlist; proxy 1 MB body cap (413), 25 s timeout, generic errors, and a 40/min rate limit; CSP extended for Tailwind/Chart.js CDN and Google Fonts; AI reply/user input fully escaped.
- **B3:** dashboard re-renders date and timeline at midnight; week view header starts Saturday with consecutive dates.
- **B4:** pomodoro timer is timestamp-based (`endTime`), accurate across clock jumps, freezes on pause, logs each completed focus phase exactly once, resets on reload, and keeps running across in-app navigation.
- **B5:** corrupt JSON falls back to defaults, missing keys are filled, future schema versions still boot, export/import round-trips exactly, reset works, and storage quota errors are caught.
- **B6:** manifest installability fields validated; the app shell reloads offline through the service worker.
- Stats now shows pomodoro times in 12-hour format; sidebar listener is null-guarded.

### Changed
- Service-worker cache bumped `studyflow-v18` → `studyflow-v19`.

### Tests
- Added `tests/b1b2-audit.spec.js`, `tests/b1b2-migration.spec.js`, `tests/b1b2-time-scan.spec.js`, and `tests/b3-b6.spec.js`; full suite **74 passed**.

## [v17] — Part A2: Arabic 12-hour time & recurrence

### Added
- Shared Arabic 12-hour time formatting (`ar-EG-u-nu-latn`, `hour12`) with Latin digits, plus `formatTimeRange`; stored values remain 24-hour `HH:mm`.
- Reusable accessible 12-hour time picker (`timePicker`, `syncTimePicker`, `setTimePicker`) used by tasks, lessons, hobbies, exams, school hours, and onboarding.
- Unified recurrence engine (`js/recurrence.js`): `freq` none/daily/weekly/monthly/yearly, `interval`, `byDay`, `monthDay`/`nth`, `end` never/until/count, `exceptions`, `overrides`, and local-date expansion.
- Google-Calendar-style repeat UI for lessons and hobbies: frequency, interval, weekday checkboxes, end conditions, and first-occurrence date.
- Recurring tasks with per-date completion (`completedDates`) shown on the tasks page, dashboard, and notifications.
- Delete scopes for recurring schedule events (this event / this and following / all) backed by `exceptions` and `end.until`; series are listed once in Manage.
- Migration from legacy recurrence strings (`once` → `none`, `biweekly` → `weekly` interval 2) with a `studyflow_v1_backup_pre_recurrence` backup and `schemaVersion: 2`.
- Tests for the engine, migration, repeat forms, recurring-task completion, and occurrence deletion.

### Changed
- Service-worker cache bumped `studyflow-v16` → `studyflow-v17`; new `js/recurrence.js` is precached.

## [v16] — Part A: bug-fix & test-hardening pass

### Fixed
- **BUG-1** – School day persisted with only `going:true` no longer crashes the dashboard; missing times fall back to `08:00–14:00` in onboarding, state, and dashboard.
- **BUG-2** – Closing a modal now clears `#modal-container`, so the `:empty` rule applies and the invisible overlay no longer swallows clicks.
- **BUG-3** – Priority class application tolerates irregular whitespace instead of throwing `DOMTokenList` errors.
- **BUG-4** – `lang` is declared once at the top of the exams renderer, fixing the `ReferenceError` in the study-plan section.
- **BUG-5** – Added the missing `ai.openPlanner` translation (EN/AR).
- **BUG-6** – Week view positions one absolutely-placed block per event, so school is no longer duplicated in every hour row.
- **BUG-7** – `body.onboarding-active` hides sidebar, bottom nav, FAB, and mobile toggle during the wizard.
- **BUG-8** – Stats now count legacy sessions (`phase !== 'break'`), match neglected subjects by `subjectId`/name, use the correct `{subject}` placeholder, and render the heatmap for the dates actually passed in.
- **BUG-9** – Task title validation is inline and accessible instead of a blocking `alert()`.
- **BUG-10** – Onboarding summary shows curriculum display names.
- **BUG-11** – Private lessons are promoted into the canonical `lessons[]` array on finish; legacy `privateLessons[]` are merged defensively in the schedule and cleared after migration.
- **BUG-12** – Added a cream plate behind the sidebar wordmark in dark mode.
- **BUG-13** – Added the modern `mobile-web-app-capable` meta tag.

### Added
- Playwright smoke test and regression suite (`tests/`), npm test scripts, and config.
- `ISSUES.md` tracking fixed bugs and accepted limitations.
- Service-worker cache bumped `studyflow-v15` → `studyflow-v16`.

### Changed
- README corrected to Arabic-first UI, 7-step onboarding, Saturday-first week, and Node server/testing instructions.

## [v15] — Initial audited baseline

- Pre-existing application state captured for comparison.

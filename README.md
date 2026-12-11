# StudyFlow 🎓
> A modern, responsive, offline-first Student Life Organizer Progressive Web App (PWA) with an Arabic-first (RTL) interface, smart study scheduling, Pomodoro timer, and conflict detection.

---

## 🌟 Overview & Key Features

StudyFlow is designed specifically for students aged 12–18. It runs entirely in the browser with **no backend required** — all data is securely stored in `localStorage` with export/import capabilities.

### 1. 🌐 Language & Theme
- **Arabic-first (RTL)**: The UI starts in Arabic. Complete English strings remain bundled, but the app enforces Arabic at startup (`js/app.js`).
- **Theme**: Clean **Light** and **Dark** modes with automatic system detection and persistent preference.
- **Youth-friendly UI**: Rounded card design, high color contrast, smooth micro-animations, and responsive layout (mobile bottom bar + desktop sidebar).

### 2. 🚀 First-Launch Onboarding Wizard
1. Student name.
2. Curriculum / grade selection (auto-fills subjects).
3. Subjects with customized colors (Mathematics, Physics, Chemistry, …).
4. School schedule for each weekday (Saturday–Friday) with "Going to school" toggles and start/end times.
5. Private lessons / after-school classes (day, time range, location).
6. Hobbies and extracurriculars (days and time ranges).
7. Confirmation & immediate transition to the Dashboard.

### 3. 📅 Visual Timetable & Schedules
- **Week View**: 7-day grid showing color-coded school hours, private lessons, hobbies, tasks, and study sessions.
- **Today View**: Vertical timeline of today's commitments with a live current-time indicator line.
- **Manage Tab**: Direct control over school hours, private tutoring, and recurring hobbies.
- **Recurrence**: lessons, hobbies, and tasks support daily/weekly/monthly/yearly repeats, intervals, weekday selection, and end dates or counts; times are shown in Arabic 12-hour format.

### 4. ⚡ Conflict Detection & Smart Resolution
- When adding any lesson, hobby, or study session that overlaps an existing commitment, StudyFlow detects the conflict, names the overlapping item, and calculates the **nearest available free time slot**.

### 5. ✅ Tasks Management
- Add tasks with title, optional subject, date, time, priority (Low 🟢, Medium 🟡, High 🔴), and notes.
- Filter by status (All / Pending / Done), time range (Today / Tomorrow / This Week / All), and subject.
- One-click "Mark all today's tasks done" and "Clear completed".

### 6. 🎯 Exams & Smart Study Planner
- Exam cards with countdown badges (color-coded by urgency: passed, today, tomorrow, ≤3 days, ≤7 days, >7 days) and importance ratings (1–3 stars).
- **Rule-Based Smart Study Planner**:
  - Automatically analyzes free gaps between school, lessons, and hobbies.
  - Distributes 25-minute Pomodoro study sessions weighted by exam urgency ($w = \frac{\text{importance}}{\text{daysLeft}}$).
  - Allows previewing, accepting, regenerating, or customizing the plan without external APIs.

### 7. 🍅 Pomodoro Focus Timer
- 25-minute study focus / 5-minute break (customizable via Settings).
- Subject selector to tag study sessions.
- Soft Web Audio API chime on completion (no external audio assets required).
- Logs completed sessions directly into stats and updates your streak.

### 8. 📊 Weekly Statistics & Insights
- **Hours per Subject**: Color-coded bar chart via Chart.js.
- **Task Completion**: Doughnut chart showing completed vs. pending tasks.
- **Most Neglected Subject**: Automatically identifies the subject with the fewest study hours and suggests a focus session.
- **7-Day Activity Heatmap**: Visual SVG squares showing daily study consistency.

### 9. 🔥 Study Streaks
- Tracks consecutive days where the student completed at least one Pomodoro session or finished daily tasks.
- Motivating messages that adapt dynamically on the dashboard.

### 10. 🔔 Notifications & PWA
- Web Notifications API for reminders 15 minutes before lessons, tasks, and exams, plus in-app warning banners.
- Offline-ready Progressive Web App (`manifest.json` + `sw.js` network-first caching with offline fallback). Installable to home screen / desktop.

### 11. 💾 Data Management
- Single versioned key (`studyflow_v1`) in `localStorage`.
- **Export Data**: Download complete JSON backup.
- **Import Data**: Restore from JSON backup with validation.
- **Load Demo Data**: One-click button in Settings to populate realistic sample student data for instant testing.
- **Reset All Data**: Safe reset requiring user to type "RESET" to confirm.

---

## 📁 File Structure

```
StudyFlow/
├── index.html              # Main HTML5 shell, compiled Tailwind CSS link, Chart.js, styles
├── css/app.css             # Compiled Tailwind utilities (build: npm run build:css)
├── src/tailwind.css        # Tailwind entry (@tailwind directives)
├── tailwind.config.js      # Warm-palette Tailwind theme (content: index.html + js/**)
├── manifest.json           # PWA Manifest (standalone display, theme, icons)
├── sw.js                   # Service Worker (network-first caching with offline fallback)
├── README.md               # Documentation & setup guide
├── CHANGELOG.md            # Release history
├── ISSUES.md               # Fixed issues & known limitations
├── PROJECT_BRIEF.md        # Stage-1 audit brief
├── server.js               # Static dev server (allowlisted) + Gemini proxy (/api/generate)
├── package.json            # Scripts: serve, build:css, test
├── playwright.config.js    # Playwright config (full Chromium channel)
├── tests/                  # Playwright smoke & regression specs
├── icons/                  # PWA application icons
│   ├── icon-192.png        # 192x192 PNG icon
│   ├── icon-512.png        # 512x512 PNG icon
│   ├── icon-192.svg        # 192x192 SVG icon
│   └── icon-512.svg        # 512x512 SVG icon
└── js/                     # Modular JavaScript architecture
    ├── i18n.js             # Bilingual translations (English & Arabic RTL/LTR)
    ├── storage.js          # LocalStorage CRUD, export/import, demo data
    ├── state.js            # Reactive state, routing, streak calculator
    ├── scheduler.js        # Conflict detector & rule-based Smart Study Planner
    ├── charts.js           # Chart.js renderers & SVG streak heatmap
    ├── notifications.js    # Web Notifications & in-app alerts scheduler
    ├── app.js              # Application entry point, shell mount, lifecycle
    └── ui/                 # UI components and view controllers
        ├── components.js   # Toast, modal, navbars, badges, FAB quick-add
        ├── onboarding.js   # 7-step interactive first-launch wizard
        ├── dashboard.js    # Home page (today's schedule, next item, tasks, countdowns)
        ├── schedule.js     # Week grid & Today timetable, school/lessons/hobbies
        ├── tasks.js        # Tasks manager with filters and priority badges
        ├── exams.js        # Exams list, countdowns, and study planner UI
        ├── pomodoro.js     # Circular animated timer with Web Audio chimes
        ├── stats.js        # Weekly study analytics & neglected subject card
        └── settings.js     # Settings, language/theme toggles, data backup
```

---

## 🚀 Running Locally

StudyFlow is vanilla HTML/CSS/JS. Runtime needs **no build step** (compiled CSS is committed at `css/app.css`); rebuild it only after adding/changing utility classes in `index.html` or `js/`:

```bash
npm run build:css   # tailwindcss -i ./src/tailwind.css -o ./css/app.css --minify
```

### Recommended: bundled Node server
```bash
npm run serve       # = node server.js
```
Then visit **`http://localhost:3000`**. This also serves the optional `/api/generate` Gemini proxy.

### Alternatives
```bash
python -m http.server 8080
# or
npx serve .
```

> Voice/AI features need the Node server and a `.env` with `GEMINI_API_KEY` (never commit `.env`; the server only proxies `POST /api/generate`).

---

## 🗄️ Data Model

- Single versioned key **`studyflow_v1`** in `localStorage` (`js/storage.js`), `schemaVersion: 2`. Pre-migration payloads are backed up under `studyflow_v1_backup_pre_recurrence`.
- Collections: `profile` (name, onboardingDone, curriculum selection), `subjects`, `schedule`, `lessons` / `privateLessons`, `hobbies`, `tasks` (with per-date `completedDates` for recurring), `exams`, `studySessions`, `pomodoroLog`, `schoolEvents`, `activityDates`, `streaks`, `settings` (theme, pomodoro durations, notifications).
- Legacy recurrence strings migrate automatically (`once` -> `none`, `biweekly` -> `weekly` interval 2); the migration is idempotent. Stored times stay 24-hour `HH:mm`; display uses Arabic 12-hour format with Latin digits.
- Corrupt/missing data falls back to safe defaults instead of crashing.

---

## 🔒 Security Notes

- **CSP (server header):** `default-src 'self'`; scripts only from `'self'`, inline handlers, and jsDelivr (Chart.js); styles `'self'` + Google Fonts; `unsafe-eval` is **not** allowed. Tailwind is compiled locally (`css/app.css`) -- no CDN script.
- **Static server:** positive allowlist (`index.html`, `manifest.json`, `sw.js`, `js/`, `icons/`, `css/`); everything else (including `.env`) returns 403/404.
- **AI proxy:** 1 MB body cap (413), 25 s upstream timeout, generic error messages (no upstream text leaks), 40 req/min rate limit; `/api/` is never cached by the service worker.
- **XSS:** all user/AI content is escaped before rendering; AI payloads are size-bounded.

---

## 🧪 Automated Tests

```bash
npm install
npx playwright install chromium   # once
npm run build:css                 # ensure css/app.css is current
npm test
```

Windows (custom browser cache):
```powershell
$env:PLAYWRIGHT_BROWSERS_PATH="C:\Users\<you>\AppData\Local\ms-playwright"
npx playwright test --reporter=list
```

115 tests cover: security audit (CSP/XSS/proxy), time-scan (no raw 24h rendering), date/time rules (B3), timestamp pomodoro (B4), persistence/export/import (B5), PWA/offline (B6), AI assistant (mocked API), scheduler planner, curriculum paths (all stage/grade/system/track/elective combinations), accessible confirm dialogs, axe accessibility + responsive + perf (B10, incl. axe-core), and fresh/returning-user final pass. Tests run headless against `http://localhost:3000` (config starts `node server.js` if needed) with `ar-EG` locale, `Africa/Cairo` timezone, workers=1, and service workers blocked.

---

## 🧪 Testing with Demo Data
1. Open the app in your browser.
2. If the setup wizard opens, you can complete it or navigate to **Settings** (⚙️ icon).
3. Under the **💾 Data** section, click **"🧪 Load Demo Data"**.
4. The app will immediately populate with subjects, school schedules, private tutoring sessions, hobbies, tasks, upcoming exams, and Pomodoro study history.


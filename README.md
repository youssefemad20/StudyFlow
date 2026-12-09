# StudyFlow 🎓
> A modern, responsive, offline-first Student Life Organizer Progressive Web App (PWA) with Arabic (RTL) & English (LTR) support, smart study scheduling, Pomodoro timer, and conflict detection.

---

## 🌟 Overview & Key Features

StudyFlow is designed specifically for students aged 12–18. It runs entirely in the browser with **no backend required** — all data is securely stored in `localStorage` with export/import capabilities.

### 1. 🌐 Language & Theme
- **Bilingual**: Full **Arabic (العربية, RTL)** and **English (LTR)** support with instant toggle remembered across sessions.
- **Theme**: Clean **Light** and **Dark** modes with automatic system detection and persistent preference.
- **Youth-friendly UI**: Rounded card design, high color contrast, smooth micro-animations, and responsive layout (mobile bottom bar + desktop sidebar).

### 2. 🚀 First-Launch Onboarding Wizard
- Step 1: Student name & language selection.
- Step 2: Add subjects with customized colors (e.g. Mathematics, Physics, Chemistry).
- Step 3: School schedule for each weekday (Mon–Sun) with "Going to school" toggles and start/end times.
- Step 4: Private lessons / after-school classes (day, time range, location).
- Step 5: Hobbies and extracurriculars (days and time ranges).
- Step 6: Confirmation & immediate transition to the Dashboard.

### 3. 📅 Visual Timetable & Schedules
- **Week View**: 7-day grid showing color-coded school hours, private lessons, hobbies, tasks, and study sessions.
- **Today View**: Vertical timeline of today's commitments with a live current-time indicator line.
- **Manage Tab**: Direct control over school hours, private tutoring, and recurring hobbies.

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
├── index.html              # Main HTML5 shell, Tailwind CSS, Chart.js, styles
├── manifest.json           # PWA Manifest (standalone display, theme, icons)
├── sw.js                   # Service Worker (network-first caching with offline fallback)
├── README.md               # Documentation & setup guide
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
        ├── onboarding.js   # 6-step interactive first-launch wizard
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

No build step or Node.js compilation is needed. StudyFlow is pure vanilla web technology!

### Option A: Python Built-in Server (Recommended)
Open a terminal in the `StudyFlow` directory:
```bash
# Python 3
python -m http.server 8080
```
Then visit: **`http://localhost:8080`**

### Option B: Node.js `serve` / `http-server`
```bash
# Using npx (no install needed)
npx serve .
# or
npx http-server -p 8080
```

### Option C: VS Code Live Server
Right-click `index.html` in VS Code and select **"Open with Live Server"**.

---

## 🧪 Testing with Demo Data
1. Open the app in your browser.
2. If the setup wizard opens, you can complete it or navigate to **Settings** (⚙️ icon).
3. Under the **💾 Data** section, click **"🧪 Load Demo Data"**.
4. The app will immediately populate with subjects, school schedules, private tutoring sessions, hobbies, tasks, upcoming exams, and Pomodoro study history.


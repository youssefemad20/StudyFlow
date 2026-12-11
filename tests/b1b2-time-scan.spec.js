const { test, expect } = require('@playwright/test');

const SUBJECTS = [{ id: 'sub_math', name: 'Math', nameAr: 'رياضيات', color: 'var(--color-primary)' }];

const LEGACY = {
  schemaVersion: 1,
  settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
  profile: { name: 'Legacy', onboardingDone: true, curriculum: {} },
  subjects: SUBJECTS,
  schedule: { saturday: { going: true, start: '08:00', end: '14:00', recurrence: 'weekly' } },
  lessons: [{ id: 'l1', subject: 'sub_math', day: 'saturday', start: '10:00', end: '11:00', recurrence: 'weekly' }],
  privateLessons: [{ id: 'pl1', subject: 'sub_math', day: 'sunday', start: '16:00', end: '17:00', recurrence: 'once' }],
  hobbies: [{ id: 'h1', name: 'Football', day: 'tuesday', start: '18:00', end: '19:00', recurrence: 'biweekly' }],
  tasks: [{ id: 't1', title: 'Report', date: '2026-12-12', time: '12:00', subjectId: 'sub_math' }],
  exams: [{ id: 'e1', subjectId: 'sub_math', date: '2026-12-20', time: '09:00', importance: 'high' }],
  studySessions: [{ id: 'ss1', subjectId: 'sub_math', date: '2026-12-10', start: '18:00', end: '19:00' }],
  pomodoroLog: [{ id: 'p1', subject: 'sub_math', date: '2026-12-10', duration: 1500, time: '19:30' }],
  schoolEvents: [],
  activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

const DEMO = {
  ...LEGACY,
  schemaVersion: 2,
  profile: { name: 'Demo', onboardingDone: true, curriculum: {} },
  schedule: { saturday: { going: true, start: '08:00', end: '14:00', recurrence: { freq: 'weekly', interval: 1, byDay: ['saturday'], startDate: '2026-12-05', exceptions: [], overrides: {} } } },
  lessons: [{ id: 'l1', subject: 'sub_math', day: 'saturday', start: '13:00', end: '14:30', recurrence: { freq: 'weekly', interval: 1, byDay: ['saturday'], startDate: '2026-12-05', exceptions: [], overrides: {} } }],
  privateLessons: [{ id: 'pl1', subject: 'sub_math', day: 'sunday', start: '16:00', end: '17:30', recurrence: { freq: 'weekly', interval: 1, byDay: ['sunday'], startDate: '2026-12-06', exceptions: [], overrides: {} } }],
  hobbies: [{ id: 'h1', name: 'Football', day: 'tuesday', start: '18:00', end: '19:00', recurrence: { freq: 'weekly', interval: 2, byDay: ['tuesday'], startDate: '2026-12-01', exceptions: [], overrides: {} } }],
  tasks: [{ id: 't1', title: 'Report', date: '2026-12-12', time: '12:30', subjectId: 'sub_math', recurrence: { freq: 'none', interval: 1, byDay: [], startDate: '2026-12-12', exceptions: [], overrides: {} } }],
  exams: [{ id: 'e1', subjectId: 'sub_math', date: '2026-12-20', time: '09:15', importance: 'high' }],
  studySessions: [{ id: 'ss1', subjectId: 'sub_math', date: '2026-12-10', start: '18:00', end: '19:00' }],
  pomodoroLog: [{ id: 'p1', subject: 'sub_math', date: '2026-12-10', duration: 1500, time: '19:45' }],
  activityDates: ['2026-12-09', '2026-12-10']
};

const PAGES = ['dashboard', 'tasks', 'schedule', 'exams', 'pomodoro', 'stats', 'settings'];

async function scanPage(page) {
  return page.evaluate(() => {
    const timer = document.getElementById('pomo-countdown');
    const excluded = timer && timer.textContent ? timer.textContent.trim() : '';
    let text = document.body.innerText || '';
    if (excluded) text = text.split(excluded).join(' ');

    const re = /([01]?\d|2[0-3]):[0-5]\d/g;
    const matches = [];
    let m;
    while ((m = re.exec(text))) {
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
      if (/[\u0635\u0645]/.test(after)) continue;
      const ctx = text.slice(Math.max(0, m.index - 18), m.index + m[0].length + 6).replace(/\s+/g, ' ').trim();
      matches.push(`${m[0]} | ...${ctx}...`);
    }
    return matches;
  });
}

async function seedAndScan(page, data, label) {
  await page.goto('/');
  await page.evaluate(d => localStorage.setItem('studyflow_v1', JSON.stringify(d)), data);
  const report = {};
  for (const p of PAGES) {
    await page.goto(`/#${p}`);
    await page.waitForTimeout(500);
    const matches = await scanPage(page);
    report[p] = matches;
  }
  console.log(`[24h-scan:${label}] ` + JSON.stringify(report));
  return report;
}

test('raw 24h scan: migrated dataset shows no leftover 24-hour times', async ({ page }) => {
  const report = await seedAndScan(page, LEGACY, 'migrated');
  for (const p of PAGES) expect(report[p], `${p}: ${JSON.stringify(report[p])}`).toEqual([]);
});

test('raw 24h scan: rich demo dataset shows no leftover 24-hour times', async ({ page }) => {
  const report = await seedAndScan(page, DEMO, 'demo');
  for (const p of PAGES) expect(report[p], `${p}: ${JSON.stringify(report[p])}`).toEqual([]);
});

test('raw 24h scan: fresh install (onboarding) shows no 24-hour times', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/#dashboard');
  await page.waitForTimeout(500);
  const matches = await scanPage(page);
  console.log('[24h-scan:fresh] ' + JSON.stringify(matches));
  expect(matches).toEqual([]);
});

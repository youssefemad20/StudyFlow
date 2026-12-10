const { test, expect } = require('@playwright/test');

const BASE = {
  version: 1,
  settings: { lang: 'ar', theme: 'light', pomodoroWork: 25, pomodoroBreak: 5, pomodoroLongBreak: 15, pomodoroSessionsBeforeLong: 4, notificationsEnabled: false },
  profile: { name: 'Test', onboardingDone: true, curriculum: {} },
  subjects: [], schedule: {}, lessons: [], privateLessons: [], hobbies: [],
  tasks: [], exams: [], studySessions: [], pomodoroLog: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null },
};

async function seed(page, overrides = {}) {
  await page.goto('/');
  await page.evaluate(d => localStorage.setItem('studyflow_v1', JSON.stringify(d)), { ...BASE, ...overrides });
}

test('lesson form saves a monthly interval with an end date', async ({ page }) => {
  await seed(page, { subjects: [{ id: 'sub_math', name: 'Math', color: 'var(--color-primary)' }] });
  await page.goto('/#schedule');
  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await page.evaluate(() => window.scheduleUI._openLessonModal());
  await page.selectOption('#lesson-subject', 'sub_math');
  await page.selectOption('#lesson-recurrence', 'monthly');
  await page.fill('#lesson-interval', '2');
  await page.selectOption('#lesson-end-type', 'until');
  await page.fill('#lesson-end-until', '2027-06-30');
  await page.fill('#lesson-recurrence-date', '2026-12-15');
  await page.click('#lesson-modal [onclick="scheduleUI._saveLesson()"]');

  const lesson = await page.evaluate(() => JSON.parse(localStorage.getItem('studyflow_v1')).lessons[0]);
  expect(lesson.recurrence.freq).toBe('monthly');
  expect(lesson.recurrence.interval).toBe(2);
  expect(lesson.recurrence.end.type).toBe('until');
  expect(lesson.recurrence.end.until).toBe('2027-06-30');
  expect(lesson.startDate).toBe('2026-12-15');

  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await expect(page.locator('body')).toContainText('كل 2 أشهر');
});

test('recurring task appears today and completion is stored per date', async ({ page }) => {
  await seed(page);
  await page.goto('/#tasks');
  await page.evaluate(() => window.tasksUI._openAddModal());
  await page.fill('#task-modal-title-input', 'مراجعة يومية');
  await page.selectOption('#task-modal-recurrence', 'daily');
  await page.click('#task-modal [onclick="tasksUI._saveTask()"]');

  const stored = await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('studyflow_v1')).tasks[0];
    return { freq: t.recurrence.freq, startDate: t.recurrence.startDate };
  });
  expect(stored.freq).toBe('daily');
  expect(stored.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  await expect(page.locator('body')).toContainText('مراجعة يومية');
  await page.locator('.tasks-page .task-row input[type="checkbox"]').first().check();

  const result = await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('studyflow_v1')).tasks[0];
    const dates = Object.keys(t.completedDates || {});
    const [y, m, d] = t.recurrence.startDate.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1);
    const nextStr = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
    return {
      dates,
      todayDone: Boolean(t.completedDates[t.recurrence.startDate]),
      nextOccurs: window.recurrence.occursOn(t, nextStr),
    };
  });
  expect(result.dates.length).toBe(1);
  expect(result.todayDone).toBe(true);
  expect(result.nextOccurs).toBe(true);
});

test('deleting a single occurrence adds an exception, not a new source', async ({ page }) => {
  await seed(page, {
    lessons: [{
      id: 'les_1',
      subject: 'sub_math',
      day: 'saturday',
      start: '16:00',
      end: '17:00',
      recurrence: { freq: 'weekly', interval: 1, byDay: ['saturday'], end: { type: 'never' }, exceptions: [], overrides: {}, startDate: '2026-12-05' },
      startDate: '2026-12-05',
    }],
  });
  await page.goto('/#schedule');
  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await page.evaluate(() => window.scheduleUI._deleteOccurrence('lesson', 'les_1', '2026-12-12'));
  await page.click('[data-scope="one"]');

  const lessons = await page.evaluate(() => JSON.parse(localStorage.getItem('studyflow_v1')).lessons);
  expect(lessons).toHaveLength(1);
  expect(lessons[0].recurrence.exceptions).toContain('2026-12-12');
  expect(await page.evaluate(() => window.recurrence.occursOn(
    JSON.parse(localStorage.getItem('studyflow_v1')).lessons[0], '2026-12-12'
  ))).toBe(false);
});

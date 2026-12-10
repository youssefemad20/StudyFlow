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

test('formatTime renders Arabic 12-hour with Latin digits', async ({ page }) => {
  await seed(page);
  await page.goto('/#dashboard');
  const out = await page.evaluate(() => ({
    midnight: window.components.formatTime('00:00'),
    morning: window.components.formatTime('08:00'),
    noon: window.components.formatTime('12:00'),
    afternoon: window.components.formatTime('14:30'),
    night: window.components.formatTime('23:59'),
    range: window.components.formatTimeRange('14:30', '16:00'),
  }));
  expect(out.midnight).toBe('12:00 ص');
  expect(out.morning).toBe('8:00 ص');
  expect(out.noon).toBe('12:00 م');
  expect(out.afternoon).toBe('2:30 م');
  expect(out.night).toBe('11:59 م');
  expect(out.range).toBe('2:30 م – 4:00 م');
});

test('time picker stores 24h value and task list displays 12h', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await seed(page);
  await page.goto('/#tasks');
  await page.evaluate(() => window.tasksUI._openAddModal());

  await page.selectOption('#task-modal [data-tp-hour]', '3');
  await page.selectOption('#task-modal [data-tp-minute]', '5');
  await page.selectOption('#task-modal [data-tp-mer]', 'pm');

  const hidden = await page.locator('#task-modal-time').inputValue();
  expect(hidden).toBe('15:05');

  await page.fill('#task-modal-title-input', 'واجب الرياضيات');
  await page.click('#task-modal [onclick="tasksUI._saveTask()"]');

  const stored = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    return data.tasks.find(t => t.title === 'واجب الرياضيات');
  });
  expect(stored.time).toBe('15:05');

  await expect(page.locator('body')).toContainText('3:05 م');
  expect(errors).toEqual([]);
});

test('lesson modal saves 24h times and manage view shows 12h', async ({ page }) => {
  await seed(page, { subjects: [{ id: 'sub_math', name: 'Math', color: 'var(--color-primary)' }] });
  await page.goto('/#schedule');
  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await page.evaluate(() => window.scheduleUI._openLessonModal());
  await page.selectOption('#lesson-subject', 'sub_math');
  await page.selectOption('#lesson-day', 'saturday');
  await page.selectOption('#lesson-modal [data-tp-hour]', '4');
  await page.selectOption('#lesson-modal [data-tp-minute]', '15');
  await page.selectOption('#lesson-modal [data-tp-mer]', 'pm');
  const endPicker = page.locator('#lesson-modal .time-picker').nth(1);
  await endPicker.locator('[data-tp-hour]').selectOption('6');
  await endPicker.locator('[data-tp-minute]').selectOption('0');
  await endPicker.locator('[data-tp-mer]').selectOption('pm');
  await page.click('#lesson-modal [onclick="scheduleUI._saveLesson()"]');

  const lesson = await page.evaluate(() => JSON.parse(localStorage.getItem('studyflow_v1')).lessons[0]);
  expect(lesson.start).toBe('16:15');
  expect(lesson.end).toBe('18:00');

  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await expect(page.locator('body')).toContainText('4:15 م');
  await expect(page.locator('body')).toContainText('6:00 م');
});

test('optional picker can be cleared and picker reflects programmatic value', async ({ page }) => {
  await seed(page);
  await page.goto('/#tasks');
  await page.evaluate(() => window.tasksUI._openAddModal());

  await page.evaluate(() => window.components.setTimePicker('task-modal-time', '21:45'));
  const shown = await page.evaluate(() => ({
    hour: document.querySelector('#task-modal [data-tp-hour]').value,
    minute: document.querySelector('#task-modal [data-tp-minute]').value,
    mer: document.querySelector('#task-modal [data-tp-mer]').value,
  }));
  expect(shown).toEqual({ hour: '9', minute: '45', mer: 'pm' });

  await page.selectOption('#task-modal [data-tp-hour]', '');
  expect(await page.locator('#task-modal-time').inputValue()).toBe('');
});

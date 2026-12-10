const { test, expect } = require('@playwright/test');

const BASE = {
  version: 1,
  settings: { lang: 'ar', theme: 'light', pomodoroWork: 25, pomodoroBreak: 5, pomodoroLongBreak: 15, pomodoroSessionsBeforeLong: 4, notificationsEnabled: false },
  profile: { name: 'Test', onboardingDone: true, curriculum: {} },
  subjects: [], schedule: {}, lessons: [], privateLessons: [], hobbies: [],
  tasks: [], exams: [], studySessions: [], pomodoroLog: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null },
};

async function seedRaw(page, data) {
  await page.addInitScript(d => localStorage.setItem('studyflow_v1', JSON.stringify(d)), data);
  await page.goto('/#dashboard');
}

test('legacy recurrence strings migrate to objects with a backup', async ({ page }) => {
  const legacy = {
    ...BASE,
    lessons: [{ id: 'l1', day: 'saturday', start: '08:00', end: '09:00', recurrence: 'biweekly', startDate: '2026-01-03' }],
    hobbies: [{ id: 'h1', name: 'Guitar', day: 'monday', start: '18:00', end: '19:00', recurrence: 'once', date: '2026-01-05' }],
    tasks: [{ id: 't1', title: 'Essay', date: '2026-01-10', recurrence: undefined }],
  };
  await seedRaw(page, legacy);
  await page.goto('/#dashboard');

  const state = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    const backupRaw = localStorage.getItem('studyflow_v1_backup_pre_recurrence');
    return {
      schemaVersion: data.schemaVersion,
      lesson: data.lessons[0].recurrence,
      hobby: data.hobbies[0].recurrence,
      task: data.tasks[0].recurrence,
      backup: backupRaw,
    };
  });

  expect(state.schemaVersion).toBe(2);
  expect(state.lesson).toMatchObject({ freq: 'weekly', interval: 2, startDate: '2026-01-03' });
  expect(state.hobby.freq).toBe('none');
  expect(state.task.freq).toBe('none');
  expect(state.backup).toContain('"recurrence":"biweekly"');

  const backupBefore = state.backup;
  await page.reload();
  const backupAfter = await page.evaluate(() => localStorage.getItem('studyflow_v1_backup_pre_recurrence'));
  expect(backupAfter).toBe(backupBefore);
});

test('expandOccurrences handles intervals, end rules, exceptions and overrides', async ({ page }) => {
  await page.goto('/#dashboard');
  const result = await page.evaluate(() => {
    const r = window.recurrence;
    const weekly = { start: '08:00', end: '09:00', day: 'monday', recurrence: 'weekly', startDate: '2026-01-05' };
    const daily = { start: '08:00', end: '09:00', recurrence: { freq: 'daily', interval: 2, end: { type: 'never' }, startDate: '2026-01-01' } };
    const until = { start: '08:00', end: '09:00', recurrence: { freq: 'daily', interval: 2, end: { type: 'until', until: '2026-01-04' }, startDate: '2026-01-01' } };
    const count = { start: '08:00', end: '09:00', recurrence: { freq: 'daily', interval: 2, end: { type: 'count', count: 3 }, startDate: '2026-01-01' } };
    const except = { start: '08:00', end: '09:00', recurrence: { freq: 'daily', interval: 2, exceptions: ['2026-01-03'], startDate: '2026-01-01' } };
    const override = { start: '08:00', end: '09:00', recurrence: { freq: 'daily', interval: 1, startDate: '2026-01-01', overrides: { '2026-01-03': { start: '10:00', end: '11:00' } } } };
    const monthly = { start: '08:00', end: '09:00', recurrence: { freq: 'monthly', monthDay: 15, startDate: '2026-01-15' } };
    const yearly = { start: '08:00', end: '09:00', recurrence: { freq: 'yearly', startDate: '2024-03-05' } };
    const dates = (item, from, to) => r.expandOccurrences(item, from, to).map(o => o.occurrenceDate);
    const overridden = r.occurrenceFor(override, '2026-01-03');
    return {
      weekly: dates(weekly, '2026-01-01', '2026-01-31'),
      daily: dates(daily, '2026-01-01', '2026-01-06'),
      until: dates(until, '2026-01-01', '2026-01-10'),
      count: dates(count, '2026-01-01', '2026-01-10'),
      except: dates(except, '2026-01-01', '2026-01-06'),
      monthly: dates(monthly, '2026-01-01', '2026-02-28'),
      yearly: dates(yearly, '2025-01-01', '2027-12-31'),
      overrideStart: overridden.start,
    };
  });

  expect(result.weekly).toEqual(['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26']);
  expect(result.daily).toEqual(['2026-01-01', '2026-01-03', '2026-01-05']);
  expect(result.until).toEqual(['2026-01-01', '2026-01-03']);
  expect(result.count).toEqual(['2026-01-01', '2026-01-03', '2026-01-05']);
  expect(result.except).toEqual(['2026-01-01', '2026-01-05']);
  expect(result.monthly).toEqual(['2026-01-15', '2026-02-15']);
  expect(result.yearly).toEqual(['2025-03-05', '2026-03-05', '2027-03-05']);
  expect(result.overrideStart).toBe('10:00');
});

test('state.getItemsForDate applies overrides and skips exceptions', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(() => {
    const d = new Date();
    const iso = n => {
      const x = new Date(d);
      x.setDate(d.getDate() + n);
      return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    };
    const day = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d.getDay()];
    const today = iso(0);
    const lesson = {
      id: 'lx', name: 'Tutoring', day, start: '16:00', end: '17:00',
      recurrence: { freq: 'weekly', byDay: [day], interval: 1, startDate: iso(-7), overrides: { [today]: { start: '18:00', end: '19:00' } } },
    };
    const skipped = {
      id: 'ly', name: 'Skipped', day, start: '08:00', end: '09:00',
      recurrence: { freq: 'weekly', byDay: [day], interval: 1, startDate: iso(-7), exceptions: [today] },
    };
    const data = JSON.parse(localStorage.getItem('studyflow_v1')) || {};
    data.subjects = []; data.lessons = [lesson, skipped]; data.hobbies = []; data.privateLessons = [];
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
    const items = window.state._getItemsForDate(today).filter(i => i.type === 'lesson');
    return { start: items[0] && items[0].start, end: items[0] && items[0].end, count: items.length };
  });
  expect(out.count).toBe(1);
  expect(out.start).toBe('18:00');
  expect(out.end).toBe('19:00');
});

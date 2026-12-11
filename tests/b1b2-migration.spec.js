const { test, expect } = require('@playwright/test');

const OLD = {
  schemaVersion: 1,
  settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
  profile: { name: 'Old', onboardingDone: true, curriculum: {} },
  subjects: [],
  schedule: { saturday: { going: true, start: '08:00', end: '14:00', recurrence: 'weekly' } },
  lessons: [{ id: 'l1', subject: 'Math', day: 'saturday', start: '10:00', end: '11:00', recurrence: 'weekly' }],
  privateLessons: [{ id: 'pl1', subject: 'Physics', day: 'sunday', start: '16:00', end: '17:00', recurrence: 'once' }],
  hobbies: [{ id: 'h1', name: 'Football', day: 'tuesday', start: '18:00', end: '19:00', recurrence: 'biweekly' }],
  tasks: [{ id: 't1', title: 'Report', date: '2026-12-12', time: '12:00' }],
  exams: [{ id: 'e1', subjectId: 'Math', date: '2026-12-20', time: '09:00', importance: 'high' }],
  studySessions: [{ id: 'ss1', subjectId: 'Math', date: '2026-12-10', start: '18:00', end: '19:00' }],
  pomodoroLog: [{ id: 'p1', subject: 'Math', date: '2026-12-10', duration: 25 }],
  schoolEvents: [],
  activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

test('legacy dataset migrates all collections and is idempotent', async ({ page }) => {
  await page.addInitScript(old => {
    if (!localStorage.getItem('studyflow_v1')) {
      localStorage.setItem('studyflow_v1', JSON.stringify(old));
    }
  }, OLD);

  await page.goto('/');
  await page.waitForTimeout(500);

  const after = await page.evaluate(() => ({
    data: JSON.parse(localStorage.getItem('studyflow_v1')),
    backup: localStorage.getItem('studyflow_v1_backup_pre_recurrence'),
    raw: localStorage.getItem('studyflow_v1')
  }));

  const d = after.data;
  expect(d.schemaVersion, 'schemaVersion bumped to 2').toBe(2);

  expect(d.lessons[0].recurrence, 'lessons weekly string -> object').toMatchObject({ freq: 'weekly', interval: 1 });
  expect(d.privateLessons[0].recurrence, 'privateLessons once -> none').toMatchObject({ freq: 'none' });
  expect(d.hobbies[0].recurrence, 'hobbies biweekly -> weekly/2').toMatchObject({ freq: 'weekly', interval: 2 });
  expect(d.tasks[0].recurrence, 'tasks without recurrence -> none').toMatchObject({ freq: 'none' });

  expect(d.exams[0].recurrence, 'exams untouched').toBeUndefined();
  expect(d.studySessions[0].recurrence, 'studySessions untouched').toBeUndefined();
  expect(d.pomodoroLog[0].recurrence, 'pomodoroLog untouched').toBeUndefined();
  expect(d.schedule.saturday.recurrence, 'schedule school recurrence persisted as-is').toBe('weekly');

  expect(after.backup, 'backup exists').toBeTruthy();
  expect(JSON.parse(after.backup), 'backup is the original payload').toMatchObject({ schemaVersion: 1 });
  expect(after.backup).toContain('"schemaVersion":1');

  await page.reload();
  await page.waitForTimeout(500);
  const raw2 = await page.evaluate(() => localStorage.getItem('studyflow_v1'));
  expect(raw2, 'second boot leaves stored JSON byte-identical').toBe(after.raw);
});

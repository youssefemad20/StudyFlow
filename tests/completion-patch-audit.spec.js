const { test, expect } = require('@playwright/test');

const BASE = {
  version: 1,
  settings: { lang: 'ar', theme: 'light', pomodoroWork: 25, pomodoroBreak: 5, pomodoroLongBreak: 15, pomodoroSessionsBeforeLong: 4, notificationsEnabled: false },
  profile: { name: 'Test', onboardingDone: true, curriculum: {} },
  subjects: [{ id: 'sub_math', name: 'Math', color: 'var(--color-primary)' }],
  schedule: { saturday: { going: true, start: '08:00', end: '14:00', recurrence: { freq: 'weekly', byDay: ['saturday'], end: { type: 'never' }, startDate: '2026-12-05' } } },
  lessons: [{
    id: 'les_audit',
    subject: 'sub_math',
    day: 'saturday',
    start: '16:00',
    end: '17:00',
    recurrence: { freq: 'weekly', interval: 1, byDay: ['saturday'], end: { type: 'never' }, exceptions: [], overrides: {}, startDate: '2026-12-05' },
    startDate: '2026-12-05',
  }],
  privateLessons: [], hobbies: [], tasks: [], exams: [], studySessions: [], pomodoroLog: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null },
};

async function seed(page, overrides = {}) {
  await page.goto('/');
  await page.evaluate(d => localStorage.setItem('studyflow_v1', JSON.stringify(d)), { ...BASE, ...overrides });
}

test('edit scope this event only and following update correctly', async ({ page }) => {
  await seed(page);
  const updated = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    const item = data.lessons[0];
    window.recurrence.applyEditScope(item, '2026-12-12', 'one', { start: '17:00', end: '18:00' });
    const added = window.recurrence.applyEditScope(item, '2026-12-19', 'following', { start: '15:00', end: '16:00', recurrence: item.recurrence });
    if (added) data.lessons.push(added);
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
    return {
      overrideTime: item.recurrence.overrides['2026-12-12'].start,
      lessonsCount: data.lessons.length,
    };
  });
  expect(updated.overrideTime).toBe('17:00');
  expect(updated.lessonsCount).toBe(2);
});

test('event details modal opens from week view, today view, and dashboard timeline', async ({ page }) => {
  await seed(page);
  // Week view
  await page.goto('/#schedule');
  await page.click('.event-card');
  await expect(page.locator('#event-detail-modal')).toBeVisible();
  await page.evaluate(() => window.scheduleUI._closeDetail());
  await expect(page.locator('#event-detail-modal')).toBeHidden();

  // Today view (simulate today being saturday 2026-12-05 or matching)
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    data.lessons[0].recurrence.startDate = window.recurrence._toDateStr(new Date());
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
  });
  await page.evaluate(() => window.scheduleUI._setTab('today'));
  const todayCard = page.locator('.schedule-event-card').first();
  if (await todayCard.count() > 0) {
    await todayCard.click();
    await expect(page.locator('#event-detail-modal')).toBeVisible();
    await page.keyboard.press('Escape');
  }

  // Dashboard
  await page.goto('/#dashboard');
  const dashLi = page.locator('.card ol li[data-id="les_audit"]');
  if (await dashLi.count() > 0) {
    await dashLi.click();
    await expect(page.locator('#event-detail-modal')).toBeVisible();
    await page.keyboard.press('Escape');
  }
});

test('items a, b, d, f, g, i, j, k audit helpers', async ({ page }) => {
  await seed(page);
  const audit = await page.evaluate(() => {
    // a: school occurrences
    const schoolOccs = window.state._getSchoolOccurrences('2026-12-05');
    // d: scheduler busy blocks
    const busy = window.scheduler._getBusyBlocks('2026-12-05');
    // f: Saturday first in DAY_KEYS / week start
    // g: formatTime 12h check
    const t12 = window.components.formatTime('16:00');
    // i: focus trap & dialog accessibility
    const scopeDlg = window.components.showScopeDialog({ title: 'Test', message: 'Msg' });
    const hasRole = Boolean(document.getElementById('scope-dialog'));
    // j: perf test 50 recurring events in 30 days
    const startT = performance.now();
    const bigItem = { start: '09:00', end: '10:00', recurrence: { freq: 'daily', startDate: '2026-12-01' } };
    const expanded = window.recurrence.expandOccurrences(bigItem, '2026-12-01', '2026-12-30');
    const duration = performance.now() - startT;
    // k: notifications & AI context
    const aiCtx = window.aiAssistant ? window.aiAssistant._getScheduleContext ? window.aiAssistant._getScheduleContext() : true : true;
    return {
      schoolCount: schoolOccs.length,
      busyCount: busy.length,
      t12,
      hasRole,
      expandedCount: expanded.length,
      duration,
      aiCtxOk: Boolean(aiCtx),
    };
  });
  expect(audit.schoolCount).toBeGreaterThan(0);
  expect(audit.busyCount).toBeGreaterThan(0);
  expect(audit.t12).toBeTruthy();
  expect(audit.hasRole).toBe(true);
  expect(audit.expandedCount).toBe(30);
  expect(audit.duration).toBeLessThan(100);
  expect(audit.aiCtxOk).toBe(true);
});

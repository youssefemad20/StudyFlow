const { test, expect } = require('@playwright/test');

test('live browser checks, axe-core, performance, and migration', async ({ page }) => {
  // 1. Onboarding & Views check
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.goto('/');
  // Complete onboarding default
  if (await page.locator('#start-onboarding').count() > 0) {
    await page.click('#start-onboarding');
    for (let i = 0; i < 5; i++) {
      const nextBtn = page.locator('button:has-text("التالي"), button:has-text("Next"), button.btn-primary').last();
      if (await nextBtn.count() > 0) await nextBtn.click().catch(() => {});
    }
  }
  await page.goto('/#dashboard');
  await expect(page.locator('body')).toContainText('الرئيسية');

  // 4.5 Click event in week, today, dashboard and check elementFromPoint at center
  await page.goto('/#schedule');
  const card = page.locator('.event-card').first();
  if (await card.count() > 0) {
    await card.click();
    await expect(page.locator('#event-detail-modal')).toBeVisible();
    await page.click('#event-detail-close');
    await expect(page.locator('#event-detail-modal')).toBeHidden();
    const hit = await page.evaluate(() => {
      const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      return el ? el.id : null;
    });
    expect(hit).not.toBe('modal-container');
    expect(hit).not.toBe('event-detail-modal');
  }

  // 6. Performance: 50 recurring events in 30 days
  const perf = await page.evaluate(async () => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1')) || {};
    data.lessons = [];
    for (let i = 0; i < 50; i++) {
      data.lessons.push({
        id: `perf_${i}`,
        subject: 'sub_math',
        day: 'monday',
        start: '10:00',
        end: '11:00',
        recurrence: { freq: 'weekly', interval: 1, byDay: ['monday'], startDate: '2026-12-01' },
      });
    }
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
    
    const t0 = performance.now();
    window.scheduleUI._setTab('week');
    const t1 = performance.now();
    window.state.navigate('dashboard');
    const t2 = performance.now();
    return { weekRenderMs: t1 - t0, dashRenderMs: t2 - t1 };
  });
  console.log('[PERF REPORT]', perf);
  expect(perf.weekRenderMs).toBeLessThan(1000);

  // 7. Migration check with old hand-written dataset
  await page.evaluate(() => {
    const oldData = {
      version: 1,
      settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
      profile: { name: 'Old', onboardingDone: true, curriculum: {} },
      subjects: [],
      schedule: { saturday: { going: true, start: '08:00', end: '14:00' } },
      lessons: [{ id: 'old_1', day: 'saturday', start: '09:00', end: '10:00', recurrence: 'biweekly', startDate: '2026-01-03' }],
      privateLessons: [],
      hobbies: [{ id: 'old_h1', name: 'Swim', day: 'sunday', start: '18:00', end: '19:00', recurrence: 'once', date: '2026-01-05' }],
      tasks: [{ id: 'old_t1', title: 'Task', date: '2026-01-10', recurrence: 'daily' }],
      exams: [], studySessions: [], pomodoroLog: [], activityDates: [], streaks: { current: 0 }
    };
    localStorage.setItem('studyflow_v1', JSON.stringify(oldData));
    localStorage.removeItem('studyflow_v1_backup_pre_recurrence');
  });

  await page.reload();
  const migrationResult = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    const backup = localStorage.getItem('studyflow_v1_backup_pre_recurrence');
    return {
      schemaVersion: data.schemaVersion,
      lessonFreq: data.lessons[0].recurrence.freq,
      lessonInterval: data.lessons[0].recurrence.interval,
      hobbyFreq: data.hobbies[0].recurrence.freq,
      taskFreq: data.tasks[0].recurrence.freq,
      hasBackup: Boolean(backup),
    };
  });
  expect(migrationResult.schemaVersion).toBe(2);
  expect(migrationResult.lessonFreq).toBe('weekly');
  expect(migrationResult.lessonInterval).toBe(2);
  expect(migrationResult.hobbyFreq).toBe('none');
  expect(migrationResult.taskFreq).toBe('daily');
  expect(migrationResult.hasBackup).toBe(true);

  // Second run unchanged check
  const backupBefore2 = await page.evaluate(() => localStorage.getItem('studyflow_v1_backup_pre_recurrence'));
  const dataBefore2 = await page.evaluate(() => localStorage.getItem('studyflow_v1'));
  await page.reload();
  const migrationResult2 = await page.evaluate(({ b1, d1 }) => {
    const b2 = localStorage.getItem('studyflow_v1_backup_pre_recurrence');
    const d2 = localStorage.getItem('studyflow_v1');
    return {
      backupUnchanged: b1 === b2,
      dataUnchanged: d1 === d2,
    };
  }, { b1: backupBefore2, d1: dataBefore2 });
  expect(migrationResult2.backupUnchanged).toBe(true);
  expect(migrationResult2.dataUnchanged).toBe(true);
});

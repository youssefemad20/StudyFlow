const { test, expect } = require('@playwright/test');

test('systematic XSS injection payload check across all user inputs and import file', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.__xss = undefined;
    const maliciousPayload = '<img src=x onerror="window.__xss=1">';
    const maliciousSvg = '"><svg onload="window.__xss=1">';
    
    const data = {
      version: 1,
      settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
      profile: { name: maliciousPayload, onboardingDone: true },
      subjects: [{ id: 'sub_xss', name: maliciousSvg, color: 'var(--color-primary)' }],
      schedule: {},
      lessons: [{
        id: 'l_xss',
        subject: 'sub_xss',
        day: 'saturday',
        start: '10:00',
        end: '11:00',
        location: maliciousPayload,
        recurrence: {
          freq: 'weekly',
          byDay: ['saturday'],
          startDate: '2026-12-05',
          exceptions: [maliciousSvg],
          overrides: { '2026-12-05': { notes: maliciousPayload } }
        }
      }],
      privateLessons: [],
      hobbies: [{ id: 'h_xss', name: maliciousPayload, day: 'sunday', start: '18:00', end: '19:00' }],
      tasks: [{ id: 't_xss', title: maliciousSvg, notes: maliciousPayload, date: '2026-12-05', time: '12:00' }],
      exams: [{ id: 'e_xss', subjectId: 'sub_xss', date: '2026-12-15', notes: maliciousPayload, location: maliciousSvg }],
      studySessions: [], pomodoroLog: [], activityDates: [], streaks: { current: 0 }
    };
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
  });

  const pages = ['dashboard', 'schedule', 'tasks', 'exams', 'pomodoro', 'stats', 'settings'];
  for (const p of pages) {
    await page.goto(`/#${p}`);
    await page.waitForLoadState('domcontentloaded');
    const xss = await page.evaluate(() => window.__xss);
    if (xss) {
      console.log('XSS triggered on page:', p);
      break;
    }
  }

  const xssTriggered = await page.evaluate(() => window.__xss);
  expect(xssTriggered).toBeUndefined();
});

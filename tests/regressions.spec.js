const { test, expect } = require('@playwright/test');

const BASE = {
  version: 1,
  settings: {
    lang: 'ar', theme: 'light',
    pomodoroWork: 25, pomodoroBreak: 5, pomodoroLongBreak: 15,
    pomodoroSessionsBeforeLong: 4, notificationsEnabled: false,
  },
  profile: { name: 'Test', onboardingDone: true, curriculum: {} },
  subjects: [],
  schedule: {},
  lessons: [],
  privateLessons: [],
  hobbies: [],
  tasks: [],
  exams: [],
  studySessions: [],
  pomodoroLog: [],
  activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null },
};

function iso(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function seed(page, overrides = {}) {
  const data = { ...BASE, ...overrides };
  data.profile = { ...BASE.profile, ...(overrides.profile || {}) };
  await page.goto('/');
  await page.evaluate(d => localStorage.setItem('studyflow_v1', JSON.stringify(d)), data);
}

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  return errors;
}

test('BUG-1: school day without times falls back to 08:00–14:00', async ({ page }) => {
  await seed(page, { schedule: { saturday: { going: true } } });
  await page.goto('/#dashboard');
  const school = await page.evaluate(() => {
    const d = new Date();
    while (d.getDay() !== 6) d.setDate(d.getDate() - 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const fn = window.state.getItemsForDate || window.state._getItemsForDate;
    return fn(key).find(i => i.type === 'school');
  });
  expect(school).toBeTruthy();
  expect(school.start).toBe('08:00');
  expect(school.end).toBe('14:00');
});

test('BUG-2: hideModal clears the container so clicks pass through', async ({ page }) => {
  await seed(page);
  await page.goto('/#dashboard');
  await page.evaluate(() => {
    window.components.showModal({ title: 't', content: 'c' });
    window.components.hideModal();
  });
  const result = await page.evaluate(() => {
    const c = document.getElementById('modal-container');
    return { children: c.childElementCount, html: c.innerHTML, display: getComputedStyle(c).display };
  });
  expect(result.children).toBe(0);
  expect(result.html).toBe('');
  expect(result.display).toBe('none');
});

test('BUG-3: opening the task modal does not throw on priority styles', async ({ page }) => {
  const errors = trackErrors(page);
  await seed(page);
  await page.goto('/#tasks');
  await page.evaluate(() => window.tasksUI._openAddModal());
  await expect(page.locator('#task-modal')).toBeVisible();
  expect(errors).toEqual([]);
});

test('BUG-4: exams page renders both sections without ReferenceError', async ({ page }) => {
  const errors = trackErrors(page);
  const subject = { id: 'sub_math', name: 'Math', color: 'var(--color-primary)' };
  await seed(page, {
    subjects: [subject],
    exams: [{ id: 'e1', subjectId: 'sub_math', date: iso(5), time: '09:00', importance: 'high' }],
    studySessions: [{ id: 's1', subjectId: 'sub_math', date: iso(1), start: '18:00', end: '19:00', isGenerated: false }],
  });
  await page.goto('/#exams');
  await expect(page.locator('body')).toContainText('Math');
  expect(errors).toEqual([]);
});

test('BUG-6: week view renders one block per school occurrence, not one per hour', async ({ page }) => {
  const week = {};
  ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'].forEach(d => {
    week[d] = { going: true, start: '08:00', end: '14:00' };
  });
  await seed(page, { schedule: week });
  await page.goto('/#schedule');
  const counts = await page.evaluate(() =>
    [...document.querySelectorAll('.day-col')].map(c => c.querySelectorAll('.event-card').length)
  );
  expect(counts.length).toBe(7);
  expect(Math.max(...counts)).toBe(1);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(7);
});

test('BUG-8: stats count legacy sessions and show correct subject/heatmap', async ({ page }) => {
  await seed(page, {
    subjects: [
      { id: 'sub_math', name: 'Math', color: 'var(--color-primary)' },
      { id: 'sub_phys', name: 'Physics', color: 'var(--color-secondary)' },
    ],
    pomodoroLog: [{ id: 'p1', subjectId: 'sub_math', subject: 'Math', duration: 1500 }],
  });
  await page.evaluate(() => {
    const d = new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const data = JSON.parse(localStorage.getItem('studyflow_v1'));
    data.pomodoroLog[0].date = key;
    localStorage.setItem('studyflow_v1', JSON.stringify(data));
  });
  await page.goto('/#stats');
  const body = await page.locator('body').innerText();
  expect(body).toContain('Math');
  expect(body).toContain('Physics');
  expect(body).not.toContain('{name}');
  expect(body).not.toContain('{subject}');
  const rects = await page.locator('#stats-streak-chart rect').count();
  expect(rects).toBe(7);
});

test('BUG-7: onboarding hides the app chrome', async ({ page }) => {
  await seed(page, { profile: { onboardingDone: false } });
  await page.goto('/');
  await expect(page.locator('body')).toHaveClass(/onboarding-active/);
  const slotDisplay = await page.evaluate(() => {
    const slot = document.getElementById('sidebar-slot');
    return slot ? getComputedStyle(slot).display : 'none';
  });
  expect(slotDisplay).toBe('none');
});

test('BUG-11: legacy privateLessons appear in the manage tab', async ({ page }) => {
  await seed(page, {
    privateLessons: [{ id: 'legacy1', name: 'كيمياء', day: 'saturday', start: '16:00', end: '17:00' }],
  });
  await page.goto('/#schedule');
  await page.evaluate(() => window.scheduleUI._setTab('manage'));
  await expect(page.locator('body')).toContainText('كيمياء');
});

test('BUG-13: modern mobile web app meta tag is present', async ({ page }) => {
  await seed(page);
  await page.goto('/#dashboard');
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
});

const { test, expect } = require('@playwright/test');

function freshData() {
  return {
    version: 1,
    schemaVersion: 2,
    settings: { lang: 'ar', theme: 'light' },
    profile: { name: '', onboardingDone: false, curriculum: {} },
    subjects: [],
    schedule: {},
    lessons: [],
    privateLessons: [],
    hobbies: [],
    tasks: [],
    exams: [],
    studySessions: [],
    pomodoroLog: [],
    schoolEvents: [],
    activityDates: [],
    streaks: { current: 0 },
  };
}

function returningData() {
  const data = freshData();
  data.profile = {
    name: 'طالب عائد',
    onboardingDone: true,
    curriculum: { stage: 'secondary', grade: 3, system: 'arabic', track: 'science', term: 1 },
  };
  data.subjects = [
    { id: 'sub_math', name: 'Mathematics', nameAr: 'الرياضيات', color: 'var(--color-primary)', source: 'manual' },
    { id: 'sub_phys', name: 'Physics', nameAr: 'الفيزياء', color: 'var(--color-secondary)', source: 'manual' },
  ];
  const today = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  data.tasks = [
    {
      id: 'ret-task-1',
      title: 'مهمة اليوم العائدة',
      subjectId: 'sub_math',
      date: iso(today),
      time: '18:00',
      priority: 'high',
      done: false,
      notes: '',
      createdAt: new Date().toISOString(),
    },
  ];
  data.exams = [
    {
      id: 'ret-exam-1',
      subjectId: 'sub_phys',
      date: iso(tomorrow),
      time: '09:00',
      location: 'قاعة 1',
      importance: 3,
      notes: '',
    },
  ];
  data.lessons = [
    {
      id: 'ret-lesson-1',
      subjectId: 'sub_math',
      day: 'monday',
      start: '16:00',
      end: '17:00',
      location: '',
      type: 'private',
      recurrence: { freq: 'weekly', interval: 1 },
      startDate: iso(today),
    },
  ];
  return data;
}

async function openSeeded(context, data) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((raw) => {
    try {
      if (!localStorage.getItem('studyflow_v1')) localStorage.setItem('studyflow_v1', raw);
    } catch (_) { /* ignore */ }
  }, JSON.stringify(data));
  return { page, errors };
}

test.describe('Step 8 final pass: fresh and returning users', () => {
  test.setTimeout(180000);

  test('fresh user: onboarding completes, reload lands on dashboard with subjects', async ({ context }) => {
    const { page, errors } = await openSeeded(context, freshData());
    await page.goto('/#dashboard');
    await page.waitForSelector('#ob-name');
    await page.fill('#ob-name', 'طالب جديد');
    await page.click('#ob-next');
    await page.waitForSelector('#ob-stage');

    await page.selectOption('#ob-stage', 'preparatory');
    await page.waitForSelector('#ob-grade:not([disabled])');
    await page.selectOption('#ob-grade', '2');
    await page.waitForTimeout(150);
    await page.click('[data-system="arabic"]');
    await page.waitForTimeout(150);
    await page.selectOption('#ob-term', '1');
    await page.click('#ob-next');
    await page.waitForSelector('#subjects-list');
    const seededSubjects = await page.locator('#subjects-list .subject-item').count();
    expect(seededSubjects).toBeGreaterThan(0);

    for (let i = 0; i < 4; i++) {
      await page.click('#ob-next');
      await page.waitForTimeout(250);
    }
    await page.waitForSelector('#ob-finish');
    await page.click('#ob-finish');
    await page.waitForTimeout(400);

    const profile = await page.evaluate(() => window.storage.get('profile'));
    expect(profile.onboardingDone).toBe(true);
    expect(profile.name).toBe('طالب جديد');
    expect(profile.curriculum.stage).toBe('preparatory');
    expect(profile.curriculum.grade).toBe(2);

    // Reload: returning user boots straight into the app (no onboarding), dashboard visible.
    await page.reload();
    await page.waitForSelector('#main-content');
    await page.waitForTimeout(600);
    expect(await page.locator('#ob-name').count()).toBe(0);
    expect(await page.evaluate(() => window.storage.get('subjects').length)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await page.close();
  });

  test('returning user: deep link survives reload and SPA navigation works', async ({ context }) => {
    const { page, errors } = await openSeeded(context, returningData());

    await page.goto('/#exams');
    await page.waitForSelector('#main-content');
    await page.waitForTimeout(700);
    await expect(page.locator('.exam-card').first()).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#exams');

    await page.reload();
    await page.waitForSelector('#main-content');
    await page.waitForTimeout(700);
    // Deep-link init order fix: reload must stay on exams, not fall back to dashboard.
    expect(new URL(page.url()).hash).toBe('#exams');
    await expect(page.locator('.exam-card').first()).toBeVisible();

    await page.goto('/#tasks');
    await page.waitForTimeout(700);
    await expect(page.locator('.task-row').first()).toBeVisible();

    await page.goto('/#schedule');
    await page.waitForSelector('#main-content');
    await page.waitForTimeout(700);
    expect(await page.locator('#main-content').evaluate((el) => el.childElementCount)).toBeGreaterThan(0);

    await page.goto('/#settings');
    await page.waitForSelector('#set-stage');
    const stage = await page.evaluate(() => window.storage.get('profile').curriculum.stage);
    expect(stage).toBe('secondary');
    expect(errors).toEqual([]);
    await page.close();
  });

  test('settings persist across reload (theme + name)', async ({ context }) => {
    const { page, errors } = await openSeeded(context, returningData());
    await page.goto('/#settings');
    await page.waitForSelector('#set-stage');

    await page.click('[data-theme="dark"]');
    await page.waitForTimeout(300);

    await page.fill('#settings-name', 'اسم محدث');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(500);
    await page.reload();
    await page.goto('/#settings');
    await page.waitForSelector('#set-stage');
    await page.waitForTimeout(500);

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    expect(isDark).toBe(true);
    const savedName = await page.evaluate(() => window.storage.get('profile').name);
    expect(savedName).toBe('اسم محدث');
    expect(errors).toEqual([]);
    await page.close();
  });
});

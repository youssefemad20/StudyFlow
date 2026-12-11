const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

const BASE = {
  version: 1,
  schemaVersion: 2,
  settings: { lang: 'ar', theme: 'light' },
  profile: {
    name: 'طالب',
    onboardingDone: true,
    curriculum: { stage: 'secondary', grade: 3, system: 'arabic', track: 'science', term: 1 },
  },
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

const PAGES = ['dashboard', 'tasks', 'schedule', 'exams', 'pomodoro', 'stats', 'settings'];

async function seedPage(context, { onboardingDone = true, demo = true } = {}) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const data = JSON.parse(JSON.stringify(BASE));
  data.profile.onboardingDone = onboardingDone;
  if (!onboardingDone) data.profile.name = '';
  await page.addInitScript((raw) => {
    try {
      if (!localStorage.getItem('studyflow_v1')) localStorage.setItem('studyflow_v1', raw);
    } catch (_) { /* ignore */ }
  }, JSON.stringify(data));
  await page.goto('/#dashboard');
  await page.waitForFunction(() => window.storage && window.curriculum);
  if (demo) {
    await page.evaluate(() => window.storage.loadDemoData());
    await page.reload();
    await page.waitForFunction(() => window.storage && window.curriculum);
  }
  return { page, errors };
}

async function axeAudit(page, includeMain = true) {
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (includeMain) builder.include('#main-content');
  const results = await builder.analyze();
  return results.violations;
}

function violationSummary(violations) {
  return violations
    .map((v) => `[${v.impact}] ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
    .join('\n');
}

test.describe('B10 UX / responsive / a11y / perf', () => {
  test.setTimeout(300000);

  for (const name of PAGES) {
    test(`axe: ${name} has no critical/serious violations`, async ({ context }) => {
      const { page, errors } = await seedPage(context);
      await page.goto(`/#${name}`);
      await page.waitForSelector('#main-content');
      await page.waitForTimeout(1500); // let Tailwind CDN compile utilities

      const violations = await axeAudit(page);
      const blocking = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      expect(blocking, `${name}:\n${violationSummary(blocking)}`).toEqual([]);
      expect(violations.length, `${name} total violations`).toBe(0);
      expect(errors).toEqual([]);
      await page.close();
    });
  }

  test('axe: onboarding steps 0 and 1 are clean', async ({ context }) => {
    const { page, errors } = await seedPage(context, { onboardingDone: false, demo: false });
    await page.waitForSelector('#ob-name');
    await page.waitForTimeout(1200);
    let violations = await axeAudit(page, false);
    expect(violations.length, `step0:\n${violationSummary(violations)}`).toBe(0);

    await page.fill('#ob-name', 'طالب');
    await page.click('#ob-next');
    await page.waitForSelector('#ob-stage');
    await page.waitForTimeout(1200);
    violations = await axeAudit(page, false);
    expect(violations.length, `step1:\n${violationSummary(violations)}`).toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  });

  test('responsive: no horizontal document overflow at 360/768/1280', async ({ context }) => {
    const { page, errors } = await seedPage(context);
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      for (const name of PAGES) {
        await page.goto(`/#${name}`);
        await page.waitForSelector('#main-content');
        await page.waitForTimeout(350);
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth, `${name} @${width}px scrollWidth`).toBeLessThanOrEqual(clientWidth + 1);
      }
    }
    expect(errors).toEqual([]);
    await page.close();
  });

  test('tap targets: mobile toggle and sidebar items are touch-friendly', async ({ context }) => {
    const { page, errors } = await seedPage(context);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/#dashboard');
    await page.waitForTimeout(800);
    const toggle = await page.locator('#mobile-sidebar-toggle').boundingBox();
    expect(toggle, 'mobile toggle visible').toBeTruthy();
    expect(Math.min(toggle.width, toggle.height), 'mobile toggle min dimension').toBeGreaterThanOrEqual(40);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#dashboard');
    await page.waitForTimeout(800);
    const itemHeight = await page.evaluate(() => {
      const el = document.querySelector('.sidebar-nav-item');
      return el ? el.getBoundingClientRect().height : 0;
    });
    expect(itemHeight, 'sidebar nav item height').toBeGreaterThanOrEqual(36);
    expect(errors).toEqual([]);
    await page.close();
  });

  test('perf: 500 tasks / 200 exams render without errors', async ({ context }) => {
    const { page, errors } = await seedPage(context, { demo: false });

    await page.evaluate(() => {
      const data = window.storage.getAll();
      if (!data.subjects || data.subjects.length === 0) {
        window.storage.loadDemoData();
      }
      const subjects = window.storage.get('subjects');
      const pick = (i) => subjects[i % subjects.length].id;
      const day = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      const tasks = [];
      for (let i = 0; i < 500; i++) {
        tasks.push({
          id: `perf-task-${i}`,
          title: `مهمة أداء ${i}`,
          subjectId: pick(i),
          date: day((i % 21) - 10),
          time: '',
          priority: ['low', 'medium', 'high'][i % 3],
          done: i % 5 === 0,
          notes: '',
          createdAt: new Date().toISOString(),
        });
      }
      const exams = [];
      for (let i = 0; i < 200; i++) {
        exams.push({
          id: `perf-exam-${i}`,
          subjectId: pick(i + 3),
          date: day(1 + (i % 60)),
          time: '09:00',
          location: 'قاعة الأداء',
          importance: (i % 3) + 1,
          notes: '',
        });
      }
      const all = window.storage.getAll();
      all.tasks = tasks;
      all.exams = exams;
      window.storage.saveAll(all);
    });
    await page.reload();
    await page.waitForFunction(() => window.storage);

    let start = Date.now();
    await page.goto('/#tasks');
    await page.waitForSelector('.task-row', { timeout: 15000 });
    const tasksMs = Date.now() - start;
    const taskRows = await page.locator('.task-row').count();
    // eslint-disable-next-line no-console
    console.log(`PERF tasks render: ${tasksMs}ms, rows=${taskRows}`);
    expect(taskRows).toBeGreaterThan(0);
    expect(tasksMs).toBeLessThan(15000);

    start = Date.now();
    await page.goto('/#exams');
    await page.waitForSelector('.exam-card', { timeout: 15000 });
    const examsMs = Date.now() - start;
    const examCards = await page.locator('.exam-card').count();
    // eslint-disable-next-line no-console
    console.log(`PERF exams render: ${examsMs}ms, cards=${examCards}`);
    expect(examCards).toBeGreaterThan(0);
    expect(examsMs).toBeLessThan(15000);

    await page.goto('/#dashboard');
    await page.waitForSelector('#main-content');
    expect(errors).toEqual([]);
    await page.close();
  });

  test('focus: keyboard tab reaches interactive controls and focus is visible', async ({ context }) => {
    const { page } = await seedPage(context);
    await page.goto('/#dashboard');
    await page.waitForTimeout(800);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      return el ? { tag: el.tagName, id: el.id || '', cls: (typeof el.className === 'string' ? el.className : '').slice(0, 60), focusVisible: el.matches(':focus-visible') } : null;
    });
    expect(focused, 'an element received focus').toBeTruthy();
    expect(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA']).toContain(focused.tag);

    const css = await page.evaluate(() => {
      let found = false;
      for (const sheet of document.styleSheets) {
        let rules;
        try { rules = sheet.cssRules; } catch (_) { continue; }
        if (!rules) continue;
        for (const rule of rules) {
          if (rule.selectorText && rule.selectorText.includes(':focus-visible')) found = true;
        }
      }
      return found;
    });
    expect(css, 'a :focus-visible outline rule exists').toBe(true);
    await page.close();
  });
});

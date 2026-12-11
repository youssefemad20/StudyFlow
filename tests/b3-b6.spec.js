const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const SUBJECT = { id: 'sub_math', name: 'Math', nameAr: 'رياضيات', color: 'var(--color-primary)' };

const BASE = {
  version: 1,
  schemaVersion: 2,
  settings: {
    lang: 'ar', theme: 'light', notificationsEnabled: false,
    pomodoroWork: 25, pomodoroBreak: 5, pomodoroLongBreak: 15, pomodoroSessionsBeforeLong: 4
  },
  profile: { name: 'T', onboardingDone: true, curriculum: {} },
  subjects: [SUBJECT],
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
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

function build(overrides = {}) {
  return {
    ...BASE,
    ...overrides,
    settings: { ...BASE.settings, ...(overrides.settings || {}) },
    profile: { ...BASE.profile, ...(overrides.profile || {}) }
  };
}

async function bootstrap(page, rawData, hash = '#dashboard') {
  await page.addInitScript(raw => {
    try {
      if (raw === null) localStorage.removeItem('studyflow_v1');
      else localStorage.setItem('studyflow_v1', raw);
    } catch (e) { /* ignore */ }
  }, rawData);
  await page.goto('/' + hash);
}

async function seed(page, overrides = {}) {
  await bootstrap(page, JSON.stringify(build(overrides)));
}

async function seedAtClock(page, time, overrides = {}) {
  await page.clock.install({ time });
  await seed(page, overrides);
}

// ──────────────────────────────────────────────────────────────────────────
// B3 — Dates & Time
// ──────────────────────────────────────────────────────────────────────────
test.describe('B3 dates & time', () => {
  test('B3: week view starts on Saturday with consecutive days', async ({ page }) => {
    await seed(page, {
      lessons: [{
        id: 'l1', subjectId: 'sub_math', day: 'saturday', start: '10:00', end: '11:00',
        recurrence: { freq: 'weekly', interval: 1, byDay: ['saturday'], startDate: '2026-12-05', exceptions: [], overrides: {} }
      }]
    });
    await page.goto('/#schedule');
    const headers = page.locator('.day-col .day-header');
    await expect(headers).toHaveCount(7);

    const expected = await page.evaluate(() => {
      const today = new Date();
      const sat = new Date(today);
      sat.setDate(today.getDate() - ((today.getDay() + 1) % 7));
      const out = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(sat);
        d.setDate(sat.getDate() + i);
        out.push(`${d.getDate()}/${d.getMonth() + 1}`);
      }
      return out;
    });

    for (let i = 0; i < 7; i++) {
      await expect(headers.nth(i), `column ${i} date`).toContainText(expected[i]);
    }
  });

  test('B3: dashboard date and clock roll over at midnight without reload', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T23:59:30+02:00'), {});
    const before = await page.locator('#dash-date').textContent();

    await page.clock.fastForward(120000);
    await page.waitForTimeout(200);

    const after = await page.locator('#dash-date').textContent();
    expect(after, 'date label must change at midnight').not.toBe(before);
    await expect(page.locator('#dash-clock')).toContainText('12:0');
  });

  test('B3: exams show today and tomorrow badges', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T12:00:00+02:00'), {
      exams: [
        { id: 'e-today', subjectId: 'sub_math', date: '2026-12-11', time: '18:00', importance: 'high' },
        { id: 'e-tomorrow', subjectId: 'sub_math', date: '2026-12-12', time: '09:00', importance: 'high' }
      ]
    });
    await page.goto('/#exams');
    await page.waitForTimeout(400);
    const labels = await page.evaluate(() => ({
      today: window.i18n.t('exams_today'),
      tomorrow: window.i18n.t('exams_tomorrow')
    }));
    const badges = page.locator('.exam-countdown');
    await expect(badges).toHaveCount(2);
    await expect(badges.nth(0)).toContainText(labels.today);
    await expect(badges.nth(1)).toContainText(labels.tomorrow);
  });

  test('B3: streak resets on a missed day', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T12:00:00+02:00'), {
      activityDates: ['2026-12-01', '2026-12-02', '2026-12-04']
    });
    const missed = await page.evaluate(() => window.state.computeStreak());
    expect(missed.longest).toBe(2);
    expect(missed.current).toBe(0);
  });

  test('B3: streak crosses month and year boundaries', async ({ page }) => {
    await seedAtClock(page, new Date('2026-01-02T12:00:00+02:00'), {
      activityDates: ['2025-12-31', '2026-01-01', '2026-01-02']
    });
    const boundary = await page.evaluate(() => window.state.computeStreak());
    expect(boundary.current).toBe(3);
    expect(boundary.longest).toBe(3);
  });

  test('B3: no toISOString date math in recurrence/state modules', () => {
    for (const f of ['js/recurrence.js', 'js/state.js']) {
      const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      expect(src, `${f} must not use toISOString for civil dates`).not.toContain('toISOString');
    }
  });
});

for (const tz of ['Africa/Cairo', 'UTC', 'America/Los_Angeles']) {
  test.describe(`B3 timezone ${tz}`, () => {
    test.use({ timezoneId: tz });
    test(`B3: addDays crosses DST correctly in ${tz}`, async ({ page }) => {
      await seedAtClock(page, new Date('2026-10-29T12:00:00Z'), {});
      const seq = await page.evaluate(() => {
        let d = '2026-10-29';
        const out = [d];
        for (let i = 0; i < 6; i++) {
          d = window.recurrence.addDays(d, 1);
          out.push(d);
        }
        return out;
      });
      expect(seq).toEqual([
        '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'
      ]);
    });
  });
}

async function countdownSeconds(page) {
  const t = await page.locator('#pomo-countdown').textContent();
  const [m, s] = t.trim().split(':').map(Number);
  return m * 60 + s;
}

// ──────────────────────────────────────────────────────────────────────────
// B4 — Pomodoro / timers
// ──────────────────────────────────────────────────────────────────────────
test.describe('B4 pomodoro timers', () => {
  test('B4: countdown is timestamp-based and accurate after a time jump', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T10:00:00+02:00'), {
      settings: { pomodoroWork: 3, pomodoroBreak: 1 }
    });
    await page.goto('/#pomodoro');
    await expect(page.locator('#pomo-countdown')).toHaveText('03:00');

    await page.click('#pomo-start');
    await page.clock.runFor(60000);
    const sec = await countdownSeconds(page);
    expect(sec).toBeGreaterThanOrEqual(119);
    expect(sec).toBeLessThanOrEqual(120);
  });

  test('B4: pause freezes and resume continues from the remaining time', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T10:00:00+02:00'), {
      settings: { pomodoroWork: 3, pomodoroBreak: 1 }
    });
    await page.goto('/#pomodoro');
    await page.click('#pomo-start');

    await page.clock.runFor(30000);
    const beforePause = await countdownSeconds(page);
    expect(beforePause).toBeGreaterThanOrEqual(149);
    expect(beforePause).toBeLessThanOrEqual(150);

    await page.click('#pomo-pause');
    const frozenText = await page.locator('#pomo-countdown').textContent();
    const frozen = await countdownSeconds(page);

    await page.clock.runFor(600000);
    expect(await page.locator('#pomo-countdown').textContent()).toBe(frozenText);

    await page.click('#pomo-start');
    await page.clock.runFor(20000);
    const resumed = await countdownSeconds(page);
    expect(resumed).toBeGreaterThanOrEqual(frozen - 21);
    expect(resumed).toBeLessThanOrEqual(frozen - 19);
  });

  test('B4: completing a focus phase logs exactly one session', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T10:00:00+02:00'), {
      settings: { pomodoroWork: 1, pomodoroBreak: 5 }
    });
    await page.goto('/#pomodoro');
    await expect(page.locator('#pomo-countdown')).toHaveText('01:00');

    await page.click('#pomo-start');
    await page.clock.runFor(61000);
    await page.waitForTimeout(100);

    const focusLogs = await page.evaluate(() =>
      (window.storage.get('pomodoroLog') || []).filter(e => e.phase === 'focus').length
    );
    expect(focusLogs).toBe(1);
  });

  test('B4: refreshing mid-session resets cleanly with no ghost timer', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T10:00:00+02:00'), {});
    await page.goto('/#pomodoro');
    await page.click('#pomo-start');
    await page.clock.setSystemTime(new Date('2026-12-11T10:03:00+02:00'));
    await page.clock.fastForward(400);

    await page.reload();
    await page.waitForTimeout(300);
    await page.evaluate(() => window.state.navigate('pomodoro'));
    await expect(page.locator('#pomo-countdown')).toHaveText('25:00');
    await expect(page.locator('#pomo-start')).toBeVisible();
    await expect(page.locator('#pomo-pause')).toBeHidden();
  });

  test('B4: countdown keeps running across in-app navigation', async ({ page }) => {
    await seedAtClock(page, new Date('2026-12-11T10:00:00+02:00'), {
      settings: { pomodoroWork: 3, pomodoroBreak: 1 }
    });
    await page.goto('/#pomodoro');
    await page.click('#pomo-start');
    await page.clock.runFor(30000);
    const first = await countdownSeconds(page);
    expect(first).toBeGreaterThanOrEqual(149);
    expect(first).toBeLessThanOrEqual(150);

    await page.evaluate(() => window.state.navigate('stats'));
    await page.waitForTimeout(100);
    await page.evaluate(() => window.state.navigate('pomodoro'));
    await page.clock.runFor(30000);
    const second = await countdownSeconds(page);

    expect(second).toBeLessThan(first);
    expect(second).toBeGreaterThanOrEqual(first - 31);
  });
});

// ──────────────────────────────────────────────────────────────────────────
// B5 — Data & persistence
// ──────────────────────────────────────────────────────────────────────────
test.describe('B5 persistence', () => {
  test('B5: corrupt stored JSON boots to safe defaults', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await bootstrap(page, '{ this is not json');
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
    await expect(page.locator('#app')).toBeVisible();
    const shape = await page.evaluate(() => {
      const d = window.storage.getAll();
      return { subjects: Array.isArray(d.subjects), tasks: Array.isArray(d.tasks) };
    });
    expect(shape).toEqual({ subjects: true, tasks: true });
  });

  test('B5: missing keys are filled with defaults', async ({ page }) => {
    await bootstrap(page, JSON.stringify({ version: 1, schemaVersion: 2, profile: { onboardingDone: true } }));
    const shape = await page.evaluate(() => {
      const d = window.storage.getAll();
      return {
        subjects: Array.isArray(d.subjects),
        lessons: Array.isArray(d.lessons),
        settingsObject: typeof d.settings === 'object' && d.settings !== null
      };
    });
    expect(shape).toEqual({ subjects: true, lessons: true, settingsObject: true });
  });

  test('B5: a future schema version still boots', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await bootstrap(page, JSON.stringify({
      version: 999, schemaVersion: 999, profile: { onboardingDone: true }, settings: { lang: 'ar' }
    }));
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
    await expect(page.locator('#app')).toBeVisible();
  });

  test('B5: export/import round trip is deep-equal', async ({ page }) => {
    await seed(page, {
      tasks: [{ id: 't-rt', title: 'Round trip', date: '2026-12-11', time: '10:00' }],
      pomodoroLog: [{ id: 'p-rt', date: '2026-12-10', time: '19:45', duration: 1500, phase: 'focus', subject: 'Math' }]
    });
    const result = await page.evaluate(() => {
      const before = window.storage.getAll();
      const exported = window.storage.exportData();
      const ok = window.storage.importData(exported);
      const after = window.storage.getAll();
      return { ok, equal: JSON.stringify(before) === JSON.stringify(after) };
    });
    expect(result.ok).toBe(true);
    expect(result.equal).toBe(true);
  });

  test('B5: reset clears to defaults without throwing', async ({ page }) => {
    await seed(page, { tasks: [{ id: 't1', title: 'x', date: '2026-12-11' }] });
    const after = await page.evaluate(() => {
      window.storage.resetData();
      return window.storage.getAll();
    });
    expect(after.tasks).toEqual([]);
    expect(after.profile.onboardingDone).toBe(false);
  });

  test('B5: a storage quota error is caught and does not crash', async ({ page }) => {
    await seed(page, {});
    const ok = await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new DOMException('QuotaExceededError'); };
      let threw = false;
      try {
        window.storage.saveAll(window.storage.getAll());
      } catch { threw = true; }
      Storage.prototype.setItem = original;
      return !threw;
    });
    expect(ok).toBe(true);
  });
});

// ──────────────────────────────────────────────────────────────────────────
// B6 — PWA & offline
// ──────────────────────────────────────────────────────────────────────────
test.describe('B6 PWA', () => {
  test('B6: manifest is valid with required installability fields', async ({ request }) => {
    const res = await request.get('http://localhost:3000/manifest.json');
    expect(res.status()).toBe(200);
    const manifest = await res.json();
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.display).toBe('standalone');
    const sizes = (manifest.icons || []).map(i => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    for (const icon of manifest.icons || []) {
      expect(icon.src).toBeTruthy();
      expect(icon.type).toBeTruthy();
    }
  });
});

test.describe('B6 offline shell', () => {
  test.use({ serviceWorkers: 'allow' });

  test('B6: app shell reloads while offline after SW install', async ({ page, context }) => {
    const seed = {
      version: 1, schemaVersion: 2,
      settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
      profile: { name: 'Offline', onboardingDone: true, curriculum: {} },
      subjects: [], schedule: {}, lessons: [], privateLessons: [], hobbies: [],
      tasks: [], exams: [], studySessions: [], pomodoroLog: [], schoolEvents: [],
      activityDates: [], streaks: { current: 0 }
    };
    await page.addInitScript(raw => {
      try { localStorage.setItem('studyflow_v1', raw); } catch (e) { /* ignore */ }
    }, JSON.stringify(seed));
    await page.goto('/#dashboard');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    await page.waitForTimeout(1500);

    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#dash-date')).toBeVisible({ timeout: 15000 });
    await context.setOffline(false);
  });
});

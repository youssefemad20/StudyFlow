const { test, expect } = require('@playwright/test');

const BASE = {
  version: 1, schemaVersion: 2,
  settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
  profile: { name: 'T', onboardingDone: true, curriculum: {} },
  subjects: [{ id: 'sub_math', name: 'Math', nameAr: 'رياضيات', color: '#6b2b25' }],
  schedule: {}, lessons: [], privateLessons: [], hobbies: [], tasks: [], exams: [],
  studySessions: [], pomodoroLog: [], schoolEvents: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

function data(extra = {}) {
  return { ...BASE, ...extra, settings: { ...BASE.settings, ...(extra.settings || {}) }, profile: { ...BASE.profile, ...(extra.profile || {}) } };
}

async function setup(page, extra = {}) {
  await page.clock.install({ time: new Date('2026-12-11T10:00:00+02:00') });
  await page.addInitScript(raw => {
    try { localStorage.setItem('studyflow_v1', raw); } catch (e) { /* ignore */ }
  }, JSON.stringify(data(extra)));
  await page.goto('/#dashboard');
}

const mins = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };

function assertSessionsSane(sessions) {
  for (const s of sessions) {
    expect(s.isGenerated).toBe(true);
    expect(mins(s.start)).toBeGreaterThanOrEqual(7 * 60);
    expect(mins(s.start)).toBeLessThanOrEqual(22 * 60);
    expect(mins(s.end)).toBeLessThanOrEqual(22 * 60);
    expect(mins(s.end)).toBeGreaterThan(mins(s.start));
    expect(mins(s.end) - mins(s.start)).toBe(25);
  }
}

function assertNoOverlap(sessions) {
  const byDate = {};
  for (const s of sessions) (byDate[s.date] = byDate[s.date] || []).push(s);
  for (const list of Object.values(byDate)) {
    list.sort((a, b) => mins(a.start) - mins(b.start));
    for (let i = 1; i < list.length; i++) {
      expect(mins(list[i].start), `overlap on ${list[i].date}`).toBeGreaterThanOrEqual(mins(list[i - 1].end));
    }
  }
}

async function planForOffsets(page, offsets, extra = {}) {
  return page.evaluate(({ offsets, extra }) => {
    const iso = n => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    if (extra.lessons) {
      const lessons = JSON.parse(JSON.stringify(extra.lessons));
      lessons.forEach(l => {
        if (l.recurrence && l.recurrence.startDate === '__START__') l.recurrence.startDate = iso(-30);
      });
      window.storage.set('lessons', lessons);
    }
    const exams = offsets.map((o, i) => ({ id: 'e' + i, subjectId: 'sub_math', date: iso(o), importance: 4 - (i % 4) }));
    return { today: iso(0), sessions: window.scheduler.generateStudyPlan(exams) };
  }, { offsets, extra });
}

test.describe('Scheduler generateStudyPlan (B8)', () => {
  test('no exams yields an empty plan', async ({ page }) => {
    await setup(page);
    const sessions = await page.evaluate(() => window.scheduler.generateStudyPlan([]));
    expect(sessions).toEqual([]);
  });

  test('a past exam yields nothing', async ({ page }) => {
    await setup(page);
    const { sessions } = await planForOffsets(page, [-1]);
    expect(sessions).toEqual([]);
  });

  test('one exam produces in-bounds, ordered, non-overlapping Pomodoros', async ({ page }) => {
    await setup(page);
    const { today, sessions } = await planForOffsets(page, [2]);
    expect(sessions.length).toBeGreaterThan(0);
    assertSessionsSane(sessions);
    assertNoOverlap(sessions);
    for (const s of sessions) expect(s.date < today).toBe(false);
  });

  test('an exam tomorrow only schedules work before it (today)', async ({ page }) => {
    await setup(page);
    const { today, sessions } = await planForOffsets(page, [1]);
    expect(sessions.length).toBeGreaterThan(0);
    assertSessionsSane(sessions);
    assertNoOverlap(sessions);
    for (const s of sessions) expect(s.date).toBe(today);
  });

  test('many close exams stay non-overlapping and within bounds', async ({ page }) => {
    await setup(page);
    const { sessions } = await planForOffsets(page, [1, 2, 3, 4, 5]);
    expect(sessions.length).toBeGreaterThan(0);
    assertSessionsSane(sessions);
    assertNoOverlap(sessions);
    const unique = new Set(sessions.map(s => `${s.date}|${s.start}`));
    expect(unique.size).toBe(sessions.length);
  });

  test('a fully booked day produces no sessions', async ({ page }) => {
    await setup(page, {
      lessons: [{ id: 'l_full', subjectId: 'sub_math', day: 'saturday', start: '07:00', end: '22:00',
        recurrence: { freq: 'daily', interval: 1, startDate: '__START__', end: { type: 'never' }, exceptions: [], overrides: {} } }]
    });
    const { sessions } = await planForOffsets(page, [6], {
      lessons: [{ id: 'l_full', subjectId: 'sub_math', day: 'saturday', start: '07:00', end: '22:00',
        recurrence: { freq: 'daily', interval: 1, startDate: '__START__', end: { type: 'never' }, exceptions: [], overrides: {} } }]
    });
    expect(sessions).toEqual([]);
  });

  test('recurring lessons weeks ahead are never overlapped', async ({ page }) => {
    const lesson = { id: 'l_daily', subjectId: 'sub_math', day: 'saturday', start: '08:00', end: '20:00',
      recurrence: { freq: 'daily', interval: 1, startDate: '__START__', end: { type: 'never' }, exceptions: [], overrides: {} } };
    await setup(page, { lessons: [lesson] });
    const { sessions } = await planForOffsets(page, [20], { lessons: [lesson] });
    expect(sessions.length).toBeGreaterThan(0);
    assertSessionsSane(sessions);
    assertNoOverlap(sessions);
    for (const s of sessions) {
      const overlapsLesson = mins(s.start) < 20 * 60 && mins(s.end) > 8 * 60;
      expect(overlapsLesson, `session ${s.date} ${s.start}-${s.end} overlaps lesson`).toBe(false);
    }
  });

  test('regenerating is idempotent, unique, and preserves manual sessions', async ({ page }) => {
    await setup(page);
    const result = await page.evaluate(() => {
      const iso = n => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      window.storage.set('exams', [
        { id: 'e1', subjectId: 'sub_math', date: iso(3), importance: 3 },
        { id: 'e2', subjectId: 'sub_math', date: iso(5), importance: 5 }
      ]);
      const manual = { id: 'manual1', subjectId: 'sub_math', date: iso(1), start: '21:00', end: '22:00', isGenerated: false };
      window.storage.set('studySessions', [manual]);
      const first = window.scheduler.regenerateStudyPlan();
      const firstStored = window.storage.get('studySessions');
      const second = window.scheduler.regenerateStudyPlan();
      const secondStored = window.storage.get('studySessions');
      return { first, firstStored, second, secondStored };
    });
    expect(result.first.length).toBeGreaterThan(0);
    expect(result.second.length).toBe(result.first.length);
    const uniq = new Set(result.second.map(s => `${s.date}|${s.start}`));
    expect(uniq.size).toBe(result.second.length);
    expect(result.secondStored.filter(s => s.id === 'manual1').length).toBe(1);
    expect(result.secondStored.filter(s => s.isGenerated).length).toBe(result.second.length);
    const ids = result.second.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

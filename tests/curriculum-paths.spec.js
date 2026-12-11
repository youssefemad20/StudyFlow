const { test, expect } = require('@playwright/test');

function baseData(onboardingDone) {
  return {
    version: 1,
    schemaVersion: 2,
    settings: { lang: 'ar', theme: 'light' },
    profile: { name: onboardingDone ? 'طالب' : '', onboardingDone, curriculum: {} },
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

async function openPage(context, onboardingDone) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((raw) => {
    try { localStorage.setItem('studyflow_v1', raw); } catch (_) { /* ignore */ }
  }, JSON.stringify(baseData(onboardingDone)));
  await page.goto('/#dashboard');
  await page.waitForFunction(() => window.curriculum && window.storage);
  return { page, errors };
}

async function firstOptionValue(page, selector) {
  return page.$eval(selector, (el) => {
    const opt = [...el.options].find((o) => o.value);
    return opt ? opt.value : null;
  });
}

test.describe('B9 curriculum paths', () => {
  test('every stage/grade/system/track/term/elective resolves non-empty subjects', async ({ context }) => {
    const { page, errors } = await openPage(context, true);

    const report = await page.evaluate(() => {
      const c = window.curriculum;
      const out = { total: 0, ok: 0, electives: 0, empty: [], invalid: [], throws: [], badSubject: [] };

      for (const stage of c.getStages()) {
        for (const grade of c.getGrades(stage.id)) {
          for (const system of c.getSystems()) {
            const needsTrack = c.trackRequired(stage.id, grade);
            const tracks = needsTrack ? c.getTracks(stage.id, grade) : [null];
            for (const track of tracks) {
              const electiveChoices = (stage.id === 'baccalaureate' && Number(grade) === 2 && track)
                ? [{ id: null }, ...c.getElectives(stage.id, grade, track.id)]
                : [{ id: null }];
              for (const elective of electiveChoices) {
                out.total++;
                const selection = {
                  stage: stage.id,
                  grade,
                  system: system.id,
                  track: track ? track.id : null,
                  elective: elective.id || null,
                  term: 1,
                };
                try {
                  const validation = c.validateSelection(selection);
                  if (!validation.ok) {
                    out.invalid.push({ selection, errorKey: validation.errorKey });
                    continue;
                  }
                  const subjects = c.resolveSubjects(selection);
                  if (!Array.isArray(subjects) || subjects.length === 0) {
                    out.empty.push(selection);
                    continue;
                  }
                  const ids = subjects.map((s) => s.id);
                  if (new Set(ids).size !== ids.length) {
                    out.badSubject.push({ selection, reason: 'duplicate ids' });
                    continue;
                  }
                  for (const s of subjects) {
                    if (!s.id || (!s.name && !s.en && !s.ar)) {
                      out.badSubject.push({ selection, reason: 'subject missing id/name', subject: s });
                      break;
                    }
                  }
                  out.ok++;
                  if (elective.id) out.electives++;
                } catch (e) {
                  out.throws.push({ selection, error: e.message });
                }
              }
            }
          }
        }
      }
      return out;
    });

    expect(report.throws, JSON.stringify(report.throws)).toEqual([]);
    expect(report.invalid, JSON.stringify(report.invalid)).toEqual([]);
    expect(report.empty, JSON.stringify(report.empty)).toEqual([]);
    expect(report.badSubject, JSON.stringify(report.badSubject)).toEqual([]);
    expect(report.total).toBeGreaterThan(0);
    expect(report.ok).toBe(report.total);
    expect(report.electives).toBe(16);
    expect(errors).toEqual([]);
    await page.close();
  });

  test('onboarding walks every grade and seeds matching subjects', async ({ context }) => {
    test.setTimeout(180000);
    const stages = ['primary', 'preparatory', 'secondary', 'baccalaureate'];

    for (const stage of stages) {
      const probe = await openPage(context, true);
      const grades = await probe.page.evaluate((s) => window.curriculum.getGrades(s), stage);
      await probe.page.close();

      for (const grade of grades) {
        const { page, errors } = await openPage(context, false);

        await page.waitForSelector('#ob-name');
        await page.fill('#ob-name', 'طالب');
        await page.click('#ob-next');
        await page.waitForSelector('#ob-stage');

        await page.selectOption('#ob-stage', stage);
        await page.waitForSelector('#ob-grade:not([disabled])');
        await page.selectOption('#ob-grade', String(grade));
        await page.waitForTimeout(120);

        await page.click('[data-system="arabic"]');
        await page.waitForTimeout(120);

        let track = null;
        if (await page.isVisible('#ob-track-wrap')) {
          track = await firstOptionValue(page, '#ob-track');
          if (track) {
            await page.selectOption('#ob-track', track);
            await page.waitForTimeout(120);
          }
        }

        let elective = null;
        if (await page.locator('#ob-elective').count()) {
          elective = await firstOptionValue(page, '#ob-elective');
          if (elective) await page.selectOption('#ob-elective', elective);
        }

        await page.selectOption('#ob-term', '1');
        await page.click('#ob-next');
        await page.waitForSelector('#subjects-list');

        const renderedIds = await page.$$eval('#subjects-list .subject-item', (els) =>
          els.map((el) => el.getAttribute('data-id')),
        );
        const expectedIds = await page.evaluate(
          (sel) => window.curriculum.resolveSubjects(sel).map((s) => s.id),
          { stage, grade, system: 'arabic', track, elective, term: 1 },
        );

        expect(renderedIds.length, `${stage} grade ${grade}: rendered subjects`).toBeGreaterThan(0);
        expect([...renderedIds].sort(), `${stage} grade ${grade}`).toEqual([...expectedIds].sort());
        expect(errors, `${stage} grade ${grade}: page errors`).toEqual([]);
        await page.close();
      }
    }
  });

  test('settings applies every stage/grade/system and keeps expected subjects', async ({ context }) => {
    const { page, errors } = await openPage(context, true);
    await page.goto('/#settings');
    await page.waitForSelector('#set-stage');

    const stages = ['primary', 'preparatory', 'secondary', 'baccalaureate'];
    for (const stage of stages) {
      const grades = await page.evaluate((s) => window.curriculum.getGrades(s), stage);

      for (const grade of grades) {
        for (const system of ['arabic', 'languages']) {
          await page.selectOption('#set-stage', stage);
          await page.waitForSelector('#set-grade');
          await page.selectOption('#set-grade', String(grade));
          await page.waitForTimeout(90);

          await page.click(`[data-set-system="${system}"]`);
          await page.waitForTimeout(90);

          let track = null;
          if (await page.isVisible('#set-track-wrap')) {
            track = await firstOptionValue(page, '#set-track');
            if (track) {
              await page.selectOption('#set-track', track);
              await page.waitForTimeout(90);
            }
          }

          let elective = null;
          if (await page.locator('#set-elective').count()) {
            elective = await firstOptionValue(page, '#set-elective');
            if (elective) await page.selectOption('#set-elective', elective);
          }

          await page.selectOption('#set-term', '1');
          await page.click('#set-curriculum-save');
          await page.waitForTimeout(120);
          await page.waitForSelector('#set-stage');

          const expectedIds = await page.evaluate(
            (sel) => window.curriculum.resolveSubjects(sel).map((s) => s.id),
            { stage, grade, system, track, elective, term: 1 },
          );
          const storedIds = await page.evaluate(() => window.storage.get('subjects').map((s) => s.id));

          expect(expectedIds.length, `${stage} g${grade} ${system}`).toBeGreaterThan(0);
          for (const id of expectedIds) {
            expect(storedIds, `${stage} g${grade} ${system}: ${id}`).toContain(id);
          }
        }
      }
    }

    expect(errors).toEqual([]);
    await page.close();
  });

  test('onboarding finishes and persists the curriculum', async ({ context }) => {
    const { page, errors } = await openPage(context, false);

    await page.waitForSelector('#ob-name');
    await page.fill('#ob-name', 'طالب');
    await page.click('#ob-next');
    await page.waitForSelector('#ob-stage');
    await page.selectOption('#ob-stage', 'secondary');
    await page.waitForSelector('#ob-grade:not([disabled])');
    await page.selectOption('#ob-grade', '3');
    await page.waitForTimeout(120);
    await page.click('[data-system="arabic"]');
    await page.waitForTimeout(120);
    const track = await firstOptionValue(page, '#ob-track');
    expect(track).toBeTruthy();
    await page.selectOption('#ob-track', track);
    await page.waitForTimeout(120);
    await page.selectOption('#ob-term', '1');
    await page.click('#ob-next');
    await page.waitForSelector('#subjects-list');

    for (let i = 0; i < 4; i++) {
      await page.click('#ob-next');
      await page.waitForTimeout(250);
    }
    await page.waitForSelector('#ob-finish');
    await page.click('#ob-finish');
    await page.waitForTimeout(250);

    const profile = await page.evaluate(() => window.storage.get('profile'));
    const subjects = await page.evaluate(() => window.storage.get('subjects'));
    expect(profile.onboardingDone).toBe(true);
    expect(profile.curriculum.stage).toBe('secondary');
    expect(profile.curriculum.grade).toBe(3);
    expect(profile.curriculum.track).toBe(track);
    expect(subjects.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await page.close();
  });
});

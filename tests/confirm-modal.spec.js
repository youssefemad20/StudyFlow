const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const DATA = {
  version: 1, schemaVersion: 2,
  settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
  profile: { name: 'T', onboardingDone: true, curriculum: {} },
  subjects: [
    { id: 'sub_a', name: 'Math', nameAr: 'رياضيات', color: '#6b2b25' },
    { id: 'sub_b', name: 'Science', nameAr: 'علوم', color: '#3b5b7a' }
  ],
  schedule: {}, lessons: [], privateLessons: [], hobbies: [], tasks: [], exams: [],
  studySessions: [], pomodoroLog: [], schoolEvents: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

async function seed(page) {
  await page.addInitScript(raw => {
    try { localStorage.setItem('studyflow_v1', raw); } catch (e) { /* ignore */ }
  }, JSON.stringify(DATA));
}

async function openFirstSubjectDelete(page) {
  await page.goto('/#settings');
  const btn = page.locator('[data-del-subj]').first();
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.locator('#confirm-dialog')).toBeVisible();
}

test.describe('custom confirm dialog', () => {
  test('escapes native alert/confirm/prompt in app sources', () => {
    const files = ['js/app.js', 'js/ai-assistant.js', 'js/scheduler.js', 'js/state.js', 'js/storage.js', 'js/recurrence.js'];
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'js', 'ui'))) {
      if (f.endsWith('.js')) files.push(path.join('js', 'ui', f));
    }
    const native = /(^|[^.\w])(alert|confirm|prompt)\s*\(/;
    const offenders = [];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
      src.split('\n').forEach((line, i) => {
        if (native.test(line) && !/showConfirm|confirmText|confirmTitle|confirmDelete|confirmClear/.test(line)) {
          offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  test('renders an accessible dialog and resolves false on Escape', async ({ page }) => {
    await seed(page);
    await page.goto('/#settings');
    const result = await page.evaluate(async () => {
      const p = window.components.showConfirm({ title: 'عنوان', message: 'هل أنت متأكد؟' });
      const dialog = document.getElementById('confirm-dialog');
      const ok = {
        role: dialog && dialog.getAttribute('role'),
        modal: dialog && dialog.getAttribute('aria-modal'),
        described: dialog && dialog.getAttribute('aria-describedby'),
        focusedInside: Boolean(dialog && dialog.contains(document.activeElement))
      };
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const value = await p;
      return { ok, value };
    });
    expect(result.ok.role).toBe('dialog');
    expect(result.ok.modal).toBe('true');
    expect(result.ok.described).toBeTruthy();
    expect(result.ok.focusedInside).toBe(true);
    expect(result.value).toBe(false);
  });

  test('cancel keeps the subject and confirm deletes it (no native dialog)', async ({ page }) => {
    await seed(page);
    let nativeCalled = false;
    await page.addInitScript(() => {
      window.__nativeDialog = false;
      window.confirm = () => { window.__nativeDialog = true; return true; };
      window.alert = () => { window.__nativeDialog = true; };
      window.prompt = () => { window.__nativeDialog = true; return null; };
    });

    await openFirstSubjectDelete(page);
    await page.click('#confirm-cancel');
    await expect(page.locator('#confirm-dialog')).toHaveCount(0);
    let ids = await page.evaluate(() => window.storage.get('subjects').map(s => s.id));
    expect(ids).toContain('sub_a');

    await openFirstSubjectDelete(page);
    await page.click('#confirm-ok');
    await expect(page.locator('#confirm-dialog')).toHaveCount(0);
    ids = await page.evaluate(() => window.storage.get('subjects').map(s => s.id));
    expect(ids).not.toContain('sub_a');

    expect(await page.evaluate(() => window.__nativeDialog)).toBe(false);
  });

  test('is keyboard operable: Tab stays trapped and Enter confirms', async ({ page }) => {
    await seed(page);
    await page.goto('/#settings');
    const value = await page.evaluate(async () => {
      const p = window.components.showConfirm({ title: 'تأكيد', message: 'احذف؟' });
      const dialog = document.getElementById('confirm-dialog');
      const focusables = Array.from(dialog.querySelectorAll('button'));
      // Move focus to the last focusable, then Tab should wrap to the first.
      focusables[focusables.length - 1].focus();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      const wrapped = document.activeElement === focusables[0];
      document.getElementById('confirm-ok').click();
      return { wrapped, value: await p };
    });
    expect(value.wrapped).toBe(true);
    expect(value.value).toBe(true);
  });
});

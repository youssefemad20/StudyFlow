const { test, expect } = require('@playwright/test');

const DATA = {
  version: 1, schemaVersion: 2,
  settings: { lang: 'ar', theme: 'light', notificationsEnabled: false },
  profile: { name: 'T', onboardingDone: true, curriculum: {} },
  subjects: [{ id: 'sub_math', name: 'Math', nameAr: 'رياضيات', color: '#6b2b25' }],
  schedule: {}, lessons: [], privateLessons: [], hobbies: [], tasks: [], exams: [],
  studySessions: [], pomodoroLog: [], schoolEvents: [], activityDates: [],
  streaks: { current: 0, longest: 0, lastActiveDate: null }
};

async function seed(page) {
  await page.addInitScript(raw => {
    try { localStorage.setItem('studyflow_v1', raw); } catch (e) { /* ignore */ }
  }, JSON.stringify(DATA));
  await page.goto('/#dashboard');
}

async function openAI(page) {
  await page.evaluate(() => window.aiAssistant.open());
  await expect(page.locator('#ai-chat-input')).toBeVisible();
}

async function send(page, text) {
  await page.fill('#ai-chat-input', text);
  await page.click('#ai-chat-submit');
}

function taskJson(title = 'مراجعة رياضيات') {
  return JSON.stringify({ tasks: [{ title, day: '2099-01-01', start_time: '16:00', duration_minutes: 60, subject: 'Math' }] });
}

function jsonResponse(rawText, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify({ rawText }) };
}

async function label(page, key) {
  return page.evaluate(k => window.i18n.t(k), key);
}

test.describe('AI assistant (B7)', () => {
  test('success: shows loading then a task preview', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await seed(page);
    await page.route('**/api/generate', async route => {
      await new Promise(r => setTimeout(r, 300));
      await route.fulfill(jsonResponse(taskJson()));
    });
    await openAI(page);
    await send(page, 'خطط لي مراجعة رياضيات');

    await expect(page.locator('#ai-messages-container .animate-spin')).toBeVisible();
    await expect(page.locator('#ai-messages-container')).toContainText('مراجعة رياضيات', { timeout: 10000 });
    await expect(page.locator('.ai-confirm-btn').first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('slow response keeps a visible loading state', async ({ page }) => {
    await seed(page);
    await page.route('**/api/generate', async route => {
      await new Promise(r => setTimeout(r, 1500));
      await route.fulfill(jsonResponse(taskJson('مهمة بطيئة')));
    });
    await openAI(page);
    await send(page, 'بطيء');

    await expect(page.locator('#ai-messages-container .animate-spin')).toBeVisible();
    expect(await page.evaluate(() => window.aiAssistant.state.isLoading)).toBe(true);
    await expect(page.locator('#ai-messages-container')).toContainText('مهمة بطيئة', { timeout: 10000 });
    expect(await page.evaluate(() => window.aiAssistant.state.isLoading)).toBe(false);
  });

  test('500 shows a friendly error and retry succeeds', async ({ page }) => {
    await seed(page);
    let calls = 0;
    await page.route('**/api/generate', async route => {
      calls++;
      if (calls === 1) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'boom internal' }) });
      } else {
        await route.fulfill(jsonResponse(taskJson('بعد الإعادة')));
      }
    });
    await openAI(page);
    await send(page, 'أعطني خطة');

    const general = await label(page, 'ai.errorGeneral');
    const box = page.locator('#ai-messages-container');
    await expect(box).toContainText(general, { timeout: 10000 });
    await expect(box).not.toContainText('boom internal');
    const retry = page.locator('.ai-retry-btn').first();
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(box).toContainText('بعد الإعادة', { timeout: 10000 });
    expect(calls).toBe(2);
  });

  test('429 shows the rate-limit message', async ({ page }) => {
    await seed(page);
    await page.route('**/api/generate', route => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'RATE_LIMIT_EXCEEDED' }) }));
    await openAI(page);
    await send(page, 'سريع');
    const msg = await label(page, 'ai.errorRateLimit');
    await expect(page.locator('#ai-messages-container')).toContainText(msg, { timeout: 10000 });
    await expect(page.locator('.ai-retry-btn').first()).toBeVisible();
  });

  test('empty reply shows the invalid-response message', async ({ page }) => {
    await seed(page);
    await page.route('**/api/generate', route => route.fulfill(jsonResponse('')));
    await openAI(page);
    await send(page, 'فارغ');
    const msg = await label(page, 'ai.errorInvalid');
    await expect(page.locator('#ai-messages-container')).toContainText(msg, { timeout: 10000 });
  });

  test('offline/failed fetch shows the network message', async ({ page }) => {
    await seed(page);
    await page.route('**/api/generate', route => route.abort('failed'));
    await openAI(page);
    await send(page, 'بدون إنترنت');
    const msg = await label(page, 'ai.errorNetwork');
    await expect(page.locator('#ai-messages-container')).toContainText(msg, { timeout: 10000 });
  });

  test('very long reply renders safely and stays responsive', async ({ page }) => {
    await seed(page);
    const longTitle = 'مهمة ' + 'ط'.repeat(5000) + ' نهاية';
    await page.route('**/api/generate', route => route.fulfill(jsonResponse(taskJson(longTitle))));
    await openAI(page);
    await send(page, 'طويل');
    const box = page.locator('#ai-messages-container');
    await expect(box).toContainText('نهاية', { timeout: 10000 });
    await expect(page.locator('#ai-chat-input')).toBeEditable();
  });

  test('XSS in AI task titles is escaped', async ({ page }) => {
    await seed(page);
    await page.route('**/api/generate', route => route.fulfill(jsonResponse(taskJson('<img src=x onerror=window.__xss=1>'))));
    await openAI(page);
    await send(page, 'xss');
    await expect(page.locator('#ai-messages-container')).toContainText('<img src=x', { timeout: 10000 });
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    expect(await page.locator('#ai-messages-container img').count()).toBe(0);
  });

  test('closing while loading does not crash and clears the loading flag', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await seed(page);
    await page.route('**/api/generate', async route => {
      await new Promise(r => setTimeout(r, 1500));
      await route.fulfill(jsonResponse(taskJson('بعد الإغلاق')));
    });
    await openAI(page);
    await send(page, 'أغلق أثناء التحميل');
    await expect(page.locator('#ai-messages-container .animate-spin')).toBeVisible();
    await page.evaluate(() => window.aiAssistant.close());
    await page.waitForTimeout(1800);
    expect(await page.evaluate(() => window.aiAssistant.state.isLoading)).toBe(false);
    expect(errors).toEqual([]);
  });

  test('long input and mixed Arabic/English text are sent intact', async ({ page }) => {
    await seed(page);
    let received = '';
    await page.route('**/api/generate', async route => {
      const body = JSON.parse(route.request().postData() || '{}');
      received = body.request || '';
      await route.fulfill(jsonResponse(taskJson('مختلط')));
    });
    await openAI(page);
    const prompt = 'راجع Math وPhysics غدا ' + 'س'.repeat(1000) + ' English text';
    await send(page, prompt);
    await expect(page.locator('#ai-messages-container')).toContainText('Math', { timeout: 10000 });
    await expect(page.locator('#ai-messages-container')).toContainText('English text');
    expect(received.length).toBe(prompt.length);
    expect(received).toBe(prompt);
  });
});

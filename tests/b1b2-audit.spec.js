const { test, expect } = require('@playwright/test');

const BASE_URL = 'http://localhost:3000';

test.describe('B1/B2 security audit', () => {
  test('static server allowlist blocks sensitive paths and serves public assets', async ({ request }) => {
    const blocked = [
      '/.env',
      '/.ENV',
      '/.env%00',
      '/.env.',
      '/%2e%2e/.env',
      '/..%2f.env',
      '/%2e%2e%2f.env',
      '/..\\.env',
      '/js/../.env',
      '/%252e%252e%252f.env',
      '/.git/config',
      '/server.js',
      '/proxy/wrangler.toml',
      '/api/generate.js',
      '/opencode.json',
      '/tests/b1b2-audit.spec.js',
      '/.playwright-mcp/',
      '/package-lock.json',
      '/playwright.config.js',
      '/eslint.config.js'
    ];

    for (const p of blocked) {
      let status = null;
      let body = '';
      try {
        const res = await request.get(BASE_URL + p, { failOnStatusCode: false });
        status = res.status();
        body = await res.text();
      } catch {
        status = 'threw';
      }
      if (status === null) throw new Error(`No status for ${p}`);
      if (status !== 'threw') {
        expect([400, 403, 404], `${p} should be blocked but got ${status}`).toContain(status);
        expect(body, `${p} must not leak env`).not.toContain('GEMINI_API_KEY');
      }
    }

    const publicPaths = [
      '/', '/index.html', '/js/app.js', '/js/ui/components.js',
      '/icons/icon-192.png', '/manifest.json', '/sw.js'
    ];
    for (const p of publicPaths) {
      const res = await request.get(BASE_URL + p, { failOnStatusCode: false });
      expect(res.status(), `${p} should be served`).toBe(200);
    }
  });

  test('proxy rate limits a rapid burst and returns CORS/method responses', async ({ request }) => {
    const pre = await request.fetch(`${BASE_URL}/api/generate`, { method: 'OPTIONS', failOnStatusCode: false });
    expect(pre.status()).toBe(204);
    expect(pre.headers()['access-control-allow-origin']).toBe('*');

    const put = await request.fetch(`${BASE_URL}/api/generate`, { method: 'PUT', failOnStatusCode: false });
    expect(put.status()).toBe(405);

    let tooMany = 0;
    let other = 0;
    for (let i = 0; i < 50; i++) {
      const r = await request.fetch(`${BASE_URL}/api/generate`, { method: 'OPTIONS', failOnStatusCode: false });
      if (r.status() === 429) tooMany++;
      else other++;
    }
    expect(tooMany, 'expected at least one 429 in the burst').toBeGreaterThan(0);
    expect(tooMany + other).toBe(50);

    const limited = await request.fetch(`${BASE_URL}/api/generate`, { method: 'OPTIONS', failOnStatusCode: false });
    expect(limited.status()).toBe(429);
    const body = await limited.json();
    expect(body.error).toBe('RATE_LIMIT_EXCEEDED');
  });

  test('service worker never intercepts or caches /api/generate', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/sw.js`);
    expect(res.status()).toBe(200);
    const src = await res.text();

    expect(src).toContain("event.request.url.includes('/api/')");
    expect(src).toMatch(/if \(event\.request\.method !== 'GET' \|\| event\.request\.url\.includes\('\/api\/'\)\) return;/);
    expect(src).not.toMatch(/cache\.(put|add)\([^)]*api/i);

    const versionMatch = src.match(/studyflow-v(\d+)/);
    expect(versionMatch).not.toBeNull();
    expect(Number(versionMatch[1])).toBeGreaterThanOrEqual(19);
  });

  test('every page loads with zero CSP violations', async ({ page }) => {
    const consoleViolations = [];
    page.on('console', m => {
      const text = m.text();
      if (/Content Security Policy|Refused to/i.test(text)) consoleViolations.push(text);
    });
    await page.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', e => {
        window.__cspViolations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
      });
    });

    const first = await page.goto('/');
    const csp = first.headers()['content-security-policy'];
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('https://cdn.tailwindcss.com');
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain('https://cdn.jsdelivr.net');
    expect(csp).toContain('https://fonts.googleapis.com');
    expect(csp).toContain('https://fonts.gstatic.com');

    const pages = ['dashboard', 'tasks', 'schedule', 'exams', 'pomodoro', 'stats', 'settings'];
    const collected = [];
    for (const p of pages) {
      await page.goto(`/#${p}`);
      await page.waitForTimeout(700);
      collected.push(...await page.evaluate(() => window.__cspViolations || []));
    }

    await page.goto('/#dashboard');
    await page.evaluate(() => { if (window.aiAssistant) window.aiAssistant.open(); });
    await page.waitForTimeout(600);
    collected.push(...await page.evaluate(() => window.__cspViolations || []));

    expect(collected, JSON.stringify(collected)).toEqual([]);
    expect(consoleViolations, consoleViolations.join('\n')).toEqual([]);
  });

  test('AI reply rendering escapes HTML/JS payloads and handles 50KB text', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.__xss = 0;
      const payload = '<img src=x onerror="window.__xss=1">';
      const script = '<script>window.__xss=2<\/script>';
      const jsLink = '[click](javascript:window.__xss=3)';
      const big = 'A'.repeat(50000) + '<img src=x onerror="window.__xss=4">';
      const st = window.aiAssistant.state;
      st.messages.length = 0;
      st.messages.push({
        id: 'm-audit',
        sender: 'assistant',
        type: 'tasks',
        conflictCount: 1,
        tasks: [
          {
            id: 't1',
            title: payload,
            day: '2026-12-15',
            start_time: '08:00',
            duration_minutes: 30,
            subject: script,
            conflict: true,
            conflictReason: jsLink,
            conflictTime: payload
          },
          {
            id: 't2',
            title: big,
            day: '2026-12-16',
            start_time: '09:00',
            duration_minutes: 30,
            subject: 'Math'
          }
        ]
      });
      window.aiAssistant.open();
    });

    await page.waitForTimeout(500);

    expect(await page.evaluate(() => window.__xss)).toBe(0);

    const container = page.locator('#ai-messages-container');
    await expect(container).toBeVisible();
    await expect(container).toContainText('<img src=x onerror=');
    expect(await container.locator('img[src="x"]').count()).toBe(0);
    expect(await container.locator('script').count()).toBe(0);
    expect(await container.locator('a[href^="javascript"]').count()).toBe(0);

    await page.fill('#ai-chat-input', 'hello');
    await expect(page.locator('#ai-chat-input')).toHaveValue('hello');
  });
});

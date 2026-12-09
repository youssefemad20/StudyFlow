/**
 * StudyFlow – Local Development Server (Zero-Dependency Node.js)
 * 
 * Serves:
 * 1. Static files (index.html, js, icons, manifest, etc.)
 * 2. POST /api/generate proxy to Google Gemini API
 * 
 * Usage:
 *   node server.js
 * Open:
 *   http://localhost:3000
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// ── Load .env file if present ──────────────────────────────────────────────
(function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
})();

const PORT = process.env.PORT || 3000;

// Preferred model candidate order for Google Gemini API
const KNOWN_MODELS = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
  'gemini-1.5-flash-latest',
  'gemini-1.5-flash',
  'gemini-1.5-flash-002',
  'gemini-1.5-flash-001',
  'gemini-1.5-pro-latest',
  'gemini-1.5-pro',
];

// Cache discovered models for 1 hour
let cachedDiscoveredModels = null;
let lastDiscoveryTime = 0;

async function getAvailableModels(apiKey) {
  const now = Date.now();
  if (cachedDiscoveredModels && (now - lastDiscoveryTime < 3600000)) {
    return cachedDiscoveredModels;
  }

  try {
    const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    const res = await fetch(listUrl, {
      headers: { 'x-goog-api-key': apiKey }
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.models)) {
        const supported = data.models
          .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
          .map(m => m.name.replace(/^models\//, ''));

        if (supported.length > 0) {
          // Sort models: put flash models first, then pro models
          supported.sort((a, b) => {
            const aFlash = a.includes('flash') ? 0 : 1;
            const bFlash = b.includes('flash') ? 0 : 1;
            return aFlash - bFlash;
          });
          console.log(`[AI Proxy] Discovered ${supported.length} available models for your API key:`, supported.slice(0, 5));
          cachedDiscoveredModels = supported;
          lastDiscoveryTime = now;
          return supported;
        }
      }
    } else {
      const err = await res.text();
      console.warn('[AI Proxy] ListModels returned non-200:', err);
    }
  } catch (err) {
    console.warn('[AI Proxy] Model discovery error:', err.message);
  }

  return KNOWN_MODELS;
}

const SYSTEM_PROMPT =
  "You are a study planner for a student. You receive the student's schedule as JSON and a request. Reply ONLY with valid JSON in the required format. Do not overlap with school hours, hobbies, or existing tasks. Keep daily study load realistic and include breaks. Write task titles in the same language as the student's request.";

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Handle /api/generate ───────────────────────────────────────────────────
async function handleApiGenerate(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <title>StudyFlow AI</title>
  <meta http-equiv="refresh" content="2; url=/">
  <style>
    body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #faf7f2; color: #3b2418; text-align: center; }
    .card { background: white; padding: 2.5rem; border-radius: 1.25rem; box-shadow: 0 4px 20px rgba(0,0,0,0.08); max-width: 440px; margin: 1rem; border: 1px solid #e8dfd5; }
    h2 { color: #c8372d; margin-top: 0; }
    p { color: #5c3b29; line-height: 1.6; }
    a { display: inline-block; margin-top: 1.25rem; padding: 0.85rem 1.75rem; background: #c8372d; color: white; text-decoration: none; border-radius: 0.75rem; font-weight: bold; font-size: 1rem; box-shadow: 0 2px 8px rgba(200,55,45,0.3); transition: background 0.2s; }
    a:hover { background: #b02e25; }
  </style>
</head>
<body>
  <div class="card">
    <h2>✨ المساعد الذكي لـ StudyFlow</h2>
    <p>هذا الرابط مخصص لاستقبال بيانات المساعد الذكي برمجياً (API). لاستخدام المساعد وتخطيط جدولك، افتح واجهة التطبيق مباشرة:</p>
    <a href="/">الدخول إلى التطبيق والبدء بالاستخدام 🚀</a>
    <p style="font-size: 0.8rem; color: #8c6a56; margin-top: 1.25rem;">جاري تحويلك تلقائياً إلى الصفحة الرئيسية...</p>
  </div>
</body>
</html>`);
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED', message: 'Only POST is supported' }));
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      error: 'CONFIG_ERROR',
      message: 'GEMINI_API_KEY is not set in .env or environment variables.'
    }));
    return;
  }

  // Read body
  let rawBody = '';
  req.on('data', chunk => { rawBody += chunk; });
  req.on('end', async () => {
    try {
      const body = JSON.parse(rawBody || '{}');
      const userRequest = body.request || body.prompt || body.message || '';
      const studentSchedule = body.schedule || {};

      if (!userRequest.trim()) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'BAD_REQUEST', message: 'Request text is required.' }));
        return;
      }

      const userContent = `Student's Schedule & Context (JSON):
${JSON.stringify(studentSchedule, null, 2)}

Student Request:
${userRequest}

Remember:
Reply ONLY with valid JSON in this exact structure:
{
  "tasks": [
    {
      "title": "Task title (in the language of the student's request)",
      "day": "YYYY-MM-DD",
      "start_time": "HH:MM",
      "duration_minutes": 60,
      "subject": "Subject name"
    }
  ]
}`;

      const payload = {
        system_instruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents: [
          { role: 'user', parts: [{ text: userContent }] }
        ],
        generationConfig: {
          responseMimeType: 'application/json'
        }
      };

      let lastStatus = 500;
      let lastError = null;

      // Dynamically discover models supported by this API key, or use known candidates
      const candidateModels = await getAvailableModels(apiKey);

      for (const model of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        console.log(`[AI Proxy] Trying model: ${model}...`);

        let retryCount = 2;
        for (let attempt = 0; attempt <= retryCount; attempt++) {
          try {
            const geminiRes = await fetch(endpoint, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
              },
              body: JSON.stringify(payload),
            });

            lastStatus = geminiRes.status;

            // Success!
            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
              console.log(`[AI Proxy] Succeeded with model: ${model}`);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ rawText, model }));
              return;
            }

            // 503: retry current model with backoff
            if (geminiRes.status === 503 && attempt < retryCount) {
              await sleep(1000 * Math.pow(2, attempt));
              continue;
            }

            // 429: Rate limit on this model - break to try next model in candidate chain
            if (geminiRes.status === 429) {
              console.warn(`[AI Proxy] Rate limit (429) on ${model}, falling back to next model...`);
              lastError = 'RATE_LIMIT_EXCEEDED';
              break;
            }

            // 404 or other non-ok: Model deprecated/not supported - break to try next model
            const errText = await geminiRes.text();
            console.warn(`[AI Proxy] Model ${model} returned HTTP ${geminiRes.status}:`, errText);
            lastError = errText;
            break;
          } catch (err) {
            console.warn(`[AI Proxy] Fetch error on model ${model}:`, err.message);
            lastError = err.message;
            if (attempt < retryCount) {
              await sleep(1000 * Math.pow(2, attempt));
              continue;
            }
          }
        }
      }

      if (lastStatus === 429 || lastError === 'RATE_LIMIT_EXCEEDED') {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests right now, please try again in a minute'
        }));
      } else {
        res.writeHead(lastStatus || 500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'PROXY_REQUEST_FAILED',
          message: lastError || 'All AI candidate models failed. Please try again.'
        }));
      }
    } catch (parseErr) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'INVALID_JSON', message: parseErr.message }));
    }
  });
}

// ── Static File Server ─────────────────────────────────────────────────────
function serveStaticFile(req, res) {
  let reqPath = decodeURI(req.url.split('?')[0]);
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  const filePath = path.join(__dirname, reqPath);

  // Security: prevent path traversal
  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });
}

// ── Create Server ──────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/generate')) {
    handleApiGenerate(req, res);
  } else {
    serveStaticFile(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`\n StudyFlow server running at: http://localhost:${PORT}`);
  console.log(` AI Proxy active on endpoint: http://localhost:${PORT}/api/generate\n`);
});

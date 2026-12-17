/**
 * StudyFlow – Local Development Server (Zero-Dependency Node.js)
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

const KNOWN_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

const EXCLUDED_MODEL_PARTS = [
  '-image',
  '-tts',
  'embedding',
  'aqa',
  '-live',
  'computer-use',
  'deep-research',
  'veo',
  'lyria',
  'robotics',
  'transcribe',
  'customtools',
];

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
          .map(m => typeof m.name === 'string' ? m.name.replace(/^models\//, '') : '')
          .filter(name => name.startsWith('gemini-') && !EXCLUDED_MODEL_PARTS.some(bad => name.includes(bad)));

        if (supported.length) {
          supported.sort((a, b) => Number(!a.includes('flash')) - Number(!b.includes('flash')));
          const candidates = [...new Set([...supported, ...KNOWN_MODELS])].slice(0, 5);
          cachedDiscoveredModels = candidates;
          lastDiscoveryTime = now;
          return candidates;
        }
      }
    }
  } catch (err) {
    console.warn('[AI Proxy] Model discovery error:', err.message);
  }

  return KNOWN_MODELS;
}

const SYSTEM_PROMPT =
  "You are a study planner for a student. Classify explicitly scheduled exams as exams, and study sessions, revision, homework, reminders, and other actions as tasks. Never add an exam itself as a task. If the student mentions an exam and asks for preparation or a study plan, include the exam in exams and create the preparation sessions as tasks. Reply ONLY with valid JSON in the required format. Do not overlap tasks with school hours, hobbies, exams, or existing tasks. Keep daily study load realistic and include breaks. Write titles in the same language as the student's request.";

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

const PUBLIC_EXTENSIONS = new Set(['.html', '.js', '.json', '.css', '.svg', '.png', '.ico', '.webmanifest']);

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Handle /api/generate ───────────────────────────────────────────────────
async function handleApiGenerate(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
  const requestOrigin = req.headers.origin || '';
  const corsOrigin = (allowedOrigin === '*' || allowedOrigin === requestOrigin)
    ? (requestOrigin || allowedOrigin)
    : allowedOrigin;

  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>StudyFlow AI</title><meta http-equiv="refresh" content="2; url=/"></head><body><h2>StudyFlow AI Proxy Active</h2></body></html>`);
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
      message: 'AI service not configured.'
    }));
    return;
  }

  let rawBody = '';
  let bodySize = 0;
  const MAX_BODY_SIZE = 1 * 1024 * 1024; // 1MB

  req.on('data', chunk => {
    bodySize += chunk.length;
    if (bodySize > MAX_BODY_SIZE) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds 1MB limit.' }));
      req.destroy();
      return;
    }
    rawBody += chunk;
  });

  req.on('end', async () => {
    if (res.writableEnded) return;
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
Reply ONLY with valid JSON in this exact structure (either array may be empty):
{
  "tasks": [
    {
      "title": "Task title (in the language of the student's request)",
      "day": "YYYY-MM-DD",
      "start_time": "HH:MM",
      "duration_minutes": 60,
      "subject": "Subject name"
    }
  ],
  "exams": [
    {
      "title": "Exam title",
      "subject": "Subject name",
      "date": "YYYY-MM-DD",
      "time": "HH:MM or empty string if unknown",
      "location": "Location or empty string",
      "importance": 1,
      "notes": "Optional notes"
    }
  ]
}`;

      const payload = {
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: { responseMimeType: 'application/json' }
      };

      let lastStatus = 500;
      let lastError = null;
      const candidateModels = await getAvailableModels(apiKey);

      for (const model of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        let retryCount = 2;
        for (let attempt = 0; attempt <= retryCount; attempt++) {
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 25000); // 25s timeout

            const geminiRes = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify(payload),
              signal: controller.signal,
            });
            clearTimeout(timeoutId);

            lastStatus = geminiRes.status;

            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ rawText, model }));
              return;
            }

            if (geminiRes.status === 503 && attempt < retryCount) {
              await sleep(800 * Math.pow(2, attempt));
              continue;
            }
            if (geminiRes.status === 429) {
              lastError = 'RATE_LIMIT_EXCEEDED';
              break;
            }
            const errBody = await geminiRes.text().catch(() => '');
            lastError = errBody ? errBody.slice(0, 200) : `HTTP ${geminiRes.status}`;
            break;
          } catch (err) {
            lastError = err.message;
            if (attempt < retryCount) {
              await sleep(800 * Math.pow(2, attempt));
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
        return;
      }

      res.writeHead(lastStatus || 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'PROXY_REQUEST_FAILED',
        message: lastError || 'The AI service encountered an error. Please try again later.'
      }));
    } catch (parseErr) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'INVALID_JSON', message: 'Malformed JSON body.' }));
    }
  });
}

// ── Static File Server with Allowlist & Path Traversal Protection ─────────
function serveStaticFile(req, res) {
  const resolvedBase = path.resolve(__dirname);
  let resolvedTarget;

  try {
    let reqPath = decodeURI(req.url.split('?')[0]);
    if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

    const cleanPath = reqPath.replace(/^[/\\]+/, '');
    resolvedTarget = path.resolve(resolvedBase, cleanPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('400 Bad Request');
    return;
  }

  if (!resolvedTarget.toLowerCase().startsWith(resolvedBase.toLowerCase()) || !fs.existsSync(resolvedTarget)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
    return;
  }

  const ext = path.extname(resolvedTarget).toLowerCase();
  const rel = path.relative(resolvedBase, resolvedTarget).split(path.sep).join('/').toLowerCase();

  // Positive allowlist: only known public assets are ever served.
  const ALLOWED_FILES = new Set(['index.html', 'manifest.json', 'sw.js']);
  const ALLOWED_DIRS = ['js/', 'icons/', 'css/'];
  const isAllowedPath =
    ALLOWED_FILES.has(rel) || ALLOWED_DIRS.some(dir => rel.startsWith(dir));

  if (!isAllowedPath || !PUBLIC_EXTENSIONS.has(ext)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  fs.stat(resolvedTarget, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(resolvedTarget).pipe(res);
  });
}

// ── Create Server ──────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  // Security headers on all responses
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https:;");

  const urlObj = new URL(req.url, 'http://localhost');
  if (urlObj.pathname === '/api/generate') {
    handleApiGenerate(req, res);
  } else {
    serveStaticFile(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`\n StudyFlow server running at: http://localhost:${PORT}`);
  console.log(` AI Proxy active on endpoint: http://localhost:${PORT}/api/generate\n`);
});

/**
 * StudyFlow - AI Study Assistant Serverless Proxy (Vercel / Node.js)
 * 
 * Secure proxy to call Google Gemini API with GEMINI_API_KEY environment variable.
 * API key is NEVER exposed to client code.
 * 
 * Endpoint: /api/generate
 * Method: POST
 */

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

async function getAvailableModels(apiKey) {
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
          return [...new Set([...supported, ...KNOWN_MODELS])].slice(0, 5);
        }
      }
    }
  } catch (err) {
    console.warn('[AI Proxy] Model discovery error:', err.message);
  }
  return KNOWN_MODELS;
}

// System prompt as specified in requirements
const SYSTEM_PROMPT =
  "You are a study planner for a student. Classify explicitly scheduled exams as exams, and study sessions, revision, homework, reminders, and other actions as tasks. Never add an exam itself as a task. If the student mentions an exam and asks for preparation or a study plan, include the exam in exams and create the preparation sessions as tasks. Reply ONLY with valid JSON in the required format. Do not overlap tasks with school hours, hobbies, exams, or existing tasks. Keep daily study load realistic and include breaks. Write titles in the same language as the student's request.";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export default async function handler(req, res) {
  // 1. CORS Configuration (restrict to site's domain if ALLOWED_ORIGIN is specified)
  const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
  const requestOrigin = req.headers.origin || '';

  const corsOrigin = (allowedOrigin === '*' || allowedOrigin === requestOrigin)
    ? (requestOrigin || allowedOrigin)
    : allowedOrigin;

  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');

  // Handle preflight OPTIONS
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Handle GET by redirecting to home page
  if (req.method === 'GET') {
    return res.redirect(302, '/');
  }

  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'METHOD_NOT_ALLOWED',
      message: 'Only POST requests are allowed.'
    });
  }

  // Check CORS origin if strict domain is set
  if (allowedOrigin !== '*' && requestOrigin && requestOrigin !== allowedOrigin) {
    return res.status(403).json({
      error: 'CORS_FORBIDDEN',
      message: 'Requests from this origin are not allowed.'
    });
  }

  // 2. Validate API Key from environment variable
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('[AI Proxy] GEMINI_API_KEY environment variable is missing.');
    return res.status(500).json({
      error: 'CONFIG_ERROR',
      message: 'Server configuration error: GEMINI_API_KEY is not configured on the server.'
    });
  }

  // 3. Extract request payload
  const body = req.body || {};
  if (JSON.stringify(body).length > 1_000_000) {
    return res.status(413).json({
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds 1MB limit.'
    });
  }
  const userRequest = body.request || body.prompt || body.message || '';
  const studentSchedule = body.schedule || {};

  if (!userRequest.trim()) {
    return res.status(400).json({
      error: 'BAD_REQUEST',
      message: 'Request text is required.'
    });
  }

  // 4. Build prompt containing student schedule context and user request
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

  const geminiPayload = {
    system_instruction: {
      parts: [
        { text: SYSTEM_PROMPT }
      ]
    },
    contents: [
      {
        role: 'user',
        parts: [
          { text: userContent }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: 'application/json'
    }
  };

  // 5. Call Gemini API across candidate models with automatic fallback
  let lastStatus = 500;
  let lastErrorData = null;

  const candidateModels = await getAvailableModels(apiKey);

  for (const model of candidateModels) {
    const endpointUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const maxRetries = 2;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);
        let response;
        try {
          response = await fetch(endpointUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(geminiPayload),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }

        lastStatus = response.status;

        // Success!
        if (response.ok) {
          const resultData = await response.json();
          const rawText = resultData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          return res.status(200).json({
            rawText,
            model,
          });
        }

        // 503: retry with backoff
        if (response.status === 503 && attempt < maxRetries) {
          const backoffMs = 1000 * Math.pow(2, attempt);
          await sleep(backoffMs);
          continue;
        }

        // 429: Rate limit on this model - break to fallback to next candidate model
        if (response.status === 429) {
          console.warn(`[AI Proxy] Rate limit (429) on ${model}, falling back to next model...`);
          lastErrorData = 'RATE_LIMIT_EXCEEDED';
          break;
        }

        // 404 or other non-ok: Model deprecated/not available - break to next model
        const errorText = await response.text();
        console.warn(`[AI Proxy] Model ${model} returned HTTP ${response.status}:`, errorText);
        lastErrorData = errorText;
        break;
      } catch (err) {
        lastErrorData = err.message;
        if (attempt < maxRetries) {
          await sleep(1000 * Math.pow(2, attempt));
          continue;
        }
      }
    }
  }

  if (lastStatus === 429 || lastErrorData === 'RATE_LIMIT_EXCEEDED') {
    return res.status(429).json({
      error: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests right now, please try again in a minute'
    });
  }

  return res.status(lastStatus || 500).json({
    error: 'PROXY_REQUEST_FAILED',
    message: 'The AI service encountered an error. Please try again later.'
  });
}

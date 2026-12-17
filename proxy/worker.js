/**
 * StudyFlow - AI Study Assistant Cloudflare Worker Proxy
 * 
 * Secure proxy to call Google Gemini API with env.GEMINI_API_KEY.
 * Set GEMINI_API_KEY in Cloudflare Worker Settings > Variables & Secrets.
 * 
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

export default {
  async fetch(request, env, ctx) {
    // 1. CORS Configuration
    const allowedOrigin = env.ALLOWED_ORIGIN || '*';
    const requestOrigin = request.headers.get('Origin') || '';

    const corsOrigin = (allowedOrigin === '*' || allowedOrigin === requestOrigin)
      ? (requestOrigin || allowedOrigin)
      : allowedOrigin;

    const corsHeaders = {
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    };

    // Handle preflight OPTIONS
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    // Only allow POST
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED', message: 'Only POST allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    // Verify Origin if strict domain is specified
    if (allowedOrigin !== '*' && requestOrigin && requestOrigin !== allowedOrigin) {
      return new Response(JSON.stringify({ error: 'CORS_FORBIDDEN', message: 'Requests from this origin are not allowed.' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    // 2. Validate API Key from environment variable
    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({
        error: 'CONFIG_ERROR',
        message: 'GEMINI_API_KEY secret is not configured in Worker environment variables.'
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    // 3. Extract request payload
    let body = {};
    try {
      body = await request.json();
    } catch (e) {
      return new Response(JSON.stringify({ error: 'BAD_REQUEST', message: 'Invalid JSON payload' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    const userRequest = body.request || body.prompt || body.message || '';
    const studentSchedule = body.schedule || {};

    if (JSON.stringify(body).length > 1_000_000) {
      return new Response(JSON.stringify({ error: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds 1MB limit.' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    if (!userRequest.trim()) {
      return new Response(JSON.stringify({ error: 'BAD_REQUEST', message: 'Request text is required.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    // 4. Construct Prompt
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
        parts: [{ text: SYSTEM_PROMPT }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userContent }]
        }
      ],
      generationConfig: {
        responseMimeType: 'application/json'
      }
    };

    // 5. Call Gemini API across candidate models with automatic fallback
    let lastStatus = 500;
    let lastError = null;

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
            return new Response(JSON.stringify({ rawText, model }), {
              status: 200,
              headers: { 'Content-Type': 'application/json', ...corsHeaders },
            });
          }

          // 503: retry with backoff
          if (response.status === 503 && attempt < maxRetries) {
            const backoffMs = 1000 * Math.pow(2, attempt);
            await sleep(backoffMs);
            continue;
          }

          // 429: Rate limit on this model - break to try next model
          if (response.status === 429) {
            lastError = 'RATE_LIMIT_EXCEEDED';
            break;
          }

          // 404 or other non-ok: Model deprecated/not available - break to next model
          const errText = await response.text();
          lastError = errText;
          break;
        } catch (err) {
          lastError = err.message;
          if (attempt < maxRetries) {
            await sleep(1000 * Math.pow(2, attempt));
            continue;
          }
        }
      }
    }

    if (lastStatus === 429 || lastError === 'RATE_LIMIT_EXCEEDED') {
      return new Response(JSON.stringify({
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests right now, please try again in a minute'
      }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    return new Response(JSON.stringify({
      error: 'PROXY_REQUEST_FAILED',
      message: 'The AI service encountered an error. Please try again later.'
    }), {
      status: lastStatus || 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    });
  }
};

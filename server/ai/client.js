import 'dotenv/config';

const providers = {
  gemini: {
    cooldownUntil: 0,
    lastRequest: 0,
    interval: 4500
  },

  groq: {
    cooldownUntil: 0,
    lastRequest: 0,
    interval: 6500
  }
};

function geminiConfigured() {
  return Boolean(
    process.env.GEMINI_API_KEY &&
    process.env.GEMINI_MODEL &&
    process.env.GEMINI_BASE_URL
  );
}

function groqConfigured() {
  return Boolean(
    process.env.LLM_API_KEY &&
    process.env.LLM_MODEL &&
    process.env.LLM_BASE_URL
  );
}

export function isAIConfigured() {
  return geminiConfigured() || groqConfigured();
}

function providerAvailable(name) {
  const provider = providers[name];
  const now = Date.now();

  return (
    now >= provider.cooldownUntil &&
    now - provider.lastRequest >= provider.interval
  );
}

async function checkResponse(response) {
  if (!response.ok) {
    const error = new Error(
      'AI provider returned HTTP ' + response.status
    );

    error.status = response.status;

    const retryAfter = response.headers.get('retry-after');

    if (retryAfter) {
      const seconds = Number(retryAfter);

      error.retryAfterMs = Number.isFinite(seconds)
        ? seconds * 1000
        : Math.max(0, Date.parse(retryAfter) - Date.now());
    }

    throw error;
  }

  return response.json();
}

async function callGemini(system, input, timeoutMs) {
  const base = process.env.GEMINI_BASE_URL
    .replace(/\/+$/, '');

  const model = process.env.GEMINI_MODEL;

  const response = await fetch(
    `${base}/models/${model}:generateContent`,
    {
      method: 'POST',

      headers: {
        'x-goog-api-key': process.env.GEMINI_API_KEY,
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: system }]
        },

        contents: [
          {
            role: 'user',
            parts: [
              {
                text: JSON.stringify(input)
              }
            ]
          }
        ],

        generationConfig: {
          temperature: 0,
          maxOutputTokens: 1024
        }
      }),

      signal: AbortSignal.timeout(timeoutMs)
    }
  );

  const data = await checkResponse(response);

  const candidate = data.candidates?.[0];

  if (candidate?.finishReason !== 'STOP') {
    throw new Error(
      'Incomplete Gemini response: ' +
      (candidate?.finishReason || 'unknown')
    );
  }

  const result = candidate.content?.parts
    ?.filter(part => part.thought !== true)
    .map(part => part.text || '')
    .join('')
    .trim();

  if (!result) {
    throw new Error('Empty Gemini response');
  }

  return result;
}

async function callGroq(system, input, timeoutMs) {
  const base = process.env.LLM_BASE_URL
    .replace(/\/+$/, '');

  const response = await fetch(
    `${base}/chat/completions`,
    {
      method: 'POST',

      headers: {
        Authorization:
          'Bearer ' + process.env.LLM_API_KEY,

        'Content-Type': 'application/json'
      },

      body: JSON.stringify({
        model: process.env.LLM_MODEL,
        temperature: 0,
        max_completion_tokens: 512,

        messages: [
          {
            role: 'system',
            content: system
          },
          {
            role: 'user',
            content: JSON.stringify(input)
          }
        ]
      }),

      signal: AbortSignal.timeout(timeoutMs)
    }
  );

  const data = await checkResponse(response);

  const choice = data.choices?.[0];

  if (choice?.finish_reason !== 'stop') {
    throw new Error('Incomplete Groq response');
  }

  const result = choice.message?.content?.trim();

  if (!result) {
    throw new Error('Empty Groq response');
  }

  return result;
}

function handleFailure(name, error) {
  const provider = providers[name];

  if (error.status === 429) {
    provider.cooldownUntil = Date.now() + Math.max(
      60000,
      error.retryAfterMs || 0
    );
  } else if (
    error.status === 401 ||
    error.status === 403
  ) {
    provider.cooldownUntil =
      Date.now() + 600000;
  } else {
    provider.cooldownUntil =
      Date.now() + 15000;
  }

  console.warn(
    `[AI] ${name} failed: ${error.message}`
  );
}

export async function askLLM(
  system,
  input,
  {
    timeoutMs = 20000,
    retries = 1,
    purpose = 'general'
  } = {}
) {
  if (!isAIConfigured()) {
    throw new Error('AI provider is not configured');
  }

  const order = purpose === 'commentary'
    ? ['groq', 'gemini']
    : ['gemini', 'groq'];

  const deadline = Date.now() + timeoutMs;

  let lastError;

  const maxAttempts = Math.min(
    2,
    Math.max(1, retries + 1)
  );

  let attempts = 0;

  for (const name of order) {
    if (attempts >= maxAttempts) break;

    const configured = name === 'gemini'
      ? geminiConfigured()
      : groqConfigured();

    if (!configured || !providerAvailable(name)) {
      continue;
    }

    const remaining = deadline - Date.now();

    if (remaining < 1000) break;

    providers[name].lastRequest = Date.now();

    attempts++;

    const started = performance.now();

    try {
      const requestTimeout = Math.min(
        remaining,
        10000
      );

      const result = name === 'gemini'
        ? await callGemini(
            system,
            input,
            requestTimeout
          )
        : await callGroq(
            system,
            input,
            requestTimeout
          );

      console.log(
        `[AI] ${name} | ${purpose} | ` +
        `${Math.round(performance.now() - started)}ms`
      );

      return result;

    } catch (error) {
      lastError = error;

      handleFailure(name, error);
    }
  }

  if (lastError) {
    throw lastError;
  }

  const error = new Error(
    'AI providers temporarily unavailable'
  );

  error.status = 503;

  throw error;
}
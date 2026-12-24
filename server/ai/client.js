import 'dotenv/config';

export function isAIConfigured() {
  return Boolean(
    process.env.LLM_API_KEY &&
    process.env.LLM_MODEL &&
    process.env.LLM_BASE_URL
  );
}

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function getRetryDelay(headers) {
  const value = headers.get('retry-after');

  if (!value) {
    return 30000;
  }

  const seconds = Number(value);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const date = Date.parse(value);

  if (Number.isFinite(date)) {
    return Math.max(
      0,
      date - Date.now()
    );
  }

  return 30000;
}

export async function askLLM(
  system,
  input,
  {
    timeoutMs = 20000,
    retries = 1,
    maxCompletionTokens = 512
  } = {}
) {
  if (!isAIConfigured()) {
    throw new Error(
      'AI provider is not configured'
    );
  }

  const baseURL = process.env.LLM_BASE_URL
    .replace(/\/$/, '');

  for (
    let attempt = 0;
    attempt <= retries;
    attempt++
  ) {

    try {
      const response = await fetch(
        baseURL + '/chat/completions',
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

            max_completion_tokens:
              maxCompletionTokens,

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

      if (!response.ok) {
        const error = new Error(
          'AI provider returned HTTP ' +
          response.status
        );

        error.status = response.status;

        if (response.status === 429) {

          error.retryAfterMs = getRetryDelay(
            response.headers
          );

          error.remainingRequests =
            response.headers.get(
              'x-ratelimit-remaining-requests'
            );

          error.remainingTokens =
            response.headers.get(
              'x-ratelimit-remaining-tokens'
            );
        }

        throw error;
      }

      const data = await response.json();

      const result =
        data.choices?.[0]?.message?.content;

      if (
        typeof result !== 'string' ||
        !result.trim()
      ) {
        throw new Error('Empty AI response');
      }

      return result.trim();

    } catch (error) {

      const retryable =
        error.name === 'TimeoutError' ||
        error.name === 'AbortError' ||
        error instanceof TypeError ||
        [502, 503, 504].includes(error.status);

      if (!retryable || attempt === retries) {
        throw error;
      }

      const delay =
        1000 * Math.pow(2, attempt);

      console.warn(
        `Temporary AI failure. Retrying in ${delay}ms`
      );

      await sleep(delay);
    }
  }
}
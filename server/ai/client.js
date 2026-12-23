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

export async function askLLM(
  system,
  input,
  {
    timeoutMs = 20000,
    retries = 1
  } = {}
) {
  if (!isAIConfigured()) {
    throw new Error('AI provider is not configured');
  }

  for (let attempt = 0; attempt <= retries; attempt++) {

    try {

      const response = await fetch(
        process.env.LLM_BASE_URL + '/chat/completions',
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

      if (!response.ok) {

        const error = new Error(
          'AI provider returned HTTP ' + response.status
        );

        error.status = response.status;

        throw error;
      }

      const data = await response.json();

      const result = data.choices?.[0]?.message?.content;

      if (!result) {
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

      console.warn(
        'Temporary AI failure. Retrying once...'
      );

      await sleep(1000);
    }
  }
}
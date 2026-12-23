export async function api<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {

  const response = await fetch('/api' + path, {
    ...options,

    headers: {
      'Content-Type': 'application/json',
      ...(token && {
        Authorization: `Bearer ${token}`
      }),
      ...options.headers
    },

    signal: options.signal ?? AbortSignal.timeout(30000)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || 'Something went wrong'
    );
  }

  return data as T;
}
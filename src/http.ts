export type FetchLike = typeof fetch;

export async function getJson(
  url: string,
  init: RequestInit,
  fetchImpl: FetchLike,
  delay: (ms: number) => Promise<void> = sleep,
): Promise<{ json: unknown; headers: Headers }> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetchImpl(url, init);
    if (response.status === 403 || response.status === 429 || response.status >= 500) {
      lastError = new Error(`HTTP ${response.status} for ${url}`);
      await delay(retryDelay(response, attempt));
      continue;
    }
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} for ${url}: ${text.slice(0, 180)}`);
    }
    return { json: text ? JSON.parse(text) as unknown : null, headers: response.headers };
  }
  throw lastError ?? new Error(`Request failed for ${url}`);
}

export async function postJson(
  url: string,
  body: unknown,
  init: RequestInit,
  fetchImpl: FetchLike,
  delay: (ms: number) => Promise<void> = sleep,
): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  const { json } = await getJson(url, { ...init, method: "POST", headers, body: JSON.stringify(body) }, fetchImpl, delay);
  return json;
}

function retryDelay(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  const seconds = header ? Number(header) : NaN;
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 20_000);
  return Math.min(1000 * 2 ** attempt, 8_000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET with a timeout and exponential backoff. Client errors other than 429 fail immediately. */
export async function fetchRetry(url: string, timeout = 20_000, attempts = 4): Promise<Response> {
  for (let i = 1; ; i++) {
    let problem: string;
    let permanent = false;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (res.ok) return res;
      problem = `HTTP ${res.status}`;
      permanent = res.status < 500 && res.status !== 429;
    } catch (err) {
      problem = err instanceof Error ? err.message : String(err);
    }
    if (permanent || i >= attempts) throw new Error(`${problem} for ${url}`);
    await sleep(1000 * 2 ** (i - 1));
  }
}

/** Runs `fn` over items a few at a time, keeping order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

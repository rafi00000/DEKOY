export function getBackendApiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim() || process.env.API_URL?.trim() || "";
  return url.replace(/\/+$/, "");
}

export function isBackendApiConfigured(): boolean {
  return Boolean(getBackendApiUrl());
}

/**
 * Safe bounded-timeout GET helper with a single retry on transient network/5xx errors.
 * Never use for non-idempotent write mutations (POST/PATCH/DELETE).
 */
export async function fetchBackendRead(
  url: string,
  init: RequestInit & { next?: { tags?: string[]; revalidate?: number } } = {},
  timeoutMs = 10_000
): Promise<Response> {
  const attempt = () =>
    fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
    });

  try {
    const first = await attempt();
    if (first.status >= 500) {
      return await attempt();
    }
    return first;
  } catch {
    return await attempt();
  }
}

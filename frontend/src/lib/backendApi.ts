export function getBackendApiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim() || process.env.API_URL?.trim() || "";
  return url.replace(/\/+$/, "");
}

export function isBackendApiConfigured(): boolean {
  return Boolean(getBackendApiUrl());
}

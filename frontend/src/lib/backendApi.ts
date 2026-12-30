export function getBackendApiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL || process.env.API_URL || "";
  return url.trim().replace(/\/$/, "");
}

export function isBackendApiConfigured(): boolean {
  return Boolean(getBackendApiUrl());
}

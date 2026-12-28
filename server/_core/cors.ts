import { ENV } from "./env";

function extractOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function isAllowedCorsOrigin(origin: string, env: Record<string, string | undefined> = process.env): boolean {
  const normalized = extractOrigin(origin);
  if (!normalized) return false;

  const allowlist = new Set<string>(
    [
      ...(env.ALLOWED_ORIGINS ?? "").split(",").map((item) => item.trim()),
      env.PAYMENT_RETURN_URL,
      env.EXPO_WEB_PREVIEW_URL,
      env.EXPO_PACKAGER_PROXY_URL,
    ]
      .map(extractOrigin)
      .filter((item): item is string => Boolean(item)),
  );

  if (allowlist.has(normalized)) return true;

  const isProd = (env.NODE_ENV ?? (ENV.isProduction ? "production" : "development")) === "production";
  if (!isProd) {
    try {
      const parsed = new URL(normalized);
      if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

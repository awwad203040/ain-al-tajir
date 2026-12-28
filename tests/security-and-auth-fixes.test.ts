import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  },
}));

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: { OS: "android" },
}));

vi.mock("@/constants/oauth", () => ({
  SESSION_TOKEN_KEY: "app_session_token",
  USER_INFO_KEY: "manus-runtime-user-info",
}));

import { isAllowedCorsOrigin } from "../server/_core/cors";
import { hashPassword, verifyPassword } from "../server/_core/password";
import { sdk } from "../server/_core/sdk";
import { isSafeStorageKey } from "../server/_core/storageProxy";
import { resolvePaymentBaseUrl } from "../server/payments/stripe";
import { isLocalTrialPayloadActive, isOfflineLocalUser } from "../lib/local-account";

describe("security, auth, and payment fixes", () => {
  afterEach(() => {
    delete process.env.JWT_SECRET;
  });

  it("hashes and verifies passwords securely with unique per-password salts", async () => {
    await expect(hashPassword("short")).rejects.toThrow();

    const hashA = await hashPassword("StrongPass#2026");
    const hashB = await hashPassword("StrongPass#2026");
    expect(hashA).not.toBe(hashB);
    expect(await verifyPassword("StrongPass#2026", hashA)).toBe(true);
    expect(await verifyPassword("WrongPass#2026", hashA)).toBe(false);
    expect(await verifyPassword("StrongPass#2026", null)).toBe(false);
    expect(await verifyPassword("StrongPass#2026", "corrupted-hash")).toBe(false);
  });

  it("enforces an explicit CORS origin allowlist and blocks arbitrary origins", () => {
    const prodEnv = {
      NODE_ENV: "production",
      ALLOWED_ORIGINS: "https://app.ainaltajir.sa, https://admin.ainaltajir.sa",
      PAYMENT_RETURN_URL: "https://pay.ainaltajir.sa/payment/return",
    };

    expect(isAllowedCorsOrigin("https://app.ainaltajir.sa", prodEnv)).toBe(true);
    expect(isAllowedCorsOrigin("https://pay.ainaltajir.sa", prodEnv)).toBe(true);
    expect(isAllowedCorsOrigin("https://evil.example.com", prodEnv)).toBe(false);
    expect(isAllowedCorsOrigin("http://localhost:8081", prodEnv)).toBe(false);

    const devEnv = { NODE_ENV: "development" };
    expect(isAllowedCorsOrigin("http://localhost:8081", devEnv)).toBe(true);
    expect(isAllowedCorsOrigin("https://evil.example.com", devEnv)).toBe(false);
  });

  it("blocks path traversal and malformed keys in storageProxy", () => {
    expect(isSafeStorageKey("uploads/invoice-2026.pdf")).toBe(true);
    expect(isSafeStorageKey("../secrets.env")).toBe(false);
    expect(isSafeStorageKey("uploads/../../etc/passwd")).toBe(false);
    expect(isSafeStorageKey("/leading/slash.png")).toBe(false);
    expect(isSafeStorageKey("bad\\path.png")).toBe(false);
    expect(isSafeStorageKey("")).toBe(false);
  });

  it("normalizes PAYMENT_RETURN_URL to the app origin for Stripe redirects", () => {
    expect(resolvePaymentBaseUrl("https://ainaltajir.sa/payment/return")).toBe("https://ainaltajir.sa");
    expect(resolvePaymentBaseUrl("https://ainaltajir.sa/")).toBe("https://ainaltajir.sa");
  });

  it("rejects empty JWT_SECRET and verifies sessions even with empty display names", async () => {
    delete process.env.JWT_SECRET;
    await expect(sdk.createSessionToken("local_user_1")).rejects.toThrow("JWT_SECRET");

    process.env.JWT_SECRET = "test-secret-with-more-than-32-characters-123456";
    const token = await sdk.createSessionToken("local_user_1", { name: "" });
    const session = await sdk.verifySession(token);
    expect(session).toEqual({
      openId: "local_user_1",
      appId: "ain-al-tajir",
      name: "",
    });
  });

  it("fails closed on missing, invalid, or expired local trial payloads and scopes offline users strictly", () => {
    const now = Date.parse("2026-12-28T00:00:00Z");
    expect(isLocalTrialPayloadActive(null, now)).toBe(false);
    expect(isLocalTrialPayloadActive(undefined, now)).toBe(false);
    expect(isLocalTrialPayloadActive("not-json", now)).toBe(false);
    expect(isLocalTrialPayloadActive(JSON.stringify({ active: false, trialEndsAt: "2027-01-01T00:00:00Z" }), now)).toBe(false);
    expect(isLocalTrialPayloadActive(JSON.stringify({ active: true, trialEndsAt: "2026-12-27T23:59:59Z" }), now)).toBe(false);
    expect(isLocalTrialPayloadActive(JSON.stringify({ active: true, trialEndsAt: "2027-01-04T00:00:00Z" }), now)).toBe(true);

    expect(isOfflineLocalUser({ loginMethod: "demo" })).toBe(true);
    expect(isOfflineLocalUser({ loginMethod: "local" })).toBe(true);
    expect(isOfflineLocalUser({ loginMethod: "email" })).toBe(false);
    expect(isOfflineLocalUser({ loginMethod: "google" })).toBe(false);
    expect(isOfflineLocalUser(null)).toBe(false);
  });
});

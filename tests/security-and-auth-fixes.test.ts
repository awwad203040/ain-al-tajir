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
  SESSION_TOKEN_KEY: "ain_altajir_session_token",
  USER_INFO_KEY: "ain_altajir_user_info",
}));

import { isAllowedCorsOrigin } from "../server/_core/cors";
import type { TrpcContext } from "../server/_core/context";
import { resolveLlmConfig } from "../server/_core/llm";
import { notifyOwner } from "../server/_core/notification";
import { hashPassword, verifyPassword } from "../server/_core/password";
import { sdk } from "../server/_core/sdk";
import { resolvePaymentBaseUrl } from "../server/payments/stripe";
import { appRouter } from "../server/routers";
import { isLocalTrialPayloadActive, isOfflineLocalUser } from "../lib/local-account";

describe("security, auth, standalone AI, and payment fixes", () => {
  afterEach(() => {
    delete process.env.JWT_SECRET;
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.LLM_API_URL;
    delete process.env.LLM_MODEL;
    delete process.env.OWNER_ALERT_WEBHOOK_URL;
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

  it("strips passwordHash from auth.me and validates current password in auth.changePassword", async () => {
    const hashed = await hashPassword("OriginalPass#2026");
    const baseCtx = (passwordHash: string | null): TrpcContext => ({
      user: {
        id: 42,
        openId: "local_test_user",
        name: "Test Merchant",
        email: "merchant@example.sa",
        passwordHash,
        loginMethod: "email",
        role: "user",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
      req: { protocol: "https", headers: {} } as TrpcContext["req"],
      res: {} as TrpcContext["res"],
    });

    const caller = appRouter.createCaller(baseCtx(hashed));
    const me = await caller.auth.me();
    expect(me).not.toBeNull();
    expect("passwordHash" in (me as Record<string, unknown>)).toBe(false);

    await expect(
      caller.auth.changePassword({ currentPassword: "WrongPassword1", newPassword: "NewStrongPass#2026" }),
    ).rejects.toThrow("Current password is incorrect");

    const oauthCaller = appRouter.createCaller(baseCtx(null));
    await expect(
      oauthCaller.auth.changePassword({ currentPassword: "AnyPassword1", newPassword: "NewStrongPass#2026" }),
    ).rejects.toThrow("Password login is not enabled");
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

  it("resolves direct OpenAI, Gemini, and custom AI providers without Manus/Forge", () => {
    expect(() => resolveLlmConfig({})).toThrow("OPENAI_API_KEY or GEMINI_API_KEY");

    const openai = resolveLlmConfig({ OPENAI_API_KEY: "sk-test-openai" });
    expect(openai.provider).toBe("openai");
    expect(openai.chatUrl).toBe("https://api.openai.com/v1/chat/completions");
    expect(openai.defaultModel).toBe("gpt-4o-mini");

    const gemini = resolveLlmConfig({ GEMINI_API_KEY: "AIza-test-gemini" });
    expect(gemini.provider).toBe("gemini");
    expect(gemini.chatUrl).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(gemini.defaultModel).toBe("gemini-2.5-flash");

    const custom = resolveLlmConfig({
      LLM_API_URL: "https://llm.ainaltajir.sa",
      OPENAI_API_KEY: "sk-custom",
      LLM_MODEL: "custom-model",
    });
    expect(custom.provider).toBe("custom");
    expect(custom.chatUrl).toBe("https://llm.ainaltajir.sa/v1/chat/completions");
    expect(custom.defaultModel).toBe("custom-model");
  });

  it("returns false cleanly from notifyOwner when no webhook is configured", async () => {
    expect(await notifyOwner({ title: "Test", content: "Body" })).toBe(false);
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

export const ENV = {
  appId: process.env.APP_ID ?? "ain-al-tajir",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  isProduction: process.env.NODE_ENV === "production",
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  llmApiUrl: process.env.LLM_API_URL ?? "",
  llmModel: process.env.LLM_MODEL ?? "",
  ownerAlertWebhookUrl: process.env.OWNER_ALERT_WEBHOOK_URL ?? "",
  stripeSecretKey: process.env.AIN_STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: process.env.AIN_STRIPE_WEBHOOK_SECRET ?? "",
  paymentReturnUrl: process.env.PAYMENT_RETURN_URL ?? "",
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin: string) => origin.trim())
    .filter(Boolean),
  partnerApiTestingEnabled: process.env.PARTNER_API_TESTING_ENABLED === "true",
  extraApiTestUrl: process.env.EXTRA_API_TEST_URL ?? "",
  jarirApiTestUrl: process.env.JARIR_API_TEST_URL ?? "",
};

export function assertProductionEnv() {
  if (!ENV.isProduction) return;
  if (!ENV.cookieSecret || ENV.cookieSecret.trim().length < 32) {
    throw new Error(
      "[Config] JWT_SECRET must be set to a strong secret (at least 32 characters) in production.",
    );
  }
}

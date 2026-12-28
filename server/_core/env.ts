export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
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

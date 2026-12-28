import { TRPCError } from "@trpc/server";
import { ENV } from "./env";

export type NotificationPayload = {
  title: string;
  content: string;
};

const TITLE_MAX_LENGTH = 1200;
const CONTENT_MAX_LENGTH = 20000;

const trimValue = (value: string): string => value.trim();
const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

function validatePayload(input: NotificationPayload): NotificationPayload {
  if (!isNonEmptyString(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required.",
    });
  }
  if (!isNonEmptyString(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required.",
    });
  }

  const title = trimValue(input.title);
  const content = trimValue(input.content);

  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`,
    });
  }

  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`,
    });
  }

  return { title, content };
}

/**
 * Dispatches an owner notification to an optional configured HTTPS webhook
 * (OWNER_ALERT_WEBHOOK_URL). Returns false cleanly when no webhook is configured.
 */
export async function notifyOwner(payload: NotificationPayload): Promise<boolean> {
  const { title, content } = validatePayload(payload);
  const webhookUrl = (process.env.OWNER_ALERT_WEBHOOK_URL ?? ENV.ownerAlertWebhookUrl).trim();

  if (!webhookUrl) {
    return false;
  }

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== "https:") {
      console.warn("[Notification] OWNER_ALERT_WEBHOOK_URL must use HTTPS.");
      return false;
    }

    const response = await fetch(parsed.toString(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, content, text: `${title}\n${content}` }),
    });

    if (!response.ok) {
      console.warn(`[Notification] Webhook failed (${response.status} ${response.statusText})`);
      return false;
    }

    return true;
  } catch (error) {
    console.warn("[Notification] Error delivering owner webhook:", error);
    return false;
  }
}

import { Resend } from "resend";
import { getRuntimeConfig } from "@/lib/config";

export interface NotificationMessage {
  userId: string;
  to: string;
  subject: string;
  body: string;
  dedupeKey: string;
}

export interface NotificationProvider {
  send(message: NotificationMessage): Promise<{ id: string; channel: string }>;
}

export class InAppNotificationProvider implements NotificationProvider {
  async send(message: NotificationMessage) {
    return { id: message.dedupeKey, channel: "in_app" };
  }
}

export class ResendNotificationProvider implements NotificationProvider {
  private readonly client: Resend;

  constructor(private readonly apiKey: string, private readonly from: string) {
    this.client = new Resend(apiKey);
  }

  async send(message: NotificationMessage) {
    const result = await this.client.emails.send({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.body,
      headers: { "X-Entity-Ref-ID": message.dedupeKey },
    });
    if (result.error) throw new Error(result.error.message);
    return { id: result.data?.id ?? message.dedupeKey, channel: "resend" };
  }
}

export function createNotificationProvider(): NotificationProvider {
  const config = getRuntimeConfig();
  if (config.NOTIFICATION_PROVIDER === "in_app") return new InAppNotificationProvider();
  if (!config.RESEND_API_KEY || !config.RESEND_FROM) {
    throw new Error("Resend remains disabled until RESEND_API_KEY and a verified RESEND_FROM are configured.");
  }
  return new ResendNotificationProvider(config.RESEND_API_KEY, config.RESEND_FROM);
}

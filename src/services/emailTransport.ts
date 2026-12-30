import type {
  ContactFormData,
  EmailJSConfig,
  EmailSendResult,
  EmailTransport,
} from "../domain/contact";

function extractErrorReason(error: unknown): string {
  if (typeof error === "object" && error !== null && "text" in error) {
    const textValue = Reflect.get(error, "text");
    if (typeof textValue === "string" && textValue.length > 0) {
      return textValue;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export class EmailJSTransport implements EmailTransport {
  private readonly config: EmailJSConfig;
  private initialized = false;

  constructor(options: { readonly config: EmailJSConfig }) {
    this.config = options.config;
  }

  async send(data: ContactFormData): Promise<EmailSendResult> {
    try {
      const { default: emailjs } = await import("@emailjs/browser");

      if (!this.initialized) {
        emailjs.init({ publicKey: this.config.publicKey });
        this.initialized = true;
      }

      const response = await emailjs.send(
        this.config.serviceId,
        this.config.templateId,
        {
          from_name: data.name,
          from_email: data.email,
          company: data.company,
          phone: data.phone,
          message: data.message,
        },
      );

      return {
        kind: "sent",
        statusText: response.text,
      };
    } catch (error: unknown) {
      return {
        kind: "failed",
        reason: extractErrorReason(error),
      };
    }
  }
}

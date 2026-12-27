import { emailJSConfig } from "../config/email";
import type {
  ContactFormData,
  EmailJSConfig,
  EmailResponse,
} from "../types/types";

export class EmailService {
  private config: EmailJSConfig = emailJSConfig;
  private initialized = false;

  constructor(config: EmailJSConfig) {
    this.config = config;
  }

  async sendEmail(formData: ContactFormData): Promise<EmailResponse> {
    try {
      const { default: emailjs } = await import("@emailjs/browser");

      if (!this.initialized) {
        emailjs.init({
          publicKey: this.config.publicKey,
        });
        this.initialized = true;
      }

      const templateParams = {
        from_name: formData.name,
        from_email: formData.email,
        company: formData.company,
        phone: formData.phone,
        message: formData.message,
      };

      const response = await emailjs.send(
        this.config.serviceId,
        this.config.templateId,
        templateParams,
      );

      return {
        success: true,
        message: "Email sent",
        response,
      };
    } catch (error: unknown) {
      console.error("Email send failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const emailjsError = error as { text?: string };

      return {
        success: false,
        message: `Email error: ${emailjsError.text || errorMessage}`,
        error,
      };
    }
  }
}

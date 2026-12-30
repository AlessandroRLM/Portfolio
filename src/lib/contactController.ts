import type {
  ContactFormData,
  ContactValidator,
  EmailTransport,
} from "../domain/contact";
import { t } from "./i18n";

export interface ContactControllerOptions {
  readonly form: HTMLFormElement;
  readonly submitButton: HTMLButtonElement;
  readonly messageEl: HTMLElement;
  readonly validator: ContactValidator;
  readonly transport: EmailTransport;
}

function readFormField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export class ContactController {
  private readonly form: HTMLFormElement;
  private readonly submitButton: HTMLButtonElement;
  private readonly messageEl: HTMLElement;
  private readonly validator: ContactValidator;
  private readonly transport: EmailTransport;
  private hideTimeoutId: number | null = null;

  constructor(options: ContactControllerOptions) {
    this.form = options.form;
    this.submitButton = options.submitButton;
    this.messageEl = options.messageEl;
    this.validator = options.validator;
    this.transport = options.transport;

    this.form.addEventListener("submit", (event) => {
      void this.handleSubmit(event);
    });
  }

  private async handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    const rawInput = this.readFormData();
    const validation = this.validator.validate(rawInput);

    switch (validation.kind) {
      case "invalid": {
        this.showMessage(
          validation.errors.map((key) => t(key)).join(", "),
          "error",
        );
        return;
      }
      case "valid": {
        this.setLoading(true);
        const result = await this.transport.send(validation.data);
        this.setLoading(false);

        switch (result.kind) {
          case "sent":
            this.showMessage(t("form.success"), "success");
            this.form.reset();
            return;
          case "failed":
            this.showMessage(t("form.error"), "error");
            return;
          default: {
            const _exhaustive: never = result;
            return _exhaustive;
          }
        }
      }
      default: {
        const _exhaustive: never = validation;
        return _exhaustive;
      }
    }
  }

  private readFormData(): ContactFormData {
    const formData = new FormData(this.form);
    return {
      name: readFormField(formData, "name"),
      email: readFormField(formData, "email"),
      company: readFormField(formData, "company"),
      phone: readFormField(formData, "phone"),
      message: readFormField(formData, "message"),
    };
  }

  private showMessage(text: string, variant: "success" | "error"): void {
    if (this.hideTimeoutId !== null) {
      window.clearTimeout(this.hideTimeoutId);
    }

    this.messageEl.textContent = text;
    this.messageEl.className = `form-message ${variant} show`;

    this.hideTimeoutId = window.setTimeout(() => {
      this.messageEl.className = "form-message";
      this.hideTimeoutId = null;
    }, 5000);
  }

  private setLoading(isLoading: boolean): void {
    this.submitButton.disabled = isLoading;

    if (isLoading) {
      this.submitButton.innerHTML = `<span data-i18n="form.sending">${t("form.sending")}</span><span class="spinner" aria-hidden="true"></span>`;
      return;
    }

    this.submitButton.innerHTML = `<span class="signal-dot" aria-hidden="true"></span><span data-i18n="form.submit">${t("form.submit")}</span><svg class="btn-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
}

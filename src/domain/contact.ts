export interface ContactFormData {
  readonly name: string;
  readonly email: string;
  readonly company: string;
  readonly phone: string;
  readonly message: string;
}

export type ValidationErrorKey =
  | "form.validation.name"
  | "form.validation.email.required"
  | "form.validation.email.invalid"
  | "form.validation.message";

export type ValidationResult =
  | { readonly kind: "valid"; readonly data: ContactFormData }
  | {
      readonly kind: "invalid";
      readonly errors: readonly [ValidationErrorKey, ...ValidationErrorKey[]];
    };

export type EmailSendResult =
  | { readonly kind: "sent"; readonly statusText: string }
  | { readonly kind: "failed"; readonly reason: string };

export interface EmailJSConfig {
  readonly serviceId: string;
  readonly templateId: string;
  readonly publicKey: string;
}

export interface ContactValidator {
  validate(input: ContactFormData): ValidationResult;
}

export interface EmailTransport {
  send(data: ContactFormData): Promise<EmailSendResult>;
}

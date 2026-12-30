import type {
  ContactFormData,
  ContactValidator,
  ValidationErrorKey,
  ValidationResult,
} from "../domain/contact";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class DefaultContactValidator implements ContactValidator {
  validate(input: ContactFormData): ValidationResult {
    const errors: ValidationErrorKey[] = [];

    if (!input.name.trim()) {
      errors.push("form.validation.name");
    }

    const trimmedEmail = input.email.trim();
    if (!trimmedEmail) {
      errors.push("form.validation.email.required");
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.push("form.validation.email.invalid");
    }

    if (!input.message.trim()) {
      errors.push("form.validation.message");
    }

    const [firstError, ...restErrors] = errors;
    if (firstError !== undefined) {
      return {
        kind: "invalid",
        errors: [firstError, ...restErrors],
      };
    }

    return {
      kind: "valid",
      data: {
        name: input.name.trim(),
        email: trimmedEmail,
        company: input.company.trim(),
        phone: input.phone.trim(),
        message: input.message.trim(),
      },
    };
  }
}

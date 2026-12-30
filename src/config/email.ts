import type { EmailJSConfig } from "../domain/contact";

function readEnvString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export const emailJSConfig: EmailJSConfig = {
  serviceId: readEnvString(import.meta.env.VITE_SERVICE_ID),
  templateId: readEnvString(import.meta.env.VITE_TEMPLATE_ID),
  publicKey: readEnvString(import.meta.env.VITE_PUBLIC_KEY),
};

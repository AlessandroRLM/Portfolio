/**
 * Client-side composition root for interactive portfolio islands.
 * Wires concrete adapters into SOLID controllers (DIP).
 */

import { emailJSConfig } from "../config/email";
import { DefaultContactValidator } from "../services/contactValidator";
import { EmailJSTransport } from "../services/emailTransport";
import { ContactController } from "./contactController";
import { initI18n } from "./i18n";
import { initReveal } from "./reveal";
import { initTheme, toggleTheme, updateThemeToggleUI } from "./theme";

function wireNavigation(): void {
  const menuToggle = document.getElementById("menuToggle");
  const navDrawer = document.getElementById("navContent");

  const setMenuOpen = (isOpen: boolean): void => {
    navDrawer?.classList.toggle("is-open", isOpen);
    menuToggle?.setAttribute("aria-expanded", String(isOpen));
  };

  menuToggle?.addEventListener("click", () => {
    const isOpen = navDrawer?.classList.contains("is-open") ?? false;
    setMenuOpen(!isOpen);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navDrawer?.classList.contains("is-open")) {
      setMenuOpen(false);
      if (menuToggle instanceof HTMLElement) {
        menuToggle.focus();
      }
    }
  });

  document.addEventListener("click", (event) => {
    if (!navDrawer?.classList.contains("is-open")) return;
    const target = event.target;
    if (
      target instanceof Node &&
      !navDrawer.contains(target) &&
      !menuToggle?.contains(target)
    ) {
      setMenuOpen(false);
    }
  });

  const themeToggle = document.getElementById("themeToggle");
  themeToggle?.addEventListener("click", () => {
    toggleTheme();
    updateThemeToggleUI();
  });

  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", () => {
      setMenuOpen(false);
    });
  });

  const desktopNavMedia = window.matchMedia("(min-width: 820px)");
  desktopNavMedia.addEventListener("change", (event) => {
    if (event.matches) {
      setMenuOpen(false);
    }
  });
}

function wireContactForm(): void {
  const form = document.getElementById("contactForm");
  const submitButton = document.getElementById("submitBtn");
  const messageEl = document.getElementById("formMessage");

  if (
    form instanceof HTMLFormElement &&
    submitButton instanceof HTMLButtonElement &&
    messageEl instanceof HTMLElement
  ) {
    new ContactController({
      form,
      submitButton,
      messageEl,
      validator: new DefaultContactValidator(),
      transport: new EmailJSTransport({ config: emailJSConfig }),
    });
  }
}

export function bootstrapPortfolioClient(): void {
  initI18n();
  initTheme();
  initReveal();
  wireNavigation();
  wireContactForm();
  updateThemeToggleUI();

  // Dynamically load Three.js 3D Obsidian Vault island only when stage exists
  if (document.getElementById("vaultStage")) {
    void import("../features/vault3d/mountVault").then(
      ({ mountObsidianVault }) => mountObsidianVault(),
    );
  }
}

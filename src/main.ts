/**
 * Main entry point for Portfolio
 * Initializes theme, locale detection, reveal animations, and contact form.
 */

import "./styles/styles.css";

import { initTheme, toggleTheme, updateThemeToggleUI } from "./lib/theme";
import { initI18n } from "./lib/i18n";
import { initReveal } from "./lib/reveal";
import { ContactForm } from "./components/contactForm";

function initApp(): void {
  initI18n();
  initTheme();
  initReveal();
  new ContactForm();
  wireUpEventListeners();
  updateThemeToggleUI();
}

function wireUpEventListeners(): void {
  const menuToggle = document.getElementById("menuToggle");
  const navContent = document.getElementById("navContent");

  const setMenuOpen = (isOpen: boolean): void => {
    navContent?.classList.toggle("is-open", isOpen);
    menuToggle?.setAttribute("aria-expanded", String(isOpen));
  };

  menuToggle?.addEventListener("click", () => {
    const isOpen = navContent?.classList.contains("is-open") ?? false;
    setMenuOpen(!isOpen);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && navContent?.classList.contains("is-open")) {
      setMenuOpen(false);
      menuToggle?.focus();
    }
  });

  const themeToggle = document.getElementById("themeToggle");
  themeToggle?.addEventListener("click", () => {
    toggleTheme();
    updateThemeToggleUI();
  });

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  const navLinks =
    document.querySelectorAll<HTMLAnchorElement>('.nav a[href^="#"]');
  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      setMenuOpen(false);

      const href = link.getAttribute("href");
      if (!href) return;

      const targetSection = document.querySelector<HTMLElement>(href);
      if (targetSection) {
        const offsetTop = targetSection.offsetTop - 20;
        window.scrollTo({
          top: offsetTop,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", initApp);

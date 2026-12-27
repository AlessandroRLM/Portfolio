/**
 * Theme management module
 * Handles light/dark theme toggle with localStorage persistence
 * and system preference detection
 */

import { getLocale, LOCALE, t } from "./i18n";

const THEME = {
  LIGHT: "light",
  DARK: "dark",
} as const;

type Theme = (typeof THEME)[keyof typeof THEME];

const STORAGE_KEY = "portfolio-theme";

function getStoredTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === THEME.LIGHT || stored === THEME.DARK) {
    return stored;
  }

  if (
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return THEME.DARK;
  }

  return THEME.LIGHT;
}

function getTheme(): Theme {
  const current = document.documentElement.getAttribute("data-theme");
  return current === THEME.DARK ? THEME.DARK : THEME.LIGHT;
}

function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(STORAGE_KEY, theme);
}

function initTheme(): void {
  const theme = getStoredTheme();
  applyTheme(theme);

  if (window.matchMedia) {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", (e) => {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        applyTheme(e.matches ? THEME.DARK : THEME.LIGHT);
      }
    });
  }
}

function toggleTheme(): Theme {
  const current = getTheme();
  const next = current === THEME.LIGHT ? THEME.DARK : THEME.LIGHT;
  applyTheme(next);
  return next;
}

function updateThemeToggleUI(): void {
  const themeBtn = document.getElementById("themeToggle");
  if (!themeBtn) return;

  const currentTheme = getTheme();
  const locale = getLocale();

  if (locale === LOCALE.ES) {
    themeBtn.textContent = currentTheme === THEME.DARK ? "OSCURO" : "CLARO";
  } else {
    themeBtn.textContent = currentTheme === THEME.DARK ? "DARK" : "LIGHT";
  }

  themeBtn.setAttribute(
    "aria-label",
    currentTheme === THEME.DARK
      ? t("theme.switch.light")
      : t("theme.switch.dark"),
  );
}

export type { Theme };
export {
  THEME,
  initTheme,
  toggleTheme,
  getTheme,
  getStoredTheme,
  applyTheme,
  updateThemeToggleUI,
};

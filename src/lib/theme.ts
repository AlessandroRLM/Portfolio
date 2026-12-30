import { getLocale, LOCALE, t } from "./i18n";

export const THEME = {
  DARK: "dark",
  LIGHT: "light",
} as const;

export type Theme = (typeof THEME)[keyof typeof THEME];

const STORAGE_KEY = "portfolio-theme";

function getStoredTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === THEME.LIGHT || stored === THEME.DARK) {
    return stored;
  }
  return THEME.DARK;
}

export function getTheme(): Theme {
  const current = document.documentElement.getAttribute("data-theme");
  return current === THEME.LIGHT ? THEME.LIGHT : THEME.DARK;
}

function applyTheme(theme: Theme, persist: boolean): void {
  document.documentElement.setAttribute("data-theme", theme);
  if (persist) {
    localStorage.setItem(STORAGE_KEY, theme);
  }
  document.dispatchEvent(
    new CustomEvent<Theme>("portfolio:theme-change", { detail: theme }),
  );
}

export function initTheme(): void {
  applyTheme(getStoredTheme(), false);
}

export function toggleTheme(): Theme {
  const next = getTheme() === THEME.DARK ? THEME.LIGHT : THEME.DARK;
  applyTheme(next, true);
  return next;
}

export function updateThemeToggleUI(): void {
  const themeBtn = document.getElementById("themeToggle");
  if (!(themeBtn instanceof HTMLButtonElement)) return;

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

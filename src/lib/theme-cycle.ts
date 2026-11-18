/** Light, Dark, then System, matching the console theme button. */
export const THEMES = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof THEMES)[number];
export const THEME_STORAGE_KEY = "theme";

/** The stored choice, not the resolved light/dark appearance. */
export function readThemeChoice(storage?: Pick<Storage, "getItem"> | null): ThemeChoice {
  try {
    const stored = (storage ?? (typeof localStorage === "undefined" ? null : localStorage))?.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // localStorage can throw in a locked-down or full browser.
  }
  return "system";
}

export function nextTheme(current: ThemeChoice): ThemeChoice {
  return THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
}

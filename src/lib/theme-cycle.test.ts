import { describe, expect, test } from "bun:test";
import { nextTheme, readThemeChoice, type ThemeChoice } from "./theme-cycle";

describe("nextTheme", () => {
  test("cycles light, dark, system, light", () => {
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("system");
    expect(nextTheme("system")).toBe("light");
  });
});

describe("readThemeChoice", () => {
  test("returns the stored choice, including system", () => {
    const storage = { getItem: (key: string) => (key === "theme" ? "system" : null) };
    expect(readThemeChoice(storage)).toBe("system");
  });

  test("does not treat a stale resolved appearance as the choice", () => {
    // The bug: React useTheme().theme stayed "dark" after the choice was
    // "system", so the next click called setTheme("system") again and stuck.
    const staleReactTheme: ThemeChoice | "dark" = "dark";
    const storage = { getItem: () => "system" };
    const live = readThemeChoice(storage);
    expect(live).toBe("system");
    expect(nextTheme(live)).toBe("light");
    expect(nextTheme(staleReactTheme)).toBe("system");
  });

  test("defaults to system when nothing is stored", () => {
    expect(readThemeChoice({ getItem: () => null })).toBe("system");
  });
});

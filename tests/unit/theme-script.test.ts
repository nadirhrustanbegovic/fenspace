import { describe, expect, it } from "vitest";
import {
  DARK_SCHEME_QUERY,
  isThemePreference,
  THEME_SCRIPT,
  THEME_STORAGE_KEY,
} from "@/components/theme/theme";

/** Runs the inline theme script against fake browser globals; returns data-theme. */
function runScript({
  stored,
  systemDark,
  storageThrows = false,
}: {
  stored: string | null;
  systemDark: boolean;
  storageThrows?: boolean;
}) {
  const dataset: Record<string, string> = {};
  const queries: string[] = [];
  const localStorage = {
    getItem(key: string) {
      if (storageThrows) throw new Error("blocked");
      return key === THEME_STORAGE_KEY ? stored : null;
    },
  };
  const window = {
    matchMedia(query: string) {
      queries.push(query);
      return { matches: systemDark };
    },
  };
  const document = { documentElement: { dataset } };
  new Function("localStorage", "window", "document", THEME_SCRIPT)(localStorage, window, document);
  return { theme: dataset.theme, queries };
}

describe("theme script", () => {
  it("follows the system scheme when nothing is stored", () => {
    expect(runScript({ stored: null, systemDark: true }).theme).toBe("dark");
    expect(runScript({ stored: null, systemDark: false }).theme).toBe("light");
    expect(runScript({ stored: null, systemDark: true }).queries).toEqual([DARK_SCHEME_QUERY]);
  });

  it("lets a stored choice override the system scheme", () => {
    expect(runScript({ stored: "light", systemDark: true }).theme).toBe("light");
    expect(runScript({ stored: "dark", systemDark: false }).theme).toBe("dark");
  });

  it("ignores unknown stored values", () => {
    expect(runScript({ stored: "blue", systemDark: false }).theme).toBe("light");
  });

  it("leaves the default light theme when storage is blocked", () => {
    expect(runScript({ stored: null, systemDark: true, storageThrows: true }).theme).toBe(
      undefined,
    );
  });
});

describe("isThemePreference", () => {
  it("accepts only the three preferences", () => {
    expect(["light", "dark", "system"].every(isThemePreference)).toBe(true);
    expect(isThemePreference("blue")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

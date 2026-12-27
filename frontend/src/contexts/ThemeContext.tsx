// Light or dark theme for the whole app (D-46). The choice is remembered in localStorage;
// index.html applies it before the first paint so the page doesn't flash.

import { createContext, useEffect, useState, type ReactNode } from "react";
import type { Theme } from "../types.ts";

const STORAGE_KEY = "fenspace-theme";

type ThemeContextValue = {
  theme: Theme;
  toggleTheme: () => void;
};

export const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
});

function readSavedTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch (error) {
    // Storage can be blocked by privacy settings.
    return "light";
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readSavedTheme());

  useEffect(() => {
    document.querySelector("html")?.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (error) {
      // The choice then lasts for this visit only.
    }
  }, [theme]);

  function toggleTheme() {
    setTheme((previous) => (previous === "dark" ? "light" : "dark"));
  }

  return (
    <ThemeContext.Provider value={{ theme: theme, toggleTheme: toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

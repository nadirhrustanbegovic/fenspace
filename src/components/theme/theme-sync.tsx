"use client";

import { useLayoutEffect } from "react";
import { applyTheme, subscribeToTheme } from "./theme-store";

/**
 * Keeps `<html data-theme>` correct after the inline script: re-applies it when React's
 * development remount clears it, and follows other tabs and system scheme changes.
 */
export function ThemeSync() {
  useLayoutEffect(() => {
    applyTheme();
    return subscribeToTheme(() => applyTheme());
  }, []);
  return null;
}

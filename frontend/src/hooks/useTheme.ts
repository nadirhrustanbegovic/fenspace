import { useContext } from "react";
import { ThemeContext } from "../contexts/ThemeContext.tsx";

/** The current theme and a function that switches between light and dark. */
export function useTheme() {
  return useContext(ThemeContext);
}

import { createContext, useContext } from "react";
import { palettes, type ThemeMode } from "./colors";

export const ThemeModeContext = createContext<ThemeMode>("light");

export function useThemeMode() {
  return useContext(ThemeModeContext);
}

export function useColors() {
  return palettes[useThemeMode()];
}

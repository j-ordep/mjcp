import palettes from "./palette.json";

export const colors = palettes.light;
export const darkColors = palettes.dark;
export type AppColors = typeof colors;
export type ThemeMode = keyof typeof palettes;

export { palettes };

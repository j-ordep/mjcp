import { DarkTheme, DefaultTheme } from "@react-navigation/native";
import { Platform } from "react-native";
import { configureFonts, MD3DarkTheme, MD3LightTheme } from "react-native-paper";
import { colors, darkColors, type AppColors } from "./colors";
import fontFamilies from "./fontFamilies.json";

const fontFamily = Platform.select(fontFamilies);

// Paper remains in use for avatars, chips and notifications.
function makePaperTheme(base: typeof MD3LightTheme, colors: AppColors) {
  return {
    ...base,
    roundness: 4,
    fonts: configureFonts({ config: { fontFamily } }),
    colors: {
      ...base.colors,
      primary: colors.primary,
      onPrimary: colors.primaryForeground,
      primaryContainer: colors.secondary,
      onPrimaryContainer: colors.secondaryForeground,
      secondary: colors.secondaryForeground,
      onSecondary: colors.primaryForeground,
      secondaryContainer: colors.secondary,
      onSecondaryContainer: colors.secondaryForeground,
      tertiary: colors.success,
      onTertiary: colors.primaryForeground,
      tertiaryContainer: colors.successMuted,
      onTertiaryContainer: colors.success,
      error: colors.destructive,
      onError: colors.primaryForeground,
      errorContainer: colors.destructiveMuted,
      onErrorContainer: colors.destructive,
      background: colors.background,
      onBackground: colors.foreground,
      surface: colors.surface,
      onSurface: colors.foreground,
      surfaceVariant: colors.muted,
      onSurfaceVariant: colors.mutedForeground,
      surfaceDisabled: colors.disabled,
      onSurfaceDisabled: colors.mutedForeground,
      inverseSurface: colors.primary,
      inverseOnSurface: colors.primaryForeground,
      inversePrimary: colors.inverseMuted,
      outline: colors.input,
      outlineVariant: colors.border,
      backdrop: colors.overlay,
      shadow: colors.shadow,
      scrim: colors.shadow,
      elevation: {
        level0: "transparent",
        level1: colors.surface,
        level2: colors.surface,
        level3: colors.surface,
        level4: colors.surface,
        level5: colors.surface,
      },
    },
  };
}

function makeNavigationTheme(base: typeof DefaultTheme, colors: AppColors) {
  return {
    ...base,
    fonts: {
      regular: { ...base.fonts.regular, fontFamily },
      medium: { ...base.fonts.medium, fontFamily },
      bold: { ...base.fonts.bold, fontFamily },
      heavy: { ...base.fonts.heavy, fontFamily },
    },
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.foreground,
      border: colors.border,
      notification: colors.primary,
    },
  };
}

export const paperThemes = {
  light: makePaperTheme(MD3LightTheme, colors),
  dark: makePaperTheme(MD3DarkTheme, darkColors),
};

export const navigationThemes = {
  light: makeNavigationTheme(DefaultTheme, colors),
  dark: makeNavigationTheme(DarkTheme, darkColors),
};

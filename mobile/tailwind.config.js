const { platformSelect } = require('nativewind/theme');
const palettes = require('./src/theme/palette.json');
const fontFamilies = require('./src/theme/fontFamilies.json');
const isNative = process.env.NATIVEWIND_OS && process.env.NATIVEWIND_OS !== 'web';

function paletteVariables(palette) {
  const tokens = {
    ...palette,
    card: palette.surface,
    cardForeground: palette.foreground,
    popover: palette.surface,
    popoverForeground: palette.foreground,
    ring: palette.primary,
    accent: palette.secondary,
    accentForeground: palette.secondaryForeground,
    destructiveForeground: palette.primaryForeground,
  };
  return Object.fromEntries(
    Object.entries(tokens).filter(([, value]) => value.startsWith('#')).map(([name, value]) => [
      '--' + name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()),
      value.slice(1).match(/../g).map((channel) => parseInt(channel, 16)).join(' '),
    ]),
  );
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  darkMode: "media",
  content: [
    "./App.tsx",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./index.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      fontFamily: {
        // NativeWind also sets NATIVEWIND_OS for web; CSS needs a real font stack.
        sans: isNative
          ? platformSelect({ ios: fontFamilies.ios, android: fontFamilies.android, default: fontFamilies.default })
          : fontFamilies.web,
      },
      colors: {
        background: 'rgb(var(--background) / <alpha-value>)', foreground: 'rgb(var(--foreground) / <alpha-value>)',
        border: 'rgb(var(--border) / <alpha-value>)', input: 'rgb(var(--input) / <alpha-value>)', ring: 'rgb(var(--ring) / <alpha-value>)',
        primary: { DEFAULT: 'rgb(var(--primary) / <alpha-value>)', foreground: 'rgb(var(--primary-foreground) / <alpha-value>)', pressed: 'rgb(var(--primary-pressed) / <alpha-value>)', border: 'rgb(var(--primary-border) / <alpha-value>)' },
        highlight: { DEFAULT: 'rgb(var(--highlight) / <alpha-value>)', foreground: 'rgb(var(--highlight-foreground) / <alpha-value>)', pressed: 'rgb(var(--highlight-pressed) / <alpha-value>)' },
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', foreground: 'rgb(var(--ink-foreground) / <alpha-value>)', muted: 'rgb(var(--ink-muted) / <alpha-value>)' },
        'inverse-muted': 'rgb(var(--inverse-muted) / <alpha-value>)',
        disabled: 'rgb(var(--disabled) / <alpha-value>)',
        secondary: { DEFAULT: 'rgb(var(--secondary) / <alpha-value>)', foreground: 'rgb(var(--secondary-foreground) / <alpha-value>)' },
        muted: { DEFAULT: 'rgb(var(--muted) / <alpha-value>)', foreground: 'rgb(var(--muted-foreground) / <alpha-value>)' },
        accent: { DEFAULT: 'rgb(var(--accent) / <alpha-value>)', foreground: 'rgb(var(--accent-foreground) / <alpha-value>)' },
        popover: { DEFAULT: 'rgb(var(--popover) / <alpha-value>)', foreground: 'rgb(var(--popover-foreground) / <alpha-value>)' },
        card: { DEFAULT: 'rgb(var(--card) / <alpha-value>)', foreground: 'rgb(var(--card-foreground) / <alpha-value>)' },
        destructive: { DEFAULT: 'rgb(var(--destructive) / <alpha-value>)', foreground: 'rgb(var(--destructive-foreground) / <alpha-value>)', muted: 'rgb(var(--destructive-muted) / <alpha-value>)', border: 'rgb(var(--destructive-border) / <alpha-value>)' },
        success: { DEFAULT: 'rgb(var(--success) / <alpha-value>)', muted: 'rgb(var(--success-muted) / <alpha-value>)' },
        warning: { DEFAULT: 'rgb(var(--warning) / <alpha-value>)', muted: 'rgb(var(--warning-muted) / <alpha-value>)' },
      },
    },
  },
  plugins: [
    require('tailwindcss-animate'),
    ({ addBase }) => addBase({
      ':root': paletteVariables(palettes.light),
      '@media (prefers-color-scheme: dark)': { ':root': paletteVariables(palettes.dark) },
    }),
  ],
}

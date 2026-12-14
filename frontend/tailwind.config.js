/** @type {import('tailwindcss').Config} */
// Tokens follow DESIGN.md: warm paper, ink, hairlines, and three status tones.
export default {
  // Hover styles only where there is a real pointer, so a tap on a phone never leaves one stuck.
  future: { hoverOnlyWhenSupported: true },
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Outfit", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["Newsreader", "Georgia", "serif"],
      },
      colors: {
        paper: "#f3efe7",
        card: "#fcfbf8",
        ink: {
          DEFAULT: "#1d1b18",
          soft: "#48433c",
          muted: "#6b6459",
          faint: "#a39b8e",
        },
        line: {
          DEFAULT: "#e2dccf",
          strong: "#cbc2b2",
        },
        occupied: { tint: "#ece7df", line: "#d5cdc0", text: "#4c463e", mark: "#8b8376" },
        dirty: { tint: "#f5e4d6", line: "#e4c3a8", text: "#8a3a14", mark: "#b9592c" },
        ready: { tint: "#e1ebdd", line: "#b9d0b4", text: "#33593b", mark: "#5a8a62" },
        alert: { tint: "#f8e3dd", line: "#e8bfb3", text: "#97301f" },
      },
    },
  },
};

import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // LIGHT THEME — token names kept so existing classes flip automatically.
        // "ink" = surfaces (900 = page paper … 400 = border); "bone" = text.
        ink: {
          900: "#f4f2ea",   // page background (warm paper)
          800: "#ffffff",   // card surface
          700: "#efece2",   // input well / subtle surface
          600: "#e7e3d6",   // track / faint fill
          500: "#ded9ca",
          400: "#d6d1c1",   // hairline / border
        },
        bone: {
          DEFAULT: "#1a202b",  // primary text (near-black ink)
          dim: "#515863",
          faint: "#878d96",
        },
        veritas: {            // honest / stable / trustworthy
          DEFAULT: "#0f9b82",  // deep teal — readable on white
          deep: "#0b7665",
          glow: "#5fd3bb",
        },
        deceit: {             // the cheat / collapse / alarm
          DEFAULT: "#df5320",  // deep orange-red
          deep: "#b53c1f",
          glow: "#f0623a",
        },
        amber: {
          DEFAULT: "#bb7d10",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      keyframes: {
        "rise": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "draw": {
          "0%": { strokeDashoffset: "1000" },
          "100%": { strokeDashoffset: "0" },
        },
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 rgba(72,214,182,0.4)" },
          "70%": { boxShadow: "0 0 0 12px rgba(72,214,182,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(72,214,182,0)" },
        },
      },
      animation: {
        rise: "rise 0.7s cubic-bezier(0.2,0.7,0.2,1) both",
        draw: "draw 1.4s ease-out forwards",
        "pulse-ring": "pulse-ring 2.2s infinite",
      },
    },
  },
  plugins: [],
};
export default config;

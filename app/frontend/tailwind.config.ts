import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          900: "#070a0f",
          800: "#0b0f16",
          700: "#11161f",
          600: "#171d28",
          500: "#1e2632",
          400: "#2a3340",
        },
        bone: {
          DEFAULT: "#e9e4d6",
          dim: "#b6b1a3",
          faint: "#7d7a70",
        },
        veritas: {            // honest / stable / trustworthy
          DEFAULT: "#48d6b6",
          deep: "#1f8f78",
          glow: "#7ff0d8",
        },
        deceit: {             // the cheat / collapse / alarm
          DEFAULT: "#f0623a",
          deep: "#b53c1f",
          glow: "#ff8a63",
        },
        amber: {
          DEFAULT: "#e8a73c",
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

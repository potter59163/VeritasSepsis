import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // "Cute & friendly" theme — warm cream surfaces, minty-teal brand,
        // traffic-light risk colors. Token names kept stable so components
        // don't need per-class rewrites when the palette shifts.
        cream: {
          DEFAULT: "#FFFCF6",   // page background
          card: "#FFFFFF",      // card surface
          soft: "#F2F8F5",      // tinted section background
          well: "#F6F3EA",      // input well background
        },
        ink: {
          900: "#FFFCF6",
          800: "#FFFFFF",
          700: "#F6F3EA",
          600: "#EFEADC",
          500: "#E3DED0",
          400: "#DCE7E2",       // hairline / border
        },
        bone: {
          DEFAULT: "#213631",   // primary text — warm near-black, green-tinted
          dim: "#5B6B65",
          faint: "#647268",     // WCAG AA-verified: 4.94:1 on cream, 5.06:1 on white
        },
        mint: {                 // brand / "trustworthy" — replaces "veritas"
          DEFAULT: "#0FA383",
          deep: "#0B7A64",
          soft: "#E3F6EF",
          glow: "#7BE8CB",
        },
        veritas: {              // kept as alias so existing classes resolve
          DEFAULT: "#0FA383",
          deep: "#0B7A64",
          glow: "#7BE8CB",
        },
        coral: {                 // "the cheat" / danger accent — replaces "deceit"
          DEFAULT: "#E8583A",
          deep: "#C23F24",
          soft: "#FDEEE8",
          glow: "#FF8563",
        },
        deceit: {
          DEFAULT: "#E8583A",
          deep: "#C23F24",
          glow: "#FF8563",
        },
        sun: {                   // "watch / moderate" — replaces bare "amber"
          DEFAULT: "#8A5A0C",    // WCAG AA-verified: 5.37:1 on sun.soft (was 2.20:1)
          soft: "#FDF3DF",
        },
        amber: {
          DEFAULT: "#DB9A1F",
        },
        leaf: {                  // "safe / low risk"
          DEFAULT: "#3FA65C",
          soft: "#EBF7EE",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        xl2: "1.25rem",
        pill: "999px",
      },
      boxShadow: {
        soft: "0 2px 10px rgba(33,54,49,0.06)",
        card: "0 4px 20px rgba(33,54,49,0.07)",
        "mint-glow": "0 6px 18px rgba(15,163,131,0.28)",
        "coral-glow": "0 6px 18px rgba(232,88,58,0.28)",
      },
      keyframes: {
        "rise": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pop": {
          "0%": { opacity: "0", transform: "scale(0.92) translateY(8px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "draw": {
          "0%": { strokeDashoffset: "1000" },
          "100%": { strokeDashoffset: "0" },
        },
        "wiggle": {
          "0%, 100%": { transform: "rotate(-2deg)" },
          "50%": { transform: "rotate(2deg)" },
        },
        "bob": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        rise: "rise 0.6s cubic-bezier(0.2,0.7,0.2,1) both",
        pop: "pop 0.45s cubic-bezier(0.2,0.7,0.2,1) both",
        draw: "draw 1.4s ease-out forwards",
        wiggle: "wiggle 1.8s ease-in-out infinite",
        bob: "bob 2.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;

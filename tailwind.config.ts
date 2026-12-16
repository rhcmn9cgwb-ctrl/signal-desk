import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#0B0E11",
        panel: "#131722",
        panelAlt: "#181C25",
        elevated: "#1E222D",
        hair: "#2A2E39",
        hairSoft: "#1F2430",
        ink: "#E6E9EF",
        muted: "#8B93A7",
        faint: "#5D667A",
        bull: "#089981",
        bear: "#F23645",
        accent: "#2962FF",
        warn: "#F0A93B",
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        "2xs": ["10px", "13px"],
        xs: ["11px", "15px"],
        sm: ["12px", "17px"],
        base: ["13px", "19px"],
        md: ["14px", "20px"],
      },
      boxShadow: {
        panel: "0 24px 60px -20px rgba(0,0,0,0.65)",
      },
      keyframes: {
        pulseDot: {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.35", transform: "scale(0.85)" },
        },
        slideIn: {
          "0%": { opacity: "0", transform: "translateX(16px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        flash: {
          "0%": { opacity: "0.45" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        pulseDot: "pulseDot 1.8s ease-in-out infinite",
        slideIn: "slideIn 180ms ease-out",
        flash: "flash 600ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;

import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        tv: {
          bg: "var(--tv-bg)",
          surface: "var(--tv-surface)",
          surface2: "var(--tv-surface-2)",
          border: "var(--tv-border)",
          hover: "var(--tv-hover)",
          text: "var(--tv-text)",
          muted: "var(--tv-muted)",
          dim: "var(--tv-dim)",
          blue: "#2962FF",
          blueHover: "#1E53E5",
          green: "#089981",
          red: "#F23645",
          yellow: "#F7931A",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Trebuchet MS"',
          "Roboto",
          "Ubuntu",
          "sans-serif",
        ],
        mono: [
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
export default config;

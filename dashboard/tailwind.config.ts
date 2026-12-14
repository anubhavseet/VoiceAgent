import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F4EE",
        surface: "#FFFFFF",
        inset: "#EFEAE0",
        ink: {
          DEFAULT: "#181615",
          muted: "#66605A"
        },
        hairline: "#E2DCD2",
        signal: "#C84B24",
        amber: "#C97A16",
        emerald: "#1F7A53"
      },
      fontFamily: {
        display: ['"Newsreader"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"]
      }
    }
  },
  plugins: []
} satisfies Config;

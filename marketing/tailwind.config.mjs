/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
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
};

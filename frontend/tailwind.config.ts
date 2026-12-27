import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "#f3f5f6",
        surface: "#ffffff",
        raised: "#e6eaec",
        line: "#dde2e5",
        control: "#7b868d",
        unsure: "#c9d1d5",
        ink: "#101416",
        muted: "#545e64",
        data: "#1d5fbf",
        wrong: "#b3261e",
        viewer: "#000000",
      },
      fontFamily: {
        sans: ['"Geist Variable"', "system-ui", "sans-serif"],
      },
      fontSize: {
        title: ["clamp(1.5rem, 1.3rem + 0.9vw, 2rem)", { lineHeight: "1.15", letterSpacing: "-0.02em" }],
      },
    },
  },
} satisfies Config;

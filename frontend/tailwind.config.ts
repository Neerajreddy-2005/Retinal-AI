import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // "Lagoon": a dark room lit by the eye, then pale pages. The night colours are also in src/eye/shader.ts.
      colors: {
        night: "#04171b",
        foam: "#ecfbf7",
        mist: "#a3c0bd",
        mint: "#a8f0dc",
        page: "#f1f7f5",
        ink: "#08201f",
        muted: "#4c6462",
        line: "#cfdeda",
        correct: "#0b6e68",
        wrong: "#c8442c",
        unsure: "#bfd2cd",
        alarm: "#ffb4a3",
      },
      fontFamily: {
        sans: ['"Host Grotesk Variable"', "system-ui", "sans-serif"],
      },
      fontSize: {
        hero: ["clamp(2.6rem, 6.4vw, 6rem)", { lineHeight: "1", letterSpacing: "-0.04em" }],
        display: ["clamp(2.3rem, 5.6vw, 5.2rem)", { lineHeight: "1.02", letterSpacing: "-0.04em" }],
        title: ["clamp(1.8rem, 3.2vw, 2.75rem)", { lineHeight: "1.08", letterSpacing: "-0.035em" }],
      },
      transitionTimingFunction: { out: "cubic-bezier(0.16, 1, 0.3, 1)" },
    },
  },
} satisfies Config;

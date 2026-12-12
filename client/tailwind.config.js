/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        navy: {
          900: "#0F172A",
          800: "#1E293B",
        },
        sq: {
          bg: "rgb(var(--sq-bg) / <alpha-value>)",
          nav: "rgb(var(--sq-nav) / <alpha-value>)",
          surface: "rgb(var(--sq-surface) / <alpha-value>)",
          elevated: "rgb(var(--sq-surface-elevated) / <alpha-value>)",
          input: "rgb(var(--sq-input) / <alpha-value>)",
          primary: "rgb(var(--sq-text-primary) / <alpha-value>)",
          secondary: "rgb(var(--sq-text-secondary) / <alpha-value>)",
          muted: "rgb(var(--sq-text-muted) / <alpha-value>)",
          border: "rgb(var(--sq-border) / <alpha-value>)",
          "border-hover": "rgb(var(--sq-border-hover) / <alpha-value>)",
          accent: "rgb(var(--sq-accent) / <alpha-value>)",
          "accent-hover": "rgb(var(--sq-accent-hover) / <alpha-value>)",
          success: "rgb(var(--sq-success) / <alpha-value>)",
          warning: "rgb(var(--sq-warning) / <alpha-value>)",
          error: "rgb(var(--sq-error) / <alpha-value>)",
        },
      },
    },
  },
  plugins: [],
};

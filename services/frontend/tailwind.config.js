/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "soc-bg": "rgb(var(--soc-bg) / <alpha-value>)",
        "soc-card": "rgb(var(--soc-card) / <alpha-value>)",
        "soc-border": "rgb(var(--soc-border) / <alpha-value>)",
        "soc-input-bg": "rgb(var(--soc-input-bg) / <alpha-value>)",
        "soc-table-bg": "rgb(var(--soc-table-bg) / <alpha-value>)",
        "soc-table-row-hover": "rgb(var(--soc-table-row-hover) / <alpha-value>)",
        "soc-text": "rgb(var(--soc-text) / <alpha-value>)",
        "soc-muted": "rgb(var(--soc-muted) / <alpha-value>)",
        "soc-accent": "rgb(var(--soc-accent) / <alpha-value>)",
        "soc-accent-soft": "rgb(var(--soc-accent-soft) / <alpha-value>)",
        "soc-high": "rgb(var(--soc-high) / <alpha-value>)",
        "soc-critical": "rgb(var(--soc-critical) / <alpha-value>)",
        "soc-low": "rgb(var(--soc-low) / <alpha-value>)"
      },
      fontFamily: {
        sans: ["Space Grotesk", "Segoe UI", "Tahoma", "sans-serif"],
        mono: ["IBM Plex Mono", "Consolas", "monospace"]
      },
      boxShadow: {
        panel: "0 12px 28px -16px rgb(var(--soc-shadow-color) / var(--soc-shadow-opacity))"
      }
    }
  },
  plugins: []
};

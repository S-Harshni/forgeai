import animate from "tailwindcss-animate";
/** Design tokens live in src/index.css as CSS variables; Tailwind maps to them. */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  safelist: [{ pattern: /^(text|bg)-(ok|bad|warn|info|data|accent|muted|faint)$/ }],
  theme: {
    extend: {
      fontFamily: { sans: ["IBM Plex Sans", "system-ui", "sans-serif"], mono: ["IBM Plex Mono", "ui-monospace", "monospace"] },
      fontSize: { "2xs": ["11px", "16px"], xs: ["12px", "17px"], sm: ["13px", "19px"], base: ["14px", "21px"] },
      colors: {
        bg: "hsl(var(--bg))", panel: "hsl(var(--panel))", raised: "hsl(var(--raised))", hover: "hsl(var(--hover))",
        border: "hsl(var(--border))", strong: "hsl(var(--border-strong))",
        fg: "hsl(var(--fg))", muted: "hsl(var(--muted))", faint: "hsl(var(--faint))",
        accent: { DEFAULT: "hsl(var(--accent))", fg: "hsl(var(--accent-fg))", soft: "hsl(var(--accent) / 0.12)" },
        data: "hsl(var(--data))",
        ok: "hsl(var(--ok))", bad: "hsl(var(--bad))", warn: "hsl(var(--warn))", info: "hsl(var(--info))",
      },
      borderRadius: { DEFAULT: "4px", md: "5px", lg: "6px" },
      keyframes: {
        "slide-in": { from: { transform: "translateX(16px)", opacity: 0 }, to: { transform: "none", opacity: 1 } },
        pulse2: { "50%": { opacity: 0.35 } },
      },
      animation: { "slide-in": "slide-in .18s ease-out", pulse2: "pulse2 1.4s ease-in-out infinite" },
    },
  },
  plugins: [animate],
};

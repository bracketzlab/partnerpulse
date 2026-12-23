import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1440px" },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        /**
         * "Ink" — deep blue-black neutrals used for the sidebar, headings and
         * high-contrast surfaces. Softer and slightly more saturated than the
         * previous navy scale so it pairs cleanly with the aurora teal.
         */
        navy: {
          50: "#f3f6fb",
          100: "#e7eef7",
          200: "#c8d9ec",
          300: "#9db9d9",
          400: "#6b90bc",
          500: "#486f9e",
          600: "#355883",
          700: "#2a466a",
          800: "#203755",
          900: "#16283f",
          950: "#0a1626",
        },
        /**
         * "Aurora" — the signature brand accent. Fresh, luminous teal used for
         * primary actions, active nav glows and positive states.
         */
        teal: {
          50: "#eefdf8",
          100: "#d3faf0",
          200: "#a8f3e2",
          300: "#6ee7cf",
          400: "#34d3b5",
          500: "#11b89c",
          600: "#099582",
          700: "#0b786b",
          800: "#0e5f56",
          900: "#104f48",
          950: "#062f2c",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "4xl": "2rem",
      },
      boxShadow: {
        card: "0 1px 2px rgb(10 22 38 / 0.04), 0 10px 28px -20px rgb(10 22 38 / 0.28)",
        elevated:
          "0 26px 64px -28px rgb(10 22 38 / 0.32), 0 10px 24px -16px rgb(10 22 38 / 0.16)",
        soft: "0 1px 0 0 rgb(10 22 38 / 0.03)",
        glow: "0 0 0 1px rgb(17 184 156 / 0.16), 0 14px 34px -14px rgb(17 184 156 / 0.4)",
        sidebar: "0 28px 70px -30px rgb(10 22 38 / 0.55)",
        inset: "inset 0 1px 0 rgb(255 255 255 / 0.7)",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          '"Helvetica Neue"',
          "Arial",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(0, -14px, 0) scale(1.04)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-up": "fade-up 0.32s cubic-bezier(0.22, 1, 0.36, 1) both",
        "float-slow": "float-slow 9s ease-in-out infinite",
        "pulse-soft": "pulse-soft 2.6s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;

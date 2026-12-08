import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sora: ['"Sora"', "sans-serif"],
      },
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
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        // Cores dos 5 Pilares
        pilar: {
          estrategia: "hsl(var(--pilar-estrategia))",
          pessoas: "hsl(var(--pilar-pessoas))",
          lideranca: "hsl(var(--pilar-lideranca))",
          receita: "hsl(var(--pilar-receita))",
          processos: "hsl(var(--pilar-processos))",
          marketing: "hsl(var(--pilar-marketing))",
          financeiro: "hsl(var(--pilar-financeiro))",
        },
        // Status colors
        status: {
          pending: "hsl(var(--status-pending))",
          completed: "hsl(var(--status-completed))",
          blocked: "hsl(var(--status-blocked))",
          active: "hsl(var(--status-active))",
        },
        // BRL Match brand
        brl: {
          primary: "hsl(var(--brl-primary))",
          "primary-hover": "hsl(var(--brl-primary-hover))",
          // Faixa dos cabeçalhos da Academia. Como os tokens `match-*` abaixo,
          // só existe dentro do tema do produto (.academia-theme).
          band: "hsl(var(--brl-band))",
          "band-foreground": "hsl(var(--brl-band-foreground))",
        },
        // Design system da visão do cliente no CORE. Os tokens só existem
        // dentro de .core-theme / .core-cliente (ver index.css).
        core: {
          brand: "hsl(var(--core-brand))",
          "brand-ink": "hsl(var(--core-brand-ink))",
          "brand-soft": "hsl(var(--core-brand-soft))",
          success: "hsl(var(--core-success))",
          "success-soft": "hsl(var(--core-success-soft))",
          warning: "hsl(var(--core-warning))",
          "warning-soft": "hsl(var(--core-warning-soft))",
          danger: "hsl(var(--core-danger))",
          "danger-soft": "hsl(var(--core-danger-soft))",
          info: "hsl(var(--core-info))",
          "info-soft": "hsl(var(--core-info-soft))",
          subtle: "hsl(var(--core-subtle))",
        },
        // Match Premium design system (navy editorial palette).
        // Usado dentro de .match-theme — fora desse escopo as vars não estão setadas.
        match: {
          navy: "var(--match-navy)",
          "navy-light": "var(--match-navy-light)",
          "grey-medium": "var(--match-grey-medium)",
          "grey-shadow": "var(--match-grey-shadow)",
          "page-bg": "var(--match-page-bg)",
          border: "var(--match-border)",
          success: "var(--match-success)",
          white: "var(--match-white)",
          "accent-soft": "var(--match-accent-soft)",
        },
      },
      boxShadow: {
        "core-sm": "var(--core-shadow-sm)",
        "core-md": "var(--core-shadow-md)",
        "core-lg": "var(--core-shadow-lg)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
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
        "fade-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "chat-pop": {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.25)" },
          "100%": { transform: "scale(1)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out",
        "chat-pop": "chat-pop 0.4s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;

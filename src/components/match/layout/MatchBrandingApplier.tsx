import { useEffect } from "react";
import { useMatchBranding } from "@/hooks/match";

// Aplica branding customizado do Match em runtime.
// - Quando admin troca uma cor em /match/admin/configuracoes, este componente
//   sobrescreve a CSS var correspondente no <html> via style.setProperty.
// - Quando volta pro default (campo null no DB), remove o override e o tema
//   oficial do .match-theme prevalece.

function hexToHsl(hex: string | null | undefined): string | null {
  if (!hex) return null;
  const cleaned = hex.replace(/^#/, "").trim();
  if (!/^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{3}$/.test(cleaned)) return null;
  const full = cleaned.length === 3
    ? cleaned.split("").map((c) => c + c).join("")
    : cleaned;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

export function MatchBrandingApplier() {
  const { data } = useMatchBranding();

  useEffect(() => {
    if (!data) return;
    const root = document.documentElement;
    const setVar = (prop: string, value: string | null) => {
      if (value) root.style.setProperty(prop, value);
      else root.style.removeProperty(prop);
    };

    // Tokens hex canônicos (consumidos via var(--match-*) nos componentes)
    setVar("--match-navy", data.navy_color);
    setVar("--match-navy-light", data.navy_light_color);
    setVar("--match-grey-medium", data.grey_medium_color);
    setVar("--match-grey-shadow", data.grey_shadow_color);
    setVar("--match-page-bg", data.page_bg_color);
    setVar("--match-border", data.border_color);
    setVar("--match-success", data.success_color);

    // HSL vars (consumidos pelas classes Tailwind bg-primary, bg-background etc.)
    setVar("--primary", hexToHsl(data.navy_color));
    setVar("--ring", hexToHsl(data.navy_color));
    setVar("--background", hexToHsl(data.page_bg_color));
    setVar("--border", hexToHsl(data.border_color));
    setVar("--input", hexToHsl(data.border_color));
    setVar("--muted-foreground", hexToHsl(data.grey_medium_color));
    setVar("--foreground", hexToHsl(data.grey_shadow_color));

    return () => {
      const props = [
        "--match-navy", "--match-navy-light", "--match-grey-medium",
        "--match-grey-shadow", "--match-page-bg", "--match-border",
        "--match-success", "--primary", "--ring", "--background",
        "--border", "--input", "--muted-foreground", "--foreground",
      ];
      for (const p of props) root.style.removeProperty(p);
    };
  }, [data]);

  return null;
}

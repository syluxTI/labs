#!/usr/bin/env python3
"""Gera os ícones do PWA do BRL Match (public/m/icons/) a partir da marca
oficial (o "meio asterisco" à esquerda do logo branco em
src/assets/match-logo-white.png), sobre o navy da marca.

Uso: python3 scripts/match-pwa-icons.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src/assets/match-logo-white.png"
OUT = ROOT / "public/m/icons"
NAVY = (24, 56, 112, 255)  # #183870


def extract_mark() -> Image.Image:
    """Recorta a marca: a primeira "coluna" de pixels opacos do logo, antes
    do vão que a separa do texto MATCH."""
    logo = Image.open(SRC).convert("RGBA")
    alpha = logo.getchannel("A")
    w, h = logo.size
    opaque_cols = [any(alpha.getpixel((x, y)) > 20 for y in range(0, h, 4)) for x in range(w)]
    start = opaque_cols.index(True)
    end = start
    while end < w and opaque_cols[end]:
        end += 1
    mark = logo.crop((start, 0, end, h))
    return mark.crop(mark.getchannel("A").getbbox())


def icon(mark: Image.Image, size: int, scale: float, background=NAVY) -> Image.Image:
    """Marca centralizada ocupando `scale` do lado do ícone."""
    canvas = Image.new("RGBA", (size, size), background)
    target = int(size * scale)
    ratio = min(target / mark.width, target / mark.height)
    resized = mark.resize((max(1, round(mark.width * ratio)), max(1, round(mark.height * ratio))), Image.LANCZOS)
    canvas.alpha_composite(resized, ((size - resized.width) // 2, (size - resized.height) // 2))
    return canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    mark = extract_mark()

    icon(mark, 192, 0.56).save(OUT / "icon-192.png")
    icon(mark, 512, 0.56).save(OUT / "icon-512.png")
    # Maskable: o sistema recorta em círculo/squircle — marca dentro da zona segura (≈80%).
    icon(mark, 512, 0.46).save(OUT / "icon-maskable-512.png")
    # iOS arredonda os cantos sozinho; fundo opaco (sem transparência).
    icon(mark, 180, 0.56).convert("RGB").save(OUT / "apple-touch-icon.png")
    icon(mark, 32, 0.66).save(OUT / "favicon-32.png")
    # Badge das notificações no Android: só a silhueta, branca em fundo transparente.
    icon(mark, 96, 0.80, background=(0, 0, 0, 0)).save(OUT / "badge-96.png")
    print(f"Ícones gerados em {OUT.relative_to(ROOT)} (marca {mark.width}x{mark.height}px)")


if __name__ == "__main__":
    main()

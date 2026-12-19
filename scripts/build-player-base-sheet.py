#!/usr/bin/env python3
"""Monta a sheet `playerbase` a partir das 5 artes aprovadas pelo Otávio.

Arte gerada do zero, todas as direções numa imagem só (mesmo personagem),
separada em tilesets 1x3 transparentes (3072x1024, célula 1024, eixos
sincronizados). Aqui elas viram UMA sheet web: grade 3 colunas (passo /
meio / passo) x 5 linhas (S frente, SE diagonal-frente, E lado,
NE diagonal-costas, N costas), célula 448, WebP transparente em data URI
(módulo TS, padrão do conector GitHub só-texto). SW/W/NW saem por flip
horizontal no render — não ocupam linha.

Uso: python3 scripts/build-player-base-sheet.py [--src ~/workspace]
"""
import argparse
import base64
import io
import pathlib

from PIL import Image

ROWS = ["frente", "diagonal-frente", "lado", "diagonal-costas", "costas"]
CELL = 448
QUALITY = 82


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=str(pathlib.Path.home() / "workspace"))
    ap.add_argument(
        "--out",
        default=str(
            pathlib.Path(__file__).resolve().parent.parent
            / "src/assets/images/grande/playerbase.ts"
        ),
    )
    args = ap.parse_args()
    src = pathlib.Path(args.src).expanduser()

    sheet = Image.new("RGBA", (CELL * 3, CELL * len(ROWS)), (0, 0, 0, 0))
    for row, name in enumerate(ROWS):
        path = src / f"player-base-{name}-1x3-transparente.png"
        strip = Image.open(path).convert("RGBA")
        assert strip.size == (3072, 1024), f"{path}: {strip.size}"
        strip = strip.resize((CELL * 3, CELL), Image.LANCZOS)
        sheet.alpha_composite(strip, (0, row * CELL))

    buf = io.BytesIO()
    sheet.save(buf, "WEBP", quality=QUALITY, method=4)
    data = buf.getvalue()
    b64 = base64.b64encode(data).decode()
    chunks = [b64[i : i + 100] for i in range(0, len(b64), 100)]
    lines = [
        f'// Player base aprovado pelo Otávio — sheet "playerbase" '
        f"({CELL * 3}x{CELL * len(ROWS)} WebP, grade 3x5, célula {CELL}, fundo transparente)",
        "// Linhas: S frente / SE diagonal-frente / E lado / NE diagonal-costas / N costas;",
        "// colunas: passo / meio (parado) / passo. SW/W/NW = flip horizontal no render.",
        "// Gerado por scripts/build-player-base-sheet.py — não editar à mão.",
        'export default "data:image/webp;base64," +',
    ]
    lines += [f'  "{c}"' + (";" if i == len(chunks) - 1 else " +") for i, c in enumerate(chunks)]
    out = pathlib.Path(args.out)
    out.write_text("\n".join(lines) + "\n")
    print(f"{out} sheet={sheet.size} webp={len(data) // 1024}KB ts={out.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()

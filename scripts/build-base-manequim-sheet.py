#!/usr/bin/env python3
"""Monta a sheet `basemanequim` (base sem nada aprovada pelo Otávio).

Folha oficial do criador em camadas: manequim careca, sem olhos/boca/
cabelo, macacão cinza simples — 5 direções x 3 frames numa imagem só
(~/workspace/base-sem-nada-5direcoes-transparente.png, 1536x2560).
Aqui cada frame é recentrado nos mesmos eixos do player base (mesma
altura, centro simétrico, mesma linha dos pés) e vira sheet web
3x5, célula 448, WebP transparente em data URI (módulo TS).
Linhas: S frente / SE diagonal-frente / E lado / NE diagonal-costas /
N costas. SW/W/NW = flip horizontal no render. Olhos, boca, cabelo,
cor de pele e roupas entram depois como camadas separadas nestes eixos.
"""
import argparse
import base64
import io
import pathlib

from PIL import Image

CELL = 448
QUALITY = 82
TARGET_H = round(CELL * 0.898)  # mesma fração de altura do player base
BASELINE = round(CELL * 0.949)  # mesma linha dos pés do player base


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--src",
        default=str(pathlib.Path.home() / "workspace/base-sem-nada-5direcoes-transparente.png"),
    )
    ap.add_argument(
        "--out",
        default=str(
            pathlib.Path(__file__).resolve().parent.parent
            / "src/assets/images/grande/basemanequim.ts"
        ),
    )
    args = ap.parse_args()

    im = Image.open(pathlib.Path(args.src).expanduser()).convert("RGBA")
    assert im.size == (1536, 2560), im.size
    cw, ch = im.width // 3, im.height // 5
    sheet = Image.new("RGBA", (CELL * 3, CELL * 5), (0, 0, 0, 0))
    for row in range(5):
        for col in range(3):
            cell = im.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
            frame = cell.crop(cell.getchannel("A").getbbox())
            scale = TARGET_H / frame.height
            frame = frame.resize((round(frame.width * scale), TARGET_H), Image.LANCZOS)
            x = col * CELL + (CELL - frame.width) // 2
            y = row * CELL + BASELINE - TARGET_H
            sheet.alpha_composite(frame, (x, y))

    buf = io.BytesIO()
    sheet.save(buf, "WEBP", quality=QUALITY, method=4)
    data = buf.getvalue()
    b64 = base64.b64encode(data).decode()
    chunks = [b64[i : i + 100] for i in range(0, len(b64), 100)]
    lines = [
        f'// Base sem nada (manequim do criador em camadas) — sheet "basemanequim" '
        f"({CELL * 3}x{CELL * 5} WebP, grade 3x5, célula {CELL}, fundo transparente)",
        "// Linhas: S frente / SE diagonal-frente / E lado / NE diagonal-costas / N costas;",
        "// colunas: passo / meio (parado) / passo. SW/W/NW = flip horizontal no render.",
        "// Gerado por scripts/build-base-manequim-sheet.py — não editar à mão.",
        'export default "data:image/webp;base64," +',
    ]
    lines += [f'  "{c}"' + (";" if i == len(chunks) - 1 else " +") for i, c in enumerate(chunks)]
    out = pathlib.Path(args.out)
    out.write_text("\n".join(lines) + "\n")
    print(f"{out} sheet={sheet.size} webp={len(data) // 1024}KB ts={out.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()

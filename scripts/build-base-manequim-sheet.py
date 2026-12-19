#!/usr/bin/env python3
"""Monta a sheet `basemanequim` (base sem nada aprovada pelo Otávio).

Folha oficial do criador em camadas: manequim careca, sem olhos/boca/
cabelo, macacão cinza simples — 5 direções x 3 frames numa imagem só
(~/workspace/base-sem-nada-5direcoes-transparente.png, 1536x2560).
Aqui cada frame é alinhado pelo EIXO DA CABEÇA (centroide do topo do
sprite) com UMA escala única para a folha inteira — nunca recentrar
pela caixa do sprite (a caixa muda com a passada e o corpo balança)
nem esticar frame a frame. Mesma linha dos pés, centro simétrico.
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
    # Coleta frames + eixo da cabeça (centroide alfa dos 45% superiores
    # da caixa). O eixo do corpo é a cabeça, não o centro da caixa:
    # perna p/ frente/trás muda a caixa, mas a cabeça fica no eixo.
    frames = []
    heights = []
    for row in range(5):
        for col in range(3):
            cell = im.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
            bbox = cell.getchannel("A").getbbox()
            frame = cell.crop(bbox)
            alpha = frame.getchannel("A")
            head_h = max(1, round(frame.height * 0.45))
            px = alpha.load()
            sx = sw = 0.0
            for yy in range(head_h):
                for xx in range(frame.width):
                    a = px[xx, yy]
                    if a > 24:
                        sx += xx * a
                        sw += a
            axis_x = sx / sw if sw else frame.width / 2
            frames.append((row, col, frame, axis_x))
            heights.append(frame.height)
    heights.sort()
    median_h = heights[len(heights) // 2]
    scale = TARGET_H / median_h  # UMA escala p/ folha toda: sem esticar
    sheet = Image.new("RGBA", (CELL * 3, CELL * 5), (0, 0, 0, 0))
    for row, col, frame, axis_x in frames:
        nf = frame.resize(
            (round(frame.width * scale), round(frame.height * scale)),
            Image.LANCZOS,
        )
        # Eixo da cabeça no centro da célula; pés na mesma linha.
        x = round(col * CELL + CELL / 2 - axis_x * scale)
        y = row * CELL + BASELINE - nf.height
        sheet.alpha_composite(nf, (x, y))
    # Folha refeita também como PNG p/ conferência (workspace).
    sheet.save(pathlib.Path.home() / "workspace/base-sem-nada-tileset-refeito.png")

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

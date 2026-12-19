#!/usr/bin/env python3
"""Monta a sheet `basefirered` (base sem nada, câmera estilo FireRed).

Folha 8 direções x 8 frames de caminhada numa imagem só
(~/workspace/base-firered-8x8-transparente.png, 2048x2048), vista
top-down 3/4 (alta, levemente de frente — nunca full de cima).
Linhas: S baixo / SE baixo-direita / E direita / NE cima-direita /
N cima / NW cima-esquerda / W esquerda / SW baixo-esquerda.
Tudo centralizado e simétrico (pedido do Otávio): o centro da cabeça
fica exatamente no centro da célula em todos os frames, todos com a
MESMA altura exata e os pés na mesma linha — sem deslocamento lateral
entre frames. A escala de cada frame é uniforme (x=y, sem deformar);
a variação de altura da arte gerada é de ~2%, absorvida sem esticar.
8x8, célula 256, WebP transparente em data URI (módulo TS).
"""
import argparse
import base64
import io
import pathlib

from PIL import Image

CELL = 256
QUALITY = 72
TARGET_H = round(CELL * 0.898)
BASELINE = round(CELL * 0.949)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--src",
        default=str(pathlib.Path.home() / "workspace/base-firered-8x8-transparente.png"),
    )
    ap.add_argument(
        "--out",
        default=str(
            pathlib.Path(__file__).resolve().parent.parent
            / "src/assets/images/grande/basefirered.ts"
        ),
    )
    args = ap.parse_args()

    im = Image.open(pathlib.Path(args.src).expanduser()).convert("RGBA")
    assert im.size == (2048, 2048), im.size
    cw, ch = im.width // 8, im.height // 8
    frames = []
    heights = []
    for row in range(8):
        for col in range(8):
            cell = im.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))
            bbox = cell.getchannel("A").getbbox()
            frame = cell.crop(bbox)
            # Eixo simétrico = centro da cabeça (caixa dos 42% superiores).
            head_h = max(1, round(frame.height * 0.42))
            head = frame.crop((0, 0, frame.width, head_h)).getchannel("A").getbbox()
            axis_x = (head[0] + head[2]) / 2 if head else frame.width / 2
            frames.append((row, col, frame, axis_x))
            heights.append(frame.height)
    sheet = Image.new("RGBA", (CELL * 8, CELL * 8), (0, 0, 0, 0))
    for row, col, frame, axis_x in frames:
        # Mesma altura exata em todos os frames, escala uniforme x=y.
        scale = TARGET_H / frame.height
        nf = frame.resize(
            (round(frame.width * scale), TARGET_H),
            Image.LANCZOS,
        )
        # Cabeça exatamente no centro da célula; pés na mesma linha.
        x = round(col * CELL + CELL / 2 - axis_x * scale)
        y = row * CELL + BASELINE - TARGET_H
        sheet.alpha_composite(nf, (x, y))
    # Correções do Otávio: linha de cima (N) refeita andando e
    # centralizada; linha esquerda (W) estava sem andar — vira o flip
    # da direita (E), que anda, mantendo eixo simétrico.
    cima = Image.open(
        pathlib.Path.home() / "workspace/topdown-cima-8frames-centralizado-transparente.png"
    ).convert("RGBA")
    ccw = cima.width // 8
    for col in range(8):
        cell = cima.crop((col * ccw, 0, (col + 1) * ccw, cima.height))
        frame = cell.crop(cell.getchannel("A").getbbox())
        head = frame.crop(
            (0, 0, frame.width, max(1, round(frame.height * 0.42)))
        ).getchannel("A").getbbox()
        axis_x = (head[0] + head[2]) / 2 if head else frame.width / 2
        scale = TARGET_H / frame.height
        nf = frame.resize((round(frame.width * scale), TARGET_H), Image.LANCZOS)
        blank = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        blank.alpha_composite(
            nf, (round(CELL / 2 - axis_x * scale), BASELINE - TARGET_H)
        )
        sheet.paste(blank, (col * CELL, 4 * CELL))
    for col in range(8):
        east = sheet.crop((col * CELL, 2 * CELL, (col + 1) * CELL, 3 * CELL))
        sheet.paste(east.transpose(Image.FLIP_LEFT_RIGHT), (col * CELL, 6 * CELL))
    sheet.save(pathlib.Path.home() / "workspace/base-firered-8x8-processada.png")

    buf = io.BytesIO()
    sheet.save(buf, "WEBP", quality=QUALITY, method=4)
    data = buf.getvalue()
    b64 = base64.b64encode(data).decode()
    chunks = [b64[i : i + 100] for i in range(0, len(b64), 100)]
    lines = [
        f'// Base sem nada estilo FireRed — sheet "basefirered" '
        f"({CELL * 8}x{CELL * 8} WebP, grade 8x8, célula {CELL}, fundo transparente)",
        "// Linhas: S / SE / E / NE / N / NW / W / SW; colunas: 8 frames de caminhada.",
        "// Gerado por scripts/build-base-firered-sheet.py — não editar à mão.",
        'export default "data:image/webp;base64," +',
    ]
    lines += [f'  "{c}"' + (";" if i == len(chunks) - 1 else " +") for i, c in enumerate(chunks)]
    out = pathlib.Path(args.out)
    out.write_text("\n".join(lines) + "\n")
    print(f"{out} sheet={sheet.size} webp={len(data) // 1024}KB ts={out.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()

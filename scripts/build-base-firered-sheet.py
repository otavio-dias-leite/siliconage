#!/usr/bin/env python3
"""Monta a sheet `basefirered` (base sem nada, câmera estilo FireRed).

Folha 8 direções x 8 frames de caminhada numa imagem só
(~/workspace/base-firered-8x8-transparente.png, 2048x2048), vista
top-down 3/4 (alta, levemente de frente — nunca full de cima).
Linhas: S baixo / SE baixo-direita / E direita / NE cima-direita /
N cima / NW cima-esquerda / W esquerda / SW baixo-esquerda.
Cada frame é alinhado pelo EIXO DA CABEÇA (centroide do topo do
sprite) com UMA escala única para a folha inteira — nunca recentrar
pela caixa do sprite (a caixa muda com a passada e o corpo balança)
nem esticar frame a frame. Mesma linha dos pés, centro simétrico.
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
    sheet = Image.new("RGBA", (CELL * 8, CELL * 8), (0, 0, 0, 0))
    for row, col, frame, axis_x in frames:
        nf = frame.resize(
            (round(frame.width * scale), round(frame.height * scale)),
            Image.LANCZOS,
        )
        x = round(col * CELL + CELL / 2 - axis_x * scale)
        y = row * CELL + BASELINE - nf.height
        sheet.alpha_composite(nf, (x, y))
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

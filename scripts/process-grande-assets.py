#!/usr/bin/env python3
"""Grande atualização — pipeline de arte/assets do Silicon Age.

Recorta sprites das folhas de referência do Otávio (estilo super deformed
chibi dark fantasy), remove o fundo escuro com transparência real, normaliza
em sprite sheets de grade regular, otimiza em WebP e emite módulos .ts com
data URI em src/assets/images/grande/ (o snapshot do GitHub só aceita UTF-8,
mesmo padrão de src/assets/images/alpha1/).

Uso:
    python3 scripts/process-grande-assets.py [--refs DIR] [--out DIR]

Refs padrão: ~/workspace/user/media_library/image/
Saída padrão: <repo>/src/assets/images/grande/

Remoção de fundo (cuidadosa p/ não comer contorno/personagem escuro):
  * distância de Chebyshev (max |canal - fundo|) de cada pixel à cor de fundo
    amostrada da folha;
  * flood fill a partir das bordas do recorte só atravessa pixels com
    distância <= flood_thr (fundo + grade fraca do tileset). O contorno
    escuro e o cabelo azul-marinho têm distância maior e ficam intactos;
  * feather: pixels vizinhos da região inundada com distância < feather_thr
    ganham alpha proporcional (anti-alias da borda). Nas folhas com glow
    (slimes/armas) o feather se expande pelo degradê do brilho (expand=True)
    para não sobrar um disco escuro ao redor do sprite;
  * bolsões fechados NÃO são apagados globalmente: pixels internos da cor
    do fundo (sombra do cabelo/capuz escuros) seriam furados. Bolsão de
    fundo fechado aparece como sombra escura, o que é aceitável;
  * retângulos `erase` manuais apagam sobras conhecidas (ex.: feixe de luz
    da torre, moldura do tileset).

Verificação embutida: após gerar cada sheet, decodifica o WebP e confere
cantos de cada célula transparentes e sprite opaco presente em cada célula
usada. Falha alto (exit != 0) se algo estiver errado.

Decoração de interior (frente decoração+grupo): as folhas de referência
NÃO trazem mobiliário (bancada de bar, banco, mesa, bigorna, forja,
prateleira, cama, caneca, frasco, pedra) — esses sprites são DESENHADOS
em 2D por este script (funções draw_*), na mesma paleta dark fantasy
(madeira escura, metal, circuito vermelho/ciano) e com transparência
real. Cerca e escada são recortadas da folha tileset2 (image.png).

Derivados documentados (sem referência direta nas folhas):
  * ground.magma: tile de praça de pedra recolorido p/ basalto/magma;
  * ground.areia: tile de terra arenosa com leve aquecimento de cor.
"""
from __future__ import annotations

import argparse
import base64
import io
import os
import sys
from collections import deque

from PIL import Image, ImageChops, ImageDraw, ImageFilter

# ---------------------------------------------------------------- fontes ---
# arquivo -> (cor de fundo amostrada, flood_thr, feather_thr, expand_glow)
SOURCES = {
    # flood_thr baixo nas folhas lisas: o contorno escuro (distância ~18)
    # vira barreira e o flood não percola p/ dentro do cabelo/capuz escuros.
    # No tileset o flood precisa atravessar a grade fraca (distância ~17-20),
    # senão a grade prende bolsões de fundo atrás dos sprites.
    "npcs":     ("image-d3cd711e.png", (25, 27, 31), 7, 26, False),
    "weapons":  ("image-d09aab26.png", (25, 27, 31), 7, 34, True),
    "vehicles": ("image-f8721644.png", (26, 28, 32), 7, 26, False),
    "slimes":   ("image-36ed3015.png", (25, 27, 31), 7, 30, True),
    "player":   ("image-b8a0cb2a.png", (24, 26, 30), 7, 26, False),
    "tileset":  ("image.jpg",          (31, 37, 47), 20, 38, False),
    "tileset2": ("image.png",          (35, 38, 49), 20, 38, False),
}

# item = (id, fonte, caixa (x0,y0,x1,y1) na folha, opções)
# opções: erase=[caixas na folha], tint="magma"|"areia"
def item(id_, src, box, **opts):
    return (id_, src, box, opts)


SHEETS = {
    # grade 3x2, célula 192x256, escala uniforme, alinhado embaixo
    "npcs": dict(cols=3, rows=2, cell=(192, 256), align="bottom", uniform=True, items=[
        item("npc.ferreiro",   "npcs", (20, 240, 255, 580)),
        item("npc.velha",      "npcs", (250, 290, 485, 580)),
        item("npc.alquimista", "npcs", (480, 260, 660, 580)),
        item("npc.guerreiro",  "npcs", (655, 180, 880, 580)),
        item("npc.mago",       "npcs", (888, 260, 1100, 580)),
        item("npc.taverneiro", "npcs", (1095, 260, 1320, 580)),
    ]),
    # grade 3x3, célula 192x192, centrado. SÓ hand-items: sprite é o item
    # sozinho, sem mão desenhada (correção do Otávio). Escudo é equipment.
    "weapons": dict(cols=3, rows=3, cell=(192, 192), align="center", uniform=False, items=[
        item("weapon.espada",  "weapons", (40, 65, 320, 375)),
        item("weapon.adagas",  "weapons", (310, 100, 555, 360)),
        item("weapon.martelo", "weapons", (555, 85, 800, 360), erase=[(760, 320, 800, 360)]),
        item("weapon.machado", "weapons", (780, 55, 1070, 385), erase=[(780, 100, 820, 240)]),
        item("weapon.besta",   "weapons", (45, 430, 310, 700)),
        item("weapon.arco",    "weapons", (300, 405, 560, 705)),
        item("weapon.pistola", "weapons", (590, 435, 795, 690)),
        item("weapon.cajado",  "weapons", (770, 405, 1030, 710), erase=[(770, 405, 800, 560)]),
        item("weapon.rifle",   "weapons", (1020, 420, 1300, 705), erase=[(1020, 420, 1050, 560)]),
    ]),
    # grade 3x2, célula 192x192, centrado. Equipment = preso ao corpo
    # (sela/armadura/manto/capuz/escudo), NUNCA arma de mão. Sela/manto/
    # armadura/capuz/escudo-robótico vêm da sheet alpha1 equipables (já
    # transparente, grade 4x2 célula 384); escudo de circuitos da ref. armas.
    "equipment": dict(cols=3, rows=2, cell=(192, 192), align="center", uniform=False, items=[
        item("equipment.sela",            "alpha", (0, 0, 384, 384)),
        item("equipment.manto-mago",      "alpha", (384, 0, 768, 384)),
        item("equipment.armadura-placas", "alpha", (768, 0, 1152, 384)),
        item("equipment.capuz-ladino",    "alpha", (1152, 0, 1536, 384)),
        item("equipment.escudo",          "weapons", (1060, 100, 1310, 350)),
        item("equipment.escudo-robotico", "alpha", (1152, 384, 1536, 768)),
    ]),
    # grade 4x1, célula 256x256, escala uniforme, alinhado embaixo
    "vehicles": dict(cols=4, rows=1, cell=(256, 256), align="bottom", uniform=True, items=[
        item("vehicle.dirigivel", "vehicles", (35, 210, 360, 550)),
        item("vehicle.navio",     "vehicles", (350, 185, 685, 555), erase=[(350, 185, 390, 340)]),
        item("vehicle.barco",     "vehicles", (700, 330, 990, 540)),
        item("vehicle.trem",      "vehicles", (985, 260, 1315, 565)),
    ]),
    # grade 5x1, célula 192x192, alinhado embaixo
    "slimes": dict(cols=5, rows=1, cell=(192, 192), align="bottom", uniform=False, items=[
        item("slime.fogo",     "slimes", (45, 305, 265, 500)),
        item("slime.sombra",   "slimes", (285, 270, 535, 500)),
        item("slime.robotico", "slimes", (555, 305, 790, 500)),
        item("slime.pedra",    "slimes", (810, 280, 1050, 505)),
        item("slime.magma",    "slimes", (1065, 255, 1310, 510)),
    ]),
    # grade 4x2, célula 256x256, alinhado embaixo (fit individual;
    # tamanho relativo vai no campo `scale` do catálogo)
    "establishments": dict(cols=4, rows=2, cell=(256, 256), align="bottom", uniform=False, items=[
        item("establishment.castelo",      "tileset", (65, 75, 495, 395)),
        item("establishment.forja",        "tileset", (60, 795, 350, 1125)),
        item("establishment.casa",         "tileset", (390, 785, 715, 1125)),
        item("establishment.torre",        "tileset", (715, 775, 875, 1120),
             erase=[(850, 775, 875, 950)]),  # corta o feixe de luz
        item("establishment.casa-solar",   "tileset", (60, 1150, 400, 1470)),
        item("establishment.casa-pequena", "tileset", (385, 1125, 520, 1295)),
        item("establishment.estabulo",     "tileset", (605, 1120, 875, 1295)),
        item("establishment.barraca",      "tileset", (675, 1285, 875, 1465)),
    ]),
    # grade 5x4, célula 160x160, alinhado embaixo
    "props": dict(cols=5, rows=4, cell=(160, 160), align="bottom", uniform=False, items=[
        item("prop.arvore-sombra",    "tileset", (1380, 790, 1575, 1030)),
        item("prop.arvore-planta",    "tileset", (1715, 790, 1900, 1010)),
        item("prop.arvore-azul",      "tileset", (1565, 800, 1720, 1005)),
        item("prop.cogumelo",         "tileset", (2070, 815, 2150, 910)),
        item("prop.cogumelo-vermelho", "tileset", (2235, 820, 2315, 910)),
        item("prop.cristal",          "tileset", (1545, 1005, 1635, 1115)),
        item("prop.cristal-rosa",     "tileset", (1635, 1010, 1715, 1100)),
        item("prop.cristal-roxo",     "tileset", (2235, 1000, 2330, 1095)),
        item("prop.bau",              "tileset", (1055, 920, 1125, 1000)),
        item("prop.bau-ouro",         "tileset", (1195, 912, 1280, 1002)),
        item("prop.barril",           "tileset", (908, 1010, 975, 1085)),
        item("prop.lanterna",         "tileset", (915, 800, 975, 910)),
        item("prop.tocha",            "tileset", (1060, 790, 1115, 915)),
        item("prop.caixa",            "tileset", (980, 915, 1050, 1000)),
        item("prop.ponte",            "tileset", (2080, 460, 2270, 600)),
        item("prop.tronco",           "tileset", (2000, 990, 2135, 1095)),
        item("prop.fogueira",         "tileset", (985, 1240, 1045, 1310)),
        item("prop.pedra-runa",       "tileset", (2135, 990, 2230, 1095)),
    ]),

    # grade 4x3, célula 192x192 — DECORAÇÃO de interior (kind decoration):
    # mobiliário desenhado 2D (draw_*) + cerca/escada recortadas do tileset2
    "decorations": dict(cols=4, rows=3, cell=(192, 192), align="bottom", uniform=False, items=[
        item("decoration.bancada-bar", "drawn", None, draw="bancada"),
        item("decoration.banco",       "drawn", None, draw="banco"),
        item("decoration.mesa",        "drawn", None, draw="mesa"),
        item("decoration.bigorna",     "drawn", None, draw="bigorna"),
        item("decoration.forja",       "drawn", None, draw="forja"),
        item("decoration.prateleira",  "drawn", None, draw="prateleira"),
        item("decoration.cama",        "drawn", None, draw="cama"),
        item("decoration.cerca",       "tileset2", (445, 505, 533, 565)),
        item("decoration.pedra",       "drawn", None, draw="pedra"),
        item("decoration.caneca",      "drawn", None, draw="caneca"),
        item("decoration.frasco",      "drawn", None, draw="frasco"),
        item("decoration.escada",      "tileset2", (1015, 615, 1065, 725)),
    ]),
    # grade 4x3, célula 192x160, centrado (tiles isométricos = vista superior)
    "ground": dict(cols=4, rows=3, cell=(192, 160), align="center", uniform=False, items=[
        item("ground.grama",    "tileset", (1755, 86, 1905, 199), erase=[(1755, 175, 1800, 199)]),
        item("ground.terra",    "tileset", (1928, 84, 2080, 196)),
        item("ground.pedra",    "tileset", (1405, 216, 1560, 329), erase=[(1520, 216, 1560, 260)]),
        item("ground.praca",    "tileset", (1580, 86, 1735, 199), erase=[(1580, 175, 1640, 199), (1690, 175, 1735, 199)]),
        item("ground.areia",    "tileset", (2100, 84, 2255, 196), tint="areia"),
        item("ground.magma",    "tileset", (1580, 86, 1735, 199), tint="magma", erase=[(1580, 175, 1640, 199), (1690, 175, 1735, 199)]),
        item("ground.agua",     "tileset", (2280, 606, 2450, 734)),
        item("ground.ponte",    "tileset", (2275, 206, 2445, 334)),
        item("ground.planalto", "tileset", (2470, 91, 2650, 309)),
        item("ground.floresta", "tileset", (1755, 361, 1905, 474), erase=[(1755, 440, 1800, 474)]),
        item("ground.madeira",  "tileset", (2100, 341, 2255, 464)),
        item("ground.metal",    "tileset", (1928, 211, 2080, 329)),
    ]),
}

# PADRÃO 3x3 DE TILESETS (Otávio, 2026-12-19 — docs/TILESET_3X3.md):
#   1. resolução normal (Otávio simplificou em 2026-12-19 p/ entregar
#      rápido: sem 3x; célula do player continua 96x80);
#   2. animação de 3 frames por direção (passo esquerdo / parado / passo
#      direito), mantendo as 8 direções;
#   3. chão em autotile 3x3 (centro, bordas e cantos) — ver NatureGround.ts.
#
# Player: a folha de referência tem 8 direções (linhas) x 8 frames
# (colunas). Centros medidos por componentes: colunas a cada 112px a partir
# de x=280, linhas a cada 90px a partir de y=65. Recorte fixo 112x90 por
# frame (sem trim individual, p/ animação estável). Da folha escolhemos os
# 3 frames do padrão: coluna 1 = passo esquerdo, 0 = parado, 5 = passo
# direito (meio ciclo depois do esquerdo). Sheet final: grade 3x8,
# célula 96x80 (resolução normal), a partir do recorte original.
PLAYER = dict(cols=3, rows=8, cell=(96, 80), crop=(112, 90),
              frame_cols=[1, 0, 5],
              col_centers=[280 + 112 * i for i in range(8)],
              row_centers=[65 + 90 * i for i in range(8)],
              directions=["S", "SE", "E", "NE", "N", "NW", "W", "SW"])

PAD = 4  # margem interna da célula (px)


# ------------------------------------------------------------ fundo/alpha --
def distance_map(crop: Image.Image, bg: tuple[int, int, int]) -> list[int]:
    """max |canal - fundo| por pixel, usando só operações PIL."""
    bg_img = Image.new("RGB", crop.size, bg)
    diff = ImageChops.difference(crop, bg_img)
    r, g, b = diff.split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), b)
    return list(d.getdata())


def remove_background(crop: Image.Image, bg, flood_thr, feather_thr, expand):
    """Devolve RGBA com fundo transparente (flood fill a partir das bordas)."""
    w, h = crop.size
    dist = distance_map(crop, bg)
    alpha = bytearray([255]) * (w * h)
    flooded = bytearray(w * h)
    queue: deque[int] = deque()

    def seed(i: int):
        if not flooded[i] and dist[i] <= flood_thr:
            flooded[i] = 1
            alpha[i] = 0
            queue.append(i)

    for x in range(w):
        seed(x)
        seed((h - 1) * w + x)
    for y in range(h):
        seed(y * w)
        seed(y * w + w - 1)
    while queue:
        i = queue.popleft()
        x, y = i % w, i // w
        if x > 0:
            seed(i - 1)
        if x < w - 1:
            seed(i + 1)
        if y > 0:
            seed(i - w)
        if y < h - 1:
            seed(i + w)

    # feather: vizinhos da região inundada com distância < feather_thr
    span = max(1, feather_thr - flood_thr)
    frontier: deque[int] = deque()
    seen = bytearray(w * h)
    for i in range(w * h):
        if flooded[i]:
            x, y = i % w, i // w
            for j in (i - 1 if x > 0 else -1, i + 1 if x < w - 1 else -1,
                      i - w if y > 0 else -1, i + w if y < h - 1 else -1):
                if j >= 0 and not flooded[j] and not seen[j] and dist[j] < feather_thr:
                    seen[j] = 1
                    frontier.append(j)
    while frontier:
        i = frontier.popleft()
        alpha[i] = max(0, min(255, int(255 * (dist[i] - flood_thr) / span)))
        if not expand:
            continue
        x, y = i % w, i // w
        for j in (i - 1 if x > 0 else -1, i + 1 if x < w - 1 else -1,
                  i - w if y > 0 else -1, i + w if y < h - 1 else -1):
            if j >= 0 and not flooded[j] and not seen[j] and dist[j] < feather_thr:
                seen[j] = 1
                frontier.append(j)

    out = crop.convert("RGBA")
    out.putalpha(Image.frombytes("L", (w, h), bytes(alpha)))
    return out


def apply_tint(img: Image.Image, tint: str) -> Image.Image:
    """Variantes derivadas documentadas (magma/areia)."""
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if tint == "areia":
                # aquece e tira o verde da grama -> terra arenosa
                px[x, y] = (min(255, int(max(r, g) * 1.22)),
                            min(255, int(g * 0.92 + r * 0.18)),
                            int(b * 0.58), a)
            elif tint == "magma":
                # pedra -> basalto escuro; as fendas escuras entre as pedras
                # viram lava brilhante (rede de circuitos de magma)
                lum = (r * 299 + g * 587 + b * 114) // 1000
                if lum < 52:        # fenda de lava
                    t = lum / 52
                    px[x, y] = (255, int(70 + 90 * t), int(14 + 26 * t), a)
                elif lum < 88:      # rocha quente ao redor da fenda
                    t = (lum - 52) / 36
                    px[x, y] = (int(150 - 80 * t), int(52 - 22 * t),
                                int(30 - 8 * t), a)
                else:               # basalto
                    v = int(lum * 0.42)
                    px[x, y] = (v + 14, int(v * 0.82) + 9, int(v * 0.78) + 9, a)
    return img


# ------------------------------------------------- decoração desenhada 2D --
# Mobiliário sem referência nas folhas: desenhado em formas 2D simples na
# paleta dark fantasy do jogo (madeira escura, ferro, circuito vermelho).
_OUT = (26, 15, 10, 255)      # contorno
_WOOD = (107, 66, 38, 255)
_WOOD_L = (150, 98, 55, 255)
_WOOD_D = (74, 44, 23, 255)
_IRON = (58, 63, 74, 255)
_IRON_L = (120, 130, 145, 255)
_RED = (239, 68, 68, 255)
_CYAN = (34, 211, 238, 255)
_GOLD = (245, 158, 11, 255)
_FIRE = (249, 115, 22, 255)
_FIRE_L = (253, 224, 71, 255)
_STONE = (96, 100, 110, 255)
_STONE_D = (64, 68, 78, 255)


def _canvas():
    img = Image.new("RGBA", (320, 320), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def _rr(d, box, fill, r=10, w=6):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=_OUT, width=w)


def draw_bancada():
    img, d = _canvas()
    _rr(d, (20, 120, 300, 155), _WOOD_L, 8)                    # tampo
    _rr(d, (38, 155, 282, 300), _WOOD, 6)                      # corpo
    for x in (78, 138, 198):                                   # painéis
        _rr(d, (x, 180, x + 44, 275), _WOOD_D, 6, 4)
    d.line([(52, 168), (268, 168)], fill=_RED, width=5)        # circuito
    for x in (52, 268):
        d.ellipse([x - 7, 161, x + 7, 175], fill=_RED, outline=_OUT, width=3)
    # canecas sobre o tampo
    for x in (70, 225):
        _rr(d, (x, 82, x + 34, 120), _GOLD, 6, 5)
        d.arc([x + 26, 88, x + 52, 114], -70, 70, fill=_OUT, width=6)
        d.ellipse([x - 2, 74, x + 36, 90], fill=(255, 243, 199, 255), outline=_OUT, width=4)
    return img


def draw_banco():
    img, d = _canvas()
    _rr(d, (70, 60, 250, 92), _WOOD_L, 10)                     # encosto
    _rr(d, (88, 92, 112, 165), _WOOD_D, 6, 5)
    _rr(d, (208, 92, 232, 165), _WOOD_D, 6, 5)
    _rr(d, (45, 165, 275, 200), _WOOD, 10)                     # assento
    for x in (70, 225):
        _rr(d, (x, 200, x + 26, 300), _WOOD_D, 6, 5)           # pernas
    d.line([(83, 258), (238, 258)], fill=_WOOD_D, width=12)    # travessa
    d.line([(95, 76), (225, 76)], fill=_RED, width=5)
    return img


def draw_mesa():
    img, d = _canvas()
    _rr(d, (25, 130, 295, 162), _WOOD_L, 8)                    # tampo
    for x in (55, 240):
        _rr(d, (x, 162, x + 26, 300), _WOOD_D, 6, 5)
    d.line([(68, 252), (252, 252)], fill=_WOOD_D, width=12)
    # vela + caneca sobre a mesa
    _rr(d, (150, 92, 172, 130), (240, 230, 210, 255), 5, 4)
    d.polygon([(161, 58), (150, 88), (172, 88)], fill=_FIRE_L, outline=_OUT)
    _rr(d, (215, 98, 247, 130), _GOLD, 6, 5)
    d.ellipse([213, 90, 249, 104], fill=(255, 243, 199, 255), outline=_OUT, width=4)
    return img


def draw_bigorna():
    img, d = _canvas()
    _rr(d, (95, 235, 225, 300), _WOOD_D, 8)                    # cepo
    d.polygon([(60, 150), (190, 118), (275, 132), (275, 158),
               (195, 168), (195, 205), (225, 235), (95, 235),
               (125, 205), (125, 168), (60, 175)], fill=_IRON, outline=_OUT)
    d.line([(70, 158), (268, 142)], fill=_IRON_L, width=9)     # face polida
    d.line([(140, 190), (185, 190)], fill=_RED, width=5)       # circuito
    d.ellipse([156, 183, 170, 197], fill=_RED, outline=_OUT, width=3)
    return img


def draw_forja():
    img, d = _canvas()
    _rr(d, (55, 90, 265, 300), _STONE_D, 16)                   # corpo de pedra
    for y in (140, 200, 258):
        d.line([(62, y), (258, y)], fill=_STONE, width=7)
    d.pieslice([95, 130, 225, 300], 180, 360, fill=(20, 10, 8, 255), outline=_OUT, width=6)
    d.rectangle([95, 215, 225, 300], fill=(20, 10, 8, 255))
    d.polygon([(160, 168), (122, 250), (140, 292), (182, 292), (200, 250)],
              fill=_FIRE, outline=_OUT)                        # chama
    d.polygon([(160, 205), (140, 262), (150, 292), (172, 292), (182, 262)],
              fill=_FIRE_L)
    _rr(d, (128, 42, 192, 95), _IRON, 8)                       # chaminé
    d.line([(75, 112), (245, 112)], fill=_RED, width=5)
    return img


def draw_prateleira():
    img, d = _canvas()
    for x in (45, 252):
        _rr(d, (x, 40, x + 24, 300), _WOOD_D, 6, 5)            # laterais
    for y in (118, 198, 278):
        _rr(d, (38, y, 282, y + 20), _WOOD, 6, 5)              # pranchas
    # frascos e livros nas prateleiras
    for (x, y, c) in [(85, 72, _CYAN), (130, 66, _RED), (185, 74, (167, 139, 250, 255)),
                      (90, 152, _GOLD), (205, 150, _CYAN)]:
        _rr(d, (x, y, x + 30, y + 46), c, 9, 4)
        _rr(d, (x + 8, y - 14, x + 22, y + 2), _WOOD_D, 4, 3)
    for (x, y) in [(150, 158), (168, 158), (235, 78)]:
        _rr(d, (x, y, x + 16, y + 40), _WOOD_L, 3, 4)          # livros
    d.line([(60, 60), (60, 260)], fill=_RED, width=4)
    return img


def draw_cama():
    img, d = _canvas()
    _rr(d, (30, 110, 66, 300), _WOOD_D, 8)                     # cabeceira
    _rr(d, (254, 150, 290, 300), _WOOD_D, 8)                   # peseira
    _rr(d, (55, 185, 265, 245), (88, 28, 40, 255), 12)         # cobertor vinho
    _rr(d, (55, 165, 265, 200), (226, 214, 196, 255), 10)      # lençol
    _rr(d, (66, 150, 140, 192), (245, 240, 228, 255), 12, 5)   # travesseiro
    d.line([(70, 228), (250, 228)], fill=_RED, width=5)
    for x in (60, 240):
        _rr(d, (x, 245, x + 22, 300), _WOOD_D, 5, 4)
    return img


def draw_pedra():
    img, d = _canvas()
    d.polygon([(55, 285), (75, 185), (140, 120), (225, 135), (272, 210), (262, 285)],
              fill=_STONE, outline=_OUT)
    d.polygon([(140, 120), (225, 135), (200, 205), (120, 200)], fill=_STONE_D)
    d.line([(120, 200), (200, 205), (262, 285)], fill=_OUT, width=5)
    d.line([(150, 235), (205, 225)], fill=_CYAN, width=5)      # runa/circuito
    d.line([(178, 212), (178, 248)], fill=_CYAN, width=5)
    return img


def draw_caneca():
    img, d = _canvas()
    _rr(d, (95, 105, 215, 290), _WOOD, 14)                     # corpo de madeira
    for x in (128, 160, 192):
        d.line([(x, 118), (x, 278)], fill=_WOOD_D, width=6)
    d.arc([195, 140, 285, 250], -75, 75, fill=_OUT, width=16)  # alça
    d.ellipse([88, 82, 222, 122], fill=(255, 243, 199, 255), outline=_OUT, width=6)
    for (x, y, r) in [(120, 78, 20), (160, 66, 24), (198, 80, 18)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 250, 230, 255), outline=_OUT, width=4)
    d.rectangle([95, 168, 215, 184], fill=_IRON, outline=_OUT, width=4)
    return img


def draw_frasco():
    img, d = _canvas()
    d.ellipse([80, 140, 240, 300], fill=(34, 140, 160, 255), outline=_OUT, width=7)
    d.pieslice([92, 185, 228, 300], 0, 180, fill=_CYAN)        # líquido
    _rr(d, (138, 78, 182, 150), (180, 225, 235, 255), 8, 6)    # gargalo
    _rr(d, (132, 48, 188, 82), _WOOD_L, 6, 5)                  # rolha
    for (x, y, r) in [(130, 240, 13), (175, 262, 10), (160, 218, 8)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(220, 250, 255, 255))
    return img


DRAWN = {
    "bancada": draw_bancada, "banco": draw_banco, "mesa": draw_mesa,
    "bigorna": draw_bigorna, "forja": draw_forja, "prateleira": draw_prateleira,
    "cama": draw_cama, "pedra": draw_pedra, "caneca": draw_caneca,
    "frasco": draw_frasco,
}


def extract(refs: dict[str, Image.Image], src_key: str, box, opts) -> Image.Image:
    if src_key == "drawn":
        # mobiliário desenhado 2D (sem referência nas folhas), já transparente
        sprite = DRAWN[opts["draw"]]()
    elif src_key == "alpha":
        # sheet alpha1 equipables: já vem com transparência real
        sprite = refs["alpha-equipables"].crop(box)
    else:
        fname, bg, flood_thr, feather_thr, expand = SOURCES[src_key]
        crop = refs[fname].crop(box)
        sprite = remove_background(crop, bg, flood_thr, feather_thr, expand)
    for ex in opts.get("erase", []):
        # caixa em coordenadas da folha -> coordenadas do recorte
        rel = (ex[0] - box[0], ex[1] - box[1], ex[2] - box[0], ex[3] - box[1])
        sprite.paste((0, 0, 0, 0), rel)
    if opts.get("tint"):
        sprite = apply_tint(sprite, opts["tint"])
    # trim pelo alpha (margem de 2px), sem comer o sprite
    bbox = sprite.getchannel("A").point(lambda a: 255 if a > 10 else 0).getbbox()
    if bbox is None:
        raise ValueError(f"recorte vazio: {src_key} {box}")
    bbox = (max(0, bbox[0] - 2), max(0, bbox[1] - 2),
            min(sprite.width, bbox[2] + 2), min(sprite.height, bbox[3] + 2))
    return sprite.crop(bbox)


# ----------------------------------------------------------------- sheets --
def build_sheet(spec, sprites: list[Image.Image]) -> Image.Image:
    cols, rows, (cw, ch) = spec["cols"], spec["rows"], spec["cell"]
    sheet = Image.new("RGBA", (cols * cw, rows * ch), (0, 0, 0, 0))
    if spec.get("uniform"):
        scale = min(min((cw - 2 * PAD) / s.width, (ch - 2 * PAD) / s.height)
                    for s in sprites)
        scales = [scale] * len(sprites)
    else:
        scales = [min((cw - 2 * PAD) / s.width, (ch - 2 * PAD) / s.height)
                  for s in sprites]
    for idx, (sprite, scale) in enumerate(zip(sprites, scales)):
        nw = max(1, round(sprite.width * scale))
        nh = max(1, round(sprite.height * scale))
        resized = sprite.resize((nw, nh), Image.LANCZOS)
        cx, cy = (idx % cols) * cw, (idx // cols) * ch
        x = cx + (cw - nw) // 2
        y = cy + ch - PAD - nh if spec["align"] == "bottom" else cy + (ch - nh) // 2
        sheet.alpha_composite(resized, (x, y))
    return sheet


def build_player(refs: dict[str, Image.Image]) -> Image.Image:
    fname, bg, flood_thr, feather_thr, expand = SOURCES["player"]
    src = refs[fname]
    cw, ch = PLAYER["cell"]
    crop_w, crop_h = PLAYER["crop"]
    sheet = Image.new("RGBA", (PLAYER["cols"] * cw, PLAYER["rows"] * ch), (0, 0, 0, 0))
    scale = min(cw / crop_w, ch / crop_h)
    nw, nh = round(crop_w * scale), round(crop_h * scale)
    for row, cy in enumerate(PLAYER["row_centers"]):
        for col, src_col in enumerate(PLAYER["frame_cols"]):
            cx = PLAYER["col_centers"][src_col]
            box = (cx - crop_w // 2, cy - crop_h // 2,
                   cx + crop_w // 2, cy + crop_h // 2)
            frame = remove_background(src.crop(box), bg, flood_thr, feather_thr, expand)
            frame = frame.resize((nw, nh), Image.LANCZOS)
            sheet.alpha_composite(frame, (col * cw + (cw - nw) // 2,
                                          row * ch + (ch - nh) // 2))
    return sheet


def verify_sheet(name: str, webp_bytes: bytes, cols: int, rows: int,
                 used_cells: int) -> None:
    """Cantos transparentes + sprite opaco em cada célula usada."""
    img = Image.open(io.BytesIO(webp_bytes)).convert("RGBA")
    cw, ch = img.width // cols, img.height // rows
    alpha = img.getchannel("A")
    problems = []
    for idx in range(used_cells):
        cx, cy = (idx % cols) * cw, (idx // cols) * ch
        cell = alpha.crop((cx, cy, cx + cw, cy + ch))
        corners = [cell.getpixel(p) for p in
                   [(0, 0), (cw - 1, 0), (0, ch - 1), (cw - 1, ch - 1)]]
        if any(c > 10 for c in corners):
            problems.append(f"célula {idx}: canto não transparente {corners}")
        opaque = sum(1 for a in cell.getdata() if a > 200)
        if opaque < 0.03 * cw * ch:
            problems.append(f"célula {idx}: sprite opaco insuficiente ({opaque}px)")
    if problems:
        raise SystemExit(f"[alpha] {name}: " + "; ".join(problems))
    print(f"  alpha ok: {used_cells} células, cantos transparentes, sprite opaco")


def emit_ts(out_dir: str, name: str, sheet: Image.Image, cols: int, rows: int,
            used_cells: int, quality: int = 82) -> int:
    buf = io.BytesIO()
    sheet.save(buf, "WEBP", quality=quality, alpha_quality=90, method=6)
    webp = buf.getvalue()
    verify_sheet(name, webp, cols, rows, used_cells)
    b64 = base64.b64encode(webp).decode("ascii")
    chunks = [b64[i:i + 120] for i in range(0, len(b64), 120)]
    body = ' +\n  '.join(f'"{c}"' for c in chunks)
    cw, ch = sheet.width // cols, sheet.height // rows
    text = (
        f"// Grande atualização — sheet \"{name}\" ({sheet.width}x{sheet.height} WebP, "
        f"grade {cols}x{rows}, célula {cw}x{ch}, fundo transparente)\n"
        f"// embutida como data URI para poder ser publicada pelo conector GitHub (somente texto).\n"
        f"// Gerado por scripts/process-grande-assets.py — não editar à mão.\n"
        f"export default \"data:image/webp;base64,\" +\n  {body};\n"
    )
    path = os.path.join(out_dir, f"{name}.ts")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    print(f"  {name}.ts: {len(text)} bytes (webp {len(webp)}), grade {cols}x{rows}")
    return len(text)


def main() -> int:
    repo = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--refs", default=os.path.expanduser(
        "~/workspace/user/media_library/image"))
    ap.add_argument("--out", default=os.path.join(
        repo, "src/assets/images/grande"))
    ap.add_argument("--only", default=None,
                    help="gera só esta sheet (ex.: player8dir)")
    ap.add_argument("--preview-dir", default=None,
                    help="salva preview + transparente do player neste diretório")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    refs: dict[str, Image.Image] = {}
    for fname, *_ in SOURCES.values():
        if fname not in refs:
            path = os.path.join(args.refs, fname)
            if not os.path.exists(path):
                print(f"referência ausente: {path}", file=sys.stderr)
                return 1
            refs[fname] = Image.open(path).convert("RGB")

    # equipment reaproveita a sheet alpha1 (sela/manto/armadura/capuz/escudo)
    alpha_path = os.path.join(repo, "src/assets/images/alpha1/equipables.ts")
    with open(alpha_path, encoding="utf-8") as fh:
        m = __import__("re").search(r"base64,([A-Za-z0-9+/=]+)", fh.read())
    if not m:
        print(f"data URI não encontrado em {alpha_path}", file=sys.stderr)
        return 1
    refs["alpha-equipables"] = Image.open(
        io.BytesIO(base64.b64decode(m.group(1)))).convert("RGBA")

    total = 0
    for name, spec in SHEETS.items():
        if args.only and args.only != name:
            continue
        print(f"[{name}] {len(spec['items'])} sprites")
        sprites = [extract(refs, src, box, opts)
                   for _id, src, box, opts in spec["items"]]
        sheet = build_sheet(spec, sprites)
        total += emit_ts(args.out, name, sheet, spec["cols"], spec["rows"],
                         len(spec["items"]))

    if not args.only or args.only == "player8dir":
        print(f"[player8dir] padrão 3x3: 8 direções x 3 frames, célula "
              f"{PLAYER['cell'][0]}x{PLAYER['cell'][1]}")
        sheet = build_player(refs)
        total += emit_ts(args.out, "player8dir", sheet, PLAYER["cols"],
                         PLAYER["rows"], PLAYER["cols"] * PLAYER["rows"],
                         quality=90)
        if args.preview_dir:
            os.makedirs(args.preview_dir, exist_ok=True)
            sheet.save(os.path.join(args.preview_dir,
                                    "player-3x3-transparente.webp"),
                       "WEBP", quality=92, alpha_quality=95, method=6)
            preview = Image.new("RGBA", sheet.size, (24, 24, 32, 255))
            preview.alpha_composite(sheet)
            preview.convert("RGB").save(
                os.path.join(args.preview_dir, "player-3x3-preview.png"))
            print(f"  preview + transparente salvos em {args.preview_dir}")

    print(f"total dos .ts gerados: {total} bytes ({total / 1e6:.2f} MB)")
    if total > 2_200_000:
        print("AVISO: acima da meta de ~2.2MB", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

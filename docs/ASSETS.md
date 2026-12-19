# Assets — grande atualização

Arte padronizada **super deformed chibi dark fantasy**, recortada das folhas
de referência do Otávio, com **transparência real** (fundo escuro removido),
normalizada em sprite sheets de grade regular e otimizada em WebP.

## Organização

| Arquivo | Conteúdo |
|---|---|
| `src/game/catalog/assets.ts` | Manifesto único tipado (`ASSET_CATALOG`, `ASSETS_BY_ID`, `getAsset`, `assetsByKind`, `PLAYER_WALK_FRAMES`) |
| `src/game/catalog/assets.test.ts` | Teste do catálogo (`npx tsx --test src/game/catalog/assets.test.ts`) |
| `src/assets/images/grande/*.ts` | Sheets WebP embutidas como data URI (export default), geradas — não editar à mão |
| `scripts/process-grande-assets.py` | Pipeline reprodutível que gera as sheets |

Sheets (`sprite.sheet` no catálogo = nome do módulo em
`src/assets/images/grande/<sheet>.ts`; `col`/`row` são 0-based na grade):

| Sheet | Grade | Célula | Conteúdo |
|---|---|---|---|
| `npcs` | 3×2 | 192×256 | ferreiro, velha, alquimista, guerreiro, mago, taverneiro |
| `weapons` | 3×3 | 192×192 | 9 armas de mão (hand-items) |
| `equipment` | 3×2 | 192×192 | sela, manto, armadura, capuz, escudos |
| `vehicles` | 4×1 | 256×256 | dirigível, navio, barco, trem |
| `slimes` | 5×1 | 192×192 | fogo, sombra, robótico, pedra, magma |
| `establishments` | 4×2 | 256×256 | castelo, forja, casa, torre, casa solar, casa pequena, estábulo, barraca |
| `props` | 5×4 | 160×160 | árvores, cogumelos, cristais, baús, barril, lanterna, tocha, caixa, ponte, tronco, fogueira, pedra rúnica (tudo kind `decoration`) |
| `decorations` | 4×3 | 192×192 | bancada de bar, banco, mesa, bigorna, forja, prateleira, cama, cerca, pedra, caneca, frasco, escada (mobiliário desenhado 2D + cerca/escada recortadas; ver `docs/DECORACAO-GRUPOS.md`) |
| `ground` | 4×3 | 192×160 | grama, terra, pedra, praça, areia, magma, água, ponte, planalto, floresta, madeira, metal |
| `basefirered` | 8×8 | 256×256 | **player jogável**: base sem nada/manequim (careca, sem olhos/boca/cabelo, docs/CAMADAS.md): 8 direções (S/SE/E/NE/N/NW/W/SW) x 8 frames, vista top-down 3/4 estilo FireRed |
| `basemanequim` | 3×5 | 448×448 | base sem nada antiga (preguiçosa, fora do bundle): linhas S/SE/E/NE/N, colunas passo/meio/passo; SW/W/NW por flip |
| `playerbase` | 3×5 | 448×448 | camisa/calça aprovados como camada de roupa futura; mesmo layout/eixos, carregamento preguiçoso |

Total: 82 entradas no catálogo (ground 12, establishment 8, decoration 30,
npc 6, creature 5, vehicle 4, hand-item 9, equipment 6, player 2).
Sheets somam ~1,25 MB de `.ts` (meta: ≤ ~2,2 MB).

## Decoração × vivo e grupos (correção do Otávio)

Árvores, pedras, bancos, cercas e mobiliário são **decoração** (duração,
não vida; árvore não é criatura) e **todas as partes têm `group`**
(facção). Detalhes em `docs/DECORACAO-GRUPOS.md`.

## Hand-item × equipment (correção do Otávio)

> "Espadas são itens não equipamentos, deve ser um item sincronizado com
> mão do player e personagem, não a imagem da mão dele na espada."

- **Armas são `hand-item`, nunca `equipment`**: espada, adagas, martelo,
  machado (alabarda), besta, arco, pistola, cajado e rifle. O sprite é
  **só o item, sem mão desenhada** segurando (nenhum recorte inclui mão).
  O render desenha o item como camada sincronizada com a mão do
  player/personagem — posição, ângulo, 8 direções e animação.
- **`equipment` é o que vai preso ao corpo**: sela, armadura de placas,
  manto do mago, capuz do ladino e **escudo** (decisão documentada: escudo
  é equipment, preso ao braço/corpo, não empunhado como arma; por isso
  `equipment.escudo`, e não existe `weapon.escudo`).
- Todo hand-item tem **`grip`**: ponto de empunhadura normalizado (0..1)
  dentro da célula, onde a mão segura; e **`gripAngle`**: direção natural
  da ponta/tiro em graus em coordenadas de tela (0 = leste, −90 = norte,
  positivo = horário). Para sincronizar: posicione o sprite de modo que o
  `grip` caia sobre a mão e gire a partir de `gripAngle` para a direção/
  pose desejada. Grips foram calibrados visualmente sobre a sheet.
- O teste do catálogo garante: todo `weapon.*` é `hand-item` com grip,
  nenhum hand-item está em `equipment` e `equipment.*` existe separado.

## Como regenerar

```sh
python3 scripts/process-grande-assets.py            # refs em ~/workspace/user/media_library/image/
python3 scripts/process-grande-assets.py --refs DIR --out DIR
```

Requer Python 3 + Pillow. Fontes: as 7 folhas de referência do Otávio
(NPCs, armas, veículos, slimes, player 8 direções, tileset isométrico
`image.jpg`; `image.png` é a variante menor do mesmo tileset) e, para
sela/manto/armadura/capuz/escudo robótico, a sheet alpha1
`src/assets/images/alpha1/equipables.ts` já existente no repo (já vem com
transparência). As caixas de recorte são manuais e ficam no script
(`SHEETS`/`PLAYER`), conferidas visualmente em folha de contato sobre
fundo xadrez claro.

Remoção de fundo: flood fill a partir das bordas do recorte, atravessando
só pixels próximos da cor de fundo amostrada (distância de Chebyshev).
Nas folhas lisas o limiar é baixo para o contorno escuro virar barreira e
o flood não percolar para dentro de cabelo/capuz escuros; no tileset o
limiar atravessa a grade fraca, senão ela prenderia bolsões de fundo.
Bordas ganham feather de alpha; nas folhas com glow (slimes/armas) o
feather se expande pelo degradê do brilho. Bolsões fechados **não** são
apagados globalmente (furaria sombra de cabelo/capuz) — aparecem como
sombra escura, o que é aceitável. O script verifica o alpha de cada
célula (cantos transparentes, sprite opaco presente) e falha se algo
estiver errado.

Derivados documentados (sem referência direta nas folhas):
`ground.magma` é o tile de praça recolorido para basalto com fendas de
lava; `ground.areia` é o tile de terra arenosa com cor aquecida.

## Padrão visual e campos do catálogo

- Estilo único: super deformed chibi dark fantasy, contorno escuro,
  circuitos vermelhos/azuis como assinatura tecnológica.
- `scale`: largura sugerida em tiles. `anchor`: ponto normalizado da
  célula sobre a posição da entidade (`[0.5, 0.98]` = base/pés,
  `[0.5, 0.5]` = centro). Sprites de seres/estabelecimentos/props são
  alinhados pela base da célula; itens/ground, centrados.
- NPCs e veículos usam escala uniforme dentro da sheet (tamanho relativo
  preservado); estabelecimentos/props usam fit individual e o tamanho
  relativo vai no `scale`.

## Fallback top-down (honesto)

Ground, establishment, prop e tree já são vista superior/isométrica:
`topDown` = `sprite`. Para vivos, itens e veículos **ainda não há arte
top-down dedicada** nas referências: `topDown` (e `topDownDirections` do
player) apontam o mesmo sprite, e o render gira/espelha no modo top-down
até existir arte própria. O player tem 8 direções reais
(`directions` + `PLAYER_WALK_FRAMES` com 3 frames por direção, padrão 3x3); os demais
seres têm uma vista só — o render pode espelhar (`flipX`) como fallback.

## Ressalvas conhecidas

- Slimes/armas mantêm um leve halo do glow original ao redor do sprite
  (lê como sombra/brilho no fundo escuro do jogo).
- Tiles de ground trazem a lateral isométrica do bloco; para chão contínuo
  o render deve sobrepor os tiles pelo topo do losango.
- `prop.ponte` (ponte de pedra) e `ground.ponte` (deck de madeira) são
  peças distintas de propósito.

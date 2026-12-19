# Sistema de camadas do personagem

Regra do Otávio (2026-12-19): **tudo é em camadas**, como numa game
engine. O player "pelado com armadura" são objetos diferentes: a base é
um objeto, a armadura equipada é outro, a capa é outro, o item de mão é
outro — todos sincronizados nos mesmos eixos e na mesma animação.

## As camadas (ordem de desenho)

Definidas em `src/game/PlayerLayers.ts` (`PLAYER_LAYERS`):

| Ordem | Camada | Estado |
|---|---|---|
| 1 | `cape` — capa/manto (equipamento, atrás do corpo) | desligada, aguardando arte |
| 2 | `hand-item-back` — item de mão atrás (costas/diagonal) | ligada |
| 3 | `base` — corpo base | ligada |
| 4 | `armor` — armadura equipada (equipamento) | desligada, aguardando arte |
| 5 | `hand-item-front` — item de mão na frente, sincronizado com a mão | ligada |

Armadura/capa ligam depois só gerando a arte delas nos mesmos eixos e
mudando `enabled` — sem refazer a base. O dado `armorId` do personagem
continua salvo enquanto isso.

## A base jogável atual (`player.base-sem-nada`)

É a **base sem nada** (manequim careca, sem olhos/boca/cabelo, macacão
cinza simples), aprovada pelo Otávio ("Perfeito") e colocada **no lugar
do player** ("coloque ele no lugar do player"): ao entrar no mundo, o
personagem — e os outros players — são a base sem nada, até olhos, boca,
cabelo, cor de pele e roupas entrarem como camadas. Arte gerada **do
zero** (não recortada), super deformed, 5 direções desenhadas **numa
imagem só** para ser o mesmo personagem, fundo transparente, eixos
sincronizados e simétricos.

- Sheet web jogável: `basefirered` (grade 8×8, célula 256, WebP em data URI,
  8 direções x 8 frames, scripts/build-base-firered-sheet.py); `basemanequim`
  (3×5) continua registrada, preguiçosa.
  gerada por `scripts/build-base-manequim-sheet.py` a partir de
  `base-sem-nada-5direcoes-transparente.png`, frames recentrados nos
  eixos padrão (mesma altura, centro simétrico, mesma linha dos pés).
- Linhas: S frente / SE diagonal-frente / E lado / NE diagonal-costas /
  N costas. Colunas: passo / meio / passo.
- **SW/W/NW são flip horizontal** de SE/E/NE (economia pedida pelo
  Otávio) — resolvido no manifesto (`PLAYER_WALK_FRAMES`).
- Andando: ciclo passo → meio → passo → meio (`walkFrame3Index`).
  Parado/idle: frame do meio.
- Direção é a do 3D: frente = andando para a câmera, costas = andando
  para longe, diagonal = frente e lado ao mesmo tempo.
- Item de mão continua sincronizado (posição/rotação/direção/animação,
  grip do manifesto), com socket calibrado para a mão desta base
  (`socketProfile: 'base'` em `src/game/HandItem.ts`).
- A arte antiga de capa vermelha (`player8dir`) saiu do render/bundle;
  o módulo continua no repo como referência para a futura camada de
  armadura/capa.

## Camisa/calça (`player.base`) — camada de roupa registrada

O player de camisa/calça simples aprovado antes ("agora sim") continua
no repo como **camada de roupa** pronta para vestir a base sem nada:
sheet `playerbase` (3×5, célula 448), gerada por
`scripts/build-player-base-sheet.py` dos tilesets 1x3 por direção,
registrada no manifesto (`PLAYER_CLOTHED_WALK_FRAMES`) e carregada de
forma preguiçosa (`LAZY_SHEETS`) para não pesar no bundle principal.

Próximas camadas do criador, cada uma objeto próprio nestes eixos:
olhos, boca, cabelo, cor de pele e roupas.

## Regras para arte nova em camadas

1. Gerar do zero, super deformed, **todas as direções numa imagem só**
   (consistência de cabelo/rosto/proporções), depois separar em 1x3
   por animação/direção.
2. Mesma resolução e mesmos eixos em todas as camadas: célula igual,
   centro simétrico, mesma linha dos pés — sem estranhamento ao trocar
   de direção ou equipar.
3. Fundo 100% transparente; lado espelhado sai por flip, não por
   geração nova.
4. Item de mão é item, não equipamento: sprite só do item, sem mão
   desenhada, sincronizado com a mão (grip anchor).

## Câmera

Vista de horizonte por padrão (vendo o horizonte do campo). Ao andar
para cima (norte/W), a câmera transiciona suave para top-down 3/4
estilo Pokémon FireRed (alta, levemente de frente — nunca full de
cima, sprite sempre em pé); ao parar ou voltar, retorna ao horizonte.
Sem botões de câmera, sem zoom, sem girar com o mouse.

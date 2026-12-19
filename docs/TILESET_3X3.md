# Padrão 3x3 de tilesets

Regra do Otávio (2026-12-19), vale para todos os tilesets do Silicon Age
daqui para frente. Nasceu de um problema real: a sheet do player estava em
célula 96×80 e borrava ao ampliar no jogo.

## As três regras

1. **Resolução normal.** A ideia inicial era 3x maior por sprite, mas o
   Otávio simplificou no mesmo dia ("faça com resolução normal então tá
   demorando muito"): célula do player continua **96×80**, reprocessada a
   partir da arte original. O "3x3" que fica é: 3 frames + autotile 3x3.
2. **Animação de 3 frames por direção.** Colunas da sheet:
   `passo esquerdo / parado / passo direito`, mantendo as 8 direções
   (S, SE, E, NE, N, NW, W, SW) como linhas. O frame parado é o do meio
   (coluna 1) e é o usado em idle, preview e top-down. O ciclo de
   caminhada é esquerdo → parado → direito → parado…
   Sheet do player: grade **3×8**, 288×640.
3. **Chão em autotile 3x3.** Todo terreno é uma grade 3×3 de tiles —
   centro, 4 bordas e 4 cantos — para emendar direito com o terreno
   vizinho/horizonte sem costura nem borda dura. Implementado em
   `src/game/Autotile.ts` (máscara de vizinhos → tile) e usado pela grama
   do campo em `src/game/NatureGround.ts`; futuros terrenos (terra,
   areia, pedra, magma…) seguem o mesmo molde.

## Onde está aplicado

- Player base atual (docs/CAMADAS.md): arte gerada do zero, 5 direções
  numa imagem só, tilesets 1x3 por direção, sheet web `playerbase`
  3×5 célula 448 (`scripts/build-player-base-sheet.py`), oeste por flip.
  A base sem nada/manequim segue o mesmo molde (`basemanequim`).
- Manifesto: `src/game/catalog/assets.ts` (`PLAYER_WALK_FRAMES` 3×5 +
  flip, parado = frame do meio).
- Testes: `src/game/catalog/assets.test.ts`, `src/game/PlayerLayers.test.ts`
  e `src/game/Autotile.test.ts` (centro/bordas/cantos).

## Para os próximos tilesets

NPCs, criaturas e itens animados entram já no padrão: resolução normal, 3 frames
por direção quando houver animação, e terrenos novos como autotile 3x3.
Sheets antigas sem animação (armas, props) mantêm a resolução ao reprocessar, sem mudar IDs do catálogo.

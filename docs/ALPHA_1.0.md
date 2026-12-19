# Silicon Age — Alpha 1.0

Survival Action RPG online, chibi/Super Deformed. Cinco fases:

## Fase 1 — Arte
Inventário (legado JPG 1024² sem transparência, ainda em uso): personagem base,
walk 8 direções, animação, camada de armadura, itens na mão, armas FPS, NPCs,
slimes elementais, prédios, veículos, props/bar, chão pradaria/biomas, mapa.
Novos sheets Alpha (1536×768 WebP, fundo 100% transparente, grade 4×2,
estilo chibi anime, otimizados ~160–280 KB), em `src/assets/images/alpha1/`
embutidos como data URI (o conector GitHub só publica texto):
criaturas (cavalo selado/sem sela, slime, lobo, galinha, vaca, coelho, dragão
bebê), árvores elementais, equipáveis (sela, manto, armadura, capuz, espada de
fogo, cajado de água, arco, escudo robótico), escolas/estabelecimentos.
Manifesto tipado: `src/game/alpha/assets.ts` (`ASSET_MANIFEST`,
`LEGACY_ASSETS_PENDING` lista o que falta regenerar: base/animação 8 dir,
armadura, NPCs, slimes, prédios, chão — migrar um a um sem quebrar o render).

## Fase 2 — Engine (`src/game/alpha/`)
- `elements.ts`: 10 tipos (fogo, água, terra, ar, metal, madeira, planta,
  robótico, sombra, luz), peculiaridades, vantagens, variantes por tipo.
- `entities.ts`: itens de mão (habilidade+descrição), equipamentos (camada
  visual sincronizada; sela), vivos (vida/inteligência/força/agilidade/
  destreza, relacionamentos amigo/inimigo/neutro/esposa/contratado-para,
  infantil/adulto), Personagem NPC (classes/subclasses, dinheiro, quest inata:
  mercenário pago segue/protege, lojista ferreiro dá armas/armaduras), Player,
  Criatura (IA habitat/caçar/pastar, drops carne/crafting), árvore viva.
- `mount.ts`: montar/comandar cavalo com sela.
- `worldGrid.ts`: chão único 3D em blocos 4×4, praia 0 / plano 1 /
  planalto 2–10; estabelecimentos 2D que teleportam para interior.
- `adminCreative.ts` + painel no Admin: alterar chão, criaturas, árvores,
  geradores (persistido local, evento `siliconage:creative`).
- Anti-duplicado: lease existente (mesma conta+mesmo personagem bloqueado com
  aviso; personagens diferentes podem) + duplicado federado detectado.

## Fase 3 — UI
Somente horizontal em toque (`LandscapeGate`, botão tela cheia+lock),
joystick dinâmico que nasce onde o dedo toca (`DynamicJoystick`), botões e
chat em % da tela (vmin), preto/vermelho.

## Fase 4 — Estrutura
Player nasce infantil/pequeno na escola: cor da pele/olhos/cabelo, mapa de
escolas (magos/guerreiros/ladinos), faculdade+especialização = itens iniciais
(`schools.ts`, `SchoolPicker` na criação; perfil salvo local por characterId
até o save Firestore aceitar os campos sem mudar regras).
Downloads na tela inicial: APK/.exe/.deb da última release. O CI está pronto
em `docs/alpha-release-workflow.yml` (Capacitor APK debug, Electron portable
.exe, Electron .deb; tag `alpha-*` ou manual) — falta só mover para
`.github/workflows/alpha-release.yml`: o app do GitHub do Muse não tem
permissão de workflows (403), então esse passo é do Otávio (ou liberar a
permissão Workflows do app). Unsigned/debug por enquanto.

## Fase 5 — Federada
Ver `docs/FEDERATION.md`.

## Pendências honestas
- Banco Firestore atual com cota compartilhada de IA estourada: personagens
  podem não carregar em produção até reset/migração (decisão do Otávio).
- Criaturas/árvores elementais/montaria/survival ligados ao Engine
  (`AlphaWorldSystem`): cavalo com sela da ferraria, fome+carne no HUD,
  quest inata nos diálogos, infantil pequeno no mundo, blocos 4x4 do
  criativo renderizados. Slimes/NPCs/chão legados seguem no render.
- Assets legados a regenerar transparentes (lista no manifesto).
- Builds sem assinatura; TURN não configurado (só STUN público).

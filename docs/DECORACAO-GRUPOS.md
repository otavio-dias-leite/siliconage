# Decoração + grupos — grande atualização

Correção/expansão do Otávio:

> "Um novo tipo de objeto além de personagem, estabelecimento, é a
> decoração. No bar, ferraria, faça decoração. São itens 2D como
> bancada de bar, bancos, e afins, elas tem duração ao invés de vida.
> Todas as partes tem grupo, a um personagem ou criatura ver que
> destruiu algum objeto do seu grupo, vai virar seu inimigo. Pedras,
> árvores, bancos são decorações. árvores não são criaturas"

## Decoração (tipo de objeto, duração — não vida)

- `AssetKind` ganhou `'decoration'`; `'prop'` e `'tree'` saíram do
  union. Árvores (`prop.arvore-*`), pedras, bancos, cercas, lanternas,
  caixas, baús, barris, cogumelos, cristais, tronco, fogueira, ponte e
  o mobiliário de interior são `kind: 'decoration'` (ids `prop.*`
  mantidos estáveis; mobiliário novo usa `decoration.*`).
- Árvore **não é criatura**: saiu do sistema de vivos (`LivingKind`
  perdeu `'tree'`; árvores alpha do `AlphaWorldSystem` e árvores dos
  obstáculos do mundo são decoração).
- Sistema puro em `src/game/Decoration.ts`: `durability/maxDurability`,
  `damageDecoration` (quebra → drop de material), `tickDecoration`
  (reparo/respawn após 45 s com duração cheia). Sem HP de vivo, sem IA.
  Render/ataque em `src/game/DecorationSystem.ts`: quebrada achata,
  escurece e some; danificada escurece; flash ao apanhar. O ataque do
  player acerta decoração no mundo aberto e nos interiores.
- Drops: árvore/tronco → madeira; pedra → pedra; banco/caixa/barril/
  bancada/mesa/cama/cerca → madeira; baú → ouro (baú de ouro mais);
  cristal → cristal; bigorna/forja → pedra+ouro. Materiais
  (madeira/pedra/cristal) são contadores da sessão no Engine + toast;
  não entram no save (save/presença/chat/lease intactos).

### Sprites de mobiliário

As folhas de referência não trazem mobiliário. A sheet `decorations`
(4×3, `src/assets/images/grande/decorations.ts`) traz bancada de bar,
banco, mesa, bigorna, forja, prateleira, cama, pedra, caneca e frasco
**desenhados em 2D** por `scripts/process-grande-assets.py` (funções
`draw_*`, paleta dark fantasy do jogo, transparência real) e cerca/
escada **recortadas** da folha `image.png`.

### Interiores decorados (2D, com duração e grupo do dono)

Definidos em `INTERIOR_DECORATIONS` (`src/game/Decoration.ts`):

- **Taverna/bar**: bancada de bar, 6 bancos, 2 mesas, barris,
  prateleira, caneca, lanterna.
- **Ferraria**: forja, bigorna, bancada, prateleira, espada/martelo/
  alabarda de parede (sprites `weapon.*` como decoração), caixa,
  barril, banco, pedra.
- **Alquimista**: bancada, 2 prateleiras, frascos, cristais, mesa,
  banco, cogumelos.
- **Casa**: cama, mesa, banco, prateleira, baú, lanterna, caneca.
- **Trem da pradaria / trem blindado / zepelim / navio**: bancos,
  mesa, caixa/barril, lanterna/tocha, escada, bigorna, baú de ouro.

No mundo aberto, os obstáculos de natureza (carvalhos, palmeiras,
espirais de cristal, cristais, pedras, barris) e as 8 árvores
elementais alpha também são decoração quebrável.

## Grupos (todas as partes têm grupo)

`GroupId` em `src/game/catalog/assets.ts`, campo `group` obrigatório em
todo `AssetEntry` (atribuição padrão `defaultGroupFor`; entidades do
mundo podem sobrescrever pela posição/interior):

| Grupo | Quem |
|---|---|
| `vila-pradaria` | Vargas, velha, mago, cavalo, estabelecimentos, barris da vila, casa/trens/zepelim/navio |
| `taverna` | Bram e toda a decoração do bar |
| `ferraria` | Hilda, forja (estabelecimento) e decoração da ferraria |
| `alquimista` | Orin e decoração do empório |
| `escola` | reservado (sem entidade ainda) |
| `natureza` | árvores, cogumelos, tronco, fogueira; lobo, galinha, vaca, coelho |
| `slimes` | slimes fora do magma |
| `magma` | slimes de fogo/magma, dragão bebê, espirais/cristais do magma, trem blindado |
| `neutro` | pedra/cristal soltos, chão, itens, veículos, player — nunca gera hostilidade |

## Testemunha → inimigo

Regra pura em `src/game/Groups.ts` (`applyWitnessHostility`,
`WITNESS_RADIUS_TILES = 14`):

- Player **destrói decoração do grupo X** ou **mata vivo do grupo X** →
  todo personagem/criatura vivo do grupo X que testemunhar vira
  inimigo do player: mesmo `location` e (dentro de 14 tiles no mundo
  aberto **ou** no mesmo interior — sala pequena, todo mundo vê).
- Quem vira inimigo persegue/ataca pela IA existente (`living.hostile`;
  criatura alpha sem dano de contato ganha 4). A hostilidade de grupo
  **persiste na sessão**, inclusive após respawn do NPC/criatura.
- Toast na primeira vez que cada grupo se volta: *"A taverna se voltou
  contra você!"* (`groupTurnedMessage`).
- `neutro` nunca gera hostilidade (quebrar pedra solta não enfurece
  ninguém); `natureza` gera (derrubar árvore na frente do lobo o
  enfurece). Outro grupo, morto, outro local ou já hostil não conta;
  a vítima não testemunha a própria morte.
- O Engine coleta os eventos de todos os sistemas (slimes, NPCs,
  criaturas/árvores alpha, decorações) e aplica a regra após cada
  golpe. Nada disso toca save/presença/chat/lease nem volta ao
  Firestore (banco segue `/api/db` da Vercel).

## Ressalvas

- Colisor dos obstáculos do mundo continua sólido mesmo com a
  decoração quebrada (toco/resto no lugar até reparar).
- Materiais e hostilidade de grupo são da sessão (não persistem no
  save do personagem).
- Slimes já eram hostis por natureza; para eles a regra só registra o
  grupo (toast) — o comportamento de perseguição já existia.
- Mobiliário desenhado é 2D simples (sem referência nas folhas);
  pode ser substituído por arte recortada quando houver folha nova.

/**
 * Grande atualização — manifesto único de assets (arte super deformed chibi
 * dark fantasy, fundo transparente real).
 *
 * Sheets: `sprite.sheet` é o nome do módulo em
 * `src/assets/images/grande/<sheet>.ts`, cujo export default é o data URI
 * WebP da sheet em grade regular (`cols` x `rows`; `col`/`row` 0-based).
 * Geradas por `scripts/process-grande-assets.py`; ver `docs/ASSETS.md`.
 *
 * HAND-ITEM vs EQUIPMENT (correção do Otávio):
 *  - Armas (espada, adagas, martelo, machado, besta, arco, pistola, cajado,
 *    rifle) são `hand-item`, NUNCA `equipment`. O sprite é SÓ o item, sem
 *    mão desenhada segurando: o render desenha o item como camada
 *    sincronizada com a mão do player/personagem (posição, ângulo, 8
 *    direções, animação), ancorando pelo `grip`.
 *  - `equipment` é o que vai preso ao corpo: sela, armadura, manto, capuz
 *    e escudo (decisão: escudo é equipment, preso ao braço/corpo — não é
 *    empunhado como arma).
 *
 * `scale`: largura sugerida do sprite em tiles (unidades de mundo).
 * `anchor`: ponto normalizado (0..1) dentro da célula que fica sobre a
 * posição da entidade (ex.: [0.5, 1] = pés/centro da base).
 * `grip`: ponto de empunhadura normalizado (0..1) dentro da célula, onde a
 * mão segura o hand-item. `gripAngle`: direção natural da ponta/tiro do
 * item em graus em coordenadas de tela (0 = leste, -90 = norte, positivo =
 * horário); o render gira o sprite a partir dele p/ cada direção/animação.
 *
 * DECORAÇÃO (correção do Otávio): árvores, pedras, bancos, cercas,
 * lanternas, caixas, baús, barris, cogumelos, cristais, tronco, fogueira
 * e o mobiliário de interior (bancada de bar, banco, mesa, bigorna,
 * forja, prateleira, cama...) são kind 'decoration' — objeto 2D com
 * DURAÇÃO (durability), NÃO vida: não é criatura nem ser vivo (árvore
 * NÃO é criatura). Os kinds antigos 'prop'/'tree' saíram do union; os
 * ids prop.* foram mantidos estáveis.
 *
 * GRUPO: toda parte (vivo, estabelecimento, decoração, item) tem
 * `group` (facção). Se um personagem/criatura do grupo X vir o player
 * destruir decoração do grupo X ou matar um vivo do grupo X, vira
 * inimigo do player (ver src/game/Groups.ts). 'neutro' nunca gera
 * hostilidade; 'natureza' gera (árvore derrubada enfurece a natureza
 * próxima). A atribuição padrão é `defaultGroupFor` abaixo; entidades
 * do mundo podem sobrescrever (ex.: barril da taverna é grupo taverna).
 *
 * Top-down: ground/establishment/decoration já são vista
 * superior/isométrica (`topDown` = `sprite`). Para vivos/itens/veículos
 * ainda não há arte top-down dedicada: `topDown` aponta o mesmo sprite
 * (fallback honesto — o render gira/espelha no modo top-down até existir
 * arte própria). Idem `topDownDirections` do player.
 */

export type Direction8 = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';
export type AssetKind =
  | 'ground' | 'establishment' | 'creature' | 'npc' | 'player'
  | 'hand-item' | 'equipment' | 'vehicle' | 'decoration';

/** Facção/grupo de toda parte do mundo (vivo ou objeto). */
export type GroupId =
  | 'vila-pradaria' | 'taverna' | 'ferraria' | 'alquimista' | 'escola'
  | 'natureza' | 'slimes' | 'magma' | 'neutro';

export const GROUP_IDS: readonly GroupId[] = [
  'vila-pradaria', 'taverna', 'ferraria', 'alquimista', 'escola',
  'natureza', 'slimes', 'magma', 'neutro',
];

export const GROUP_LABELS: Record<GroupId, string> = {
  'vila-pradaria': 'A Vila da Pradaria',
  taverna: 'A taverna',
  ferraria: 'A ferraria',
  alquimista: 'O empório alquímico',
  escola: 'A escola',
  natureza: 'A natureza',
  slimes: 'Os slimes',
  magma: 'O magma',
  neutro: 'Neutro',
};

/**
 * Grupo padrão de um asset do catálogo (entidades do mundo podem
 * sobrescrever pela posição/interior — ver DecorationSystem/Groups).
 */
export function defaultGroupFor(id: string, kind: AssetKind): GroupId {
  if (id === 'npc.taverneiro') return 'taverna';
  if (id === 'npc.ferreiro') return 'ferraria';
  if (id === 'npc.alquimista') return 'alquimista';
  if (kind === 'npc') return 'vila-pradaria';
  if (id === 'slime.magma' || id === 'slime.fogo') return 'magma';
  if (kind === 'creature') return 'slimes';
  if (id === 'establishment.forja') return 'ferraria';
  if (kind === 'establishment') return 'vila-pradaria';
  if (kind === 'decoration') {
    // Natureza viva-ish: derrubar enfurece criaturas da natureza próximas.
    if (/arvore|cogumelo|tronco|fogueira/.test(id)) return 'natureza';
    // Pedra/cristal soltos são neutros: quebrar não gera hostilidade.
    if (/pedra|cristal|ponte/.test(id)) return 'neutro';
    // Mobiliário/objetos de gente: da vila por padrão (interior sobrescreve).
    return 'vila-pradaria';
  }
  return 'neutro'; // ground, player, hand-item, equipment, vehicle
}
export type ElementType =
  | 'fogo' | 'agua' | 'terra' | 'ar' | 'metal' | 'madeira' | 'planta'
  | 'robotico' | 'sombra' | 'luz' | 'neutro';

export interface SpriteRef {
  sheet: string;
  cols: number;
  rows: number;
  col: number;
  row: number;
  flipX?: boolean;
}

export interface AssetEntry {
  id: string;
  kind: AssetKind;
  /** Facção/grupo desta parte (todas têm grupo — ver Groups.ts). */
  group: GroupId;
  element: ElementType;
  label: string;
  sprite: SpriteRef;
  directions?: Partial<Record<Direction8, SpriteRef>>;
  topDown?: SpriteRef;
  topDownDirections?: Partial<Record<Direction8, SpriteRef>>;
  scale: number;
  anchor: [number, number];
  /** Hand-items: onde a mão segura (0..1 na célula). */
  grip?: [number, number];
  /** Hand-items: direção natural da ponta/tiro, graus (0=leste, -90=norte). */
  gripAngle?: number;
}

const ref = (sheet: string, cols: number, rows: number, index: number): SpriteRef => ({
  sheet, cols, rows, col: index % cols, row: Math.floor(index / cols),
});

type Row = [
  id: string, kind: AssetKind, element: ElementType, label: string,
  scale: number, anchor: [number, number],
  grip?: [number, number], gripAngle?: number,
];

/** Monta entradas na ordem das células da sheet (esq.->dir., cima->baixo). */
const sheetEntries = (sheet: string, cols: number, rows: number, table: Row[]): AssetEntry[] =>
  table.map(([id, kind, element, label, scale, anchor, grip, gripAngle], i) => {
    const sprite = ref(sheet, cols, rows, i);
    return {
      id, kind, group: defaultGroupFor(id, kind), element, label, sprite,
      topDown: sprite, scale, anchor,
      ...(grip ? { grip, gripAngle } : {}),
    };
  });

const BASE: [number, number] = [0.5, 0.98];   // pés/base sobre a posição
const CENTER: [number, number] = [0.5, 0.5];  // centro sobre a posição

const DIRECTIONS: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

/**
 * Player jogável = base sem nada (manequim aprovado pelo Otávio).
 * Sheet `basefirered`: 8 direções x 8 frames de caminhada numa imagem
 * só (vista top-down 3/4 estilo FireRed), célula 256, eixos
 * sincronizados por scripts/build-base-firered-sheet.py.
 * Linhas: S baixo / SE baixo-direita / E direita / NE cima-direita /
 * N cima / NW cima-esquerda / W esquerda / SW baixo-esquerda.
 * A sheet antiga `basemanequim` (3x5) continua registrada p/ depois.
 */
const PLAYER_BASE_ROWS: Partial<Record<Direction8, number>> = {
  S: 0, SE: 1, E: 2, NE: 3, N: 4,
};
const PLAYER_BASE_MIRROR: Partial<Record<Direction8, Direction8>> = {
  SW: 'SE', W: 'E', NW: 'NE',
};

const PLAYER_FIRERED_ROWS: Record<Direction8, number> = {
  S: 0, SE: 1, E: 2, NE: 3, N: 4, NW: 5, W: 6, SW: 7,
};

/** Frame parado mais neutro de cada direção (pés juntos) na folha 8x8. */
export const PLAYER_IDLE_COL: Record<Direction8, number> = {
  S: 2, SE: 0, E: 0, NE: 0, N: 3, NW: 4, W: 0, SW: 5,
};

function walkFramesForSheet(sheet: string): Record<Direction8, SpriteRef[]> {
  return Object.fromEntries(
    DIRECTIONS.map((dir) => {
      const source = PLAYER_BASE_MIRROR[dir] ?? dir;
      const row = PLAYER_BASE_ROWS[source] ?? 0;
      const flipX = source !== dir;
      return [
        dir,
        Array.from({ length: 3 }, (_, col) => ({
          sheet, cols: 3, rows: 5, col, row, ...(flipX ? { flipX } : {}),
        })),
      ];
    }),
  ) as Record<Direction8, SpriteRef[]>;
}

export const PLAYER_WALK_FRAMES: Record<Direction8, SpriteRef[]> =
  Object.fromEntries(
    DIRECTIONS.map((dir) => [
      dir,
      Array.from({ length: 8 }, (_, col) => ({
        sheet: 'basefirered', cols: 8, rows: 8, col, row: PLAYER_FIRERED_ROWS[dir],
      })),
    ]),
  ) as Record<Direction8, SpriteRef[]>;

/** Parado = frame neutro da direção (pés juntos). */
export const PLAYER_IDLE_FRAMES: Record<Direction8, SpriteRef> =
  Object.fromEntries(
    DIRECTIONS.map((dir) => [dir, PLAYER_WALK_FRAMES[dir][PLAYER_IDLE_COL[dir]]]),
  ) as Record<Direction8, SpriteRef>;

/** Camisa/calça aprovados: camada de roupa registrada p/ depois. */
export const PLAYER_CLOTHED_WALK_FRAMES: Record<Direction8, SpriteRef[]> =
  walkFramesForSheet('playerbase');

/**
 * Base sem nada (manequim careca sem olhos/boca/cabelo): é O player
 * jogável atual e a base oficial do criador em camadas. Olhos, boca,
 * cabelo, cor de pele e roupas entram depois como camadas separadas.
 */
export const BASE_MANNEQUIN_WALK_FRAMES: Record<Direction8, SpriteRef[]> =
  PLAYER_WALK_FRAMES;

const playerDirections = PLAYER_IDLE_FRAMES;
const mannequinDirections = playerDirections;
const clothedDirections = Object.fromEntries(
  DIRECTIONS.map((dir) => [dir, PLAYER_CLOTHED_WALK_FRAMES[dir][1]]),
) as Record<Direction8, SpriteRef>;

export const ASSET_CATALOG: readonly AssetEntry[] = [
  // ------------------------------------------------------------- ground ---
  ...sheetEntries('ground', 4, 3, [
    ['ground.grama', 'ground', 'planta', 'Grama', 1, CENTER],
    ['ground.terra', 'ground', 'terra', 'Terra', 1, CENTER],
    ['ground.pedra', 'ground', 'terra', 'Pedra', 1, CENTER],
    ['ground.praca', 'ground', 'terra', 'Praça de pedra', 1, CENTER],
    ['ground.areia', 'ground', 'terra', 'Areia', 1, CENTER],
    ['ground.magma', 'ground', 'fogo', 'Magma / rocha escura', 1, CENTER],
    ['ground.agua', 'ground', 'agua', 'Água', 1, CENTER],
    ['ground.ponte', 'ground', 'madeira', 'Ponte de madeira', 1, CENTER],
    ['ground.planalto', 'ground', 'terra', 'Planalto', 1.4, BASE],
    ['ground.floresta', 'ground', 'planta', 'Chão de floresta', 1, CENTER],
    ['ground.madeira', 'ground', 'madeira', 'Deck de madeira', 1, CENTER],
    ['ground.metal', 'ground', 'metal', 'Plataforma de metal', 1, CENTER],
  ]),
  // ----------------------------------------------------- establishments ---
  ...sheetEntries('establishments', 4, 2, [
    ['establishment.castelo', 'establishment', 'metal', 'Castelo', 4, BASE],
    ['establishment.forja', 'establishment', 'fogo', 'Forja', 2.6, BASE],
    ['establishment.casa', 'establishment', 'madeira', 'Casa / taverna', 2.6, BASE],
    ['establishment.torre', 'establishment', 'neutro', 'Torre', 1.6, BASE],
    ['establishment.casa-solar', 'establishment', 'luz', 'Casa solar', 2.6, BASE],
    ['establishment.casa-pequena', 'establishment', 'madeira', 'Casa pequena', 1.6, BASE],
    ['establishment.estabulo', 'establishment', 'madeira', 'Estábulo', 2.4, BASE],
    ['establishment.barraca', 'establishment', 'neutro', 'Barraca de mercado', 2, BASE],
  ]),
  // ------------------------------------------- decoração (duração, não vida) -
  ...sheetEntries('props', 5, 4, [
    ['prop.arvore-sombra', 'decoration', 'sombra', 'Árvore da sombra', 1.6, BASE],
    ['prop.arvore-planta', 'decoration', 'planta', 'Árvore', 1.6, BASE],
    ['prop.arvore-azul', 'decoration', 'agua', 'Árvore azul', 1.4, BASE],
    ['prop.cogumelo', 'decoration', 'agua', 'Cogumelos azuis', 0.6, BASE],
    ['prop.cogumelo-vermelho', 'decoration', 'fogo', 'Cogumelos vermelhos', 0.6, BASE],
    ['prop.cristal', 'decoration', 'luz', 'Cristal azul', 0.7, BASE],
    ['prop.cristal-rosa', 'decoration', 'luz', 'Cristal rosa', 0.7, BASE],
    ['prop.cristal-roxo', 'decoration', 'sombra', 'Cristal roxo', 0.7, BASE],
    ['prop.bau', 'decoration', 'madeira', 'Baú', 0.8, BASE],
    ['prop.bau-ouro', 'decoration', 'metal', 'Baú de ouro', 0.8, BASE],
    ['prop.barril', 'decoration', 'madeira', 'Barril', 0.6, BASE],
    ['prop.lanterna', 'decoration', 'luz', 'Lanterna', 0.5, BASE],
    ['prop.tocha', 'decoration', 'fogo', 'Tocha', 0.5, BASE],
    ['prop.caixa', 'decoration', 'madeira', 'Caixa', 0.7, BASE],
    ['prop.ponte', 'decoration', 'terra', 'Ponte de pedra', 2, BASE],
    ['prop.tronco', 'decoration', 'madeira', 'Tronco', 1, BASE],
    ['prop.fogueira', 'decoration', 'fogo', 'Fogueira', 0.8, BASE],
    ['prop.pedra-runa', 'decoration', 'neutro', 'Pedra rúnica', 0.7, BASE],
  ]),
  // ------------------------- decoração de interior (sheet decorations) ----
  // Mobiliário 2D desenhado (sem referência nas folhas) + cerca/escada
  // recortadas; ver scripts/process-grande-assets.py e docs/ASSETS.md.
  ...sheetEntries('decorations', 4, 3, [
    ['decoration.bancada-bar', 'decoration', 'madeira', 'Bancada de bar', 2.2, BASE],
    ['decoration.banco', 'decoration', 'madeira', 'Banco', 0.9, BASE],
    ['decoration.mesa', 'decoration', 'madeira', 'Mesa', 1.4, BASE],
    ['decoration.bigorna', 'decoration', 'metal', 'Bigorna', 1, BASE],
    ['decoration.forja', 'decoration', 'fogo', 'Forja', 1.6, BASE],
    ['decoration.prateleira', 'decoration', 'madeira', 'Prateleira', 1.4, BASE],
    ['decoration.cama', 'decoration', 'madeira', 'Cama', 1.6, BASE],
    ['decoration.cerca', 'decoration', 'metal', 'Cerca', 1.4, BASE],
    ['decoration.pedra', 'decoration', 'terra', 'Pedra', 0.9, BASE],
    ['decoration.caneca', 'decoration', 'madeira', 'Caneca', 0.45, BASE],
    ['decoration.frasco', 'decoration', 'agua', 'Frasco alquímico', 0.5, BASE],
    ['decoration.escada', 'decoration', 'madeira', 'Escada', 0.8, BASE],
  ]),
  // --------------------------------------------------------------- npcs ---
  ...sheetEntries('npcs', 3, 2, [
    ['npc.ferreiro', 'npc', 'metal', 'Ferreiro', 0.9, BASE],
    ['npc.velha', 'npc', 'terra', 'Velha viajante', 0.9, BASE],
    ['npc.alquimista', 'npc', 'planta', 'Alquimista', 0.9, BASE],
    ['npc.guerreiro', 'npc', 'metal', 'Guerreiro', 0.9, BASE],
    ['npc.mago', 'npc', 'sombra', 'Mago sombrio', 0.9, BASE],
    ['npc.taverneiro', 'npc', 'neutro', 'Taverneiro', 0.9, BASE],
  ]),
  // ------------------------------------------------------------ slimes ----
  ...sheetEntries('slimes', 5, 1, [
    ['slime.fogo', 'creature', 'fogo', 'Slime de fogo', 0.8, BASE],
    ['slime.sombra', 'creature', 'sombra', 'Slime da sombra', 0.8, BASE],
    ['slime.robotico', 'creature', 'robotico', 'Slime robótico', 0.8, BASE],
    ['slime.pedra', 'creature', 'terra', 'Slime de pedra', 0.8, BASE],
    ['slime.magma', 'creature', 'fogo', 'Slime de magma', 0.8, BASE],
  ]),
  // ----------------------------------------------------------- vehicles ---
  ...sheetEntries('vehicles', 4, 1, [
    ['vehicle.dirigivel', 'vehicle', 'ar', 'Dirigível', 3.4, BASE],
    ['vehicle.navio', 'vehicle', 'agua', 'Navio', 3.4, BASE],
    ['vehicle.barco', 'vehicle', 'agua', 'Barco', 2.2, BASE],
    ['vehicle.trem', 'vehicle', 'metal', 'Trem', 3, BASE],
  ]),
  // ------------------------------------------- hand-items (armas, sem mão) -
  ...sheetEntries('weapons', 3, 3, [
    ['weapon.espada', 'hand-item', 'metal', 'Espada de circuitos', 0.9, CENTER, [0.18, 0.72], -45],
    ['weapon.adagas', 'hand-item', 'metal', 'Adagas gêmeas', 0.8, CENTER, [0.32, 0.74], -45],
    ['weapon.martelo', 'hand-item', 'metal', 'Martelo de guerra', 0.9, CENTER, [0.3, 0.72], -50],
    ['weapon.machado', 'hand-item', 'metal', 'Alabarda', 1.1, CENTER, [0.24, 0.7], -55],
    ['weapon.besta', 'hand-item', 'madeira', 'Besta', 0.9, CENTER, [0.32, 0.72], -42],
    ['weapon.arco', 'hand-item', 'madeira', 'Arco', 0.9, CENTER, [0.74, 0.5], -50],
    ['weapon.pistola', 'hand-item', 'metal', 'Pistola', 0.7, CENTER, [0.2, 0.78], -38],
    ['weapon.cajado', 'hand-item', 'fogo', 'Cajado de cristal', 1.1, CENTER, [0.32, 0.76], -52],
    ['weapon.rifle', 'hand-item', 'metal', 'Rifle', 1, CENTER, [0.38, 0.72], -42],
  ]),
  // -------------------------------------- equipment (preso ao corpo) -------
  ...sheetEntries('equipment', 3, 2, [
    ['equipment.sela', 'equipment', 'terra', 'Sela', 0.9, CENTER],
    ['equipment.manto-mago', 'equipment', 'fogo', 'Manto do mago', 0.9, CENTER],
    ['equipment.armadura-placas', 'equipment', 'metal', 'Armadura de placas', 0.9, CENTER],
    ['equipment.capuz-ladino', 'equipment', 'sombra', 'Capuz do ladino', 0.9, CENTER],
    ['equipment.escudo', 'equipment', 'metal', 'Escudo de circuitos', 0.9, CENTER],
    ['equipment.escudo-robotico', 'equipment', 'robotico', 'Escudo robótico', 0.9, CENTER],
  ]),
  // ------------------------------------------------------------- player ---
  // Camada base jogável (objeto próprio): armadura, capa e item de mão
  // são camadas separadas sincronizadas nestes mesmos eixos/animação
  // (docs/CAMADAS.md). Nesta fase o player aparece só com a base.
  {
    id: 'player.base-sem-nada',
    kind: 'player',
    group: 'neutro',
    element: 'neutro',
    label: 'Base sem nada (manequim jogável, criador em camadas)',
    sprite: PLAYER_IDLE_FRAMES.S,
    directions: playerDirections,
    topDown: PLAYER_IDLE_FRAMES.S,
    topDownDirections: playerDirections,
    scale: 1,
    anchor: [0.5, 0.949],
  },
  // Camisa/calça aprovados: camada de roupa registrada p/ vestir a base
  // depois (sheet preguiçosa, fora do bundle principal).
  {
    id: 'player.base',
    kind: 'player',
    group: 'neutro',
    element: 'neutro',
    label: 'Camada de roupa (camisa e calça de pano)',
    sprite: PLAYER_CLOTHED_WALK_FRAMES.S[1],
    directions: clothedDirections,
    topDown: PLAYER_CLOTHED_WALK_FRAMES.S[1],
    topDownDirections: clothedDirections,
    scale: 1,
    anchor: [0.5, 0.949],
  },
];

export const ASSETS_BY_ID: Readonly<Record<string, AssetEntry>> =
  Object.fromEntries(ASSET_CATALOG.map((entry) => [entry.id, entry]));

export function getAsset(id: string): AssetEntry | undefined {
  return ASSETS_BY_ID[id];
}

export function assetsByKind(kind: AssetKind): AssetEntry[] {
  return ASSET_CATALOG.filter((entry) => entry.kind === kind);
}

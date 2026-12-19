import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_CATALOG,
  GROUP_IDS,
  ASSETS_BY_ID,
  BASE_MANNEQUIN_WALK_FRAMES,
  PLAYER_WALK_FRAMES,
  assetsByKind,
  getAsset,
  type AssetKind,
  type Direction8,
  type ElementType,
  type SpriteRef,
} from './assets';

const KINDS: AssetKind[] = [
  'ground', 'establishment', 'creature', 'npc', 'player',
  'hand-item', 'equipment', 'vehicle', 'decoration',
];
const ELEMENTS: ElementType[] = [
  'fogo', 'agua', 'terra', 'ar', 'metal', 'madeira', 'planta',
  'robotico', 'sombra', 'luz', 'neutro',
];
const DIRECTIONS: Direction8[] = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];

const inGrid = (s: SpriteRef) =>
  s.cols > 0 && s.rows > 0 && s.col >= 0 && s.col < s.cols && s.row >= 0 && s.row < s.rows;

test('catálogo sem IDs duplicados e ASSETS_BY_ID consistente', () => {
  const ids = ASSET_CATALOG.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(Object.keys(ASSETS_BY_ID).length, ids.length);
  for (const entry of ASSET_CATALOG) {
    assert.equal(ASSETS_BY_ID[entry.id], entry);
    assert.equal(getAsset(entry.id), entry);
  }
  assert.equal(getAsset('nao.existe'), undefined);
});

test('tipos/elementos válidos, sprite dentro da grade, scale/anchor sãos', () => {
  for (const entry of ASSET_CATALOG) {
    assert.ok(KINDS.includes(entry.kind), `${entry.id}: kind ${entry.kind}`);
    assert.ok(ELEMENTS.includes(entry.element), `${entry.id}: element ${entry.element}`);
    assert.ok(entry.label.length > 0, `${entry.id}: label vazio`);
    assert.ok(inGrid(entry.sprite), `${entry.id}: sprite fora da grade`);
    if (entry.topDown) assert.ok(inGrid(entry.topDown), `${entry.id}: topDown fora da grade`);
    for (const ref of Object.values(entry.directions ?? {})) {
      assert.ok(ref && inGrid(ref), `${entry.id}: direction fora da grade`);
    }
    assert.ok(entry.scale > 0, `${entry.id}: scale`);
    for (const v of entry.anchor) assert.ok(v >= 0 && v <= 1, `${entry.id}: anchor`);
    if (entry.grip) for (const v of entry.grip) assert.ok(v >= 0 && v <= 1, `${entry.id}: grip`);
  }
});

test('todos os kinds cobertos', () => {
  for (const kind of KINDS) {
    assert.ok(assetsByKind(kind).length > 0, `kind sem assets: ${kind}`);
    assert.ok(assetsByKind(kind).every((e) => e.kind === kind));
  }
});

test('armas são hand-item com grip, nunca equipment (correção do Otávio)', () => {
  const weapons = ASSET_CATALOG.filter((e) => e.id.startsWith('weapon.'));
  assert.ok(weapons.length >= 9, 'esperadas as 9 armas de mão');
  for (const weapon of weapons) {
    assert.equal(weapon.kind, 'hand-item', `${weapon.id} deve ser hand-item`);
    assert.ok(weapon.grip, `${weapon.id} sem grip`);
    assert.equal(typeof weapon.gripAngle, 'number', `${weapon.id} sem gripAngle`);
  }
  // nenhum hand-item classificado como equipment e vice-versa
  for (const entry of assetsByKind('hand-item')) {
    assert.ok(entry.id.startsWith('weapon.'), `${entry.id}: hand-item inesperado`);
    assert.ok(entry.grip, `${entry.id}: hand-item sem grip`);
  }
  const equipment = assetsByKind('equipment');
  assert.ok(equipment.length > 0, 'equipment.* deve existir separado');
  for (const entry of equipment) {
    assert.ok(entry.id.startsWith('equipment.'), `${entry.id}: equipment inesperado`);
    assert.ok(!entry.id.startsWith('weapon.'), `${entry.id}: arma em equipment`);
  }
  // escudo é equipment (preso ao corpo), não arma de mão
  assert.equal(getAsset('equipment.escudo')?.kind, 'equipment');
  assert.equal(getAsset('weapon.escudo'), undefined);
  assert.equal(getAsset('weapon.espada')?.kind, 'hand-item');
});

test('player jogável = base sem nada 1x3: 5 linhas + flip p/ oeste = 8 direções', () => {
  const player = getAsset('player.base-sem-nada');
  assert.ok(player);
  assert.equal(player.kind, 'player');
  // Linhas desenhadas: S frente, SE diagonal-frente, E lado,
  // NE diagonal-costas, N costas. Oeste espelha o leste (flip).
  const expectedRow = { S: 0, SE: 1, E: 2, NE: 3, N: 4, NW: 3, W: 2, SW: 1 };
  for (const dir of DIRECTIONS) {
    assert.ok(player.directions?.[dir], `player sem direção ${dir}`);
    assert.ok(player.topDownDirections?.[dir], `player sem topDown ${dir}`);
    const frames = PLAYER_WALK_FRAMES[dir];
    assert.equal(frames.length, 3, `${dir}: frames passo/meio/passo`);
    assert.ok(frames.every((f) => f.sheet === 'basemanequim'), `${dir}: sheet`);
    assert.ok(frames.every((f) => f.cols === 3 && f.rows === 5), `${dir}: grade 3x5`);
    assert.ok(frames.every(inGrid), `${dir}: frame fora da grade`);
    assert.deepEqual(frames.map((f) => f.col), [0, 1, 2], `${dir}: colunas`);
    assert.ok(frames.every((f) => f.row === expectedRow[dir]), `${dir}: linha`);
    const mirrored = dir === 'SW' || dir === 'W' || dir === 'NW';
    assert.ok(frames.every((f) => !!f.flipX === mirrored), `${dir}: flip`);
    assert.deepEqual(player.directions?.[dir], frames[1]); // parado = meio
  }
});

test('camisa/calça registrada como camada de roupa nos mesmos eixos', () => {
  const mannequin = getAsset('player.base-sem-nada');
  assert.ok(mannequin);
  assert.equal(mannequin.kind, 'player');
  for (const dir of DIRECTIONS) {
    const frames = BASE_MANNEQUIN_WALK_FRAMES[dir];
    assert.equal(frames.length, 3, `${dir}: frames`);
    assert.ok(frames.every((f) => f.sheet === 'basemanequim'), `${dir}: sheet`);
    assert.ok(frames.every((f) => f.cols === 3 && f.rows === 5), `${dir}: grade 3x5`);
    // mesmos eixos/linhas/flip do player jogável
    assert.deepEqual(
      frames.map((f) => [f.col, f.row, !!f.flipX]),
      PLAYER_WALK_FRAMES[dir].map((f) => [f.col, f.row, !!f.flipX]),
      `${dir}: eixos iguais aos do player jogável`,
    );
    assert.deepEqual(mannequin.directions?.[dir], frames[1]);
  }
  assert.deepEqual(mannequin.anchor, getAsset('player.base-sem-nada')?.anchor);
  assert.ok(getAsset('player.base'), 'camada camisa/calça registrada');
});

test('IDs estáveis esperados existem', () => {
  const expected = [
    'npc.ferreiro', 'npc.velha', 'npc.alquimista', 'npc.guerreiro', 'npc.mago', 'npc.taverneiro',
    'slime.fogo', 'slime.sombra', 'slime.robotico', 'slime.pedra', 'slime.magma',
    'weapon.espada', 'weapon.adagas', 'weapon.martelo', 'weapon.machado', 'weapon.besta',
    'weapon.arco', 'weapon.pistola', 'weapon.cajado', 'weapon.rifle',
    'equipment.sela', 'equipment.armadura-placas', 'equipment.manto-mago',
    'equipment.capuz-ladino', 'equipment.escudo',
    'vehicle.dirigivel', 'vehicle.navio', 'vehicle.barco', 'vehicle.trem',
    'ground.grama', 'ground.terra', 'ground.pedra', 'ground.areia', 'ground.magma',
    'ground.agua', 'ground.ponte', 'ground.planalto', 'ground.praca',
    'establishment.forja', 'establishment.casa', 'establishment.torre',
    'establishment.castelo', 'establishment.barraca', 'establishment.estabulo',
    'prop.arvore-sombra', 'prop.arvore-planta', 'prop.cogumelo', 'prop.cristal',
    'prop.bau', 'prop.barril', 'prop.lanterna', 'prop.ponte',
    'decoration.bancada-bar', 'decoration.banco', 'decoration.mesa',
    'decoration.bigorna', 'decoration.forja', 'decoration.prateleira',
    'decoration.cama', 'decoration.cerca', 'decoration.pedra',
  ];
  for (const id of expected) assert.ok(getAsset(id), `faltando ${id}`);
});

test('decoração é tipo próprio: árvore/pedra/banco não são criatura (Otávio)', () => {
  // Árvore NÃO é criatura: é decoração com duração, fora dos vivos.
  for (const id of ['prop.arvore-planta', 'prop.arvore-sombra', 'prop.arvore-azul']) {
    assert.equal(getAsset(id)?.kind, 'decoration', `${id} deve ser decoration`);
  }
  for (const id of [
    'prop.cogumelo', 'prop.cristal', 'prop.bau', 'prop.barril', 'prop.lanterna',
    'prop.tocha', 'prop.caixa', 'prop.tronco', 'prop.fogueira', 'prop.pedra-runa',
    'decoration.bancada-bar', 'decoration.banco', 'decoration.mesa',
    'decoration.bigorna', 'decoration.forja', 'decoration.cerca',
    'decoration.pedra', 'decoration.cama', 'decoration.prateleira',
  ]) {
    assert.equal(getAsset(id)?.kind, 'decoration', `${id} deve ser decoration`);
  }
  // Nenhuma decoração classificada como vivo e vice-versa.
  for (const entry of assetsByKind('decoration')) {
    assert.ok(!entry.id.startsWith('slime.'), `${entry.id}: slime em decoration`);
    assert.ok(!entry.id.startsWith('npc.'), `${entry.id}: npc em decoration`);
  }
  for (const entry of assetsByKind('creature')) {
    assert.ok(!/arvore/.test(entry.id), `${entry.id}: árvore como criatura`);
  }
  assert.ok(assetsByKind('decoration').length >= 30);
});

test('todas as partes têm grupo válido (facção)', () => {
  for (const entry of ASSET_CATALOG) {
    assert.ok(GROUP_IDS.includes(entry.group), `${entry.id}: group ${entry.group}`);
  }
  assert.equal(getAsset('npc.taverneiro')?.group, 'taverna');
  assert.equal(getAsset('npc.ferreiro')?.group, 'ferraria');
  assert.equal(getAsset('npc.alquimista')?.group, 'alquimista');
  assert.equal(getAsset('prop.arvore-planta')?.group, 'natureza');
  assert.equal(getAsset('decoration.pedra')?.group, 'neutro');
  assert.equal(getAsset('slime.magma')?.group, 'magma');
  assert.equal(getAsset('establishment.forja')?.group, 'ferraria');
});

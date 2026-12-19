import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECTIONS8,
  angleForDirection8,
  direction8FromAngle,
  direction8WithHysteresis,
  isMirroredDirection8,
  mirrorDirection8,
  topDownYawForDirection8,
  vectorForDirection8,
  walkFrame3Index,
  walkFrameIndex,
} from './Direction8';

test('8 vias: ângulos centrais mapeiam para as 8 direções', () => {
  assert.equal(direction8FromAngle(0), 'S');
  assert.equal(direction8FromAngle(Math.PI / 4), 'SE');
  assert.equal(direction8FromAngle(Math.PI / 2), 'E');
  assert.equal(direction8FromAngle((3 * Math.PI) / 4), 'NE');
  assert.equal(direction8FromAngle(Math.PI), 'N');
  assert.equal(direction8FromAngle(-Math.PI), 'N');
  assert.equal(direction8FromAngle((-3 * Math.PI) / 4), 'NW');
  assert.equal(direction8FromAngle(-Math.PI / 2), 'W');
  assert.equal(direction8FromAngle(-Math.PI / 4), 'SW');
});

test('8 vias: fronteiras de setor arredondam para a direção mais próxima', () => {
  assert.equal(direction8FromAngle(Math.PI / 8 - 0.01), 'S');
  assert.equal(direction8FromAngle(Math.PI / 8 + 0.01), 'SE');
  assert.equal(direction8FromAngle(2 * Math.PI + 0.1), 'S');
  assert.equal(direction8FromAngle(-2 * Math.PI - Math.PI / 2), 'W');
});

test('8 vias: relativo à câmera (girar a câmera revela as outras faces)', () => {
  // Virado para +Z com câmera atrás (+Z): de frente.
  assert.equal(direction8FromAngle(0, 0), 'S');
  // Mesma pose, câmera do outro lado: de costas.
  assert.equal(direction8FromAngle(0, Math.PI), 'N');
  // Câmera a leste olhando o personagem de perfil.
  assert.equal(direction8FromAngle(0, Math.PI / 2), 'W');
  assert.equal(direction8FromAngle(0, -Math.PI / 2), 'E');
});

test('8 vias: ida e volta ângulo<->direção e vetor unitário', () => {
  for (const dir of DIRECTIONS8) {
    assert.equal(direction8FromAngle(angleForDirection8(dir)), dir);
    const v = vectorForDirection8(dir);
    assert.ok(Math.abs(Math.hypot(v.x, v.z) - 1) < 1e-9);
  }
  assert.deepEqual(vectorForDirection8('S'), { x: 0, z: 1 });
  assert.ok(Math.abs(vectorForDirection8('E').x - 1) < 1e-9);
});

test('8 vias: espelho oeste<->leste', () => {
  assert.equal(mirrorDirection8('E'), 'W');
  assert.equal(mirrorDirection8('SW'), 'SE');
  assert.equal(mirrorDirection8('NW'), 'NE');
  assert.equal(mirrorDirection8('S'), 'S');
  assert.equal(mirrorDirection8('N'), 'N');
  assert.ok(isMirroredDirection8('W'));
  assert.ok(!isMirroredDirection8('E'));
});

test('8 superiores: yaw top-down distinto por direção, cabeça p/ frente', () => {
  const yaws = new Set(DIRECTIONS8.map(topDownYawForDirection8));
  assert.equal(yaws.size, 8);
  // S (frente +Z): topo da arte deitada aponta +Z => yaw π.
  assert.equal(topDownYawForDirection8('S'), Math.PI);
  // N (frente -Z): yaw 2π ≡ 0, topo aponta -Z.
  assert.ok(Math.abs(topDownYawForDirection8('N') - 2 * Math.PI) < 1e-9);
});

test('frame de caminhada cicla pela fase da passada', () => {
  assert.equal(walkFrameIndex(0, 4), 0);
  assert.equal(walkFrameIndex(Math.PI / 2, 4), 1);
  assert.equal(walkFrameIndex(Math.PI, 4), 2);
  assert.equal(walkFrameIndex(2 * Math.PI - 0.01, 4), 3);
  assert.equal(walkFrameIndex(2 * Math.PI, 4), 0);
  assert.equal(walkFrameIndex(1.23, 1), 0);
  assert.equal(walkFrameIndex(1.23, 0), 0);
});

test('ciclo 1x3 passo/meio/passo/meio sem pular o meio', () => {
  assert.equal(walkFrame3Index(0), 0);
  assert.equal(walkFrame3Index(Math.PI / 2), 1);
  assert.equal(walkFrame3Index(Math.PI), 2);
  assert.equal(walkFrame3Index((3 * Math.PI) / 2), 1);
  assert.equal(walkFrame3Index(2 * Math.PI), 0);
  assert.equal(walkFrame3Index(-Math.PI / 2), 1);
});

test('histerese de direção não pisca na borda do setor', () => {
  const border = Math.PI / 8; // borda S/SE
  // Logo além da borda: mantém S.
  assert.equal(direction8WithHysteresis(border + 0.03, 0, 'S'), 'S');
  // Bem além da borda + margem: troca para SE.
  assert.equal(direction8WithHysteresis(border + 0.12, 0, 'S'), 'SE');
  // Sem anterior: direção direta.
  assert.equal(direction8WithHysteresis(border + 0.03, 0, null), 'SE');
});

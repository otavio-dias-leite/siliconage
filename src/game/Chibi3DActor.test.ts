import assert from 'node:assert/strict';
import test from 'node:test';
import { walkPose } from './Chibi3DActor';

test('animação 3D: ciclo de andar completo, diverso e em loop', () => {
  const poses = Array.from({ length: 8 }, (_, i) => walkPose((i / 8) * Math.PI * 2));
  // Diverso: nenhuma pose repetida no ciclo.
  const keys = new Set(poses.map((p) =>
    `${p.legL.toFixed(3)}|${p.kneeL.toFixed(3)}|${p.kneeR.toFixed(3)}|${p.armL.toFixed(3)}|${p.bob.toFixed(3)}|${p.hipsYaw.toFixed(3)}`));
  assert.equal(keys.size, 8);
  // Braços em oposição às pernas.
  for (const p of poses) {
    assert.ok(Math.sign(p.armL) !== Math.sign(p.legL) || p.legL === 0);
    assert.ok(p.kneeL >= 0 && p.kneeR >= 0);
    assert.ok(p.bob >= 0);
  }
  // Loop sem salto: fim do ciclo encontra o começo.
  const start = walkPose(0);
  const end = walkPose(Math.PI * 2 - 0.001);
  assert.ok(Math.abs(start.legL - end.legL) < 0.01);
  assert.ok(Math.abs(start.armR - end.armR) < 0.01);
});

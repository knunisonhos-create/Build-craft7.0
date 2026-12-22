import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { criarMalhaEnxadaMao } from './enxadaMao';
import { criar_aldea, criar_aldeao } from './modelos/aldeiaModelos';

(globalThis as unknown as { document: unknown }).document ??= {
  createElement: () => ({ width: 0, height: 0, getContext: () => null }),
};

for (const [nome, fabrica] of [['aldeao', criar_aldeao], ['aldea', criar_aldea]] as const) {
  test('enxada do ' + nome + ' fica presa na mao direita com a lamina apontando para baixo ao capinar', () => {
    const cache = { cache: new Map(), materiais: [], texturas: [] } as unknown as Parameters<typeof fabrica>[0];
    const inst = fabrica(cache, false);
    const mao = inst.root.getObjectByName('handR');
    assert.ok(mao, 'joint handR existe');
    const enxada = criarMalhaEnxadaMao();
    enxada.position.set(0, -0.02, 0);
    mao!.add(enxada);
    assert.equal(enxada.parent, mao);

    const lamina = enxada.getObjectByName('enxada_lamina')!;
    for (const t of [0, 0.5, 0.9, 1.2]) {
      inst.atualizar(t, 'enxada');
      inst.root.updateMatrixWorld(true);
      const local = mao!.worldToLocal(enxada.getWorldPosition(new THREE.Vector3()));
      assert.ok(local.length() < 0.05, 'enxada continua na mao');
      const pontaCabo = enxada.localToWorld(new THREE.Vector3(0, enxada.userData.pontaCaboY, 0));
      const pontaLamina = lamina.localToWorld(new THREE.Vector3(0, 0, -0.12));
      assert.ok(pontaLamina.y < pontaCabo.y - 0.03, 'lamina nao aponta para baixo em t=' + t);
    }
    inst.atualizar(0.5, 'enxada');
    inst.root.updateMatrixWorld(true);
    const pontaCabo = enxada.localToWorld(new THREE.Vector3(0, enxada.userData.pontaCaboY, 0));
    const pontaLamina = lamina.localToWorld(new THREE.Vector3(0, 0, -0.12));
    const dir = pontaLamina.clone().sub(pontaCabo).normalize();
    assert.ok(dir.y < -0.9, 'lamina deve apontar para -Y no alto do golpe');
  });
}

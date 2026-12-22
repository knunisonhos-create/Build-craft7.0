import * as THREE from 'three';
import type { BufferChunkTerreno } from '../tipos';

/** Anexa os atributos de transição suave entre terrenos (zeros = sem transição). */
export function anexarAtributosTransicao(geo: THREE.BufferGeometry, c: BufferChunkTerreno): void {
  const nv = c.positions.length / 3;
  geo.setAttribute('aTransLocal', new THREE.BufferAttribute(c.transLocal ?? new Float32Array(nv * 2), 2));
  geo.setAttribute('aTransTopo', new THREE.BufferAttribute(c.transTopo ?? new Float32Array(nv), 1));
  geo.setAttribute('aTransLados', new THREE.BufferAttribute(c.transLados ?? new Float32Array(nv), 1));
  const viz = c.transViz ?? new Float32Array(nv * 16);
  // WebGL limita cada atributo a 4 componentes: separa os 4 retângulos UV em 4 atributos vec4
  for (let k = 0; k < 4; k++) {
    const arr = new Float32Array(nv * 4);
    if (c.transViz) {
      for (let v = 0; v < nv; v++) {
        arr[v * 4] = viz[v * 16 + k * 4];
        arr[v * 4 + 1] = viz[v * 16 + k * 4 + 1];
        arr[v * 4 + 2] = viz[v * 16 + k * 4 + 2];
        arr[v * 4 + 3] = viz[v * 16 + k * 4 + 3];
      }
    }
    geo.setAttribute(`aTransViz${k}`, new THREE.BufferAttribute(arr, 4));
  }
}

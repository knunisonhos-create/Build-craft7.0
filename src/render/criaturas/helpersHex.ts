/**
 * Utilitários compartilhados para todos os modelos hexagonais procedurais
 * (texturas 32×32 em SRGBColorSpace com cache por espécie, ossos e interpolação).
 */

import * as THREE from 'three';

export type ModoAnimacaoCriatura =
  | 'idle'
  | 'walk'
  | 'atk'
  | 'fly'
  | 'swoop'
  | 'run'
  | 'howl'
  | 'capinar'
  | 'semear'
  | 'enxada';

export interface InstanciaCriaturaHex {
  root: THREE.Group;
  atualizar: (t: number, modo: ModoAnimacaoCriatura) => void;
}

export interface CacheMateriaisEspecie {
  materiais: THREE.Material[];
  texturas: THREE.Texture[];
  cache: Map<string, THREE.Material>;
  dispor: () => void;
}

export function criarCacheMateriaisEspecie(): CacheMateriaisEspecie {
  const materiais: THREE.Material[] = [];
  const texturas: THREE.Texture[] = [];
  const cache = new Map<string, THREE.Material>();
  return {
    materiais,
    texturas,
    cache,
    dispor() {
      for (const m of materiais) m.dispose();
      for (const tx of texturas) tx.dispose();
      materiais.length = 0;
      texturas.length = 0;
      cache.clear();
    },
  };
}

export type FabricaCriaturaHex = (
  cache: CacheMateriaisEspecie,
  usarSombras: boolean,
) => InstanciaCriaturaHex;

/**
 * Configura sombra em todos os meshes de uma criatura hexagonal.
 */
export function aplicarSombrasCriatura(root: THREE.Object3D, castShadow: boolean): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = castShadow;
      obj.receiveShadow = true;
    }
  });
}

/**
 * Libera todas as geometrias alocadas por uma instância de criatura.
 */
export function descartarGeometriasCriatura(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      obj.geometry.dispose();
    }
  });
}

/**
 * Cria textura procedural 32×32 com NearestFilter e SRGBColorSpace.
 */
export function criarTex32(
  fn: (x: number, y: number) => number[],
  rep: number | undefined,
  cache: CacheMateriaisEspecie,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    for (let j = 0; j < 32; j++) {
      for (let i = 0; i < 32; i++) {
        const p = fn(i, j);
        const k = (j * 32 + i) * 4;
        im.data[k] = p[0];
        im.data[k + 1] = p[1];
        im.data[k + 2] = p[2];
        im.data[k + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep || 6, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.texturas.push(t);
  return t;
}

export function ez(x: number): number {
  return x * x * (3 - 2 * x);
}

export function key(p: number, k: Array<[number, number]>): number {
  for (let i = 1; i < k.length; i++) {
    if (p <= k[i][0]) {
      const a = k[i - 1];
      const b = k[i];
      const u = ez((p - a[0]) / (b[0] - a[0]));
      return a[1] + (b[1] - a[1]) * u;
    }
  }
  return k[k.length - 1][1];
}

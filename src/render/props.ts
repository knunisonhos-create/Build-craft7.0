/**
 * Sistema de props 3D procedurais compostos (árvores, pinheiros, palmeiras,
 * acácias, baobás, ciprestes, bambus, arbustos, cactos, pedras, cristais roxos,
 * cogumelos, juncos, troncos caídos, ruínas e vitórias-régias) usando InstancedMesh.
 *
 * Cada prop combina múltiplas sub-peças esculpidas (pivô em y = 0, nada flutuando)
 * e a folhagem balança suavemente no vertex shader de acordo com o vento do bioma.
 */

import * as THREE from 'three';
import { TILES } from '../dados/tiles';
import { gerarFacesBlocoTile } from './texturasBlocos';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LotePropInstancias, TipoProp } from '../tipos';
import {
  criarGeometriaSpriteCruzado,
  criarMaterialSpriteVegetacao,
  criarTexturaArbustoSprite,
  criarTexturaErvaSprite,
  criarTexturaJuncoSprite,
  type UniformsVentoSprite,
} from './spritesVegetacao';


const TIPOS_PROP_ROCHA: ReadonlySet<string> = new Set([
  'pedra',
  'pedra_grande',
  'rocha_grande',
  'mesa_rocha',
  'veio_minerio',
  'veio_carvao',
  'veio_cobre',
  'veio_ferro',
  'veio_prata',
  'veio_ouro',
]);

/**
 * Textura rica de rocha (a mesma textura "stone"/veios usada nos tiles de rocha do chão),
 * em tons claros para ser tingida pela cor de instância de cada bioma.
 */
function criarTexturaRochaProps(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const base = TILES['afloramento_rochoso'] ?? TILES['rocha_com_veios'];
  if (!base) return null;
  const { topo } = gerarFacesBlocoTile({ ...base, cor: '#f2f2f2', corLateralFinal: '#eeeeee' } as typeof base, 64);
  const tex = new THREE.CanvasTexture(topo);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Material de rocha com projeção triplanar (a textura cobre bem todas as faces da pedra 3D). */
function criarMaterialRochaTexturizada(tex: THREE.CanvasTexture | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tex ?? undefined,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.55,
    flatShading: true,
  });
  if (!tex) return mat;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosRocha;\nvarying vec3 vNormRocha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosRocha = position;\nvNormRocha = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPosRocha;\nvarying vec3 vNormRocha;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #ifdef USE_MAP
          vec3 nRocha = abs(normalize(vNormRocha));
          nRocha = pow(nRocha, vec3(4.0));
          nRocha /= max(0.0001, nRocha.x + nRocha.y + nRocha.z);
          float escRocha = 1.15;
          vec4 cx = texture2D(map, vPosRocha.zy * escRocha);
          vec4 cy = texture2D(map, vPosRocha.xz * escRocha);
          vec4 cz = texture2D(map, vPosRocha.xy * escRocha);
          vec4 sampledDiffuseColor = cx * nRocha.x + cy * nRocha.y + cz * nRocha.z;
          // Clareia a textura: usa só o detalhe (contraste suave) em torno de branco, para a rocha
          // manter sua cor natural (cinza/marrom/arenito/minério) sem ficar quase preta.
          float lumRocha = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          float detalheRocha = clamp(1.0 + (lumRocha - 0.62) * 0.45, 0.86, 1.06);
          diffuseColor.rgb *= detalheRocha;
        #endif
        `,
      );
  };
  mat.customProgramCacheKey = () => 'prop-rocha-triplanar-v2';
  return mat;
}

interface ModeloProp {
  /** Geometria rígida (tronco, pedra, ruína, haste) com cor fixa em vertex colors. */
  rigido?: THREE.BufferGeometry;
  /** Se true, a parte rígida recebe tint por instância (ex.: pedras de cor diferente por bioma). */
  tingirRigido?: boolean;
  /** Geometria de folhagem que balança com o vento e recebe tint por instância. */
  folhagem?: THREE.BufferGeometry;
  /** Geometria sprite cruzado pixel-art (arbustos, juncos, ervas) — apenas 4 triângulos! */
  sprite?: THREE.BufferGeometry;
  /** Material sprite específico (ex.: arbusto, arbusto_frutas, junco, erva). */
  spriteMat?: THREE.MeshStandardMaterial;
  /** Se true, usa material cristalino emissivo/brilhante. */
  ehCristal?: boolean;
  /** Se true, usa material acetinado para destacar frutas silvestres no arbusto. */
  ehFruta?: boolean;
  /** Se true, some primeiro no LOD de zoom distante. */
  ehPequeno: boolean;
}

const TIPOS_ARVORE_EXATA = new Set<TipoProp>([
  'arvore_temperada',
  'arvore_carvalho',
  'pinheiro',
  'pinheiro_neve',
  'betula',
  'arvore_tropical',
  'palmeira',
  'bambu',
  'acacia',
  'baoba',
  'cipreste',
  'arvore_morta',
  'arvore_nobre',
  'arvore_outonal',
  'arvore_salgueiro',
]);

const _tmpCor = new THREE.Color();

/** Normaliza uma geometria (sem índice, sem UV, com vertex colors lineares) e aplica transformações. */
function prepararPeca(
  geoBase: THREE.BufferGeometry,
  corHex: string,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  esc: [number, number, number] = [1, 1, 1],
  aoBase = 1.0,
): THREE.BufferGeometry {
  const g = geoBase.index ? geoBase.toNonIndexed() : geoBase.clone();
  if (!g.hasAttribute('uv')) {
    const pAttr = g.getAttribute('position');
    const uvs = new Float32Array(pAttr.count * 2);
    for (let i = 0; i < pAttr.count; i++) {
      uvs[i * 2] = pAttr.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pAttr.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (g.hasAttribute('tangent')) g.deleteAttribute('tangent');

  g.scale(esc[0], esc[1], esc[2]);
  if (rot[0] !== 0) g.rotateX(rot[0]);
  if (rot[2] !== 0) g.rotateZ(rot[2]);
  if (rot[1] !== 0) g.rotateY(rot[1]);
  g.translate(pos[0], pos[1], pos[2]);
  g.computeVertexNormals();

  g.computeBoundingBox();
  const minY = g.boundingBox ? g.boundingBox.min.y : 0;
  const maxY = g.boundingBox ? g.boundingBox.max.y : 1;
  const spanY = Math.max(0.001, maxY - minY);

  _tmpCor.set(corHex);
  const posAttr = g.getAttribute('position');
  const cores = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const t = (posAttr.getY(i) - minY) / spanY;
    // Gradiente sutil de AO vertical (mais escuro embaixo, iluminado no topo)
    const f = aoBase + (1.0 - aoBase) * Math.min(1, t * 1.15);
    cores[i * 3] = _tmpCor.r * f;
    cores[i * 3 + 1] = _tmpCor.g * f;
    cores[i * 3 + 2] = _tmpCor.b * f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  return g;
}

function unir(pecas: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const res = mergeGeometries(pecas, false);
  for (const p of pecas) p.dispose();
  if (!res) {
    throw new Error('Falha ao mesclar sub-peças de prop procedural.');
  }
  res.computeBoundingSphere();
  return res;
}

function criarBibliotecaModelos(): Record<TipoProp, ModeloProp> {
  // Primitivas base compartilhadas (serão clonadas em prepararPeca e descartadas ao fim)
  const ico0 = new THREE.IcosahedronGeometry(1, 0);
  const ico1 = new THREE.IcosahedronGeometry(1, 1);
  const dode = new THREE.DodecahedronGeometry(1, 0);
  const cyl6 = new THREE.CylinderGeometry(0.65, 1, 1, 6, 1);
  const cyl5 = new THREE.CylinderGeometry(0.5, 1, 1, 5, 1);
  const cone6 = new THREE.ConeGeometry(1, 1, 6, 1);
  const cone7 = new THREE.ConeGeometry(1, 1, 7, 1);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl8Flat = new THREE.CylinderGeometry(1, 0.9, 1, 8, 1);

  // Cilindro hexagonal exato: raio 0.50 -> diâmetro exato de 1.0 tile
  const cylHex = new THREE.CylinderGeometry(0.50, 0.50, 1, 6, 1);

  // Todas as 12 espécies de árvore possuem tronco hexagonal de diâmetro exato 1.0 tile
  // e altura base exata de 8.0 blocos (escalonada apenas no eixo Y entre 6 e 10 blocos inteiros).
  const modelos: Record<TipoProp, ModeloProp> = {
    arvore_temperada: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#6e4e35', [0, 2.55, 0], [0, 0, 0], [1.0, 5.1, 1.0], 0.68),
        prepararPeca(cyl5, '#5e412b', [0.46, 0.45, 0.16], [0, 0, -0.52], [0.22, 1.05, 0.22], 0.66),
        prepararPeca(cyl5, '#5e412b', [-0.42, 0.45, -0.22], [0.4, 0, 0.45], [0.20, 1.0, 0.20], 0.66),
        prepararPeca(cyl5, '#6b4c33', [0.44, 4.95, 0.12], [0, 0, -0.58], [0.20, 1.15, 0.20], 0.78),
        prepararPeca(cyl5, '#6b4c33', [-0.38, 4.85, -0.14], [0.25, 0, 0.55], [0.18, 1.05, 0.18], 0.78),
      ]),
      folhagem: unir([
        prepararPeca(ico0, '#ffffff', [0, 5.85, 0], [0.2, 0.4, 0], [1.85, 1.55, 1.85], 0.66),
        prepararPeca(ico0, '#f2f6ee', [1.15, 5.25, 0.62], [0, 1.1, 0.3], [1.22, 1.08, 1.22], 0.62),
        prepararPeca(ico0, '#e8efe4', [-1.05, 5.35, -0.52], [0.3, 2.0, 0], [1.28, 1.12, 1.28], 0.62),
        prepararPeca(ico0, '#f7faf2', [-0.12, 7.05, 0.20], [0.1, 0.8, 0.2], [1.12, 0.95, 1.12], 0.78),
      ]),
    },

    arvore_carvalho: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#5c402c', [0, 2.5, 0], [0, 0, 0], [1.0, 5.0, 1.0], 0.66),
        prepararPeca(cyl5, '#4d3523', [0.50, 0.50, 0.18], [0, 0, -0.58], [0.26, 1.15, 0.26], 0.62),
        prepararPeca(cyl5, '#4d3523', [-0.46, 0.50, 0.26], [-0.4, 0, 0.52], [0.24, 1.1, 0.24], 0.62),
        prepararPeca(cyl5, '#593e2a', [-0.52, 4.95, -0.22], [0.2, 0, 0.58], [0.26, 1.3, 0.26], 0.74),
        prepararPeca(cyl5, '#593e2a', [0.54, 4.90, 0.24], [-0.2, 0, -0.55], [0.24, 1.25, 0.24], 0.74),
      ]),
      folhagem: unir([
        prepararPeca(ico1, '#ffffff', [0, 5.95, 0], [0, 0, 0], [2.15, 1.55, 2.15], 0.64),
        prepararPeca(ico0, '#f0f5ea', [1.45, 5.30, 0.70], [0.2, 0.5, 0], [1.35, 1.1, 1.35], 0.60),
        prepararPeca(ico0, '#e6ede0', [-1.42, 5.40, -0.58], [0, 1.3, 0.2], [1.38, 1.15, 1.38], 0.60),
        prepararPeca(ico0, '#edf3e6', [0.25, 5.35, -1.35], [0.3, 2.2, 0], [1.22, 1.05, 1.22], 0.62),
        prepararPeca(ico0, '#f8fbf4', [-0.15, 7.05, 0.35], [0, 0.9, 0], [1.28, 0.95, 1.28], 0.80),
      ]),
    },

    pinheiro: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#573c29', [0, 1.9, 0], [0, 0, 0], [1.0, 3.8, 1.0], 0.66),
        prepararPeca(cyl5, '#4a3221', [0.42, 0.36, 0], [0, 0, -0.5], [0.18, 0.82, 0.18], 0.66),
      ]),
      folhagem: unir([
        prepararPeca(cone6, '#dfe8e2', [0, 3.55, 0], [0, 0.1, 0], [2.05, 2.45, 2.05], 0.60),
        prepararPeca(cone6, '#eaf1ec', [0, 4.95, 0], [0, 0.6, 0], [1.65, 2.25, 1.65], 0.66),
        prepararPeca(cone6, '#f4f8f5', [0, 6.25, 0], [0, 1.1, 0], [1.20, 2.00, 1.20], 0.72),
        prepararPeca(cone6, '#ffffff', [0, 7.25, 0], [0, 1.6, 0], [0.78, 1.50, 0.78], 0.82),
      ]),
    },

    pinheiro_neve: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#4f3726', [0, 1.9, 0], [0, 0, 0], [1.0, 3.8, 1.0], 0.66),
        prepararPeca(cone6, '#e6eff5', [0, 4.15, 0], [0, 0.1, 0], [1.72, 1.12, 1.72], 0.85),
        prepararPeca(cone6, '#edf4f8', [0, 5.55, 0], [0, 0.6, 0], [1.38, 1.08, 1.38], 0.88),
        prepararPeca(cone6, '#f6fafc', [0, 6.80, 0], [0, 1.1, 0], [0.98, 0.98, 0.98], 0.92),
        prepararPeca(cone6, '#ffffff', [0, 7.55, 0], [0, 1.6, 0], [0.62, 0.90, 0.62], 0.96),
      ]),
      folhagem: unir([
        prepararPeca(cone6, '#d8e3dc', [0, 3.55, 0], [0, 0.1, 0], [2.10, 2.45, 2.10], 0.58),
        prepararPeca(cone6, '#e6efe9', [0, 4.95, 0], [0, 0.6, 0], [1.70, 2.25, 1.70], 0.64),
        prepararPeca(cone6, '#f0f6f2', [0, 6.25, 0], [0, 1.1, 0], [1.24, 1.95, 1.24], 0.72),
      ]),
    },

    betula: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#e4e0d8', [0, 2.65, 0], [0, 0, 0], [1.0, 5.3, 1.0], 0.82),
        prepararPeca(cylHex, '#3b3732', [0, 1.35, 0], [0, 0, 0], [1.02, 0.34, 1.02], 0.9),
        prepararPeca(cylHex, '#3b3732', [0, 3.05, 0], [0, 0, 0], [1.02, 0.30, 1.02], 0.9),
        prepararPeca(cyl5, '#dcd8cf', [0.46, 4.75, 0], [0, 0, -0.45], [0.16, 1.25, 0.16], 0.85),
      ]),
      folhagem: unir([
        prepararPeca(ico0, '#ffffff', [0, 6.15, 0], [0.1, 0.4, 0], [1.55, 1.65, 1.55], 0.72),
        prepararPeca(ico0, '#f4f7ec', [0.95, 5.35, 0.42], [0, 1.0, 0.2], [1.05, 1.15, 1.05], 0.70),
        prepararPeca(ico0, '#eef2e4', [-0.88, 5.55, -0.48], [0.2, 2.0, 0], [1.05, 1.15, 1.05], 0.70),
        prepararPeca(ico0, '#f8faf2', [0.05, 7.15, 0.05], [0.1, 1.2, 0], [0.92, 0.85, 0.92], 0.80),
      ]),
    },

    arvore_tropical: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#5c412d', [0, 3.1, 0], [0, 0, 0], [1.0, 6.2, 1.0], 0.64),
        prepararPeca(cyl5, '#4b3423', [0.54, 0.62, 0.16], [0, 0, -0.62], [0.28, 1.38, 0.28], 0.60),
        prepararPeca(cyl5, '#4b3423', [-0.48, 0.62, -0.28], [0.48, 0, 0.55], [0.26, 1.32, 0.26], 0.60),
        prepararPeca(cyl5, '#694b34', [0.48, 5.95, 0.22], [-0.15, 0, -0.48], [0.22, 1.2, 0.22], 0.76),
      ]),
      folhagem: unir([
        prepararPeca(ico1, '#ffffff', [0.08, 6.65, 0.04], [0, 0, 0], [2.45, 1.10, 2.45], 0.64),
        prepararPeca(ico0, '#e8f3e8', [1.65, 6.15, 0.78], [0.1, 0.6, 0], [1.48, 0.80, 1.48], 0.60),
        prepararPeca(ico0, '#e2efe2', [-1.52, 6.25, -0.68], [0, 1.4, 0.1], [1.55, 0.82, 1.55], 0.60),
        prepararPeca(ico0, '#f4faf4', [0.0, 7.28, 0.0], [0.1, 2.2, 0], [1.42, 0.72, 1.42], 0.80),
      ]),
    },

    palmeira: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#876847', [0, 1.65, 0], [0, 0, 0], [1.0, 3.3, 1.0], 0.70),
        prepararPeca(cylHex, '#947451', [0.0, 3.85, 0.0], [0, 0, 0], [1.0, 1.6, 1.0], 0.76),
        prepararPeca(cylHex, '#8f6f4c', [0.0, 5.55, 0.0], [0, 0, 0], [1.0, 2.0, 1.0], 0.80),
        // Cocos sob a copa
        prepararPeca(ico0, '#5a3d22', [0.46, 6.35, 0.16], [0, 0, 0], [0.22, 0.22, 0.22], 0.8),
        prepararPeca(ico0, '#5a3d22', [-0.36, 6.35, 0.34], [0, 0, 0], [0.22, 0.22, 0.22], 0.8),
        prepararPeca(ico0, '#5a3d22', [0.12, 6.30, -0.44], [0, 0, 0], [0.22, 0.22, 0.22], 0.8),
      ]),
      folhagem: unir([
        ...Array.from({ length: 6 }, (_, k) => {
          const ang = (k / 6) * Math.PI * 2;
          const dx = Math.cos(ang) * 1.38;
          const dz = Math.sin(ang) * 1.38;
          return prepararPeca(
            cone6,
            k % 2 === 0 ? '#ffffff' : '#eef5e6',
            [dx, 6.75, dz],
            [0, Math.PI - ang, 1.48],
            [0.64, 2.75, 0.28],
            0.74,
          );
        }),
        prepararPeca(ico0, '#f4f8ea', [0, 7.25, 0], [0, 0, 0], [0.85, 0.75, 0.85], 0.82),
      ]),
    },

    bambu: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#669142', [0, 3.05, 0], [0, 0, 0], [1.0, 6.1, 1.0], 0.68),
        prepararPeca(cylHex, '#4e7532', [0, 1.6, 0], [0, 0, 0], [1.04, 0.16, 1.04], 0.75),
        prepararPeca(cylHex, '#4e7532', [0, 3.2, 0], [0, 0, 0], [1.04, 0.16, 1.04], 0.75),
        prepararPeca(cylHex, '#4e7532', [0, 4.8, 0], [0, 0, 0], [1.04, 0.16, 1.04], 0.75),
        prepararPeca(cyl5, '#7ea856', [0.36, 3.8, -0.24], [0.05, 0, -0.06], [0.16, 5.2, 0.16], 0.72),
      ]),
      folhagem: unir([
        prepararPeca(ico0, '#ffffff', [0.35, 6.65, 0.28], [0, 0, 0], [1.25, 0.88, 1.25], 0.75),
        prepararPeca(ico0, '#eef5e4', [-0.62, 6.05, -0.42], [0, 1, 0], [1.10, 0.76, 1.10], 0.75),
        prepararPeca(ico0, '#f5fae9', [0.0, 7.25, -0.08], [0, 2, 0], [1.05, 0.75, 1.05], 0.80),
      ]),
    },

    acacia: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#6e523a', [0, 2.75, 0], [0, 0, 0], [1.0, 5.5, 1.0], 0.70),
        prepararPeca(cyl5, '#6b4f38', [0.72, 5.65, 0.12], [0, 0, -0.68], [0.24, 1.85, 0.24], 0.78),
        prepararPeca(cyl5, '#6b4f38', [-0.62, 5.45, -0.18], [0.2, 0, 0.62], [0.22, 1.65, 0.22], 0.78),
      ]),
      folhagem: unir([
        prepararPeca(cyl8Flat, '#ffffff', [0.75, 6.85, 0.12], [0, 0.3, 0], [2.45, 0.62, 2.15], 0.70),
        prepararPeca(cyl8Flat, '#f0f2e0', [-0.85, 6.35, -0.28], [0, 1.2, 0], [1.75, 0.56, 1.55], 0.68),
        prepararPeca(cyl8Flat, '#f8faec', [0.35, 7.62, 0.08], [0, 0.7, 0], [1.52, 0.38, 1.32], 0.84),
      ]),
    },

    baoba: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#7a5d47', [0, 3.0, 0], [0, 0, 0], [1.0, 6.0, 1.0], 0.68),
        prepararPeca(cyl5, '#725641', [0.85, 6.05, 0.18], [0, 0, -0.75], [0.26, 1.65, 0.26], 0.78),
        prepararPeca(cyl5, '#725641', [-0.82, 6.08, -0.24], [0.2, 0, 0.72], [0.24, 1.55, 0.24], 0.78),
        prepararPeca(cyl5, '#725641', [0.06, 6.02, 0.80], [0.7, 0, 0], [0.24, 1.48, 0.24], 0.78),
        prepararPeca(cyl5, '#725641', [-0.10, 6.02, -0.80], [-0.7, 0, 0], [0.22, 1.42, 0.22], 0.78),
      ]),
      folhagem: unir([
        prepararPeca(ico0, '#ffffff', [1.32, 6.95, 0.32], [0, 0, 0], [1.15, 0.72, 1.08], 0.72),
        prepararPeca(ico0, '#f0f3e2', [-1.28, 7.00, -0.36], [0, 1, 0], [1.08, 0.72, 1.02], 0.72),
        prepararPeca(ico0, '#e8ece0', [0.10, 6.92, 1.24], [0, 2, 0], [0.98, 0.68, 0.96], 0.72),
        prepararPeca(ico0, '#f6f8ec', [0.0, 7.28, -0.14], [0, 0.5, 0], [1.32, 0.72, 1.26], 0.80),
      ]),
    },

    cipreste: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#4f4434', [0, 2.35, 0], [0, 0, 0], [1.0, 4.7, 1.0], 0.62),
        prepararPeca(cyl5, '#463c2d', [0.54, 0.45, 0.24], [0, 0, -0.68], [0.24, 1.15, 0.24], 0.60),
        prepararPeca(cyl5, '#463c2d', [-0.50, 0.45, -0.26], [0.4, 0, 0.65], [0.22, 1.08, 0.22], 0.60),
      ]),
      folhagem: unir([
        prepararPeca(cone7, '#e2ebe0', [0, 4.55, 0], [0, 0.2, 0], [1.85, 2.15, 1.85], 0.58),
        prepararPeca(cone7, '#eef5ec', [0, 5.85, 0], [0, 0.9, 0], [1.45, 1.95, 1.45], 0.65),
        prepararPeca(cone7, '#f8fcf6', [0, 7.12, 0], [0, 1.5, 0], [1.02, 1.76, 1.02], 0.74),
      ]),
    },

    arvore_morta: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cylHex, '#ffffff', [0, 3.25, 0], [0, 0, 0], [1.0, 6.5, 1.0], 0.66),
        prepararPeca(cyl5, '#e8e4de', [-0.62, 6.25, 0.16], [0, 0, 0.62], [0.20, 2.10, 0.20], 0.75),
        prepararPeca(cyl5, '#e0dcd5', [0.58, 5.45, -0.20], [0.2, 0, -0.68], [0.18, 1.85, 0.18], 0.75),
        prepararPeca(cyl5, '#d8d4cd', [0.12, 6.85, 0.36], [0.52, 0, 0], [0.15, 1.95, 0.15], 0.78),
      ]),
    },

    arbusto: {
      ehPequeno: true,
      sprite: criarGeometriaSpriteCruzado(0.95, 0.85),
    },

    arbusto_frutas: {
      ehPequeno: true,
      sprite: criarGeometriaSpriteCruzado(1.02, 0.92),
    },

    cacto: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl6, '#ffffff', [0, 0.56, 0], [0, 0, 0], [0.14, 1.12, 0.14], 0.72),
        prepararPeca(cyl6, '#f2f7ef', [0.22, 0.54, 0], [0, 0, -1.2], [0.09, 0.32, 0.09], 0.74),
        prepararPeca(cyl6, '#ffffff', [0.32, 0.78, 0], [0, 0, 0], [0.09, 0.42, 0.09], 0.78),
        prepararPeca(cyl6, '#eef4eb', [-0.20, 0.44, 0], [0, 0, 1.2], [0.08, 0.28, 0.08], 0.74),
        prepararPeca(cyl6, '#ffffff', [-0.28, 0.64, 0], [0, 0, 0], [0.08, 0.34, 0.08], 0.78),
      ]),
    },

    pedra: {
      ehPequeno: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(dode, '#ffffff', [0, 0.16, 0], [0.3, 0.5, 0.2], [0.28, 0.20, 0.25], 0.62),
        prepararPeca(dode, '#e8e8e8', [0.22, 0.11, 0.10], [0.6, 1.4, 0], [0.18, 0.14, 0.16], 0.58),
        prepararPeca(dode, '#f0f0f0', [-0.18, 0.09, -0.12], [0.2, 2.2, 0.4], [0.15, 0.12, 0.14], 0.6),
      ]),
    },

    pedra_grande: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(dode, '#ffffff', [0, 0.28, 0], [0.2, 0.3, 0.1], [0.42, 0.34, 0.38], 0.58),
        prepararPeca(dode, '#e2e2e8', [0.30, 0.18, 0.16], [0.5, 1.5, 0.2], [0.28, 0.24, 0.26], 0.55),
        prepararPeca(dode, '#ececf0', [-0.24, 0.16, -0.18], [0.1, 2.4, 0.5], [0.26, 0.20, 0.24], 0.58),
      ]),
    },

    mesa_rocha: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl6, '#e6e6e6', [0, 0.24, 0], [0, 0.2, 0], [0.48, 0.48, 0.44], 0.58),
        prepararPeca(cyl6, '#f4f4f4', [0.02, 0.60, -0.02], [0, 0.8, 0], [0.34, 0.32, 0.32], 0.72),
        prepararPeca(cyl5, '#ffffff', [-0.04, 0.84, 0.02], [0, 1.4, 0], [0.20, 0.22, 0.20], 0.84),
      ]),
    },

    cristal: {
      ehPequeno: false,
      ehCristal: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cone6, '#ffffff', [0, 0.52, 0], [0.10, 0.2, -0.08], [0.18, 1.06, 0.18], 0.68),
        prepararPeca(cone6, '#f2e0ff', [0.22, 0.34, 0.12], [0.25, 1.1, -0.45], [0.12, 0.74, 0.12], 0.65),
        prepararPeca(cone6, '#e8d0ff', [-0.20, 0.30, -0.10], [-0.28, 2.0, 0.42], [0.12, 0.68, 0.12], 0.65),
        prepararPeca(cone6, '#faf0ff', [-0.04, 0.24, 0.20], [0.48, 0.6, 0.15], [0.09, 0.52, 0.09], 0.7),
      ]),
    },

    cogumelo: {
      ehPequeno: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl5, '#f2ead8', [0, 0.12, 0], [0, 0, 0], [0.06, 0.24, 0.06], 0.75),
        prepararPeca(cone7, '#ffffff', [0, 0.28, 0], [0, 0, 0], [0.20, 0.16, 0.20], 0.78),
        prepararPeca(cyl5, '#f2ead8', [0.18, 0.08, 0.10], [0, 0, -0.15], [0.045, 0.16, 0.045], 0.75),
        prepararPeca(cone7, '#f0f0f0', [0.20, 0.19, 0.10], [0, 0, -0.15], [0.13, 0.11, 0.13], 0.78),
        prepararPeca(cyl5, '#f2ead8', [-0.14, 0.06, -0.10], [0, 0, 0.15], [0.038, 0.12, 0.038], 0.75),
        prepararPeca(cone7, '#e8e8e8', [-0.16, 0.14, -0.10], [0, 0, 0.15], [0.11, 0.09, 0.11], 0.78),
      ]),
    },

    junco: {
      ehPequeno: true,
      sprite: criarGeometriaSpriteCruzado(0.68, 0.92),
    },

    tronco: {
      ehPequeno: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl6, '#ffffff', [0, 0.11, 0], [0, 0.35, Math.PI / 2], [0.12, 0.78, 0.12], 0.65),
        prepararPeca(cyl5, '#e8e0d8', [0.18, 0.18, 0.08], [0.3, 0.2, -0.7], [0.06, 0.28, 0.06], 0.7),
        prepararPeca(ico0, '#9db878', [-0.16, 0.20, -0.04], [0, 0, 0], [0.10, 0.07, 0.09], 0.75),
      ]),
    },

    ruina: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(box, '#ffffff', [-0.26, 0.42, -0.16], [0, 0.15, 0.05], [0.22, 0.86, 0.22], 0.62),
        prepararPeca(box, '#e8ece6', [0.26, 0.30, 0.16], [0, -0.1, -0.08], [0.22, 0.62, 0.22], 0.62),
        prepararPeca(box, '#dce2da', [0.0, 0.12, 0.24], [0.1, 0.4, 0.15], [0.36, 0.22, 0.18], 0.6),
        prepararPeca(box, '#f2f5f0', [-0.08, 0.82, -0.06], [0.08, 0.25, -0.12], [0.52, 0.14, 0.22], 0.76),
      ]),
    },

    vitoria_regia: {
      ehPequeno: true,
      folhagem: unir([
        prepararPeca(cyl8Flat, '#ffffff', [-0.10, 0.02, -0.08], [0, 0.2, 0], [0.24, 0.03, 0.24], 0.9),
        prepararPeca(cyl8Flat, '#eef5ea', [0.18, 0.02, 0.14], [0, 1.4, 0], [0.17, 0.03, 0.17], 0.9),
        prepararPeca(cyl8Flat, '#e4ede0', [-0.16, 0.02, 0.20], [0, 2.3, 0], [0.13, 0.03, 0.13], 0.9),
      ]),
    },

    conchas: {
      ehPequeno: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl8Flat, '#fff7ed', [-0.12, 0.025, -0.06], [0.16, 0.4, 0.12], [0.13, 0.045, 0.11], 0.85),
        prepararPeca(cone6, '#f6e2d0', [0.14, 0.035, 0.08], [0.92, 0.9, 0.3], [0.055, 0.14, 0.055], 0.82),
        prepararPeca(cyl8Flat, '#fde8d7', [0.02, 0.022, 0.16], [-0.18, 1.7, 0.1], [0.10, 0.038, 0.09], 0.85),
        prepararPeca(cone6, '#edd5be', [-0.16, 0.03, 0.12], [0.85, -0.6, -0.25], [0.046, 0.11, 0.046], 0.82),
        prepararPeca(ico0, '#fff3e6', [0.12, 0.032, -0.14], [0.2, 1.1, 0], [0.075, 0.055, 0.065], 0.88),
      ]),
    },

    banco_argila: {
      ehPequeno: true,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(cyl8Flat, '#ffffff', [0, 0.05, 0], [0, 0.3, 0], [0.34, 0.10, 0.30], 0.72),
        prepararPeca(cyl8Flat, '#f2e8df', [0.04, 0.11, -0.03], [0.04, 1.1, -0.04], [0.24, 0.08, 0.21], 0.78),
        prepararPeca(dode, '#e8dcd2', [-0.16, 0.06, 0.12], [0.2, 0.8, 0.1], [0.13, 0.08, 0.12], 0.72),
        prepararPeca(dode, '#f7efe7', [0.16, 0.05, 0.14], [0.1, 2.0, -0.2], [0.11, 0.07, 0.10], 0.76),
      ]),
    },

    erva_medicinal: {
      ehPequeno: true,
      sprite: criarGeometriaSpriteCruzado(0.62, 0.56),
    },

    veio_minerio: {
      ehPequeno: false,
      tingirRigido: false,
      rigido: unir([
        prepararPeca(dode, '#5c556b', [0, 0.24, 0], [0.2, 0.4, 0.15], [0.40, 0.30, 0.36], 0.62),
        prepararPeca(dode, '#4d465b', [-0.24, 0.15, -0.14], [0.4, 1.6, 0.2], [0.25, 0.20, 0.23], 0.58),
        prepararPeca(dode, '#6a617a', [0.24, 0.14, 0.16], [0.1, 2.2, -0.3], [0.22, 0.18, 0.21], 0.60),
        // Fragmentos metálicos de cobre e ferro incrustados na rocha
        prepararPeca(ico0, '#e87f3a', [0.12, 0.34, 0.22], [0.3, 0.8, 0.2], [0.11, 0.095, 0.10], 0.90),
        prepararPeca(ico0, '#d96f2e', [-0.22, 0.24, 0.10], [0.2, 1.9, 0.4], [0.095, 0.085, 0.09], 0.88),
        prepararPeca(ico0, '#cdd6e4', [-0.08, 0.42, -0.06], [0.5, 0.3, 0.1], [0.115, 0.095, 0.105], 0.92),
        prepararPeca(ico0, '#b8c3d4', [0.26, 0.24, -0.12], [0.1, 1.4, 0.3], [0.090, 0.080, 0.085], 0.90),
      ]),
    },
    arvore_nobre: {
      ehPequeno: false,
      rigido: unir([
        // Tronco grosso hexagonal escuro de madeira nobre com raízes largas
        prepararPeca(cylHex, '#4d2c19', [0, 3.8, 0], [0, 0, 0], [1.26, 7.8, 1.26], 0.80),
        prepararPeca(cylHex, '#3d2112', [0, 0.55, 0], [0, 0.5, 0], [1.55, 1.2, 1.55], 0.72),
        prepararPeca(cyl6, '#59331d', [0.75, 5.2, 0.3], [0.25, 0.4, -0.58], [0.34, 2.2, 0.34], 0.85),
        prepararPeca(cyl6, '#59331d', [-0.72, 5.5, -0.35], [-0.22, -0.3, 0.55], [0.32, 2.1, 0.32], 0.85),
      ]),
      folhagem: unir([
        prepararPeca(ico1, '#ffffff', [0, 7.4, 0], [0, 0.3, 0], [2.45, 1.65, 2.45], 0.96),
        prepararPeca(ico1, '#ffffff', [1.35, 6.6, 0.75], [0.1, 1.1, 0], [1.65, 1.25, 1.65], 0.92),
        prepararPeca(ico1, '#ffffff', [-1.30, 6.8, -0.65], [-0.1, 2.0, 0], [1.60, 1.22, 1.60], 0.90),
        prepararPeca(ico1, '#ffffff', [0.25, 8.75, -0.2], [0, 0.7, 0], [1.75, 1.20, 1.75], 1.00),
      ]),
    },
    arvore_outonal: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#633c22', [0, 3.1, 0], [0, 0, 0], [0.95, 6.4, 0.95], 0.82),
        prepararPeca(cyl6, '#704528', [0.45, 4.3, 0.25], [0.2, 0.5, -0.45], [0.22, 1.5, 0.22], 0.86),
      ]),
      folhagem: unir([
        prepararPeca(ico1, '#ffffff', [0, 5.9, 0], [0, 0.4, 0], [1.85, 1.30, 1.85], 0.98),
        prepararPeca(ico1, '#ffffff', [0.95, 5.3, -0.45], [0.1, 1.2, 0], [1.28, 1.02, 1.28], 0.93),
        prepararPeca(ico1, '#ffffff', [-0.85, 5.5, 0.55], [-0.1, 2.4, 0], [1.25, 0.98, 1.25], 0.95),
      ]),
    },
    arvore_salgueiro: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(cylHex, '#594a38', [0, 2.9, 0], [0.06, 0, -0.05], [1.05, 6.0, 1.05], 0.80),
        prepararPeca(cyl6, '#665643', [0.55, 4.2, 0.2], [0.3, 0.2, -0.55], [0.24, 1.6, 0.24], 0.84),
        prepararPeca(cyl6, '#665643', [-0.52, 4.0, -0.25], [-0.28, -0.2, 0.52], [0.24, 1.5, 0.24], 0.84),
      ]),
      folhagem: unir([
        prepararPeca(ico1, '#ffffff', [0, 5.6, 0], [0, 0.2, 0], [2.10, 1.05, 2.10], 0.96),
        prepararPeca(cone6, '#ffffff', [1.25, 3.85, 0.55], [Math.PI, 0.4, 0], [0.68, 2.45, 0.68], 0.88),
        prepararPeca(cone6, '#ffffff', [-1.20, 3.75, -0.55], [Math.PI, 1.9, 0], [0.65, 2.35, 0.65], 0.86),
        prepararPeca(cone6, '#ffffff', [0.35, 3.95, -1.20], [Math.PI, 3.1, 0], [0.62, 2.25, 0.62], 0.88),
        prepararPeca(cone6, '#ffffff', [-0.40, 3.90, 1.18], [Math.PI, 4.5, 0], [0.62, 2.25, 0.62], 0.88),
      ]),
    },
    rocha_grande: {
      ehPequeno: false,
      tingirRigido: true,
      rigido: unir([
        prepararPeca(dode, '#ffffff', [0, 0.46, 0], [0.15, 0.5, -0.1], [0.76, 0.58, 0.72], 0.88),
        prepararPeca(dode, '#ffffff', [-0.44, 0.28, 0.26], [-0.2, 1.6, 0.15], [0.46, 0.36, 0.42], 0.78),
        prepararPeca(dode, '#ffffff', [0.42, 0.26, -0.22], [0.1, 2.4, -0.2], [0.44, 0.34, 0.40], 0.74),
      ]),
    },
    veio_carvao: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(dode, '#616770', [0, 0.36, 0], [0.12, 0.4, -0.1], [0.62, 0.46, 0.58], 0.80),
        prepararPeca(dode, '#4f545c', [-0.32, 0.22, 0.20], [-0.1, 1.3, 0.2], [0.36, 0.28, 0.34], 0.72),
        // Veios escuros brilhantes de carvão mineral
        prepararPeca(ico0, '#1e2128', [0.18, 0.44, 0.24], [0.2, 0.6, 0.1], [0.19, 0.16, 0.18], 0.92),
        prepararPeca(ico0, '#272c36', [-0.20, 0.38, -0.16], [0.4, 1.8, 0.3], [0.18, 0.15, 0.17], 0.90),
        prepararPeca(ico0, '#1a1d24', [0.05, 0.56, -0.05], [0.1, 2.5, 0.2], [0.16, 0.14, 0.16], 0.95),
      ]),
    },
    veio_cobre: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(dode, '#6e6a65', [0, 0.38, 0], [0.15, 0.8, -0.1], [0.64, 0.48, 0.60], 0.82),
        prepararPeca(dode, '#5c5854', [0.30, 0.22, -0.18], [-0.1, 1.9, 0.2], [0.36, 0.28, 0.34], 0.74),
        // Cristais e veios de cobre alaranjado com pátina verde
        prepararPeca(ico0, '#e67e36', [0.18, 0.46, 0.24], [0.3, 0.7, 0.2], [0.18, 0.16, 0.17], 0.96),
        prepararPeca(ico0, '#cf6729', [-0.24, 0.36, 0.14], [0.2, 1.6, 0.4], [0.17, 0.15, 0.16], 0.94),
        prepararPeca(ico0, '#52a384', [-0.04, 0.56, -0.08], [0.4, 0.4, 0.1], [0.14, 0.12, 0.14], 0.90),
        prepararPeca(ico0, '#f29b4b', [0.26, 0.32, -0.14], [0.1, 1.2, 0.3], [0.15, 0.13, 0.14], 0.95),
      ]),
    },
    veio_ferro: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(dode, '#5a606b', [0, 0.44, 0], [0.18, 0.3, -0.12], [0.68, 0.54, 0.64], 0.82),
        prepararPeca(dode, '#494e57', [-0.34, 0.24, 0.22], [-0.2, 1.4, 0.1], [0.38, 0.30, 0.36], 0.74),
        // Veios metálicos aço-prata e ferrugem de ferro
        prepararPeca(ico0, '#c2cfde', [0.16, 0.52, 0.26], [0.3, 0.9, 0.2], [0.20, 0.17, 0.19], 0.98),
        prepararPeca(ico0, '#9fb0c4', [-0.24, 0.42, 0.10], [0.2, 1.8, 0.3], [0.18, 0.15, 0.17], 0.95),
        prepararPeca(ico0, '#d8e3f0', [-0.06, 0.64, -0.08], [0.5, 0.2, 0.1], [0.18, 0.15, 0.16], 1.00),
        prepararPeca(ico0, '#8f5236', [0.28, 0.32, -0.15], [0.1, 1.5, 0.2], [0.15, 0.13, 0.14], 0.88),
      ]),
    },
    veio_prata: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(dode, '#4c5460', [0, 0.44, 0], [0.14, 0.6, -0.1], [0.68, 0.54, 0.64], 0.80),
        prepararPeca(dode, '#3c434e', [0.32, 0.24, -0.20], [-0.15, 1.9, 0.12], [0.38, 0.30, 0.36], 0.72),
        // Cristais e veios metálicos brilhantes de prata pura
        prepararPeca(ico0, '#eef5ff', [0.16, 0.52, 0.26], [0.2, 0.7, 0.15], [0.21, 0.18, 0.20], 1.00),
        prepararPeca(ico0, '#d2dff0', [-0.24, 0.42, 0.12], [0.3, 1.6, 0.25], [0.19, 0.16, 0.18], 0.98),
        prepararPeca(ico0, '#ffffff', [-0.04, 0.64, -0.06], [0.4, 0.3, 0.1], [0.18, 0.16, 0.17], 1.00),
        prepararPeca(ico0, '#b6c7de', [0.26, 0.34, -0.14], [0.1, 1.2, 0.2], [0.16, 0.14, 0.15], 0.96),
      ]),
    },
    veio_ouro: {
      ehPequeno: false,
      rigido: unir([
        prepararPeca(dode, '#544e48', [0, 0.46, 0], [0.16, 0.5, -0.12], [0.70, 0.56, 0.66], 0.82),
        prepararPeca(dode, '#433e39', [-0.34, 0.24, 0.20], [-0.18, 1.4, 0.1], [0.38, 0.30, 0.36], 0.74),
        // Pepitas e veios dourados reluzentes de ouro
        prepararPeca(ico0, '#ffd84d', [0.18, 0.54, 0.26], [0.3, 0.8, 0.2], [0.21, 0.18, 0.20], 1.00),
        prepararPeca(ico0, '#e6a817', [-0.24, 0.44, 0.10], [0.2, 1.7, 0.3], [0.19, 0.16, 0.18], 0.98),
        prepararPeca(ico0, '#fff099', [-0.05, 0.66, -0.06], [0.5, 0.2, 0.1], [0.18, 0.16, 0.17], 1.00),
        prepararPeca(ico0, '#d49012', [0.28, 0.34, -0.15], [0.1, 1.4, 0.2], [0.16, 0.14, 0.15], 0.96),
      ]),
    },
    arbusto_espinhos: {
      ehPequeno: true,
      rigido: unir([
        // Ramos escuros entrelaçados com espinhos visíveis e pequenas bagas rubras
        prepararPeca(ico1, '#263b22', [0, 0.36, 0], [0.1, 0.4, 0], [0.58, 0.42, 0.58], 0.88),
        prepararPeca(ico1, '#1e301b', [0.30, 0.26, 0.22], [0.2, 1.5, 0], [0.38, 0.30, 0.38], 0.82),
        prepararPeca(ico1, '#1e301b', [-0.28, 0.28, -0.20], [-0.1, 2.3, 0], [0.36, 0.28, 0.36], 0.82),
        // Espinhos claros pontiagudos saindo da moita
        prepararPeca(cone6, '#c7b88b', [0.36, 0.52, 0.18], [0.6, 0.2, -0.8], [0.06, 0.30, 0.06], 0.95),
        prepararPeca(cone6, '#c7b88b', [-0.34, 0.50, 0.22], [0.5, 1.1, 0.7], [0.06, 0.28, 0.06], 0.95),
        prepararPeca(cone6, '#c7b88b', [0.12, 0.62, -0.32], [-0.7, 0.4, -0.2], [0.06, 0.28, 0.06], 0.95),
        prepararPeca(cone6, '#c7b88b', [-0.18, 0.58, -0.28], [-0.6, -0.5, 0.6], [0.06, 0.28, 0.06], 0.95),
        // Amoras roxas (frutas silvestres) penduradas na moita de espinhos
        prepararPeca(ico0, '#6f2fa8', [0.18, 0.46, 0.34], [0, 0, 0], [0.085, 0.10, 0.085], 0.98),
        prepararPeca(ico0, '#8a3fd0', [-0.22, 0.42, 0.28], [0, 0, 0], [0.080, 0.095, 0.080], 0.98),
        prepararPeca(ico0, '#9b52e0', [0.26, 0.40, -0.22], [0, 0, 0], [0.075, 0.09, 0.075], 0.98),
        prepararPeca(ico0, '#7d36bd', [-0.10, 0.56, 0.30], [0, 0, 0], [0.075, 0.09, 0.075], 0.98),
        prepararPeca(ico0, '#b77af0', [0.02, 0.50, -0.34], [0, 0, 0], [0.070, 0.085, 0.070], 0.98),
        prepararPeca(ico0, '#8a3fd0', [-0.30, 0.36, -0.06], [0, 0, 0], [0.070, 0.085, 0.070], 0.98),
      ]),
    },
  };

  ico0.dispose();
  ico1.dispose();
  dode.dispose();
  cylHex.dispose();
  cyl6.dispose();
  cyl5.dispose();
  cone6.dispose();
  cone7.dispose();
  box.dispose();
  cyl8Flat.dispose();

  return modelos;
}

interface UniformsVento {
  uTempo: { value: number };
  uVentoDir: { value: THREE.Vector2 };
  uVentoAtivo: { value: number };
}

/** Textura procedural de casca de árvore com fibras e sulcos verticais (64×64). */
function criarTexturaCascaVertical(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(64, 64);
  let s = 7331;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  // Perfil vertical de sulcos por coluna X
  const colSulco = new Float32Array(64);
  for (let x = 0; x < 64; x++) {
    colSulco[x] = (x % 4 === 0 ? -26 : x % 4 === 2 ? 16 : 0) + (rnd() - 0.5) * 18;
  }
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const onda = Math.sin(y * 0.35 + x * 0.7) * 8;
      const micro = (rnd() - 0.5) * 14;
      const no = (x > 26 && x < 34 && y > 22 && y < 36) ? -22 : 0;
      const v = Math.max(155, Math.min(255, Math.round(220 + colSulco[x] + onda + micro + no)));
      const k = (y * 64 + x) * 4;
      img.data[k] = v;
      img.data[k + 1] = Math.max(145, v - 6);
      img.data[k + 2] = Math.max(135, v - 14);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Textura procedural de folhagem em tufos de folhas para copas de árvores (64×64). */
function criarTexturaFolhas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, 64, 64);
  let s = 9187;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 160; i++) {
    const x = rnd() * 64;
    const y = rnd() * 64;
    const rx = 2.2 + rnd() * 3.5;
    const ry = 1.6 + rnd() * 2.6;
    const ang = rnd() * Math.PI;
    const lum = Math.round(178 + rnd() * 75);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = `rgb(${lum},${Math.min(255, lum + 8)},${Math.max(150, lum - 8)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function criarMaterialFolhagemComVento(uniformsVento: UniformsVento, mapaFolhas: THREE.CanvasTexture | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: mapaFolhas ?? undefined,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.55,
    flatShading: true,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTempo = uniformsVento.uTempo;
    shader.uniforms.uVentoDir = uniformsVento.uVentoDir;
    shader.uniforms.uVentoAtivo = uniformsVento.uVentoAtivo;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aVento;
        uniform float uTempo;
        uniform vec2 uVentoDir;
        uniform float uVentoAtivo;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float pesoAltura = clamp((transformed.y - 0.14) * 0.22, 0.0, 1.4);
        #ifdef USE_INSTANCING
          vec2 posInst = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 posInst = vec2(0.0);
        #endif
        float fase = uTempo * 1.9 + posInst.x * 0.27 + posInst.y * 0.23;
        float balanco = sin(fase) * 0.065 + sin(fase * 2.1) * 0.02;
        float amp = pesoAltura * aVento * uVentoAtivo * 0.62;
        transformed.x += uVentoDir.x * balanco * amp;
        transformed.z += uVentoDir.y * balanco * amp;
        `,
      );
  };
  mat.customProgramCacheKey = () => 'folhagem-vento-v1';
  return mat;
}

const _dummy = new THREE.Object3D();
const _instCor = new THREE.Color();
const _branco = new THREE.Color(1, 1, 1);

export class GerenciadorProps {
  readonly grupo = new THREE.Group();
  private readonly modelos: Record<TipoProp, ModeloProp>;
  private readonly matRigido: THREE.MeshStandardMaterial;
  private readonly matRocha: THREE.MeshStandardMaterial;
  private readonly texRocha: THREE.CanvasTexture | null;
  private readonly matRigidoArvore: THREE.MeshStandardMaterial;
  private readonly texCasca: THREE.CanvasTexture | null;
  private readonly texFolhas: THREE.CanvasTexture | null;
  private readonly matCristal: THREE.MeshStandardMaterial;
  private readonly matFruta: THREE.MeshStandardMaterial;
  private readonly matFolhagem: THREE.MeshStandardMaterial;
  private readonly spriteTexs: THREE.CanvasTexture[] = [];
  private readonly spriteMats: THREE.MeshStandardMaterial[] = [];
  private readonly uniformsVento: UniformsVento;
  private meshesGrandes: THREE.InstancedMesh[] = [];
  private meshesPequenos: THREE.InstancedMesh[] = [];
  private meshesCristal: THREE.InstancedMesh[] = [];
  private ultimoMostrarPequenos = true;
  private ultimoMostrarGrandes = true;
  private visInicializado = false;

  constructor() {
    this.uniformsVento = {
      uTempo: { value: 0 },
      uVentoDir: { value: new THREE.Vector2(0.78, 0.62) },
      uVentoAtivo: { value: 1 },
    };

    this.modelos = criarBibliotecaModelos();
    const uSprite: UniformsVentoSprite = this.uniformsVento;
    const tArbusto = criarTexturaArbustoSprite(false);
    const tArbustoFruta = criarTexturaArbustoSprite(true);
    const tJunco = criarTexturaJuncoSprite();
    const tErva = criarTexturaErvaSprite();
    this.spriteTexs.push(tArbusto, tArbustoFruta, tJunco, tErva);

    const mArbusto = criarMaterialSpriteVegetacao(tArbusto, uSprite, 'sprite-arbusto-v1');
    const mArbustoFruta = criarMaterialSpriteVegetacao(tArbustoFruta, uSprite, 'sprite-arbusto-fruta-v1');
    const mJunco = criarMaterialSpriteVegetacao(tJunco, uSprite, 'sprite-junco-v1');
    const mErva = criarMaterialSpriteVegetacao(tErva, uSprite, 'sprite-erva-v1');
    this.spriteMats.push(mArbusto, mArbustoFruta, mJunco, mErva);

    this.modelos.arbusto.spriteMat = mArbusto;
    this.modelos.arbusto_frutas.spriteMat = mArbustoFruta;
    this.modelos.junco.spriteMat = mJunco;
    this.modelos.erva_medicinal.spriteMat = mErva;

    this.matRigido = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.55,
      flatShading: true,
    });
    this.matCristal = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.18,
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.45,
      flatShading: true,
    });
    this.matFruta = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.04,
      emissive: new THREE.Color('#4d0816'),
      emissiveIntensity: 0.26,
      flatShading: true,
    });
    this.texRocha = criarTexturaRochaProps();
    this.matRocha = criarMaterialRochaTexturizada(this.texRocha);
    this.texCasca = criarTexturaCascaVertical();
    this.texFolhas = criarTexturaFolhas();
    this.matRigidoArvore = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: this.texCasca ?? undefined,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.52,
      flatShading: true,
    });
    this.matFolhagem = criarMaterialFolhagemComVento(this.uniformsVento, this.texFolhas);
  }

  limpar(): void {
    const todos = [...this.meshesGrandes, ...this.meshesPequenos];
    for (const m of todos) {
      this.grupo.remove(m);
      m.geometry.dispose();
      m.dispose();
    }
    this.meshesGrandes = [];
    this.meshesPequenos = [];
    this.meshesCristal = [];
  }

  carregarLotes(
    lotes: LotePropInstancias[],
    projetarSombras: boolean,
  ): void {
    this.limpar();

    for (const lote of lotes) {
      if (lote.quantidade === 0) continue;
      const mod = this.modelos[lote.tipo];
      if (!mod) continue;

      const dados = lote.dados;
      const qtd = lote.quantidade;

      const ehArvore = TIPOS_ARVORE_EXATA.has(lote.tipo);
      const criarInst = (geoBase: THREE.BufferGeometry, mat: THREE.Material, aplicarCor: boolean, ehFolia: boolean) => {
        const geo = geoBase.clone();
        if (ehFolia) {
          const ventos = new Float32Array(qtd);
          for (let i = 0; i < qtd; i++) ventos[i] = dados[i * 9 + 8];
          geo.setAttribute('aVento', new THREE.InstancedBufferAttribute(ventos, 1));
        }

        const im = new THREE.InstancedMesh(geo, mat, qtd);
        im.userData.propTipo = lote.tipo;
        for (let i = 0; i < qtd; i++) {
          const o = i * 9;
          _dummy.position.set(dados[o], dados[o + 1], dados[o + 2]);
          _dummy.rotation.set(0, dados[o + 4], 0);
          if (ehArvore) {
            // Trava o diâmetro XZ do tronco hexagonal em exatamente 1.0 tile; varia apenas altura (6–10 blocos)
            _dummy.scale.set(1.0, dados[o + 3], 1.0);
          } else {
            _dummy.scale.setScalar(dados[o + 3]);
          }
          _dummy.updateMatrix();
          im.setMatrixAt(i, _dummy.matrix);

          if (aplicarCor) {
            _instCor.setRGB(dados[o + 5], dados[o + 6], dados[o + 7], THREE.SRGBColorSpace);
            im.setColorAt(i, _instCor);
          } else {
            im.setColorAt(i, _branco);
          }
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = projetarSombras && !mod.ehPequeno;
        im.receiveShadow = true;

        this.grupo.add(im);
        if (mod.ehPequeno) this.meshesPequenos.push(im);
        else this.meshesGrandes.push(im);
        if (mod.ehCristal) this.meshesCristal.push(im);
        return im;
      };

      if (mod.rigido) {
        criarInst(
          mod.rigido,
          mod.ehCristal ? this.matCristal : mod.ehFruta ? this.matFruta : ehArvore ? this.matRigidoArvore : TIPOS_PROP_ROCHA.has(lote.tipo) ? this.matRocha : this.matRigido,
          Boolean(mod.tingirRigido),
          false,
        );
      }
      if (mod.folhagem) {
        criarInst(mod.folhagem, this.matFolhagem, true, true);
      } else if (mod.sprite && mod.spriteMat) {
        criarInst(mod.sprite, mod.spriteMat, true, false);
      }
    }
  }

  definirSombras(ativo: boolean): void {
    for (const m of this.meshesGrandes) {
      m.castShadow = ativo;
    }
    for (const m of this.meshesPequenos) {
      m.castShadow = false;
    }
  }

  /** Atualiza animação de vento, brilho noturno dos cristais e LOD por zoom da câmera. */
  atualizar(
    tempo: number,
    ventoX: number,
    ventoZ: number,
    fatorNoite: number,
    zoom: number,
    modoNormal: boolean,
    animar: boolean,
  ): void {
    this.uniformsVento.uTempo.value = tempo;
    this.uniformsVento.uVentoDir.value.set(ventoX, ventoZ);
    this.uniformsVento.uVentoAtivo.value = animar ? 1 : 0;

    // Cristais roxos brilham mais suavemente ao anoitecer
    this.matCristal.emissiveIntensity = 0.35 + fatorNoite * 1.15;

    // LOD: no modo de depuração (2–8) ou zoom muito distante, oculta props
    const mostrarGrandes = modoNormal && zoom >= 0.12;
    const mostrarPequenos = modoNormal && zoom >= 0.56;
    if (!this.visInicializado || mostrarGrandes !== this.ultimoMostrarGrandes) {
      this.ultimoMostrarGrandes = mostrarGrandes;
      for (let i = 0; i < this.meshesGrandes.length; i++) {
        this.meshesGrandes[i].visible = mostrarGrandes;
      }
    }
    if (!this.visInicializado || mostrarPequenos !== this.ultimoMostrarPequenos) {
      this.ultimoMostrarPequenos = mostrarPequenos;
      for (let i = 0; i < this.meshesPequenos.length; i++) {
        this.meshesPequenos[i].visible = mostrarPequenos;
      }
    }
    this.visInicializado = true;
    // Mantém referência de cristais limpa se precisarmos de ajuste futuro
    void this.meshesCristal;
  }

  /**
   * Cria um grupo de InstancedMeshes para um único chunk em streaming,
   * reaproveitando exatamente os mesmos modelos, materiais e shaders de vento.
   * Ao descarregar o chunk, basta chamar `dispose()` nas geometrias do grupo.
   */
  criarGrupoPropsChunk(
    lotes: LotePropInstancias[],
    projetarSombras: boolean,
  ): { grupo: THREE.Group; disposables: THREE.BufferGeometry[] } {
    const grupo = new THREE.Group();
    const disposables: THREE.BufferGeometry[] = [];
    for (const lote of lotes) {
      if (lote.quantidade === 0) continue;
      const mod = this.modelos[lote.tipo];
      if (!mod) continue;
      const dados = lote.dados;
      const qtd = lote.quantidade;
      const ehArvore = TIPOS_ARVORE_EXATA.has(lote.tipo);

      const criarInst = (geoBase: THREE.BufferGeometry, mat: THREE.Material, aplicarCor: boolean, ehFolia: boolean) => {
        const geo = geoBase.clone();
        if (ehFolia) {
          const ventos = new Float32Array(qtd);
          for (let i = 0; i < qtd; i++) ventos[i] = dados[i * 9 + 8];
          geo.setAttribute('aVento', new THREE.InstancedBufferAttribute(ventos, 1));
        }
        const im = new THREE.InstancedMesh(geo, mat, qtd);
        im.userData.propTipo = lote.tipo;
        for (let i = 0; i < qtd; i++) {
          const o = i * 9;
          _dummy.position.set(dados[o], dados[o + 1], dados[o + 2]);
          _dummy.rotation.set(0, dados[o + 4], 0);
          if (ehArvore) _dummy.scale.set(1.0, dados[o + 3], 1.0);
          else _dummy.scale.setScalar(dados[o + 3]);
          _dummy.updateMatrix();
          im.setMatrixAt(i, _dummy.matrix);
          if (aplicarCor) {
            _instCor.setRGB(dados[o + 5], dados[o + 6], dados[o + 7], THREE.SRGBColorSpace);
            im.setColorAt(i, _instCor);
          } else {
            im.setColorAt(i, _branco);
          }
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        im.castShadow = projetarSombras && !mod.ehPequeno;
        im.receiveShadow = true;
        grupo.add(im);
        disposables.push(geo);
      };

      if (mod.rigido) {
        criarInst(
          mod.rigido,
          mod.ehCristal ? this.matCristal : mod.ehFruta ? this.matFruta : ehArvore ? this.matRigidoArvore : TIPOS_PROP_ROCHA.has(lote.tipo) ? this.matRocha : this.matRigido,
          Boolean(mod.tingirRigido),
          false,
        );
      }
      if (mod.folhagem) {
        criarInst(mod.folhagem, this.matFolhagem, true, true);
      }
      if (mod.sprite && mod.spriteMat) {
        criarInst(mod.sprite, mod.spriteMat, true, false);
      }
    }
    return { grupo, disposables };
  }

  dispose(): void {
    this.limpar();
    for (const mod of Object.values(this.modelos)) {
      mod.rigido?.dispose();
      mod.folhagem?.dispose();
      mod.sprite?.dispose();
    }
    for (const m of this.spriteMats) m.dispose();
    for (const t of this.spriteTexs) t.dispose();
    this.matRigido.dispose();
    this.matRocha.dispose();
    this.texRocha?.dispose();
    this.matRigidoArvore.dispose();
    this.texCasca?.dispose();
    this.texFolhas?.dispose();
    this.matCristal.dispose();
    this.matFruta.dispose();
    this.matFolhagem.dispose();
  }
}

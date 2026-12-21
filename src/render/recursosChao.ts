/**
 * Recursos simples coletáveis espalhados sobre os tiles do cenário:
 *   - pedra: pequenas pedrinhas acima do tile em regiões rochosas / perto de pedras
 *   - madeira: pequenos galhos caídos acima do tile em regiões florestais / perto de árvores
 *
 * Usa InstancedMesh (2 draw calls no total) com variação de cor por instância e
 * seleção por proximidade ao raio da mira em primeira pessoa.
 */

import * as THREE from 'three';
import { LISTA_TILES } from '../dados/tiles';
import {
  avaliarAlturaNaSuperficie,
  calcularGeometriaTopTile,
  criarGeometriaTopTileVazia,
  extrairDadosRelevoMapa,
} from '../gen/relevoSuperficie';
import { AGUA_NENHUMA } from '../gen/rios';
import { hash2D, hashSeed } from '../gen/ruido';
import {
  ALTURA_AGUA_MAR,
  ALTURA_LAJE,
  type LotePropInstancias,
  type ResultadoGeracaoWorker,
  type TipoProp,
} from '../tipos';

export type SubtipoRecursoChao = 'pedra' | 'madeira';

export interface ResultadoAlvoRecursoChao {
  id: number;
  subtipo: SubtipoRecursoChao;
  dist: number;
}

interface ItemRecursoChao {
  id: number;
  subtipo: SubtipoRecursoChao;
  mesh: THREE.InstancedMesh;
  instanceIdx: number;
  x: number;
  y: number;
  z: number;
  alturaCentro: number;
  raio: number;
  coletado: boolean;
}

const PROPS_ROCHA = new Set<TipoProp>([
  'pedra',
  'pedra_grande',
  'mesa_rocha',
  'veio_minerio',
  'cristal',
]);

const PROPS_ARVORE = new Set<TipoProp>([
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
  'tronco',
]);

const _dummy = new THREE.Object3D();
const _cor = new THREE.Color();

/** Une múltiplas geometrias não-indexadas simples em uma única BufferGeometry. */
function unirGeometriasSimples(lista: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const convertidas = lista.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    ni.computeVertexNormals();
    totalVerts += ni.getAttribute('position').count;
    return ni;
  });

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of convertidas) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    pos.set(p.array as Float32Array, offset * 3);
    norm.set(n.array as Float32Array, offset * 3);
    offset += p.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.computeVertexNormals();
  return out;
}

/** Pedrinhas facetadas apoiadas levemente acima da superfície do tile. */
function criarGeometriaPedregulho(): THREE.BufferGeometry {
  const g1 = new THREE.DodecahedronGeometry(0.115, 0);
  g1.scale(1.18, 0.56, 0.94);
  g1.translate(-0.04, 0.068, 0.02);

  const g2 = new THREE.DodecahedronGeometry(0.078, 0);
  g2.scale(1.1, 0.58, 0.88);
  g2.rotateY(0.9);
  g2.translate(0.085, 0.052, -0.055);

  const g3 = new THREE.DodecahedronGeometry(0.055, 0);
  g3.scale(1.0, 0.52, 1.0);
  g3.translate(0.02, 0.04, 0.095);

  const merged = unirGeometriasSimples([g1, g2, g3]);
  g1.dispose();
  g2.dispose();
  g3.dispose();
  return merged;
}

/** Pequeno galho caído com ramificação lateral acima do tile. */
function criarGeometriaGraveto(): THREE.BufferGeometry {
  const tronco = new THREE.CylinderGeometry(0.022, 0.032, 0.48, 5);
  tronco.rotateZ(Math.PI * 0.5);
  tronco.rotateY(0.12);
  tronco.translate(0, 0.036, 0);

  const forquilha = new THREE.CylinderGeometry(0.012, 0.018, 0.19, 5);
  forquilha.rotateZ(Math.PI * 0.5);
  forquilha.rotateY(0.88);
  forquilha.rotateX(0.1);
  forquilha.translate(0.09, 0.048, -0.062);

  const pontinha = new THREE.CylinderGeometry(0.009, 0.014, 0.12, 4);
  pontinha.rotateZ(Math.PI * 0.5);
  pontinha.rotateY(-0.72);
  pontinha.translate(-0.08, 0.044, 0.042);

  const merged = unirGeometriasSimples([tronco, forquilha, pontinha]);
  tronco.dispose();
  forquilha.dispose();
  pontinha.dispose();
  return merged;
}

function marcarRaio(
  mapaFlags: Uint8Array,
  tam: number,
  tx: number,
  tz: number,
  raio: number,
): void {
  const rSq = raio * raio;
  const x0 = Math.max(0, tx - raio);
  const x1 = Math.min(tam - 1, tx + raio);
  const z0 = Math.max(0, tz - raio);
  const z1 = Math.min(tam - 1, tz + raio);
  for (let z = z0; z <= z1; z++) {
    const dz = z - tz;
    for (let x = x0; x <= x1; x++) {
      const dx = x - tx;
      if (dx * dx + dz * dz <= rSq) {
        mapaFlags[z * tam + x] = 1;
      }
    }
  }
}

export class RecursosChao {
  readonly grupo = new THREE.Group();
  private readonly geoPedregulho: THREE.BufferGeometry;
  private readonly geoGraveto: THREE.BufferGeometry;
  private readonly matPedregulho: THREE.MeshStandardMaterial;
  private readonly matGraveto: THREE.MeshStandardMaterial;
  private meshPedregulhos: THREE.InstancedMesh | null = null;
  private meshGravetos: THREE.InstancedMesh | null = null;
  private itens: ItemRecursoChao[] = [];

  constructor() {
    this.geoPedregulho = criarGeometriaPedregulho();
    this.geoGraveto = criarGeometriaGraveto();

    this.matPedregulho = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: true,
      envMapIntensity: 0.55,
    });
    this.matGraveto = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
      flatShading: true,
      envMapIntensity: 0.55,
    });
  }

  limpar(): void {
    if (this.meshPedregulhos) {
      this.grupo.remove(this.meshPedregulhos);
      this.meshPedregulhos.dispose();
      this.meshPedregulhos = null;
    }
    if (this.meshGravetos) {
      this.grupo.remove(this.meshGravetos);
      this.meshGravetos.dispose();
      this.meshGravetos = null;
    }
    this.itens = [];
  }

  carregarMapa(mapa: ResultadoGeracaoWorker, lotesCena: LotePropInstancias[]): void {
    this.limpar();

    const tam = mapa.tamanho;
    const metade = tam * 0.5;
    const seedNum = hashSeed(mapa.parametros.seed) ^ 0x73b91a45;
    const dadosRelevo = extrairDadosRelevoMapa(mapa);
    const geoP = criarGeometriaTopTileVazia();

    // Marca proximidade de pedras e árvores usando os props reais da cena
    const proxRocha = new Uint8Array(tam * tam);
    const proxArvore = new Uint8Array(tam * tam);
    const ocupadoProp = new Uint8Array(tam * tam);

    for (let l = 0; l < lotesCena.length; l++) {
      const lote = lotesCena[l];
      const ehRocha = PROPS_ROCHA.has(lote.tipo);
      const ehArvore = PROPS_ARVORE.has(lote.tipo);
      for (let i = 0; i < lote.dados.length; i += 9) {
        const sx = lote.dados[i];
        const sz = lote.dados[i + 2];
        const tx = Math.floor(sx + metade);
        const tz = Math.floor(sz + metade);
        if (tx < 0 || tz < 0 || tx >= tam || tz >= tam) continue;
        ocupadoProp[tz * tam + tx] = 1;
        if (ehRocha) {
          marcarRaio(proxRocha, tam, tx, tz, 4);
        }
        if (ehArvore) {
          marcarRaio(proxArvore, tam, tx, tz, 3);
        }
      }
    }

    const posPedregulhos: Array<{ x: number; y: number; z: number; esc: number; rot: number; cor: string }> = [];
    const posGravetos: Array<{ x: number; y: number; z: number; esc: number; rot: number; cor: string }> = [];

    const coresPedra = ['#8b9199', '#999ea6', '#7d838c', '#a39f98', '#85898f'];
    const coresGraveto = ['#7c502b', '#8d5d35', '#6b4322', '#996a41', '#734b2b'];

    for (let tz = 0; tz < tam; tz++) {
      for (let tx = 0; tx < tam; tx++) {
        const idx = tz * tam + tx;
        if (mapa.tipoAgua[idx] !== AGUA_NENHUMA) continue;
        if (ocupadoProp[idx] === 1) continue;

        const def = LISTA_TILES[mapa.tile[idx]];
        if (
          def.ehAgua ||
          def.detalhe === 'agua' ||
          def.detalhe === 'espuma' ||
          def.detalhe === 'recife' ||
          def.detalhe === 'gelo' ||
          def.detalhe === 'caverna' ||
          def.detalhe === 'ruina'
        ) {
          continue;
        }

        calcularGeometriaTopTile(dadosRelevo, tx, tz, geoP, ALTURA_LAJE);
        const span =
          Math.max(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE) -
          Math.min(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE);
        // Bloqueia pedras e gravetos em tiles inclinados (ex.: rampas de 45° / >= 2 lajes) para nunca flutuarem
        if (span > ALTURA_LAJE + 0.03) continue;

        const bIdx = mapa.bioma[idx];
        const pedreg = mapa.pedregosidade[idx];
        const veg = mapa.vegetacao[idx];
        const ehTileRochoso =
          def.detalhe === 'pedras' ||
          def.detalhe === 'cascalho' ||
          def.detalhe === 'rocha_veios' ||
          def.detalhe === 'rachaduras';
        const ehBiomaRochoso = bIdx === 7 || bIdx === 3 || bIdx === 8;

        // 1. Pedra pequena (mesmo recurso 'pedra'): regiões rochosas ou próximo a pedras
        let chancePedra = 0;
        if (proxRocha[idx] === 1) chancePedra = 0.28;
        else if (ehTileRochoso) chancePedra = 0.22;
        else if (pedreg > 0.45) chancePedra = 0.14;
        else if (ehBiomaRochoso) chancePedra = 0.07;

        const hp = hash2D(tx * 11 + 3, tz * 13 + 7, seedNum ^ 0x2c1b3c6d);
        if (chancePedra > 0 && hp < chancePedra) {
          const lx = 0.2 + hash2D(tx + 17, tz + 5, seedNum ^ 0x11aa22bb) * 0.6;
          const lz = 0.2 + hash2D(tx + 9, tz + 23, seedNum ^ 0x33cc44dd) * 0.6;
          const y = Math.max(ALTURA_AGUA_MAR, avaliarAlturaNaSuperficie(geoP, lx, lz)) + 0.008;
          const esc = 0.85 + hash2D(tx * 3, tz * 5, seedNum ^ 0x55ee66ff) * 0.45;
          const rot = hash2D(tx + 31, tz + 41, seedNum ^ 0x77118822) * Math.PI * 2;
          const corIdx = Math.floor(hash2D(tx * 7, tz * 19, seedNum ^ 0x99330044) * coresPedra.length);
          posPedregulhos.push({
            x: tx - metade + lx,
            y,
            z: tz - metade + lz,
            esc,
            rot,
            cor: coresPedra[corIdx % coresPedra.length],
          });
          continue;
        }

        // 2. Madeira pequena (mesmo recurso 'madeira'): regiões florestais ou próximo a árvores
        const ehBiomaFlorestal = bIdx === 0 || bIdx === 1 || bIdx === 5 || bIdx === 6;
        const ehTileFloresta =
          def.detalhe === 'folhagem' ||
          def.detalhe === 'samambaias' ||
          def.detalhe === 'grama_alta';

        let chanceGraveto = 0;
        if (proxArvore[idx] === 1) chanceGraveto = 0.26;
        else if (ehTileFloresta && ehBiomaFlorestal) chanceGraveto = 0.14;
        else if (ehBiomaFlorestal && veg > 0.3) chanceGraveto = 0.08;
        else if (bIdx === 4 && veg > 0.45) chanceGraveto = 0.03;

        const hg = hash2D(tx * 17 + 11, tz * 7 + 29, seedNum ^ 0x6a09e667);
        if (chanceGraveto > 0 && hg < chanceGraveto) {
          const lx = 0.2 + hash2D(tx + 23, tz + 13, seedNum ^ 0xbb67ae85) * 0.6;
          const lz = 0.2 + hash2D(tx + 19, tz + 37, seedNum ^ 0x3c6ef372) * 0.6;
          const y = Math.max(ALTURA_AGUA_MAR, avaliarAlturaNaSuperficie(geoP, lx, lz)) + 0.015;
          const esc = 0.88 + hash2D(tx * 5, tz * 11, seedNum ^ 0xa54ff53a) * 0.4;
          const rot = hash2D(tx + 43, tz + 47, seedNum ^ 0x510e527f) * Math.PI * 2;
          const corIdx = Math.floor(hash2D(tx * 13, tz * 3, seedNum ^ 0x9b05688c) * coresGraveto.length);
          posGravetos.push({
            x: tx - metade + lx,
            y,
            z: tz - metade + lz,
            esc,
            rot,
            cor: coresGraveto[corIdx % coresGraveto.length],
          });
        }
      }
    }

    const montar = (
      subtipo: SubtipoRecursoChao,
      geo: THREE.BufferGeometry,
      mat: THREE.MeshStandardMaterial,
      lista: Array<{ x: number; y: number; z: number; esc: number; rot: number; cor: string }>,
    ): THREE.InstancedMesh | null => {
      if (lista.length === 0) return null;
      const im = new THREE.InstancedMesh(geo, mat, lista.length);
      for (let i = 0; i < lista.length; i++) {
        const it = lista[i];
        _dummy.position.set(it.x, it.y, it.z);
        _dummy.rotation.set(0, it.rot, 0);
        _dummy.scale.setScalar(it.esc);
        _dummy.updateMatrix();
        im.setMatrixAt(i, _dummy.matrix);
        _cor.set(it.cor);
        im.setColorAt(i, _cor);

        this.itens.push({
          id: this.itens.length,
          subtipo,
          mesh: im,
          instanceIdx: i,
          x: it.x,
          y: it.y,
          z: it.z,
          alturaCentro: subtipo === 'pedra' ? 0.08 : 0.06,
          raio: subtipo === 'pedra' ? 0.34 : 0.38,
          coletado: false,
        });
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      im.frustumCulled = false;
      this.grupo.add(im);
      return im;
    };

    this.meshPedregulhos = montar('pedra', this.geoPedregulho, this.matPedregulho, posPedregulhos);
    this.meshGravetos = montar('madeira', this.geoGraveto, this.matGraveto, posGravetos);
  }

  /** Localiza a pedra ou madeira mais próxima da linha de mira em primeira pessoa. */
  buscarRecursoAlvo(
    origem: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 4.2,
  ): ResultadoAlvoRecursoChao | null {
    if (this.itens.length === 0) return null;
    const lenDir = dir.length();
    if (lenDir < 1e-5) return null;
    const dxN = dir.x / lenDir;
    const dyN = dir.y / lenDir;
    const dzN = dir.z / lenDir;

    let melhor: ItemRecursoChao | null = null;
    let melhorDist = Infinity;
    let melhorScore = Infinity;

    for (let i = 0; i < this.itens.length; i++) {
      const it = this.itens[i];
      if (it.coletado) continue;

      const rx = it.x - origem.x;
      const rz = it.z - origem.z;
      if (Math.abs(rx) > maxDist + 0.5 || Math.abs(rz) > maxDist + 0.5) continue;
      const ry = it.y + it.alturaCentro - origem.y;

      const proj = rx * dxN + ry * dyN + rz * dzN;
      if (proj < 0.2 || proj > maxDist) continue;

      const distSq = rx * rx + ry * ry + rz * rz;
      const perpSq = distSq - proj * proj;
      const raio = it.raio;
      if (perpSq > raio * raio) continue;

      const score = proj * 0.14 + Math.sqrt(Math.max(0, perpSq));
      if (score < melhorScore) {
        melhorScore = score;
        melhor = it;
        melhorDist = proj;
      }
    }

    if (!melhor) return null;
    return { id: melhor.id, subtipo: melhor.subtipo, dist: melhorDist };
  }

  /** Remove visualmente o recurso coletado do tile. */
  coletarRecurso(id: number): SubtipoRecursoChao | null {
    const it = this.itens[id];
    if (!it || it.coletado) return null;
    it.coletado = true;
    _dummy.position.set(it.x, -999, it.z);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    it.mesh.setMatrixAt(it.instanceIdx, _dummy.matrix);
    it.mesh.instanceMatrix.needsUpdate = true;
    return it.subtipo;
  }

  dispose(): void {
    this.limpar();
    this.geoPedregulho.dispose();
    this.geoGraveto.dispose();
    this.matPedregulho.dispose();
    this.matGraveto.dispose();
  }
}

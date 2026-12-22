/**
 * Transições suaves entre tipos de terreno / biomas vizinhos.
 *
 * Cada tile de chão recebe uma "família" de terreno (grama, gelo/neve, areia, terra,
 * rocha, lama, trilha...). Quando um vizinho cardinal pertence a outra família, o tile
 * vira um tile de transição: o shader mistura a textura do próprio tile com a textura
 * do vizinho em manchas pixel-art, mais densas perto da borda compartilhada. Como os
 * dois lados da fronteira fazem isso, a faixa de transição tem 2 tiles:
 *   [gelo][gelo][grama com gelo][gelo com grama][grama][grama]
 *
 * Os dados são gravados por vértice (atributos extras) apenas nas faces superiores.
 */

import { LISTA_TILES } from '../dados/tiles';
import { obterUvCelula } from '../dados/tiles';

export const FAMILIA_AGUA = 0;
export const FAMILIA_GRAMA = 1;
export const FAMILIA_GRAMA_SECA = 2;
export const FAMILIA_AREIA = 3;
export const FAMILIA_TERRA = 4;
export const FAMILIA_LAMA = 5;
export const FAMILIA_ROCHA = 6;
export const FAMILIA_NEVE_GELO = 7;
export const FAMILIA_TRILHA = 8;
export const FAMILIA_MUSGO = 9;

const DETALHES_ROCHA = new Set(['cascalho', 'pedras', 'rocha_veios', 'caverna', 'minerio', 'cristal', 'ruina']);
const DETALHES_AREIA = new Set(['grao', 'areia_conchas', 'duna_ondas', 'sal', 'liso']);
const DETALHES_LAMA = new Set(['lama', 'pocas']);
const DETALHES_MUSGO = new Set(['musgo', 'liquen']);

/** Classifica um tile (por índice) em uma família visual de terreno. */
export function familiaTerrenoTile(tIdx: number): number {
  const def = LISTA_TILES[tIdx];
  if (!def) return FAMILIA_GRAMA;
  const id = def.id;
  const d = def.detalhe as string;
  if (def.ehAgua || d === 'agua' || d === 'espuma' || d === 'vitorias_regias' || d === 'juncos' || d === 'algas') {
    if (id === 'rio_congelado') return FAMILIA_NEVE_GELO;
    return FAMILIA_AGUA;
  }
  if (def.categoria === 'Neve' || d === 'neve' || d === 'gelo' || id.includes('neve') || id.includes('gelo') || id === 'terra_congelada') {
    return FAMILIA_NEVE_GELO;
  }
  if (d === 'trilha' || id.startsWith('trilha')) return FAMILIA_TRILHA;
  if (
    DETALHES_ROCHA.has(d) ||
    id.includes('pedr') ||
    id.includes('rocha') ||
    id.includes('cascalho') ||
    id.includes('penhasco') ||
    id.includes('rochos')
  ) {
    return FAMILIA_ROCHA;
  }
  if (
    id.includes('areia') ||
    id.includes('duna') ||
    id.includes('praia') ||
    id === 'terra_salgada' ||
    (DETALHES_AREIA.has(d) && (id.includes('vale_entre_dunas') || id.includes('coqueiral')))
  ) {
    return FAMILIA_AREIA;
  }
  if (DETALHES_LAMA.has(d) || id.includes('lama') || id === 'turfa' || id.includes('encharcada')) return FAMILIA_LAMA;
  if (DETALHES_MUSGO.has(d)) return FAMILIA_MUSGO;
  if (
    id.includes('terra') ||
    id.includes('argila') ||
    id.includes('agulhas') ||
    id.includes('arad') ||
    id === 'formigueiro_gigante'
  ) {
    return FAMILIA_TERRA;
  }
  if (
    id.includes('sec') ||
    id.includes('dourado') ||
    id.includes('ocre') ||
    id.includes('espinhoso') ||
    id.includes('acacia') ||
    id.includes('baoba') ||
    id.includes('cacto') ||
    id.includes('osso')
  ) {
    return FAMILIA_GRAMA_SECA;
  }
  return FAMILIA_GRAMA;
}

let cacheFamilias: Uint8Array | null = null;
export function familiasPorTile(): Uint8Array {
  if (!cacheFamilias) {
    cacheFamilias = new Uint8Array(LISTA_TILES.length);
    for (let i = 0; i < LISTA_TILES.length; i++) cacheFamilias[i] = familiaTerrenoTile(i);
  }
  return cacheFamilias;
}

let cacheUvTopo: Float32Array | null = null;
function uvTopoTiles(): Float32Array {
  if (!cacheUvTopo) {
    cacheUvTopo = new Float32Array(LISTA_TILES.length * 4);
    for (let i = 0; i < LISTA_TILES.length; i++) {
      const [u0, v0, u1, v1] = obterUvCelula(i);
      cacheUvTopo[i * 4] = u0;
      cacheUvTopo[i * 4 + 1] = v0;
      cacheUvTopo[i * 4 + 2] = u1;
      cacheUvTopo[i * 4 + 3] = v1;
    }
  }
  return cacheUvTopo;
}

export const LADO_NORTE = 1;
export const LADO_LESTE = 2;
export const LADO_SUL = 4;
export const LADO_OESTE = 8;

export interface TransicaoTile {
  /** Máscara de lados (N=1, L=2, S=4, O=8) cujo vizinho é de outra família. */
  lados: number;
  /** Retângulo UV [u0,v0,u1,v1] da textura do vizinho de cada lado (N, L, S, O). */
  vizinhos: Float32Array;
}

/**
 * Decide a transição de um tile a partir dos tiles vizinhos cardeais.
 * `viz` = [norte, leste, sul, oeste] (índices de tile; < 0 = fora do mundo).
 */
export function calcularTransicaoTile(tIdx: number, viz: ArrayLike<number>, out?: TransicaoTile): TransicaoTile {
  const fam = familiasPorTile();
  const uvs = uvTopoTiles();
  const res: TransicaoTile = out ?? { lados: 0, vizinhos: new Float32Array(16) };
  res.lados = 0;
  const f0 = fam[tIdx] ?? FAMILIA_GRAMA;
  for (let k = 0; k < 4; k++) {
    const tv = viz[k];
    const usaProprio = tv < 0 || tv >= fam.length;
    const fv = usaProprio ? f0 : fam[tv];
    const diferente = !usaProprio && f0 !== FAMILIA_AGUA && fv !== FAMILIA_AGUA && fv !== f0;
    const src = diferente ? tv : tIdx;
    res.vizinhos[k * 4] = uvs[src * 4];
    res.vizinhos[k * 4 + 1] = uvs[src * 4 + 1];
    res.vizinhos[k * 4 + 2] = uvs[src * 4 + 2];
    res.vizinhos[k * 4 + 3] = uvs[src * 4 + 3];
    if (diferente) res.lados |= 1 << k;
  }
  return res;
}

/**
 * Fração (0..1) de pixels do vizinho mostrada em um ponto local (lx, lz) do tile,
 * com máscara pixel-art em xadrez suave. Usada nos testes e espelha o shader.
 */
export function pesoTransicaoLado(lado: number, lx: number, lz: number): number {
  let d: number;
  if (lado === 0) d = lz; // norte
  else if (lado === 1) d = 1 - lx; // leste
  else if (lado === 2) d = 1 - lz; // sul
  else d = lx; // oeste
  return 0.66 - 0.46 * Math.max(0, Math.min(1, d));
}

/** Acumulador de atributos por vértice, mantido em sincronia com o número de vértices emitidos. */
export class AtributosTransicao {
  readonly local: number[] = [];
  readonly topo: number[] = [];
  readonly lados: number[] = [];
  readonly viz: number[] = [];

  /** Preenche com "sem transição" todos os vértices emitidos até agora (paredes, água etc.). */
  sincronizar(vCount: number): void {
    while (this.topo.length < vCount) {
      this.local.push(0, 0);
      this.topo.push(0);
      this.lados.push(0);
      for (let k = 0; k < 16; k++) this.viz.push(0);
    }
  }

  /** Marca os vértices [inicio, fim) como face superior com a transição do tile e coordenadas locais dadas. */
  marcarTopo(inicio: number, fim: number, tr: TransicaoTile, locais: ArrayLike<number>): void {
    this.sincronizar(inicio);
    for (let v = inicio; v < fim; v++) {
      const k = v - inicio;
      this.local.push(locais[k * 2], locais[k * 2 + 1]);
      this.topo.push(1);
      this.lados.push(tr.lados);
      for (let q = 0; q < 16; q++) this.viz.push(tr.vizinhos[q]);
    }
  }

  paraBuffers(vCount: number): {
    transLocal: Float32Array;
    transTopo: Float32Array;
    transLados: Float32Array;
    transViz: Float32Array;
  } {
    this.sincronizar(vCount);
    return {
      transLocal: new Float32Array(this.local),
      transTopo: new Float32Array(this.topo),
      transLados: new Float32Array(this.lados),
      transViz: new Float32Array(this.viz),
    };
  }
}

/** Coordenadas locais dos 4 vértices de um quad plano: NW, SW, SE, NE. */
export const LOCAIS_QUAD_PLANO = [0, 0, 0, 1, 1, 1, 1, 0];

export function locaisSubQuad(su0: number, sv0: number, su1: number, sv1: number): number[] {
  // ordem emitida: (su0,sv0), (su0,sv1), (su1,sv1), (su1,sv0)
  return [su0, sv0, su0, sv1, su1, sv1, su1, sv0];
}

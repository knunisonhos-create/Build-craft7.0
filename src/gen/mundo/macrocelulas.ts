/**
 * Grade infinita de macrocélulas (512×512 tiles = 32×32 chunks) com cache LRU leve.
 * Cada macrocélula armazena apenas structs compactas de ilhas, âncoras de bioma e
 * maciços tectônicos (nunca mapas de altura), garantindo uso mínimo e estável de RAM.
 *
 * 100% puro e determinístico: tudo deriva de hash(seed, mx, mz).
 */

import { TAMANHO_MACROCELULA } from '../../tipos';
import { RuidoSimplex2D, clamp, hash2D, hashSeed } from '../ruido';
import { gerarMundoContinente, type MundoContinenteGerado } from './continente';

export type TipoMacroCelula = 'mar_aberto' | 'ilha_pequena' | 'ilha_grande' | 'arquipelago';

export type PerfilMacico =
  | 'serra_crista'        // (a) Serra com crista afiada em V assimétrico (sotavento mais íngreme)
  | 'macico_arredondado'  // (b) Maciço arredondado em sino com ombro largo
  | 'mesa_plato'          // (c) Mesa/platô com patamares quantizados e paredão (Δ >= 5)
  | 'cordilheira_degraus' // (d) Cordilheira em 2–3 patamares separados por faixas de barranco
  | 'canion_fendido'      // (e) Planalto alto fendido por cânions/vales verticais
  | 'pico_vulcanico';     // (f) Pico vulcânico com cratera no cume

export const PERFIS_MACICO_TODOS: readonly PerfilMacico[] = [
  'serra_crista',
  'macico_arredondado',
  'mesa_plato',
  'cordilheira_degraus',
  'canion_fendido',
  'pico_vulcanico',
];

export const PERFIS_COM_BARRANCO = new Set<PerfilMacico>([
  'mesa_plato',
  'cordilheira_degraus',
  'canion_fendido',
]);

/** Faixas de altura máxima (em blocos) por índice de bioma (0..22). */
export const LIMITES_ALTURA_BIOMA: ReadonlyArray<readonly [number, number, number]> = [
  // [minPico, maxPicoBase, maxRaroMesaOuPico]
  [15, 42, 45],  // 0: floresta_temperada
  [20, 50, 55],  // 1: floresta_tropical
  [8, 25, 32],   // 2: savana (mesas até 32)
  [10, 38, 45],  // 3: deserto (mesas e cânions até 45)
  [4, 12, 14],   // 4: planicie (colinas)
  [2, 5, 6],     // 5: pantano
  [25, 65, 70],  // 6: taiga
  [50, 92, 100], // 7: montanha_roxa
  [3, 8, 10],    // 8: costa_dunas
  [14, 38, 44],  // 9: floresta_outonal
  [16, 42, 48],  // 10: floresta_bambu
  [2, 5, 6],     // 11: manguezal
  [5, 18, 24],   // 12: tundra
  [14, 52, 62],  // 13: geleira
  [22, 60, 68],  // 14: floresta_nevada
  [5, 16, 20],   // 15: estepe
  [22, 46, 54],  // 16: chapada
  [24, 56, 66],  // 17: canion_vermelho
  [2, 8, 12],    // 18: deserto_salgado
  [4, 14, 18],   // 19: oasis_tropical
  [4, 12, 15],   // 20: pradaria_florida
  [48, 92, 100], // 21: pico_alpino
  [34, 78, 94],  // 22: terras_vulcanicas
];

/** Matriz de compatibilidade climática entre os biomas interiores (evita extremos abruptos). */
export const COMPATIBILIDADE_BIOMAS: Readonly<Record<number, readonly number[]>> = {
  0: [4, 6, 1, 5, 7, 9, 20, 10],
  1: [0, 5, 2, 4, 7, 10, 11, 19],
  2: [4, 3, 1, 0, 15, 16, 17],
  3: [2, 4, 7, 17, 18, 16],
  4: [0, 2, 6, 5, 3, 7, 9, 15, 20],
  5: [1, 0, 4, 11, 19],
  6: [0, 4, 7, 12, 14, 21],
  7: [6, 0, 4, 3, 1, 21, 22],
  9: [0, 4, 20, 6, 15, 7],
  10: [1, 0, 5, 19, 11],
  11: [5, 1, 19, 10],
  12: [6, 13, 14, 15, 21],
  13: [12, 14, 21, 6],
  14: [6, 12, 13, 21, 0],
  15: [4, 2, 9, 12, 16],
  16: [2, 3, 17, 15, 22],
  17: [3, 16, 18, 22, 2],
  18: [3, 17, 15, 2],
  19: [1, 11, 5, 10, 2],
  20: [4, 0, 9, 15],
  21: [7, 6, 13, 14, 12],
  22: [7, 17, 16, 3],
};

export interface HarmonicaContorno {
  freq: number;
  amp: number;
  fase: number;
}

export interface AncoraBioma {
  x: number;
  z: number;
  bioma: number;
  tempOffset: number;
  umidOffset: number;
}

export interface MacicoTectonico {
  id: number;
  ilhaId: number;
  perfil: PerfilMacico;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Comprimento da espinha em tiles. */
  comprimento: number;
  /** Altura de pico absoluta em blocos (nunca normalizada globalmente). */
  alturaBlocos: number;
  /** Raio de base em tiles (garante R >= 1.2*H com barranco ou R >= 2.0*H contínuo). */
  raioBase: number;
  /** True para maciços raros de ~100 blocos (apenas montanha_roxa, pico_alpino e taiga). */
  ehGigante100: boolean;
  /** Seed determinística para ruído 1D ao longo da espinha (picos, selas e largura variável). */
  seedMacico: number;
  /** Número de patamares em mesas/cordilheiras em degraus (2 ou 3). */
  patamares: number;
  /** Ângulo perpendicular normalizado da espinha (para assimetria barlavento/sotavento). */
  perpX: number;
  perpZ: number;
  /** Caixa envolvente rápida para culling por tile/chunk. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface IlhaMacro {
  id: number;
  mx: number;
  mz: number;
  cx: number;
  cz: number;
  /** Raio médio em tiles (sem contar warp). */
  raio: number;
  /** Alongamento suave para evitar formato circular puro. */
  escalaX: number;
  escalaZ: number;
  cosRot: number;
  sinRot: number;
  ehGrande: boolean;
  /** True quando representa o grande continente principal finito. */
  ehContinente?: boolean;
  /** Harmônicos radiais para dar forma orgânica aleatória ao continente. */
  harmonicosContorno?: readonly HarmonicaContorno[];
  tempBase: number;
  umidBase: number;
  ventoCos: number;
  ventoSin: number;
  fatorRelevo: number; // 0.5 – 1.0
  biomaDominante: number;
  biomasSecundarios: number[];
  ancoras: AncoraBioma[];
  macicos: MacicoTectonico[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  seedIlha: number;
}

export interface PresetRegiaoMacro {
  id: string;
  nome: string;
  tempMin: number;
  tempMax: number;
  umidMin: number;
  umidMax: number;
  relevoMin: number;
  relevoMax: number;
  biomaDom: number;
  tipoPreferido: Exclude<TipoMacroCelula, 'mar_aberto'>;
  ventoOffsetGraus: number;
}

export const PRESETS_REGIAO_MACRO: readonly PresetRegiaoMacro[] = [
  { id: 'temperada_planicie', nome: 'Terras Temperadas', tempMin: 0.40, tempMax: 0.56, umidMin: 0.48, umidMax: 0.70, relevoMin: 0.58, relevoMax: 0.85, biomaDom: 0, tipoPreferido: 'ilha_grande', ventoOffsetGraus: 0 },
  { id: 'deserto_mesas', nome: 'Mesas e Dunas Áridas', tempMin: 0.72, tempMax: 0.92, umidMin: 0.08, umidMax: 0.28, relevoMin: 0.68, relevoMax: 0.94, biomaDom: 3, tipoPreferido: 'ilha_grande', ventoOffsetGraus: 115 },
  { id: 'polar_taiga', nome: 'Cordilheira Boreal', tempMin: 0.08, tempMax: 0.28, umidMin: 0.42, umidMax: 0.68, relevoMin: 0.78, relevoMax: 1.0, biomaDom: 6, tipoPreferido: 'ilha_grande', ventoOffsetGraus: 205 },
  { id: 'tropical_arquipelago', nome: 'Arquipélago Tropical', tempMin: 0.66, tempMax: 0.86, umidMin: 0.66, umidMax: 0.90, relevoMin: 0.60, relevoMax: 0.88, biomaDom: 1, tipoPreferido: 'arquipelago', ventoOffsetGraus: 65 },
  { id: 'savana_plato', nome: 'Savanas e Chapadas', tempMin: 0.62, tempMax: 0.78, umidMin: 0.30, umidMax: 0.48, relevoMin: 0.55, relevoMax: 0.82, biomaDom: 2, tipoPreferido: 'ilha_grande', ventoOffsetGraus: 160 },
  { id: 'pantano_mangue', nome: 'Pântanos e Lagunas', tempMin: 0.52, tempMax: 0.68, umidMin: 0.78, umidMax: 0.96, relevoMin: 0.46, relevoMax: 0.66, biomaDom: 5, tipoPreferido: 'arquipelago', ventoOffsetGraus: 245 },
  { id: 'vulcanico_roxo', nome: 'Picos Roxos e Vulcões', tempMin: 0.22, tempMax: 0.48, umidMin: 0.40, umidMax: 0.72, relevoMin: 0.86, relevoMax: 1.0, biomaDom: 7, tipoPreferido: 'ilha_grande', ventoOffsetGraus: 300 },
];

export interface MacroCelula {
  mx: number;
  mz: number;
  tipo: TipoMacroCelula;
  presetId: string;
  presetNome: string;
  ilhas: IlhaMacro[];
  /** Estimativa de memória ocupada em bytes para contabilização LRU. */
  bytesAprox: number;
}

/** Hash determinístico inteiro de 3 componentes -> [0, 1). */
export function hash3D(a: number, b: number, c: number, seed: number): number {
  let h =
    Math.imul(a | 0, 374761393) +
    Math.imul(b | 0, 668265263) +
    Math.imul(c | 0, 2147483647) +
    Math.imul(seed | 0, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruído 1D determinístico suave (value noise) para modular H(t) e R(t) ao longo da espinha. */
export function ruido1DSuave(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hash2D(i, seed, seed ^ 0x2c1b3c6d);
  const b = hash2D(i + 1, seed, seed ^ 0x2c1b3c6d);
  return a + (b - a) * u;
}

function escolherBiomaDominante(
  tempBase: number,
  umidBase: number,
  fatorRelevo: number,
  ehGrande: boolean,
  r: number,
): number {
  if (ehGrande && fatorRelevo > 0.78 && r > 0.56) return 7; // montanha_roxa
  if (tempBase < 0.36) return r > 0.62 && ehGrande ? 7 : 6; // taiga / montanha_roxa
  if (tempBase > 0.64 && umidBase < 0.34) return 3; // deserto
  if (tempBase > 0.60 && umidBase < 0.54) return 2; // savana
  if (tempBase > 0.58 && umidBase >= 0.54) return r > 0.76 ? 5 : 1; // tropical / pantano
  if (umidBase > 0.72) return 5; // pantano
  if (umidBase > 0.52) return 0; // floresta_temperada
  return 4; // planicie
}

function gerarAncorasBioma(
  cx: number,
  cz: number,
  raio: number,
  ehGrande: boolean,
  biomaDom: number,
  seedIlha: number,
  tempShift: number,
  umidShift: number,
): { ancoras: AncoraBioma[]; secundarios: number[] } {
  const numAncoras = ehGrande ? (hash3D(1, 2, 3, seedIlha) > 0.25 ? 3 : 2) : 2;
  const compat = COMPATIBILIDADE_BIOMAS[biomaDom] ?? [4, 0];
  const secundarios: number[] = [];

  for (let s = 0; s < numAncoras - 1; s++) {
    const idx = Math.floor(hash3D(10 + s, 7, 13, seedIlha) * compat.length) % compat.length;
    let cand = compat[idx];
    if (secundarios.includes(cand) || cand === biomaDom) {
      cand = compat[(idx + 1) % compat.length];
    }
    if (!secundarios.includes(cand) && cand !== biomaDom) {
      secundarios.push(cand);
    }
  }

  // Garante compatibilidade mútua entre os 2 secundários (nunca taiga ao lado de savana/deserto)
  if (secundarios.length === 2) {
    const a = secundarios[0];
    const b = secundarios[1];
    const conflito =
      (a === 6 && (b === 2 || b === 3)) ||
      (b === 6 && (a === 2 || a === 3));
    if (conflito) {
      secundarios[1] = 4; // planicie como zona intermediária
    }
  }

  const ancoras: AncoraBioma[] = [];
  const baseAng = hash3D(21, 5, 9, seedIlha) * Math.PI * 2;
  const todosBiomas = [biomaDom, ...secundarios];

  for (let k = 0; k < todosBiomas.length; k++) {
    const ang = baseAng + (k / todosBiomas.length) * Math.PI * 2 + (hash3D(k, 31, 41, seedIlha) - 0.5) * 0.6;
    const dist = raio * (k === 0 ? 0.18 + hash3D(k, 19, 23, seedIlha) * 0.14 : 0.34 + hash3D(k, 29, 37, seedIlha) * 0.18);
    ancoras.push({
      x: cx + Math.cos(ang) * dist,
      z: cz + Math.sin(ang) * dist,
      bioma: todosBiomas[k],
      tempOffset: (hash3D(k, 51, 61, seedIlha) - 0.5) * 0.12 + tempShift,
      umidOffset: (hash3D(k, 71, 81, seedIlha) - 0.5) * 0.14 + umidShift,
    });
  }

  return { ancoras, secundarios };
}

function escolherPerfilMacico(biomaLocal: number, seedM: number, idx: number): PerfilMacico {
  const r = hash3D(idx, 103, 199, seedM);
  // Todos os 6 perfis têm presença real, com viés geológico por bioma
  if (biomaLocal === 3 || biomaLocal === 2) {
    // Deserto/Savana: mesas, cânions, degraus e vulcões ocasionais
    if (r < 0.28) return 'mesa_plato';
    if (r < 0.50) return 'canion_fendido';
    if (r < 0.66) return 'cordilheira_degraus';
    if (r < 0.80) return 'macico_arredondado';
    if (r < 0.89) return 'serra_crista';
    return 'pico_vulcanico';
  }
  if (biomaLocal === 7) {
    // Montanha roxa: mistura rica com todos os 6 perfis
    if (r < 0.22) return 'serra_crista';
    if (r < 0.39) return 'cordilheira_degraus';
    if (r < 0.54) return 'macico_arredondado';
    if (r < 0.69) return 'canion_fendido';
    if (r < 0.83) return 'mesa_plato';
    return 'pico_vulcanico';
  }
  if (biomaLocal === 1) {
    // Floresta tropical: serras, maciços arredondados, cânions e vulcões
    if (r < 0.25) return 'macico_arredondado';
    if (r < 0.46) return 'serra_crista';
    if (r < 0.62) return 'cordilheira_degraus';
    if (r < 0.76) return 'canion_fendido';
    if (r < 0.86) return 'mesa_plato';
    return 'pico_vulcanico';
  }
  if (biomaLocal === 6) {
    // Taiga: serra, maciço, degraus, cânion, mesa, vulcão raro
    if (r < 0.25) return 'serra_crista';
    if (r < 0.48) return 'macico_arredondado';
    if (r < 0.67) return 'cordilheira_degraus';
    if (r < 0.81) return 'canion_fendido';
    if (r < 0.92) return 'mesa_plato';
    return 'pico_vulcanico';
  }
  // Temperada / planície / pântano
  if (r < 0.28) return 'macico_arredondado';
  if (r < 0.48) return 'serra_crista';
  if (r < 0.65) return 'cordilheira_degraus';
  if (r < 0.81) return 'mesa_plato';
  if (r < 0.92) return 'canion_fendido';
  return 'pico_vulcanico';
}

function gerarMacicosIlha(
  ilhaId: number,
  cx: number,
  cz: number,
  raio: number,
  ehGrande: boolean,
  fatorRelevo: number,
  ancoras: AncoraBioma[],
  seedIlha: number,
): MacicoTectonico[] {
  const macicos: MacicoTectonico[] = [];
  const qtdBase = ehGrande
    ? 4 + Math.floor(hash3D(11, 22, 33, seedIlha) * 5) // 4..8 maciços por ilha grande
    : 1 + Math.floor(hash3D(11, 22, 33, seedIlha) * 2); // 1..2 colinas/maciços baixos

  for (let i = 0; i < qtdBase; i++) {
    const seedM = (seedIlha ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
    const ancora = ancoras[i % ancoras.length];
    const bLocal = ancora.bioma;
    const [minH, maxHBase, maxHRaro] = LIMITES_ALTURA_BIOMA[bLocal] ?? [8, 24, 30];

    // Posição ao redor da âncora (mantida no interior da ilha)
    const angPos = hash3D(i, 43, 53, seedM) * Math.PI * 2;
    const distAnc = hash3D(i, 67, 79, seedM) * raio * 0.22;
    const mx0 = ancora.x + Math.cos(angPos) * distAnc;
    const mz0 = ancora.z + Math.sin(angPos) * distAnc;

    const perfil = escolherPerfilMacico(bLocal, seedM, i);
    const temBarranco = PERFIS_COM_BARRANCO.has(perfil);

    // Maciços gigantes (~100 blocos): ~5% dos maciços totais, apenas em montanha_roxa e taiga em ilhas grandes
    const rGig = hash3D(i, 211, 307, seedM);
    const podeGigante = ehGrande && (bLocal === 7 || bLocal === 6) && raio >= 260;
    const ehGigante100 = podeGigante && rGig < (bLocal === 7 ? 0.14 : 0.08);

    let H: number;
    if (ehGigante100) {
      H = 88 + hash3D(i, 401, 509, seedM) * 12; // 88..100 blocos
    } else if (!ehGrande) {
      // Ilhas pequenas recebem apenas planícies e colinas suaves (no máximo ~18 blocos)
      H = Math.min(18, minH * 0.45 + hash3D(i, 127, 131, seedM) * (maxHBase * 0.35)) * fatorRelevo;
    } else {
      const tH = hash3D(i, 127, 131, seedM);
      H = (minH + Math.pow(tH, 1.15) * (maxHBase - minH)) * (0.68 + fatorRelevo * 0.32);
      H = Math.min(H, maxHRaro);
      // Nunca deixar um maciço não-gigante passar de 84 blocos
      if (H > 84 && bLocal === 7) H = 84;
    }

    // Regra anti-agulha: R >= 1.2 * H com bandas de barranco; R >= 2.0 * H contínuo
    const fatorRaioMin = temBarranco ? 1.32 : 2.08;
    // Se a ilha for pequena demais, reduz H para respeitar R <= raio * 0.62
    const raioMaxPermitido = Math.max(26, raio * 0.62);
    const hMaxPorIlha = raioMaxPermitido / fatorRaioMin;
    if (H > hMaxPorIlha) {
      H = Math.max(4, hMaxPorIlha);
    }

    const rExtra = 1.0 + hash3D(i, 149, 163, seedM) * 0.42;
    const raioBase = Math.max(24, Math.min(raioMaxPermitido * 1.15, H * fatorRaioMin * rExtra));

    // Espinha (segmento com orientação determinística)
    const angEsp = hash3D(i, 173, 181, seedM) * Math.PI * 2;
    const comprimento =
      perfil === 'pico_vulcanico' || perfil === 'macico_arredondado'
        ? raioBase * (0.20 + hash3D(i, 191, 197, seedM) * 0.45)
        : raioBase * (0.55 + hash3D(i, 191, 197, seedM) * 0.85);
    const halfL = comprimento * 0.5;
    const dx = Math.cos(angEsp) * halfL;
    const dz = Math.sin(angEsp) * halfL;

    const x0 = mx0 - dx;
    const z0 = mz0 - dz;
    const x1 = mx0 + dx;
    const z1 = mz0 + dz;

    // Margem extra pela variação de R(t) along spine (até 1.25x)
    const pad = raioBase * 1.3;
    const patamares = hash3D(i, 227, 233, seedM) > 0.45 ? 3 : 2;

    macicos.push({
      id: i,
      ilhaId,
      perfil,
      x0,
      z0,
      x1,
      z1,
      comprimento,
      alturaBlocos: Math.max(3, Math.min(100, H)),
      raioBase,
      ehGigante100,
      seedMacico: seedM,
      patamares,
      perpX: -Math.sin(angEsp),
      perpZ: Math.cos(angEsp),
      minX: Math.min(x0, x1) - pad,
      maxX: Math.max(x0, x1) + pad,
      minZ: Math.min(z0, z1) - pad,
      maxZ: Math.max(z0, z1) + pad,
    });
  }

  return macicos;
}

export class CacheMacroCelulas {
  readonly seedNum: number;
  readonly ruidoMacro: RuidoSimplex2D;
  readonly mundoContinente: MundoContinenteGerado;
  readonly spawnSugerido: [number, number];
  private readonly todasMassas: IlhaMacro[];

  constructor(
    seedNum: number,
    tempGlobal = 0,
    umidGlobal = 0,
    direcaoVento = 40,
    _modoFormato = 'arquipelago',
    _maxEntradas = 160,
    biomaInicial?: number,
  ) {
    this.seedNum = seedNum;
    this.ruidoMacro = new RuidoSimplex2D((seedNum ^ 0x41a7e291) >>> 0);
    this.mundoContinente = gerarMundoContinente(
      seedNum,
      tempGlobal,
      umidGlobal,
      direcaoVento,
      biomaInicial,
    );
    this.todasMassas = this.mundoContinente.todasMassas;
    this.spawnSugerido = this.mundoContinente.spawnSugerido;
  }

  get tamanhoCache(): number {
    return this.todasMassas.length;
  }

  obter(mx: number, mz: number): MacroCelula {
    if (mx === 0 && mz === 0) {
      const numMacicos = this.todasMassas.reduce((acc, il) => acc + il.macicos.length, 0);
      return {
        mx: 0,
        mz: 0,
        tipo: 'ilha_grande',
        presetId: 'continente_finito',
        presetNome: 'Grande Continente',
        ilhas: this.todasMassas,
        bytesAprox: 256 + this.todasMassas.length * 384 + numMacicos * 128,
      };
    }
    return {
      mx,
      mz,
      tipo: 'mar_aberto',
      presetId: 'oceano',
      presetNome: 'Mar Aberto',
      ilhas: [],
      bytesAprox: 128,
    };
  }

  /** Coleta somente as massas de terra (continente finito e ilhas satélites) que cruzam a região solicitada. */
  coletarIlhasNaRegiao(minX: number, minZ: number, maxX: number, maxZ: number): IlhaMacro[] {
    const out: IlhaMacro[] = [];
    const massas = this.todasMassas;
    for (let i = 0; i < massas.length; i++) {
      const il = massas[i];
      if (il.maxX < minX || il.minX > maxX || il.maxZ < minZ || il.minZ > maxZ) continue;
      out.push(il);
    }
    return out;
  }
}

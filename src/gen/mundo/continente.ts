/**
 * Gerador puro e determinístico de um grande continente finito com formato
 * orgânico aleatório (harmônicos radiais + alongamento + warping de costa),
 * cercado por ilhas satélites e mar aberto além delas.
 *
 * Garante que pelo menos 20 biomas distintos apareçam no continente
 * (na prática, todos os 22 biomas interiores + faixa costeira costa_dunas = 23).
 */

import {
  CENTRO_CONTINENTE_X,
  CENTRO_CONTINENTE_Z,
  FAIXA_BORDA_OCEANO,
  MUNDO_MAX_X,
  MUNDO_MAX_Z,
  MUNDO_METADE_BLOCOS,
  MUNDO_MIN_X,
  MUNDO_MIN_Z,
} from '../../tipos';
import { RuidoSimplex2D, clamp, hashSeed } from '../ruido';
import {
  LIMITES_ALTURA_BIOMA,
  PERFIS_COM_BARRANCO,
  hash3D,
  type AncoraBioma,
  type HarmonicaContorno,
  type IlhaMacro,
  type MacicoTectonico,
  type PerfilMacico,
} from './macrocelulas';

export { CENTRO_CONTINENTE_X, CENTRO_CONTINENTE_Z };

/** Faixa de raio médio do continente em tiles (diâmetro aproximado: 1920–2320 tiles). */
export const RAIO_CONTINENTE_MIN = 960;
export const RAIO_CONTINENTE_MAX = 1160;

/** Quantidade mínima exigida de biomas distintos sobre o continente. */
export const MIN_BIOMAS_CONTINENTE = 20;

/** Os 22 biomas interiores (excluindo 8: costa_dunas, que surge automaticamente no litoral). */
export const BIOMAS_CONTINENTE_INTERIORES: readonly number[] = [
  0,  // floresta_temperada
  1,  // floresta_tropical
  2,  // savana
  3,  // deserto
  4,  // planicie
  5,  // pantano
  6,  // taiga
  7,  // montanha_roxa
  9,  // floresta_outonal
  10, // floresta_bambu
  11, // manguezal
  12, // tundra
  13, // geleira
  14, // floresta_nevada
  15, // estepe
  16, // chapada
  17, // canion_vermelho
  18, // deserto_salgado
  19, // oasis_tropical
  20, // pradaria_florida
  21, // pico_alpino
  22, // terras_vulcanicas
];

/** Indice climatico aproximado (0 = gelado, 0.5 = temperado, 1 = quente/arido) para agrupar transicoes naturais. */
const ORDEM_CLIMATICA_BIOMA: Readonly<Record<number, number>> = {
  13: 0.02, // geleira
  12: 0.09, // tundra
  14: 0.14, // floresta_nevada
  21: 0.18, // pico_alpino
  6:  0.24, // taiga
  7:  0.32, // montanha_roxa
  15: 0.39, // estepe
  9:  0.44, // floresta_outonal
  0:  0.48, // floresta_temperada
  20: 0.52, // pradaria_florida
  4:  0.56, // planicie
  10: 0.62, // floresta_bambu
  5:  0.66, // pantano
  11: 0.70, // manguezal
  1:  0.74, // floresta_tropical
  19: 0.78, // oasis_tropical
  2:  0.82, // savana
  16: 0.86, // chapada
  22: 0.89, // terras_vulcanicas
  17: 0.92, // canion_vermelho
  18: 0.95, // deserto_salgado
  3:  0.98, // deserto
};

/** Ajustes suaves de temperatura e umidade por bioma para coerência física e neve correta. */
const CLIMA_BIOMA_OFFSET: Readonly<Record<number, readonly [number, number]>> = {
  0:  [-0.02, 0.06],
  1:  [0.16, 0.24],
  2:  [0.18, -0.18],
  3:  [0.28, -0.34],
  4:  [0.02, -0.06],
  5:  [0.08, 0.32],
  6:  [-0.24, 0.02],
  7:  [-0.08, 0.02],
  9:  [-0.05, 0.02],
  10: [0.10, 0.18],
  11: [0.16, 0.32],
  12: [-0.30, -0.08],
  13: [-0.42, 0.10],
  14: [-0.32, 0.08],
  15: [-0.08, -0.22],
  16: [0.16, -0.14],
  17: [0.24, -0.28],
  18: [0.22, -0.32],
  19: [0.16, 0.18],
  20: [0.02, 0.04],
  21: [-0.26, 0.08],
  22: [0.18, -0.16],
};

export interface MundoContinenteGerado {
  continente: IlhaMacro;
  ilhasSatelite: IlhaMacro[];
  /** Lista unificada [continente, ...ilhasSatelite]. */
  todasMassas: IlhaMacro[];
  /** Ponto sugerido de spawn dentro do biomaInicial escolhido. */
  spawnSugerido: [number, number];
  /** Limites globais (com folga oceânica) cobrindo continente + ilhas satélites. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Gera harmônicos radiais aleatórios para criar penínsulas, baías e golfos únicos por seed. */
export function gerarHarmonicosContinente(seedNum: number): HarmonicaContorno[] {
  const freqs = [2, 3, 4, 5, 7];
  const ampsBase = [0.16, 0.13, 0.10, 0.075, 0.045];
  return freqs.map((freq, i) => ({
    freq,
    amp: ampsBase[i] * (0.62 + hash3D(i, 17, 29, seedNum) * 0.72),
    fase: hash3D(i, 41, 59, seedNum) * Math.PI * 2,
  }));
}

/** Fator radial ∈ [0.58, 1.46] do contorno do continente para o ângulo polar `theta`. */
export function avaliarFatorRadialContinente(
  theta: number,
  harmonicos?: readonly HarmonicaContorno[],
): number {
  if (!harmonicos || harmonicos.length === 0) return 1;
  let soma = 0;
  for (let i = 0; i < harmonicos.length; i++) {
    const h = harmonicos[i];
    soma += Math.sin(h.freq * theta + h.fase) * h.amp;
  }
  return clamp(1.0 + soma, 0.58, 1.46);
}

function escolherPerfilPorBioma(biomaLocal: number, seedM: number, idx: number): PerfilMacico {
  const r = hash3D(idx, 103, 199, seedM);
  if (biomaLocal === 16 || biomaLocal === 17) {
    if (r < 0.38) return 'mesa_plato';
    if (r < 0.72) return 'canion_fendido';
    if (r < 0.90) return 'cordilheira_degraus';
    return 'serra_crista';
  }
  if (biomaLocal === 22) {
    if (r < 0.38) return 'pico_vulcanico';
    if (r < 0.64) return 'serra_crista';
    if (r < 0.84) return 'cordilheira_degraus';
    return 'canion_fendido';
  }
  if (biomaLocal === 3 || biomaLocal === 2 || biomaLocal === 18) {
    if (r < 0.30) return 'mesa_plato';
    if (r < 0.52) return 'canion_fendido';
    if (r < 0.72) return 'cordilheira_degraus';
    return 'macico_arredondado';
  }
  if (biomaLocal === 7 || biomaLocal === 21 || biomaLocal === 13) {
    if (r < 0.28) return 'serra_crista';
    if (r < 0.48) return 'cordilheira_degraus';
    if (r < 0.66) return 'macico_arredondado';
    if (r < 0.82) return 'canion_fendido';
    if (r < 0.92) return 'mesa_plato';
    return 'pico_vulcanico';
  }
  if (r < 0.34) return 'macico_arredondado';
  if (r < 0.56) return 'serra_crista';
  if (r < 0.74) return 'cordilheira_degraus';
  if (r < 0.88) return 'mesa_plato';
  if (r < 0.96) return 'canion_fendido';
  return 'pico_vulcanico';
}

function criarMacicoParaAncora(
  ilhaId: number,
  ancora: AncoraBioma,
  id: number,
  raioMassa: number,
  ehContinente: boolean,
  ehGrande: boolean,
  fatorRelevo: number,
  seedBase: number,
): MacicoTectonico {
  const seedM = (seedBase ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0;
  const bLocal = ancora.bioma;
  const [minH, maxHBase, maxHRaro] = LIMITES_ALTURA_BIOMA[bLocal] ?? [8, 24, 30];

  const angPos = hash3D(id, 43, 53, seedM) * Math.PI * 2;
  const distAnc = hash3D(id, 67, 79, seedM) * (ehContinente ? 85 : raioMassa * 0.22);
  const mx0 = ancora.x + Math.cos(angPos) * distAnc;
  const mz0 = ancora.z + Math.sin(angPos) * distAnc;

  const perfil = escolherPerfilPorBioma(bLocal, seedM, id);
  const temBarranco = PERFIS_COM_BARRANCO.has(perfil);

  const podeGigante = ehGrande && (bLocal === 7 || bLocal === 21 || bLocal === 22 || bLocal === 6 || bLocal === 14);
  const ehGigante100 = podeGigante && hash3D(id, 211, 307, seedM) < (bLocal === 7 || bLocal === 21 ? 0.28 : 0.12);

  let H: number;
  if (ehGigante100) {
    H = 86 + hash3D(id, 401, 509, seedM) * 14;
  } else if (!ehGrande) {
    H = Math.min(18, minH * 0.45 + hash3D(id, 127, 131, seedM) * (maxHBase * 0.36)) * fatorRelevo;
  } else {
    const tH = hash3D(id, 127, 131, seedM);
    H = (minH + Math.pow(tH, 1.1) * (maxHBase - minH)) * (0.72 + fatorRelevo * 0.28);
    H = Math.min(H, maxHRaro);
  }

  const fatorRaioMin = temBarranco ? 1.32 : 2.08;
  const raioMaxPermitido = ehContinente ? 195 : Math.max(26, raioMassa * 0.62);
  const hMaxPermitido = raioMaxPermitido / fatorRaioMin;
  if (H > hMaxPermitido) H = Math.max(4, hMaxPermitido);

  const rExtra = 1.0 + hash3D(id, 149, 163, seedM) * 0.38;
  const raioBase = Math.max(26, Math.min(raioMaxPermitido * 1.12, H * fatorRaioMin * rExtra));

  const angEsp = hash3D(id, 173, 181, seedM) * Math.PI * 2;
  const comprimento =
    perfil === 'pico_vulcanico' || perfil === 'macico_arredondado'
      ? raioBase * (0.22 + hash3D(id, 191, 197, seedM) * 0.42)
      : raioBase * (0.55 + hash3D(id, 191, 197, seedM) * 0.85);
  const halfL = comprimento * 0.5;
  const dx = Math.cos(angEsp) * halfL;
  const dz = Math.sin(angEsp) * halfL;

  const x0 = mx0 - dx;
  const z0 = mz0 - dz;
  const x1 = mx0 + dx;
  const z1 = mz0 + dz;
  const pad = raioBase * 1.3;

  return {
    id,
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
    patamares: hash3D(id, 227, 233, seedM) > 0.45 ? 3 : 2,
    perpX: -Math.sin(angEsp),
    perpZ: Math.cos(angEsp),
    minX: Math.min(x0, x1) - pad,
    maxX: Math.max(x0, x1) + pad,
    minZ: Math.min(z0, z1) - pad,
    maxZ: Math.max(z0, z1) + pad,
  };
}

function embaralharSeed<T>(arr: readonly T[], seedNum: number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(hash3D(i, 71, 97, seedNum) * (i + 1)) % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Gera o único continente grande aleatório + 12..18 ilhas satélites ao redor,
 * garantindo a presença de todos os 22 biomas interiores (+ costa_dunas = 23).
 */
export function gerarMundoContinente(
  seedNum: number,
  tempGlobal = 0,
  umidGlobal = 0,
  direcaoVento = 40,
  biomaInicial?: number,
): MundoContinenteGerado {
  const seedCont = (seedNum ^ 0x9b4f21a3) >>> 0;
  const cx = CENTRO_CONTINENTE_X;
  const cz = CENTRO_CONTINENTE_Z;
  const raio =
    RAIO_CONTINENTE_MIN +
    hash3D(1, 3, 5, seedCont) * (RAIO_CONTINENTE_MAX - RAIO_CONTINENTE_MIN);

  const rot = hash3D(2, 13, 29, seedCont) * Math.PI * 2;
  const escalaX = 0.86 + hash3D(3, 31, 47, seedCont) * 0.34;
  const escalaZ = 0.86 + hash3D(4, 53, 59, seedCont) * 0.34;
  const cosRot = Math.cos(rot);
  const sinRot = Math.sin(rot);
  const harmonicosContorno = gerarHarmonicosContinente(seedCont);

  const biomaIniEfetivo =
    biomaInicial !== undefined && BIOMAS_CONTINENTE_INTERIORES.includes(biomaInicial)
      ? biomaInicial
      : 0;

  // Gera 28 posições internas bem espalhadas dentro do contorno orgânico do continente
  // usando espiral áurea (filotaxia) + jitter determinístico
  const totalAncoras = 28;
  const posicoes: Array<{ x: number; z: number; dist: number; climProj: number }> = [];
  const eixoClimaAng = hash3D(9, 19, 37, seedCont) * Math.PI * 2;
  const eixoCX = Math.cos(eixoClimaAng);
  const eixoCZ = Math.sin(eixoClimaAng);
  const angBase = hash3D(11, 23, 43, seedCont) * Math.PI * 2;

  for (let i = 0; i < totalAncoras; i++) {
    // Primeiro índice fica bem próximo ao centro para spawn seguro no biomaInicial
    if (i === 0) {
      const px = cx + (hash3D(i, 61, 73, seedCont) - 0.5) * 90;
      const pz = cz + (hash3D(i, 79, 89, seedCont) - 0.5) * 90;
      posicoes.push({ x: px, z: pz, dist: Math.hypot(px - cx, pz - cz), climProj: 0 });
      continue;
    }

    const t = i / (totalAncoras - 1);
    const angLocal = angBase + i * 2.3999632297 + (hash3D(i, 101, 107, seedCont) - 0.5) * 0.30;
    const rHarm = avaliarFatorRadialContinente(angLocal, harmonicosContorno);
    // Distribui até ~62% do raio efetivo no ângulo -> sempre bem dentro da terra firme!
    const fracRaio = (0.16 + Math.sqrt(t) * 0.46) * (0.90 + hash3D(i, 113, 127, seedCont) * 0.16);
    const rDist = raio * rHarm * Math.min(0.66, fracRaio);
    const lx = Math.cos(angLocal) * rDist * escalaX;
    const lz = Math.sin(angLocal) * rDist * escalaZ;
    // Rotaciona de volta para espaço de mundo (mesma transformação inversa de ilhas.ts)
    const wx = cx + (lx * cosRot - lz * sinRot);
    const wz = cz + (lx * sinRot + lz * cosRot);
    const climProj = (wx - cx) * eixoCX + (wz - cz) * eixoCZ;
    posicoes.push({ x: wx, z: wz, dist: rDist, climProj });
  }

  // Bioma inicial garantido na âncora central #0
  const biomasRestantes = BIOMAS_CONTINENTE_INTERIORES.filter((b) => b !== biomaIniEfetivo);
  // Ordena suavemente por clima com ruído para que transições entre vizinhos sejam orgânicas
  const biomasOrdenados = [...biomasRestantes].sort((a, b) => {
    const ca = (ORDEM_CLIMATICA_BIOMA[a] ?? 0.5) + (hash3D(a, 151, 157, seedCont) - 0.5) * 0.18;
    const cb = (ORDEM_CLIMATICA_BIOMA[b] ?? 0.5) + (hash3D(b, 151, 157, seedCont) - 0.5) * 0.18;
    return ca - cb;
  });

  // Ordena as 21 posições mais próximas de cada faixa ao longo do eixo climático aleatório
  const indicesRestantes = Array.from({ length: totalAncoras - 1 }, (_, k) => k + 1);
  indicesRestantes.sort((ia, ib) => posicoes[ia].climProj - posicoes[ib].climProj);

  // Embaralha levemente apenas o excesso (>21) para preencher 28 âncoras sem perder nenhum bioma
  const extras = embaralharSeed(BIOMAS_CONTINENTE_INTERIORES, seedCont ^ 0x4d3c2b1a);
  const biomaPorPosicao = new Int16Array(totalAncoras);
  biomaPorPosicao[0] = biomaIniEfetivo;

  // Escolhe 21 índices distribuídos uniformemente ao longo do eixo climático para garantir os 22 biomas
  const nSlots = indicesRestantes.length; // 27
  const usados = new Set<number>();
  for (let k = 0; k < biomasOrdenados.length; k++) {
    const slot = Math.min(nSlots - 1, Math.round((k / Math.max(1, biomasOrdenados.length - 1)) * (nSlots - 1)));
    let posIdx = indicesRestantes[slot];
    if (usados.has(posIdx)) {
      for (let off = 1; off < nSlots; off++) {
        if (slot + off < nSlots && !usados.has(indicesRestantes[slot + off])) {
          posIdx = indicesRestantes[slot + off];
          break;
        }
        if (slot - off >= 0 && !usados.has(indicesRestantes[slot - off])) {
          posIdx = indicesRestantes[slot - off];
          break;
        }
      }
    }
    usados.add(posIdx);
    biomaPorPosicao[posIdx] = biomasOrdenados[k];
  }

  let extraPtr = 0;
  for (let i = 1; i < totalAncoras; i++) {
    if (!usados.has(i)) {
      biomaPorPosicao[i] = extras[extraPtr % extras.length];
      extraPtr++;
    }
  }

  const ancoras: AncoraBioma[] = [];
  for (let i = 0; i < totalAncoras; i++) {
    const b = biomaPorPosicao[i];
    const [tOff, uOff] = CLIMA_BIOMA_OFFSET[b] ?? [0, 0];
    ancoras.push({
      x: posicoes[i].x,
      z: posicoes[i].z,
      bioma: b,
      tempOffset: tOff + (hash3D(i, 163, 167, seedCont) - 0.5) * 0.06 + tempGlobal * 0.35,
      umidOffset: uOff + (hash3D(i, 173, 179, seedCont) - 0.5) * 0.08 + umidGlobal * 0.35,
    });
  }

  const ventoRad = (direcaoVento * Math.PI) / 180;
  const fatorRelevoCont = 0.84 + hash3D(5, 6, 7, seedCont) * 0.16;

  // Cria 1 maciço por âncora (garante mesas em chapadas/cânions, picos em montanhas/vulcões, relevo variado)
  const macicos: MacicoTectonico[] = [];
  for (let i = 0; i < ancoras.length; i++) {
    macicos.push(
      criarMacicoParaAncora(
        1,
        ancoras[i],
        i,
        raio,
        true,
        true,
        fatorRelevoCont,
        seedCont,
      ),
    );
  }

  const maxEsc = Math.max(escalaX, escalaZ);
  const padCont = raio * maxEsc * 1.56 + 150;
  const continente: IlhaMacro = {
    id: 1,
    mx: 0,
    mz: 0,
    cx,
    cz,
    raio,
    escalaX,
    escalaZ,
    cosRot,
    sinRot,
    ehGrande: true,
    ehContinente: true,
    harmonicosContorno,
    tempBase: clamp(0.50 + tempGlobal * 0.45, 0.10, 0.90),
    umidBase: clamp(0.52 + umidGlobal * 0.45, 0.12, 0.90),
    ventoCos: Math.cos(ventoRad),
    ventoSin: Math.sin(ventoRad),
    fatorRelevo: fatorRelevoCont,
    biomaDominante: biomaIniEfetivo,
    biomasSecundarios: biomasRestantes,
    ancoras,
    macicos,
    minX: cx - padCont,
    maxX: cx + padCont,
    minZ: cz - padCont,
    maxZ: cz + padCont,
    seedIlha: seedCont,
  };

  // Ilhas satélites ao redor do continente (12..18 ilhas de tamanhos variados)
  const numIlhas = 12 + Math.floor(hash3D(33, 44, 55, seedCont) * 7);
  const ilhasSatelite: IlhaMacro[] = [];
  let minXGlobal = continente.minX;
  let maxXGlobal = continente.maxX;
  let minZGlobal = continente.minZ;
  let maxZGlobal = continente.maxZ;

  for (let i = 0; i < numIlhas; i++) {
    const seedIlha = (hashSeed(`${seedNum}:sat:${i}`) ^ 0x85ebca6b) >>> 0;
    const ang = (i / numIlhas) * Math.PI * 2 + (hash3D(i, 19, 23, seedIlha) - 0.5) * 0.34;
    const rHarm = avaliarFatorRadialContinente(ang, harmonicosContorno);
    const diametro = 140 + hash3D(i, 29, 31, seedIlha) * 260; // 140..400 tiles
    const rIlha = diametro * 0.5;

    // Canal oceânico natural entre o continente e a ilha (130..420 tiles além da costa local)
    const folgaCanal = 130 + hash3D(i, 37, 41, seedIlha) * 290;
    const distLocal = raio * rHarm + rIlha + folgaCanal;
    const lx = Math.cos(ang) * distLocal * escalaX;
    const lz = Math.sin(ang) * distLocal * escalaZ;
    const icx = cx + (lx * cosRot - lz * sinRot);
    const icz = cz + (lx * sinRot + lz * cosRot);

    const rotI = hash3D(i, 43, 47, seedIlha) * Math.PI * 2;
    const escIX = 0.78 + hash3D(i, 53, 59, seedIlha) * 0.48;
    const escIZ = 0.78 + hash3D(i, 61, 67, seedIlha) * 0.48;
    const biomaDom = BIOMAS_CONTINENTE_INTERIORES[
      Math.floor(hash3D(i, 71, 73, seedIlha) * BIOMAS_CONTINENTE_INTERIORES.length) %
        BIOMAS_CONTINENTE_INTERIORES.length
    ];
    const [tOff, uOff] = CLIMA_BIOMA_OFFSET[biomaDom] ?? [0, 0];
    const ehGrandeIlha = diametro >= 290;
    const numAnc = ehGrandeIlha ? 2 : 1;
    const ancorasIlha: AncoraBioma[] = [
      {
        x: icx,
        z: icz,
        bioma: biomaDom,
        tempOffset: tOff + tempGlobal * 0.3,
        umidOffset: uOff + umidGlobal * 0.3,
      },
    ];
    const secundarios: number[] = [];
    if (numAnc === 2) {
      const b2 = BIOMAS_CONTINENTE_INTERIORES[
        (biomaDom + 3 + Math.floor(hash3D(i, 83, 89, seedIlha) * 7)) % BIOMAS_CONTINENTE_INTERIORES.length
      ];
      secundarios.push(b2);
      const [t2, u2] = CLIMA_BIOMA_OFFSET[b2] ?? [0, 0];
      const ang2 = hash3D(i, 97, 101, seedIlha) * Math.PI * 2;
      ancorasIlha.push({
        x: icx + Math.cos(ang2) * rIlha * 0.38,
        z: icz + Math.sin(ang2) * rIlha * 0.38,
        bioma: b2,
        tempOffset: t2 + tempGlobal * 0.3,
        umidOffset: u2 + umidGlobal * 0.3,
      });
    }

    const macicosIlha: MacicoTectonico[] = [];
    for (let k = 0; k < ancorasIlha.length; k++) {
      macicosIlha.push(
        criarMacicoParaAncora(
          i + 2,
          ancorasIlha[k],
          k,
          rIlha,
          false,
          ehGrandeIlha,
          0.62 + hash3D(i, 103, 107, seedIlha) * 0.28,
          seedIlha,
        ),
      );
    }

    const padI = rIlha * Math.max(escIX, escIZ) * 1.48 + 90;
    const limSat = MUNDO_METADE_BLOCOS - FAIXA_BORDA_OCEANO - padI;
    // Garante que nenhuma ilha satélite invada a faixa de transição de borda oceânica
    if (
      Math.abs(icx - cx) > limSat ||
      Math.abs(icz - cz) > limSat
    ) {
      continue;
    }
    const ilha: IlhaMacro = {
      id: i + 2,
      mx: 0,
      mz: 0,
      cx: icx,
      cz: icz,
      raio: rIlha,
      escalaX: escIX,
      escalaZ: escIZ,
      cosRot: Math.cos(rotI),
      sinRot: Math.sin(rotI),
      ehGrande: ehGrandeIlha,
      tempBase: clamp(0.50 + tempGlobal * 0.4, 0.08, 0.92),
      umidBase: clamp(0.54 + umidGlobal * 0.4, 0.12, 0.92),
      ventoCos: Math.cos(ventoRad),
      ventoSin: Math.sin(ventoRad),
      fatorRelevo: 0.65,
      biomaDominante: biomaDom,
      biomasSecundarios: secundarios,
      ancoras: ancorasIlha,
      macicos: macicosIlha,
      minX: icx - padI,
      maxX: icx + padI,
      minZ: icz - padI,
      maxZ: icz + padI,
      seedIlha,
    };
    ilhasSatelite.push(ilha);
    minXGlobal = Math.min(minXGlobal, ilha.minX);
    maxXGlobal = Math.max(maxXGlobal, ilha.maxX);
    minZGlobal = Math.min(minZGlobal, ilha.minZ);
    maxZGlobal = Math.max(maxZGlobal, ilha.maxZ);
  }

  return {
    continente,
    ilhasSatelite,
    todasMassas: [continente, ...ilhasSatelite],
    spawnSugerido: [Math.round(ancoras[0].x), Math.round(ancoras[0].z)],
    bounds: {
      minX: Math.max(MUNDO_MIN_X, minXGlobal - 120),
      maxX: Math.min(MUNDO_MAX_X, maxXGlobal + 120),
      minZ: Math.max(MUNDO_MIN_Z, minZGlobal - 120),
      maxZ: Math.min(MUNDO_MAX_Z, maxZGlobal + 120),
    },
  };
}

/** Cria uma instância leve de ruído para avaliar contornos fora do worker se necessário. */
export function criarRuidoContinente(seedNum: number): RuidoSimplex2D {
  return new RuidoSimplex2D((seedNum ^ 0x41a7e291) >>> 0);
}

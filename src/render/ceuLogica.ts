/**
 * Funções puras de ciclo solar/lunar e geometria hexagonal do céu.
 * Desacopladas do Three.js para validação rápida por testes unitários.
 */

import { clamp, lerp, smoothstep } from '../gen/ruido';

/** Hora inicial padrão de toda nova partida (05:00 da manhã). */
export const HORA_INICIAL_JOGO = 5.0;

/** Duração real do dia (06:00 → 18:00): 10 minutos. */
export const DURACAO_DIA_SEGUNDOS = 600;

/** Duração real da noite (18:00 → 06:00): 10 minutos. */
export const DURACAO_NOITE_SEGUNDOS = 600;

/** Duração total de um ciclo completo de 24 horas no jogo: 20 minutos (1200 s). */
export const DURACAO_CICLO_COMPLETO_SEGUNDOS = DURACAO_DIA_SEGUNDOS + DURACAO_NOITE_SEGUNDOS;

/** Taxa de avanço do relógio do jogo (0.02 horas de jogo por segundo real). */
export const HORAS_POR_SEGUNDO_CICLO = 24 / DURACAO_CICLO_COMPLETO_SEGUNDOS;

/** Número de lados de um polígono hexagonal regular. */
export const LADOS_HEXAGONO = 6;

/** Avança a hora do ciclo solar/lunar respeitando a duração de 10 min dia / 10 min noite. */
export function avancarHoraCiclo(horaAtual: number, dtSegundos: number): number {
  const dtSeguro = Number.isFinite(dtSegundos) && dtSegundos > 0 ? dtSegundos : 0;
  const base = Number.isFinite(horaAtual) ? horaAtual : HORA_INICIAL_JOGO;
  return (((base + dtSeguro * HORAS_POR_SEGUNDO_CICLO) % 24) + 24) % 24;
}

export interface FatoresCicloHora {
  horaNormalizada: number;
  angDia: number;
  cosA: number;
  sinA: number;
  ehDia: boolean;
  dia: number;
  alba: number;
  ocaso: number;
  crepusculo: number;
  noite: number;
}

export interface IntensidadesLuzHora {
  intensidadeSol: number;
  intensidadeHemi: number;
  intensidadeAmbiente: number;
  intensidadeRim: number;
  intensidadeEnv: number;
  exposicao: number;
  brilhoAgua: number;
  fatorNoite: number;
}

/** Calcula os fatores suaves de alba, dia, ocaso e noite para qualquer hora (0–24h). */
export function calcularFatoresCicloHora(hora: number): FatoresCicloHora {
  const horaNormalizada = ((hora % 24) + 24) % 24;
  // Arco solar: nasce a leste às 6h (0 rad), zênite às 12h (PI/2), põe-se a oeste às 18h (PI)
  const angDia = ((horaNormalizada - 6) / 12) * Math.PI;
  const cosA = Math.cos(angDia);
  const sinA = Math.sin(angDia);
  const elevDia = sinA;
  const ehDia = elevDia >= -0.08;

  const dia = smoothstep(-0.04, 0.32, elevDia);
  const alba = smoothstep(4.6, 6.2, horaNormalizada) * (1 - smoothstep(6.9, 9.2, horaNormalizada));
  const ocaso = smoothstep(15.2, 17.5, horaNormalizada) * (1 - smoothstep(18.3, 20.0, horaNormalizada));
  const crepusculo = clamp(alba + ocaso, 0, 1);
  const noite = clamp(1 - dia - crepusculo * 0.42, 0, 1);

  return {
    horaNormalizada,
    angDia,
    cosA,
    sinA,
    ehDia,
    dia,
    alba,
    ocaso,
    crepusculo,
    noite,
  };
}

/**
 * Calcula intensidades de luz, exposição e reflexo na água para a hora informada.
 * Equilibra dia e noite mantendo relevo nas faces dos blocos sob o luar e
 * evitando que sombras diurnas fiquem escuras demais ou que a noite fique mais
 * clara que a sombra do meio-dia.
 */
/** Reforço da iluminação noturna (+10%) pedido pelo jogador; aplicado proporcionalmente ao fator de noite. */
export const REFORCO_LUZ_NOITE = 0.10;

export function calcularIntensidadesLuzHora(fatores: FatoresCicloHora): IntensidadesLuzHora {
  const { dia, alba, ocaso, crepusculo, noite } = fatores;
  // À noite plena multiplica por 1.10; de dia (noite = 0) nada muda; no crepúsculo a transição é gradual.
  const reforcoNoite = 1 + REFORCO_LUZ_NOITE * noite;
  return {
    intensidadeSol: (lerp(0.40, 2.35, dia) + alba * 0.20 + ocaso * 0.35) * reforcoNoite,
    intensidadeHemi: (lerp(0.22, 0.78, dia) + crepusculo * 0.08) * reforcoNoite,
    intensidadeAmbiente: (lerp(0.15, 0.26, dia) + crepusculo * 0.06) * reforcoNoite,
    intensidadeRim: lerp(0.07, 0.24, dia) * reforcoNoite,
    intensidadeEnv: (lerp(0.05, 0.26, dia) + crepusculo * 0.04) * reforcoNoite,
    exposicao: lerp(0.84, 1.02, dia) + crepusculo * 0.01,
    brilhoAgua: lerp(0.24, 0.98, dia) + crepusculo * 0.28,
    fatorNoite: noite,
  };
}

export interface BlocoNuvemLowPoly {
  baseX: number;
  baseY: number;
  baseZ: number;
  sx: number;
  sy: number;
  sz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

function criarPrngNuvem(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deforma deterministicamente um vértice de poliedro base para criar uma nuvem
 * facetada estilo low-poly com base mais achatada e lados angulosos assimétricos.
 * Usa a posição quantizada do vértice para manter arestas compartilhadas 100% fechadas.
 */
export function deformarVerticeNuvemLowPoly(
  x: number,
  y: number,
  z: number,
): [number, number, number] {
  const qx = Math.round(x * 1000);
  const qy = Math.round(y * 1000);
  const qz = Math.round(z * 1000);
  const h = Math.sin(qx * 0.0173 + qy * 0.0317 + qz * 0.0471) * 43758.5453;
  const ruido = h - Math.floor(h);
  const escalaRadial = 0.88 + ruido * 0.28;

  let nx = x * escalaRadial;
  let ny = y * (0.85 + ruido * 0.26);
  let nz = z * escalaRadial;

  // Base suavemente achatada como nuvens cumulus low-poly, mantendo facetas laterais
  if (ny < -0.14) {
    ny = -0.14 + (ny + 0.14) * 0.36;
  }
  return [nx, ny, nz];
}

/**
 * Gera agrupamentos de nuvens 3D low-poly com múltiplas rotações e proporções
 * angulosas distribuídas uniformemente pelo campo celeste.
 */
export function gerarNuvensLowPoly(
  tamCampo: number,
  altitudeBase: number,
  semente = 20261220,
): BlocoNuvemLowPoly[] {
  const rng = criarPrngNuvem(semente);
  const meio = tamCampo * 0.5;
  const blocos: BlocoNuvemLowPoly[] = [];
  const totalClusters = 42;
  const grade = 7;
  const passo = tamCampo / grade;
  let gerados = 0;

  for (let gz = 0; gz < grade && gerados < totalClusters; gz++) {
    for (let gx = 0; gx < grade && gerados < totalClusters; gx++) {
      if (rng() < 0.14) continue;
      const cx = (gx + 0.16 + rng() * 0.68) * passo - meio;
      const cz = (gz + 0.16 + rng() * 0.68) * passo - meio;
      const baseY = altitudeBase + Math.floor(rng() * 3) * 16;
      const grande = rng() > 0.38;

      // Núcleo principal anguloso
      const larguraBase = grande ? 56 + rng() * 36 : 36 + rng() * 22;
      const alturaBase = grande ? 22 + rng() * 14 : 15 + rng() * 9;
      const profBase = grande ? 42 + rng() * 26 : 28 + rng() * 16;
      blocos.push({
        baseX: cx,
        baseY,
        baseZ: cz,
        sx: larguraBase,
        sy: alturaBase,
        sz: profBase,
        rotX: (rng() - 0.5) * 0.24,
        rotY: rng() * Math.PI * 2,
        rotZ: (rng() - 0.5) * 0.24,
      });

      // Lobos laterais sobrepostos em vários ângulos para silhueta facetada orgânica
      const numLobos = grande ? 4 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 2);
      for (let k = 0; k < numLobos; k++) {
        const ang = (k / numLobos) * Math.PI * 2 + (rng() - 0.5) * 0.85;
        const dist = (0.30 + rng() * 0.32) * Math.max(larguraBase, profBase);
        const ax = cx + Math.cos(ang) * dist;
        const az = cz + Math.sin(ang) * dist;
        const ay = baseY + (rng() - 0.35) * alturaBase * 0.55;
        blocos.push({
          baseX: ax,
          baseY: ay,
          baseZ: az,
          sx: (0.48 + rng() * 0.36) * larguraBase,
          sy: (0.62 + rng() * 0.42) * alturaBase,
          sz: (0.50 + rng() * 0.38) * profBase,
          rotX: (rng() - 0.5) * 0.42,
          rotY: rng() * Math.PI * 2,
          rotZ: (rng() - 0.5) * 0.42,
        });
      }

      // Topo elevado facetado (cumulus) nas nuvens maiores
      if (grande) {
        blocos.push({
          baseX: cx + (rng() - 0.5) * larguraBase * 0.32,
          baseY: baseY + alturaBase * 0.42,
          baseZ: cz + (rng() - 0.5) * profBase * 0.28,
          sx: larguraBase * (0.44 + rng() * 0.22),
          sy: alturaBase * (0.85 + rng() * 0.38),
          sz: profBase * (0.46 + rng() * 0.24),
          rotX: (rng() - 0.5) * 0.35,
          rotY: rng() * Math.PI * 2,
          rotZ: (rng() - 0.5) * 0.35,
        });
      }

      // Pequeno fragmento anguloso próximo
      if (rng() > 0.48) {
        const angFrag = rng() * Math.PI * 2;
        const distFrag = larguraBase * 0.65 + 16 + rng() * 20;
        blocos.push({
          baseX: cx + Math.cos(angFrag) * distFrag,
          baseY: baseY + (rng() - 0.4) * 10,
          baseZ: cz + Math.sin(angFrag) * distFrag,
          sx: 18 + rng() * 14,
          sy: 10 + rng() * 8,
          sz: 16 + rng() * 14,
          rotX: (rng() - 0.5) * 0.5,
          rotY: rng() * Math.PI * 2,
          rotZ: (rng() - 0.5) * 0.5,
        });
      }

      gerados++;
    }
  }

  return blocos;
}

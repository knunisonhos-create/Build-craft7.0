/**
 * Funções puras de combate em primeira pessoa (sem dependência de Three.js/DOM):
 *   - Teste de acerto em cone frontal para armas corpo a corpo.
 *   - Teste de interseção segmento × cilindro vertical para projéteis (flechas).
 *   - Tabela de drops por tipo de criatura.
 */

import type { TipoItemId } from '../jogo/inventarioLogica';
import type { TipoCriatura } from './criaturas/catalogo';

export interface Ponto3D {
  x: number;
  y: number;
  z: number;
}

export interface CilindroCriatura {
  x: number;
  /** Altura da base (pés) da criatura. */
  y: number;
  z: number;
  raio: number;
  altura: number;
}

export interface ItemDropCriatura {
  itemId: TipoItemId;
  quantidade: number;
}

export interface ResultadoTesteCone {
  acertou: boolean;
  distancia: number;
  cosAngulo: number;
}

/**
 * Avalia se uma criatura (cilindro vertical) está dentro do alcance e do cone frontal
 * do golpe corpo a corpo do jogador.
 */
export function testarAcertoCone(
  origem: Ponto3D,
  direcao: Ponto3D,
  alcance: number,
  anguloConeRad: number,
  alvo: CilindroCriatura,
): ResultadoTesteCone {
  const lenDir = Math.hypot(direcao.x, direcao.y, direcao.z);
  if (lenDir < 1e-6 || alcance <= 0) {
    return { acertou: false, distancia: Infinity, cosAngulo: -1 };
  }
  const dxN = direcao.x / lenDir;
  const dyN = direcao.y / lenDir;
  const dzN = direcao.z / lenDir;

  // Ponto vertical mais próximo no eixo da criatura (considera criaturas voadoras ou baixas)
  const yMin = alvo.y;
  const yMax = alvo.y + Math.max(0.2, alvo.altura);
  const yRef = Math.max(yMin, Math.min(yMax, origem.y + dyN * Math.min(alcance, 1.8)));

  const rx = alvo.x - origem.x;
  const ry = yRef - origem.y;
  const rz = alvo.z - origem.z;
  const distCentro = Math.hypot(rx, ry, rz);

  // Distância efetiva descontando o raio do corpo da criatura
  const distSuperficie = Math.max(0, distCentro - alvo.raio);
  if (distSuperficie > alcance) {
    return { acertou: false, distancia: distCentro, cosAngulo: -1 };
  }

  if (distCentro < 1e-4) {
    return { acertou: true, distancia: 0, cosAngulo: 1 };
  }

  const cosAngulo = (rx * dxN + ry * dyN + rz * dzN) / distCentro;
  const meioCone = Math.max(0.01, anguloConeRad * 0.5);
  // Se a criatura estiver encostada ao corpo, amplia tolerância angular para não atravessar sem acertar
  const cosLimite = Math.cos(meioCone);
  const acertou = distSuperficie < 0.35 ? cosAngulo >= -0.15 : cosAngulo >= cosLimite;

  return { acertou, distancia: distCentro, cosAngulo };
}

/**
 * Testa interseção de um segmento 3D `[p0, p1]` com um cilindro vertical (criatura),
 * devolvendo o parâmetro `t` em `[0, 1]` do primeiro ponto de impacto ou `null`.
 */
export function intersecarSegmentoCilindroVertical(
  p0: Ponto3D,
  p1: Ponto3D,
  raioProjetil: number,
  alvo: CilindroCriatura,
): number | null {
  const rTotal = Math.max(0.05, alvo.raio + Math.max(0, raioProjetil));
  const yMin = alvo.y - Math.max(0, raioProjetil);
  const yMax = alvo.y + Math.max(0.2, alvo.altura) + Math.max(0, raioProjetil);

  const sx = p0.x - alvo.x;
  const sz = p0.z - alvo.z;
  const vx = p1.x - p0.x;
  const vy = p1.y - p0.y;
  const vz = p1.z - p0.z;

  // Caso o segmento já comece dentro do cilindro
  if (sx * sx + sz * sz <= rTotal * rTotal && p0.y >= yMin && p0.y <= yMax) {
    return 0;
  }

  // Resolve tMin/tMax em XZ (disco de raio rTotal)
  const a = vx * vx + vz * vz;
  let tEnterXZ = 0;
  let tExitXZ = 1;

  if (a < 1e-10) {
    if (sx * sx + sz * sz > rTotal * rTotal) return null;
  } else {
    const b = 2 * (sx * vx + sz * vz);
    const c = sx * sx + sz * sz - rTotal * rTotal;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtDisc = Math.sqrt(disc);
    const t0 = (-b - sqrtDisc) / (2 * a);
    const t1 = (-b + sqrtDisc) / (2 * a);
    tEnterXZ = Math.max(0, Math.min(t0, t1));
    tExitXZ = Math.min(1, Math.max(t0, t1));
    if (tEnterXZ > tExitXZ) return null;
  }

  // Interseção com o intervalo vertical [yMin, yMax]
  let tEnterY = 0;
  let tExitY = 1;
  if (Math.abs(vy) < 1e-10) {
    if (p0.y < yMin || p0.y > yMax) return null;
  } else {
    const ty0 = (yMin - p0.y) / vy;
    const ty1 = (yMax - p0.y) / vy;
    tEnterY = Math.max(0, Math.min(ty0, ty1));
    tExitY = Math.min(1, Math.max(ty0, ty1));
    if (tEnterY > tExitY) return null;
  }

  const tEnter = Math.max(tEnterXZ, tEnterY);
  const tExit = Math.min(tExitXZ, tExitY);
  if (tEnter > tExit || tEnter < 0 || tEnter > 1) return null;
  return tEnter;
}

/**
 * Drops deixados ao derrotar uma criatura. Aldeões e guardas nunca deixam drop.
 */
export function obterDropsCriatura(tipo: TipoCriatura, rng: () => number = Math.random): ItemDropCriatura[] {
  const randInt = (min: number, max: number) =>
    min + Math.floor(rng() * (max - min + 1));

  switch (tipo) {
    case 'aldea':
    case 'aldeao':
    case 'guarda':
      return [];
    case 'pombo':
      return rng() < 0.55
        ? [
            { itemId: 'pena', quantidade: randInt(1, 2) },
            { itemId: 'carne_crua', quantidade: 1 },
          ]
        : [{ itemId: 'pena', quantidade: randInt(1, 2) }];
    case 'galinha':
      return [
        { itemId: 'carne_crua', quantidade: 1 },
        { itemId: 'pena', quantidade: randInt(1, 2) },
      ];
    case 'coelho':
      return [
        { itemId: 'carne_crua', quantidade: 1 },
        { itemId: 'couro', quantidade: 1 },
      ];
    case 'vaca':
      return [
        { itemId: 'carne_crua', quantidade: randInt(2, 3) },
        { itemId: 'couro', quantidade: randInt(1, 2) },
      ];
    case 'cavalo':
      return [
        { itemId: 'couro', quantidade: randInt(2, 3) },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'raposa':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'lagarto':
      return [{ itemId: 'couro', quantidade: 1 }];
    case 'formiga':
      return [{ itemId: 'essencia_sombria', quantidade: 1 }];
    case 'slime':
      return [{ itemId: 'essencia_sombria', quantidade: randInt(1, 2) }];
    case 'cacto':
      return [
        { itemId: 'fibra_grama', quantidade: randInt(2, 3) },
        { itemId: 'semente', quantidade: 1 },
      ];
    case 'crocodilo':
      return [
        { itemId: 'couro', quantidade: 2 },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'javali':
      return [
        { itemId: 'carne_crua', quantidade: 2 },
        { itemId: 'couro', quantidade: 1 },
      ];
    case 'goblin':
    case 'goblin_neve':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'pedra', quantidade: randInt(1, 2) },
      ];
    case 'harpia':
      return [
        { itemId: 'pena', quantidade: randInt(2, 3) },
        { itemId: 'essencia_sombria', quantidade: 1 },
      ];
    case 'monstro_pantano':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'fibra_grama', quantidade: 2 },
      ];
    case 'monstro_neves':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'couro', quantidade: 2 },
      ];
    case 'troll':
      return [
        { itemId: 'osso', quantidade: randInt(2, 3) },
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'pedra', quantidade: 2 },
      ];
    case 'bruxa':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'osso', quantidade: 1 },
      ];
    case 'esqueleto':
      return [{ itemId: 'osso', quantidade: randInt(1, 2) }];
    case 'gosma':
      return [{ itemId: 'essencia_sombria', quantidade: randInt(1, 2) }];
    case 'ladra':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'madeira', quantidade: 2 },
      ];
    case 'lobo':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'osso', quantidade: 1 },
      ];
    case 'lobisomem_quad':
    case 'lobisomem_bipe':
      return [
        { itemId: 'couro', quantidade: 2 },
        { itemId: 'osso', quantidade: 2 },
        { itemId: 'essencia_sombria', quantidade: 1 },
      ];
  }
}

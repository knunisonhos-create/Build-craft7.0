/**
 * Tipos e funções ativas do mundo em primeira pessoa:
 * coordenadas de tile, zonas regionais de chuva e escolha determinística do spawn.
 */

import { LISTA_TILES, tileTemProp3D } from '../dados/tiles';
import { AGUA_MAR, AGUA_NENHUMA } from '../gen/rios';
import { hash2D, hashSeed, mulberry32 } from '../gen/ruido';
import {
  LIMITE_RAMPA,
  TEMP_MAX_NEVE,
  calcularDegrauAltitude,
  type ResultadoGeracaoWorker,
} from '../tipos';

export interface CoordTile {
  x: number;
  y: number;
}

export interface ZonaChuva {
  id: string;
  x: number;
  y: number;
  raio: number;
  intensidade: number;
}

export interface ResultadoSpawn {
  spawn: CoordTile;
}

export const PERIODO_CHUVA_HORAS = 12;
export const MAX_ZONAS_CHUVA = 4;

/** Calcula as áreas regionais de chuva ativas para o período atual de 12 horas. */
export function calcularZonasChuva(
  mapa: ResultadoGeracaoWorker,
  horaTotal: number,
): ZonaChuva[] {
  const tam = mapa.tamanho;
  const periodo = Math.floor(Math.max(0, horaTotal) / PERIODO_CHUVA_HORAS);
  const seedBase = hashSeed(`${mapa.parametros.seed}::chuva-v1`) ^ (periodo * 0x9e3779b1);
  const numZonas = tam === 128 ? 2 : tam === 512 ? MAX_ZONAS_CHUVA : 3;
  const raioMin = tam === 128 ? 16 : tam === 512 ? 38 : 24;
  const raioMax = tam === 128 ? 23 : tam === 512 ? 56 : 34;

  const candidatos: Array<{ x: number; y: number; nota: number }> = [];
  const passo = tam === 128 ? 5 : tam === 512 ? 12 : 7;
  for (let y = 10; y < tam - 10; y += passo) {
    for (let x = 10; x < tam - 10; x += passo) {
      const i = y * tam + x;
      if (mapa.tipoAgua[i] === AGUA_MAR) continue;
      if ((mapa.temperatura[i] ?? 0.5) <= TEMP_MAX_NEVE + 0.04) continue;
      const umidade = mapa.umidade?.[i] ?? 0.5;
      const r = hash2D(x + periodo * 13, y + periodo * 29, seedBase);
      candidatos.push({
        x,
        y,
        nota: umidade * 0.45 + r * 0.55,
      });
    }
  }

  candidatos.sort((a, b) => b.nota - a.nota);
  const zonas: ZonaChuva[] = [];
  const distMinCentros = tam * 0.25;

  for (const c of candidatos) {
    if (zonas.length >= numZonas) break;
    if (zonas.some((z) => Math.hypot(z.x - c.x, z.y - c.y) < distMinCentros)) continue;
    const rRaio = hash2D(c.x * 3, c.y * 5, seedBase ^ 0x45d9);
    const rInt = hash2D(c.x * 7, c.y * 11, seedBase ^ 0x27d4);
    zonas.push({
      id: `chuva-${periodo}-${zonas.length}`,
      x: c.x,
      y: c.y,
      raio: Math.round(raioMin + rRaio * (raioMax - raioMin)),
      intensidade: 0.72 + rInt * 0.28,
    });
  }

  return zonas;
}

const DIRS4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function ehTileTerraAndavel(mapa: ResultadoGeracaoWorker, x: number, y: number): boolean {
  const tam = mapa.tamanho;
  if (x < 2 || y < 2 || x >= tam - 2 || y >= tam - 2) return false;
  const i = y * tam + x;
  if (mapa.tipoAgua[i] !== AGUA_NENHUMA) return false;
  return LISTA_TILES[mapa.tile[i]].andavel;
}

/** Mede rapidamente até `limite` tiles alcançáveis a partir de (sx, sy) respeitando rampa <= LIMITE_RAMPA. */
function contarAlcancaveis(mapa: ResultadoGeracaoWorker, sx: number, sy: number, limite = 220): number {
  const tam = mapa.tamanho;
  const nivelMar = mapa.parametros.nivelMar;
  const pPlan = mapa.parametros.tamanhoPlanicies;
  const visitados = new Uint8Array(tam * tam);
  const filaX = new Int16Array(limite + 4);
  const filaY = new Int16Array(limite + 4);
  let ini = 0;
  let fim = 0;
  filaX[fim] = sx;
  filaY[fim] = sy;
  fim++;
  visitados[sy * tam + sx] = 1;
  let conta = 0;

  while (ini < fim && conta < limite) {
    const x = filaX[ini];
    const y = filaY[ini];
    ini++;
    conta++;
    const iAtual = y * tam + x;
    const dAtual = mapa.lajes ? mapa.lajes[iAtual] : calcularDegrauAltitude(mapa.altitude[iAtual], nivelMar, pPlan);

    for (let k = 0; k < 4; k++) {
      const nx = x + DIRS4[k][0];
      const ny = y + DIRS4[k][1];
      if (!ehTileTerraAndavel(mapa, nx, ny)) continue;
      const ni = ny * tam + nx;
      if (visitados[ni]) continue;
      const dViz = mapa.lajes ? mapa.lajes[ni] : calcularDegrauAltitude(mapa.altitude[ni], nivelMar, pPlan);
      if (Math.abs(dViz - dAtual) > LIMITE_RAMPA) continue;
      visitados[ni] = 1;
      if (fim < filaX.length) {
        filaX[fim] = nx;
        filaY[fim] = ny;
        fim++;
      }
    }
  }
  return conta;
}

/** Seleção determinística do ponto de spawn do jogador dentro do bioma escolhido. */
export function escolherSpawnJogador(
  mapa: ResultadoGeracaoWorker,
  biomaInicialOpcional?: number,
): ResultadoSpawn {
  const tam = mapa.tamanho;
  const seedNum = hashSeed(mapa.parametros.seed);
  const rng = mulberry32(hashSeed(`${mapa.parametros.seed}::spawn-v2`));
  const biomaAlvo = biomaInicialOpcional ?? mapa.parametros.biomaInicial;
  const cx = mapa.centroIlha[0];
  const cz = mapa.centroIlha[1];
  const nivelMar = mapa.parametros.nivelMar;
  const pPlan = mapa.parametros.tamanhoPlanicies;

  const candidatosBioma: Array<{ x: number; y: number; nota: number }> = [];
  const candidatosGeral: Array<{ x: number; y: number; nota: number }> = [];
  const passo = tam >= 512 ? 3 : tam >= 256 ? 2 : 1;

  for (let y = 4; y < tam - 4; y += passo) {
    for (let x = 4; x < tam - 4; x += passo) {
      if (!ehTileTerraAndavel(mapa, x, y)) continue;
      const i = y * tam + x;
      const def = LISTA_TILES[mapa.tile[i]];
      const dAtual = mapa.lajes ? mapa.lajes[i] : calcularDegrauAltitude(mapa.altitude[i], nivelMar, pPlan);

      // Evita nascer com água colada ou dentro de barranco fechado
      let vizinhosSecos = 0;
      let vizinhosPlanos = 0;
      let mesmoBiomaViz = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (!ehTileTerraAndavel(mapa, nx, ny)) continue;
          const ni = ny * tam + nx;
          vizinhosSecos++;
          const dViz = mapa.lajes ? mapa.lajes[ni] : calcularDegrauAltitude(mapa.altitude[ni], nivelMar, pPlan);
          if (Math.abs(dViz - dAtual) <= LIMITE_RAMPA) vizinhosPlanos++;
          if (biomaAlvo !== undefined && mapa.bioma[ni] === biomaAlvo) mesmoBiomaViz++;
        }
      }

      if (vizinhosSecos < 12) continue;

      const temProp = tileTemProp3D(def, x, y, tam, seedNum, mapa.parametros.espacamentoFloresta);
      const distCentro = Math.hypot(x - cx, y - cz);
      const nota =
        vizinhosPlanos * 1.4 +
        (temProp ? -10 : 12) +
        (def.prop ? -2 : 4) +
        Math.max(0, 30 - distCentro * 0.25) +
        rng() * 5;

      if (biomaAlvo !== undefined && mapa.bioma[i] === biomaAlvo) {
        candidatosBioma.push({ x, y, nota: nota + mesmoBiomaViz * 1.5 });
      }
      candidatosGeral.push({ x, y, nota });
    }
  }

  candidatosBioma.sort((a, b) => b.nota - a.nota);
  candidatosGeral.sort((a, b) => b.nota - a.nota);

  const listaEscolhida = candidatosBioma.length > 0 ? candidatosBioma : candidatosGeral;
  let spawn: CoordTile = {
    x: Math.max(2, Math.min(tam - 3, Math.floor(cx))),
    y: Math.max(2, Math.min(tam - 3, Math.floor(cz))),
  };

  let melhorScore = -Infinity;
  const topo = listaEscolhida.slice(0, 48);
  for (const c of topo) {
    const alc = contarAlcancaveis(mapa, c.x, c.y, 180);
    if (alc < 45 && topo.length > 8) continue;
    const total = c.nota + Math.min(180, alc) * 0.22;
    if (total > melhorScore) {
      melhorScore = total;
      spawn = { x: c.x, y: c.y };
    }
  }
  if (melhorScore === -Infinity && listaEscolhida.length > 0) {
    spawn = { x: listaEscolhida[0].x, y: listaEscolhida[0].y };
  }

  return { spawn };
}

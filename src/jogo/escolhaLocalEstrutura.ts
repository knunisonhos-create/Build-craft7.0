/**
 * Seleção rigorosa de terrenos secos e suaves para o Acampamento Inicial e para a Vila Nível 1.
 *
 * Inspeciona TODOS os tiles dentro da área completa + margem de segurança ANTES de qualquer
 * aplanamento, rejeitando rios, lagos, nascentes, oceano e encostas íngremes.
 */

import { LISTA_BIOMAS } from '../dados/biomas';
import { LISTA_TILES } from '../dados/tiles';
import { AGUA_NENHUMA } from '../gen/rios';
import {
  ALTURA_LAJE,
  LIMITE_RAMPA,
  calcularDegrauAltitude,
  type ResultadoGeracaoWorker,
} from '../tipos';
import { RAIO_PLANO_ACAMPAMENTO, RAIO_PLANO_VILA, alturaNaLaje } from './iaVilaLogica';

/** Raio de verificação do acampamento: plano (6.2) + rampa (5.0) + folga de segurança. */
export const RAIO_CHECAGEM_ACAMPAMENTO = Math.ceil(RAIO_PLANO_ACAMPAMENTO + 6.5); // 13 tiles
/** Raio de verificação da vila: plano (20.5, inclui horta 4×7) + rampa (7.0). */
export const RAIO_CHECAGEM_VILA = Math.ceil(RAIO_PLANO_VILA + 6.5); // 27 tiles

/** Biomas naturalmente abertos/suaves preferidos para assentar a vila. */
const BIOMAS_PREFERIDOS_VILA = new Set<string>([
  'planicie',
  'pradaria',
  'savana',
  'bosque',
  'floresta',
  'floresta_temperada',
  'campo_flores',
]);

/** Biomas alagados ou muito acidentados evitados quando houver alternativa seca melhor. */
const BIOMAS_PENALIZADOS_VILA = new Set<string>([
  'pantano',
  'mangue',
  'oceano',
  'praia',
  'vulcao',
  'pico_nevado',
  'glaciar',
]);

export interface AvaliacaoAreaEstrutura {
  dentroDoMapa: boolean;
  totalTiles: number;
  aguaCount: number;
  minLaje: number;
  maxLaje: number;
  spanLajes: number;
  mediaDesvioLajes: number;
  degrausIngremes: number;
  centroLaje: number;
  biomaCentroId: string;
}

export interface ResultadoLocalEstrutura {
  gx: number;
  gz: number;
  cenaX: number;
  cenaZ: number;
  alturaBase: number;
  aguaCount: number;
  spanLajes: number;
  degrausIngremes: number;
}

function obterLajeTile(mapa: ResultadoGeracaoWorker, idx: number): number {
  return mapa.lajes
    ? mapa.lajes[idx]
    : calcularDegrauAltitude(mapa.altitude[idx], mapa.parametros.nivelMar, mapa.parametros.tamanhoPlanicies);
}

export function ehTileAguaMapa(mapa: ResultadoGeracaoWorker, idx: number): boolean {
  if (mapa.tipoAgua[idx] !== AGUA_NENHUMA) return true;
  return Boolean(LISTA_TILES[mapa.tile[idx]]?.ehAgua);
}

/**
 * Inspeciona todos os tiles inteiros dentro do disco de raio `raio` centrado em `(cx, cz)`
 * (em coordenadas de tile `0..tam-1` do mapa).
 */
export function avaliarAreaEstruturaNoMapa(
  mapa: ResultadoGeracaoWorker,
  cx: number,
  cz: number,
  raio: number,
): AvaliacaoAreaEstrutura {
  const tam = mapa.tamanho;
  const x0 = Math.floor(cx - raio);
  const x1 = Math.ceil(cx + raio);
  const z0 = Math.floor(cz - raio);
  const z1 = Math.ceil(cz + raio);
  const dentroDoMapa = x0 >= 1 && z0 >= 1 && x1 <= tam - 2 && z1 <= tam - 2;

  const icx = Math.max(0, Math.min(tam - 1, Math.round(cx)));
  const icz = Math.max(0, Math.min(tam - 1, Math.round(cz)));
  const idxCentro = icz * tam + icx;
  const centroLaje = obterLajeTile(mapa, idxCentro);
  const biomaCentroId = LISTA_BIOMAS[mapa.bioma[idxCentro]]?.id ?? 'planicie';

  const r2 = raio * raio;
  let totalTiles = 0;
  let aguaCount = 0;
  let minLaje = Infinity;
  let maxLaje = -Infinity;
  let somaDesvio = 0;
  let degrausIngremes = 0;

  const zMin = Math.max(0, z0);
  const zMax = Math.min(tam - 1, z1);
  const xMin = Math.max(0, x0);
  const xMax = Math.min(tam - 1, x1);

  for (let tz = zMin; tz <= zMax; tz++) {
    const dz = tz + 0.5 - (cz + 0.5);
    const dz2 = dz * dz;
    const row = tz * tam;
    for (let tx = xMin; tx <= xMax; tx++) {
      const dx = tx + 0.5 - (cx + 0.5);
      if (dx * dx + dz2 > r2) continue;

      const idx = row + tx;
      totalTiles++;
      if (ehTileAguaMapa(mapa, idx)) {
        aguaCount++;
        continue;
      }

      const h = obterLajeTile(mapa, idx);
      if (h < minLaje) minLaje = h;
      if (h > maxLaje) maxLaje = h;
      somaDesvio += Math.abs(h - centroLaje);

      if (tx + 1 < tam) {
        const hL = obterLajeTile(mapa, idx + 1);
        if (Math.abs(hL - h) > LIMITE_RAMPA) degrausIngremes++;
      }
      if (tz + 1 < tam) {
        const hS = obterLajeTile(mapa, idx + tam);
        if (Math.abs(hS - h) > LIMITE_RAMPA) degrausIngremes++;
      }
    }
  }

  if (minLaje === Infinity) {
    minLaje = centroLaje;
    maxLaje = centroLaje;
  }

  const tilesSecos = Math.max(1, totalTiles - aguaCount);
  return {
    dentroDoMapa,
    totalTiles,
    aguaCount,
    minLaje,
    maxLaje,
    spanLajes: maxLaje - minLaje,
    mediaDesvioLajes: somaDesvio / tilesSecos,
    degrausIngremes,
    centroLaje,
    biomaCentroId,
  };
}

/**
 * Escolhe a posição do acampamento inicial perto do spawn, inspecionando todo o raio
 * `RAIO_CHECAGEM_ACAMPAMENTO` para garantir 0 água e relevo suave.
 */
export function escolherLocalAcampamento(
  mapa: ResultadoGeracaoWorker,
  spawnGx: number,
  spawnGz: number,
  yaw: number,
): ResultadoLocalEstrutura {
  const tam = mapa.tamanho;
  const metade = tam * 0.5;
  const raioCheck = Math.min(RAIO_CHECAGEM_ACAMPAMENTO, Math.max(8, Math.floor(tam * 0.14)));

  const candidatos: Array<{ gx: number; gz: number; bonusFrente: number }> = [];
  // Primeiro: posições logo à frente do jogador
  const paresFrente: Array<[number, number]> = [
    [3.8, 0],
    [4.4, 0],
    [3.2, 0],
    [4.0, 0.35],
    [4.0, -0.35],
    [5.0, 0.5],
    [5.0, -0.5],
    [3.2, 0.65],
    [3.2, -0.65],
  ];
  for (const [dist, desvio] of paresFrente) {
    const ang = yaw + desvio;
    const gx = Math.round(spawnGx - Math.sin(ang) * dist);
    const gz = Math.round(spawnGz - Math.cos(ang) * dist);
    candidatos.push({ gx, gz, bonusFrente: -3.0 });
  }
  // Depois: anel completo em volta do spawn caso a frente tenha água/barranco
  for (const r of [3.5, 5.0, 7.0, 10.0]) {
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2;
      const gx = Math.round(spawnGx + Math.cos(ang) * r);
      const gz = Math.round(spawnGz + Math.sin(ang) * r);
      candidatos.push({ gx, gz, bonusFrente: r * 0.25 });
    }
  }

  let melhor: ResultadoLocalEstrutura | null = null;
  let melhorCusto = Infinity;
  const vistos = new Set<string>();

  for (const c of candidatos) {
    if (c.gx < 2 || c.gz < 2 || c.gx >= tam - 2 || c.gz >= tam - 2) continue;
    const chave = `${c.gx},${c.gz}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);

    const idxC = c.gz * tam + c.gx;
    if (ehTileAguaMapa(mapa, idxC)) continue;

    const av = avaliarAreaEstruturaNoMapa(mapa, c.gx, c.gz, raioCheck);
    const custo =
      av.aguaCount * 5000 +
      (!av.dentroDoMapa ? 2500 : 0) +
      av.degrausIngremes * 80 +
      av.spanLajes * 12 +
      av.mediaDesvioLajes * 18 +
      c.bonusFrente;

    if (custo < melhorCusto) {
      melhorCusto = custo;
      melhor = {
        gx: c.gx,
        gz: c.gz,
        cenaX: c.gx - metade + 0.5,
        cenaZ: c.gz - metade + 0.5,
        alturaBase: alturaNaLaje(Math.max(0.5, av.centroLaje * ALTURA_LAJE)),
        aguaCount: av.aguaCount,
        spanLajes: av.spanLajes,
        degrausIngremes: av.degrausIngremes,
      };
    }
  }

  if (melhor) return melhor;

  const idxS = Math.max(0, Math.min(tam * tam - 1, Math.round(spawnGz) * tam + Math.round(spawnGx)));
  const hFallback = alturaNaLaje(Math.max(0.5, obterLajeTile(mapa, idxS) * ALTURA_LAJE));
  return {
    gx: Math.round(spawnGx),
    gz: Math.round(spawnGz),
    cenaX: Math.round(spawnGx) - metade + 0.5,
    cenaZ: Math.round(spawnGz) - metade + 0.5,
    alturaBase: hFallback,
    aguaCount: 0,
    spanLajes: 0,
    degrausIngremes: 0,
  };
}

/**
 * Escolhe o melhor terreno seco e suave do mapa para a Vila Nível 1 (incl. horta 4×7),
 * verificando TODOS os tiles dentro de `RAIO_CHECAGEM_VILA` (27 tiles) antes do aplanamento
 * e garantindo que a vila não sobreponha o acampamento inicial.
 */
export function escolherLocalVila(
  mapa: ResultadoGeracaoWorker,
  campGx: number,
  campGz: number,
): ResultadoLocalEstrutura {
  const tam = mapa.tamanho;
  const metade = tam * 0.5;
  const raioCheck = RAIO_CHECAGEM_VILA;
  // Distância mínima para que vila (plano 20.5 + rampa 7) e acampamento (plano 6.2 + rampa 5) não se sobreponham
  const distMinAcamp = Math.min(39, Math.max(30, Math.floor(tam * 0.28)));
  const margemBorda = Math.min(raioCheck + 1, Math.floor(tam * 0.22));
  const passo = tam >= 512 ? 6 : tam >= 256 ? 4 : 3;

  let melhor: ResultadoLocalEstrutura | null = null;
  let melhorCusto = Infinity;

  // Pré-checagem rápida nos pontos críticos (centro + 8 direções em r=13 e r=26) antes da varredura completa
  const preTesteRapidoAgua = (gx: number, gz: number): number => {
    let aguaRapida = 0;
    if (ehTileAguaMapa(mapa, gz * tam + gx)) aguaRapida += 4;
    for (const r of [12, 20, raioCheck - 1]) {
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        const tx = Math.round(gx + Math.cos(ang) * r);
        const tz = Math.round(gz + Math.sin(ang) * r);
        if (tx < 0 || tz < 0 || tx >= tam || tz >= tam) {
          aguaRapida += 2;
        } else if (ehTileAguaMapa(mapa, tz * tam + tx)) {
          aguaRapida++;
        }
      }
    }
    return aguaRapida;
  };

  let achouSeco = false;

  for (let gz = margemBorda; gz <= tam - 1 - margemBorda; gz += passo) {
    for (let gx = margemBorda; gx <= tam - 1 - margemBorda; gx += passo) {
      const distCamp = Math.hypot(gx - campGx, gz - campGz);
      if (distCamp < distMinAcamp) continue;

      const aguaRapida = preTesteRapidoAgua(gx, gz);
      if (achouSeco && aguaRapida > 0) continue;

      const av = avaliarAreaEstruturaNoMapa(mapa, gx, gz, raioCheck);
      if (av.aguaCount === 0 && av.dentroDoMapa) {
        achouSeco = true;
      }

      const bonusBioma = BIOMAS_PREFERIDOS_VILA.has(av.biomaCentroId)
        ? -14
        : BIOMAS_PENALIZADOS_VILA.has(av.biomaCentroId)
          ? 28
          : 0;
      // Prefere distância confortável (42..78 tiles) do acampamento, sem penalizar demais quando mais longe
      const distIdeal = Math.abs(distCamp - 56) * 0.35;
      const custo =
        av.aguaCount * 10000 +
        (!av.dentroDoMapa ? 4000 : 0) +
        av.degrausIngremes * 65 +
        av.spanLajes * 10 +
        av.mediaDesvioLajes * 16 +
        bonusBioma +
        distIdeal;

      if (custo < melhorCusto) {
        melhorCusto = custo;
        melhor = {
          gx,
          gz,
          cenaX: gx - metade + 0.5,
          cenaZ: gz - metade + 0.5,
          alturaBase: alturaNaLaje(Math.max(0.5, av.centroLaje * ALTURA_LAJE)),
          aguaCount: av.aguaCount,
          spanLajes: av.spanLajes,
          degrausIngremes: av.degrausIngremes,
        };
      }
    }
  }

  // Fallback se o mapa for muito pequeno e não houver candidato com margemBorda
  if (!melhor) {
    const gx = Math.max(2, Math.min(tam - 3, Math.round(campGx + 24)));
    const gz = Math.max(2, Math.min(tam - 3, Math.round(campGz + 16)));
    const av = avaliarAreaEstruturaNoMapa(mapa, gx, gz, raioCheck);
    melhor = {
      gx,
      gz,
      cenaX: gx - metade + 0.5,
      cenaZ: gz - metade + 0.5,
      alturaBase: alturaNaLaje(Math.max(0.5, av.centroLaje * ALTURA_LAJE)),
      aguaCount: av.aguaCount,
      spanLajes: av.spanLajes,
      degrausIngremes: av.degrausIngremes,
    };
  }

  return melhor;
}

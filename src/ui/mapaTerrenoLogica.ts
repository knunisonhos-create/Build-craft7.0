/**
 * Lógica compartilhada de cores do mapa (minimapa e mapa expandido).
 * O mapa expandido desenha o terreno real por chunks usando o mesmo resolvedor
 * de chunks (`preencherChunkMinimapRgba`) que o minimapa, em coordenadas globais de mundo.
 */

import { TAMANHO_CHUNK } from '../tipos';
import { TAMANHO_CELULA_NEVOA } from '../jogo/sobrevivenciaLogica';

export interface RetanguloChunkMapa {
  cx: number;
  cz: number;
}

/** Lista os chunks que intersectam a área visível do mapa expandido. */
export function chunksVisiveisMapa(
  centroX: number,
  centroZ: number,
  larguraPx: number,
  alturaPx: number,
  pxPorTile: number,
): RetanguloChunkMapa[] {
  const meioX = larguraPx / (2 * pxPorTile);
  const meioZ = alturaPx / (2 * pxPorTile);
  const cx0 = Math.floor((centroX - meioX) / TAMANHO_CHUNK);
  const cx1 = Math.floor((centroX + meioX) / TAMANHO_CHUNK);
  const cz0 = Math.floor((centroZ - meioZ) / TAMANHO_CHUNK);
  const cz1 = Math.floor((centroZ + meioZ) / TAMANHO_CHUNK);
  const out: RetanguloChunkMapa[] = [];
  for (let cz = cz0; cz <= cz1; cz++) {
    for (let cx = cx0; cx <= cx1; cx++) out.push({ cx, cz });
  }
  return out;
}

/** Células de névoa (4×4 tiles) contidas em um chunk 16×16. */
export function celulasNevoaDoChunk(cx: number, cz: number): string[] {
  const porChunk = TAMANHO_CHUNK / TAMANHO_CELULA_NEVOA;
  const out: string[] = [];
  for (let z = 0; z < porChunk; z++) {
    for (let x = 0; x < porChunk; x++) out.push(`${cx * porChunk + x},${cz * porChunk + z}`);
  }
  return out;
}

/** Conta cores distintas (RGB) em um buffer RGBA, ignorando pixels transparentes. */
export function contarCoresDistintas(rgba: ArrayLike<number>): number {
  const cores = new Set<number>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    cores.add((rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]);
  }
  return cores.size;
}

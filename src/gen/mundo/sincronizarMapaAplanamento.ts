/**
 * Sincronização única de verdade entre chunks regenerados (com zonas de aplanamento)
 * e os arrays da janela inicial (`ResultadoGeracaoWorker`), garantindo que visual,
 * física do jogador, criaturas, raycast, colisores e cobertura do chão leiam exatamente
 * os mesmos blocos regenerados.
 */

import { AGUA_MAR } from '../rios';
import { clamp } from '../ruido';
import {
  ALTURA_LAJE,
  TAMANHO_CHUNK,
  TEMP_MAX_NEVE,
  type DadosChunkPuro,
  type LotePropInstancias,
  type ResultadoGeracaoWorker,
} from '../../tipos';

const ELEV_MAX_META = 80.0;

export interface ChunkRegeneradoMapa {
  cx: number;
  cz: number;
  dados: DadosChunkPuro;
}

/**
 * Copia todos os campos de terreno (lajes, elevação, altitude, tipoAgua, tile, bioma,
 * inclinação, clima e metaShaderRgba) dos chunks regenerados para dentro do mapa inicial.
 * Retorna o número de tiles atualizados.
 */
export function sincronizarChunksNoMapaInicial(
  mapa: ResultadoGeracaoWorker,
  origemJanelaX: number,
  origemJanelaZ: number,
  chunks: ReadonlyArray<ChunkRegeneradoMapa>,
): number {
  const tam = mapa.tamanho;
  let atualizados = 0;

  for (let c = 0; c < chunks.length; c++) {
    const { cx, cz, dados } = chunks[c];
    const baseX = cx * TAMANHO_CHUNK - origemJanelaX;
    const baseZ = cz * TAMANHO_CHUNK - origemJanelaZ;

    if (
      baseX + TAMANHO_CHUNK <= 0 ||
      baseZ + TAMANHO_CHUNK <= 0 ||
      baseX >= tam ||
      baseZ >= tam
    ) {
      continue;
    }

    const lxIni = Math.max(0, -baseX);
    const lxFim = Math.min(TAMANHO_CHUNK, tam - baseX);
    const lzIni = Math.max(0, -baseZ);
    const lzFim = Math.min(TAMANHO_CHUNK, tam - baseZ);

    for (let lz = lzIni; lz < lzFim; lz++) {
      const tz = baseZ + lz;
      const dstRow = tz * tam;
      const srcRow = lz * TAMANHO_CHUNK;
      for (let lx = lxIni; lx < lxFim; lx++) {
        const tx = baseX + lx;
        const si = srcRow + lx;
        const di = dstRow + tx;

        mapa.altitude[di] = dados.altitude[si];
        mapa.lajes[di] = dados.lajes[si];
        mapa.elevacao[di] = dados.elevacao[si];
        mapa.inclinacao[di] = dados.inclinacao[si];
        mapa.temperatura[di] = dados.temperatura[si];
        mapa.umidade[di] = dados.umidade[si];
        mapa.bioma[di] = dados.bioma[si];
        mapa.vegetacao[di] = dados.vegetacao[si];
        mapa.fertilidade[di] = dados.fertilidade[si];
        mapa.pedregosidade[di] = dados.pedregosidade[si];
        mapa.fluxo[di] = dados.fluxo[si];
        mapa.tipoAgua[di] = dados.tipoAgua[si];
        mapa.tile[di] = dados.tile[si];

        if (mapa.metaShaderRgba && mapa.metaShaderRgba.length >= (di + 1) * 4) {
          const p4 = di * 4;
          const bIdx = dados.bioma[si];
          const ta = dados.tipoAgua[si];
          const temp = dados.temperatura[si];
          const ehNeve = temp <= TEMP_MAX_NEVE ? 128 : 0;
          mapa.metaShaderRgba[p4] = (bIdx & 0x7f) | ehNeve;
          mapa.metaShaderRgba[p4 + 1] = clamp(Math.round(temp * 255), 0, 255);
          mapa.metaShaderRgba[p4 + 2] = bIdx === 5 || bIdx === 11 ? 255 : 0;
          mapa.metaShaderRgba[p4 + 3] =
            ta === AGUA_MAR
              ? 0
              : clamp(Math.round(((dados.lajes[si] * ALTURA_LAJE) / ELEV_MAX_META) * 254) + 1, 1, 255);
        }

        atualizados++;
      }
    }
  }

  return atualizados;
}

/**
 * Remove dos lotes de props da janela inicial todas as instâncias que caem dentro de chunks
 * já liberados para o streaming (evitando árvores/rochas/colisores fantasmas pré-aplanamento).
 */
export function filtrarLotesPropsForaChunks(
  lotesCena: ReadonlyArray<LotePropInstancias>,
  offsetCenaX: number,
  offsetCenaZ: number,
  chunksRemovidos: ReadonlySet<string>,
): LotePropInstancias[] {
  if (chunksRemovidos.size === 0) {
    return lotesCena.slice();
  }

  const saida: LotePropInstancias[] = [];
  for (let l = 0; l < lotesCena.length; l++) {
    const lote = lotesCena[l];
    const d = lote.dados;
    const mantidos: number[] = [];
    for (let i = 0; i < lote.quantidade; i++) {
      const o = i * 9;
      const mundoX = d[o] - offsetCenaX;
      const mundoZ = d[o + 2] - offsetCenaZ;
      const cx = Math.floor(mundoX / TAMANHO_CHUNK);
      const cz = Math.floor(mundoZ / TAMANHO_CHUNK);
      if (chunksRemovidos.has(`${cx},${cz}`)) continue;
      for (let k = 0; k < 9; k++) mantidos.push(d[o + k]);
    }
    if (mantidos.length > 0) {
      saida.push({
        tipo: lote.tipo,
        quantidade: mantidos.length / 9,
        dados: new Float32Array(mantidos),
      });
    }
  }
  return saida;
}

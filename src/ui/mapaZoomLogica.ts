/**
 * Zoom da janela do mapa expandido.
 *
 * O rótulo vai de 0% a 40%:
 * - 40% = maior aproximação permitida; corresponde ao antigo zoom mínimo (fator 0,4,
 *   que antes era exibido como "40%").
 * - 0% = maior afastamento; 5× mais afastado que 40% (fator 0,08 ≈ 0,336 px por bloco),
 *   sempre com escala > 0 (nunca divide por zero) e com a área explorada ainda visível.
 * Entre os dois a escala cresce de forma geométrica (multiplicativa) com a porcentagem,
 * então cada passo parece igual ao olho.
 */

export const ZOOM_MAPA_PCT_MIN = 0;
export const ZOOM_MAPA_PCT_MAX = 40;
/** Abre no maior nível de detalhe permitido (equivalente ao antigo mínimo de 40%). */
export const ZOOM_MAPA_PCT_PADRAO = 40;

/** Pixels por tile = PX_POR_TILE_BASE_MAPA × fator (mesma base usada antes). */
export const PX_POR_TILE_BASE_MAPA = 4.2;

/** Fator em 40%: antigo mínimo (0,4). */
export const FATOR_ZOOM_MAPA_EM_40 = 0.4;
/** Quantas vezes 0% é mais afastado que 40%. */
export const RAZAO_AFASTAMENTO_ZOOM_MAPA_EM_0 = 5;
/** Fator em 0%: 5× mais afastado que em 40%. */
export const FATOR_ZOOM_MAPA_EM_0 = FATOR_ZOOM_MAPA_EM_40 / RAZAO_AFASTAMENTO_ZOOM_MAPA_EM_0;

export const PASSO_ZOOM_MAPA_BOTAO = 4;
export const PASSO_ZOOM_MAPA_RODA = 2;

/** Limita a porcentagem ao intervalo [0, 40]; valores inválidos voltam ao padrão. */
export function limitarZoomMapaPct(pct: number): number {
  if (!Number.isFinite(pct)) return ZOOM_MAPA_PCT_PADRAO;
  return Math.min(ZOOM_MAPA_PCT_MAX, Math.max(ZOOM_MAPA_PCT_MIN, pct));
}

/** Converte a porcentagem exibida (0–40) no fator de escala interno (> 0). */
export function fatorZoomMapa(pct: number): number {
  const p = limitarZoomMapaPct(pct);
  const t = (p - ZOOM_MAPA_PCT_MIN) / (ZOOM_MAPA_PCT_MAX - ZOOM_MAPA_PCT_MIN);
  return FATOR_ZOOM_MAPA_EM_0 * Math.pow(FATOR_ZOOM_MAPA_EM_40 / FATOR_ZOOM_MAPA_EM_0, t);
}

/** Pixels por tile do mundo no mapa expandido para a porcentagem dada. */
export function pxPorTileMapa(pct: number): number {
  return PX_POR_TILE_BASE_MAPA * fatorZoomMapa(pct);
}

/** Avança (+) ou recua (−) o zoom em `passo` pontos percentuais, mantendo [0, 40]. */
export function passoZoomMapa(pct: number, direcao: 1 | -1, passo: number): number {
  return limitarZoomMapaPct(Math.round((limitarZoomMapaPct(pct) + direcao * passo) * 100) / 100);
}

/** Rótulo exibido, ex.: "0%", "20%", "40%". */
export function rotuloZoomMapa(pct: number): string {
  return `${Math.round(limitarZoomMapaPct(pct))}%`;
}

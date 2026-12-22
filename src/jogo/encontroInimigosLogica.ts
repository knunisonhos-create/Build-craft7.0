/**
 * Escalonamento da taxa de encontro com inimigos hostis conforme o tempo decorrido no mundo.
 *
 * - Primeiras 24 horas no mundo (Dia 1): taxa base atual, mais tranquila para o começo.
 * - A partir de 24 horas (Dia 2 em diante): encontros mais frequentes e mais hostis ativos.
 *
 * Funções puras, sem dependência de Three.js, para validação por testes unitários.
 */

/** Horas no mundo a partir das quais o jogo deixa de ser "Dia 1". */
export const HORAS_FIM_PRIMEIRO_DIA = 24;

/** Máximo de hostis ativos na região ao redor do jogador (base, Dia 1). */
export const MAX_HOSTIS_REGIAO_BASE = 10;
/** Chance, por tentativa do spawner, de permitir o surgimento de um hostil (base, Dia 1). */
export const CHANCE_PERMITIR_HOSTIL_BASE = 0.18;
/** Espera mínima entre grupos hostis após um surgir (base, Dia 1): 22–42 s. */
export const COOLDOWN_SPAWN_HOSTIL_MIN_BASE = 22;
export const COOLDOWN_SPAWN_HOSTIL_VAR_BASE = 20;
/** Espera mínima após a morte de um hostil (base, Dia 1): 32–58 s. */
export const COOLDOWN_MORTE_HOSTIL_MIN_BASE = 32;
export const COOLDOWN_MORTE_HOSTIL_VAR_BASE = 26;
/** Distância mínima entre hostis ao surgir (base, Dia 1). */
export const DIST_MIN_ENTRE_HOSTIS_BASE = 22;

/** Multiplicador da taxa de encontro após o primeiro dia. */
export const MULTIPLICADOR_ENCONTRO_APOS_DIA_1 = 1.75;

export interface ParametrosEncontroInimigos {
  /** 1 nas primeiras 24 h; maior depois. */
  multiplicador: number;
  maxHostisRegiao: number;
  chancePermitirHostil: number;
  cooldownSpawnMin: number;
  cooldownSpawnVar: number;
  cooldownMorteMin: number;
  cooldownMorteVar: number;
  distMinEntreHostis: number;
}

/** Normaliza horas decorridas inválidas para 0. */
export function normalizarHorasNoMundo(horasNoMundo: number): number {
  return Number.isFinite(horasNoMundo) && horasNoMundo > 0 ? horasNoMundo : 0;
}

/** Dia do mundo (1 = primeiras 24 h, 2 = 24–48 h, ...). */
export function obterDiaNoMundo(horasNoMundo: number): number {
  return Math.floor(normalizarHorasNoMundo(horasNoMundo) / HORAS_FIM_PRIMEIRO_DIA) + 1;
}

/** Multiplicador da taxa de encontro: 1 nas primeiras 24 h; 1.75 a partir de 24 h. */
export function obterMultiplicadorEncontroInimigos(horasNoMundo: number): number {
  return normalizarHorasNoMundo(horasNoMundo) >= HORAS_FIM_PRIMEIRO_DIA
    ? MULTIPLICADOR_ENCONTRO_APOS_DIA_1
    : 1;
}

/** Parâmetros efetivos do spawner de hostis para o tempo decorrido informado. */
export function obterParametrosEncontroInimigos(horasNoMundo: number): ParametrosEncontroInimigos {
  const multiplicador = obterMultiplicadorEncontroInimigos(horasNoMundo);
  return {
    multiplicador,
    maxHostisRegiao: Math.round(MAX_HOSTIS_REGIAO_BASE * Math.sqrt(multiplicador)),
    chancePermitirHostil: Math.min(0.95, CHANCE_PERMITIR_HOSTIL_BASE * multiplicador),
    cooldownSpawnMin: COOLDOWN_SPAWN_HOSTIL_MIN_BASE / multiplicador,
    cooldownSpawnVar: COOLDOWN_SPAWN_HOSTIL_VAR_BASE / multiplicador,
    cooldownMorteMin: COOLDOWN_MORTE_HOSTIL_MIN_BASE / multiplicador,
    cooldownMorteVar: COOLDOWN_MORTE_HOSTIL_VAR_BASE / multiplicador,
    distMinEntreHostis: DIST_MIN_ENTRE_HOSTIS_BASE / Math.sqrt(multiplicador),
  };
}

/**
 * Avanço (em horas de jogo) entre duas leituras do relógio 0–24.
 * Saltos para trás pequenos (ajuste manual do relógio) contam 0; saltos grandes
 * para trás são a virada da meia-noite.
 */
export function calcularAvancoHorasRelogio(horaAntes: number, horaDepois: number): number {
  if (!Number.isFinite(horaAntes) || !Number.isFinite(horaDepois)) return 0;
  let delta = horaDepois - horaAntes;
  if (delta < -12) delta += 24;
  return delta > 0 && delta < 12 ? delta : 0;
}

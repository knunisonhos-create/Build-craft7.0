/**
 * Sistema de sobrevivência (fome e sono) e utilitários de exploração do mapa:
 * - Fome drena de 100 até 0 em 24 horas de jogo (100/24 por hora).
 * - Sono drena de 100 até 0 em 48 horas de jogo (100/48 por hora).
 * - Comer enche a fome rapidamente.
 * - Dormir restaura o sono completamente para 100 e consome a fome normalmente pelas horas dormidas.
 * - Fome = 0 ou Sono = 0 NÃO mata o jogador: apenas zera a barra de energia travando todas as ações.
 */

export const HORAS_ZERAR_FOME = 24;
export const HORAS_ZERAR_SONO = 48;
export const TAXA_FOME_POR_HORA = 100 / HORAS_ZERAR_FOME;
export const TAXA_SONO_POR_HORA = 100 / HORAS_ZERAR_SONO;

export interface EstadoSobrevivencia {
  /** 100 = satisfeito, 0 = faminto (zera energia). */
  fome: number;
  /** 100 = descansado, 0 = exausto (zera energia). */
  sono: number;
}

export function criarEstadoSobrevivenciaInicial(): EstadoSobrevivencia {
  return { fome: 100, sono: 100 };
}

function limitar0a100(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Avança fome e sono proporcionalmente às horas de jogo transcorridas. */
export function avancarSobrevivencia(
  estado: EstadoSobrevivencia,
  deltaHorasJogo: number,
): EstadoSobrevivencia {
  if (!Number.isFinite(deltaHorasJogo) || deltaHorasJogo <= 0) return estado;
  return {
    fome: limitar0a100(estado.fome - deltaHorasJogo * TAXA_FOME_POR_HORA),
    sono: limitar0a100(estado.sono - deltaHorasJogo * TAXA_SONO_POR_HORA),
  };
}

/** Comer recupera fome rapidamente (com bônus generoso). */
export function aplicarComidaSobrevivencia(
  estado: EstadoSobrevivencia,
  fomeAlivioBase: number,
): EstadoSobrevivencia {
  const ganho = Math.max(10, Math.round(fomeAlivioBase * 1.45));
  return {
    fome: limitar0a100(estado.fome + ganho),
    sono: estado.sono,
  };
}

/** Dormir enche todo o sono (100%) e consome fome normalmente pelo tempo passado. */
export function aplicarSonoSobrevivencia(
  estado: EstadoSobrevivencia,
  horasDormidas: number,
): EstadoSobrevivencia {
  const horas = Math.max(0, Number.isFinite(horasDormidas) ? horasDormidas : 0);
  return {
    fome: limitar0a100(estado.fome - horas * TAXA_FOME_POR_HORA),
    sono: 100,
  };
}

/**
 * Soma combinada do que falta de fome + sono (0..200).
 * Aos 150% combinados faltando, a barrinha laranja ocupa 100% da barra de energia (energia máxima = 0).
 */
export const LIMITE_COMBINADO_FOME_SONO = 150;

export function calcularPenalidadeLaranjaSobrevivencia(estado: EstadoSobrevivencia): number {
  const faltaFome = 100 - limitar0a100(estado.fome);
  const faltaSono = 100 - limitar0a100(estado.sono);
  const combinado = faltaFome + faltaSono;
  return Math.min(1, Math.max(0, combinado / LIMITE_COMBINADO_FOME_SONO));
}

export function calcularEnergiaMaximaSobrevivencia(estado: EstadoSobrevivencia): number {
  const pen = calcularPenalidadeLaranjaSobrevivencia(estado);
  return Math.max(0, 100 * (1 - pen));
}

/** Retorna true quando a penalidade laranja atingiu 100% (energia máxima = 0). */
export function energiaTravadaPorSobrevivencia(estado: EstadoSobrevivencia): boolean {
  return calcularEnergiaMaximaSobrevivencia(estado) <= 0.001;
}

// === Mapa Interativo: Névoa de Guerra e Marcadores de Interesse ===

export type CategoriaMarcadorMapa = 'base' | 'minerio' | 'vila' | 'perigo' | 'custom';

export interface MarcadorMapa {
  id: string;
  nome: string;
  categoria: CategoriaMarcadorMapa;
  cor: string;
  mundoX: number;
  mundoZ: number;
}

/**
 * Raio de visão (em tiles) que revela o mapa ao redor do jogador.
 * Antes era 22 tiles; dobrado para 44 tiles a pedido do jogador.
 */
export const RAIO_REVELACAO_MAPA_BASE = 22;
export const RAIO_REVELACAO_MAPA = RAIO_REVELACAO_MAPA_BASE * 2;

/** Tamanho em tiles de cada célula de névoa de guerra explorada (4×4 tiles). */
export const TAMANHO_CELULA_NEVOA = 4;

export function chaveCelulaExplorada(mundoX: number, mundoZ: number): string {
  const cx = Math.floor(mundoX / TAMANHO_CELULA_NEVOA);
  const cz = Math.floor(mundoZ / TAMANHO_CELULA_NEVOA);
  return `${cx},${cz}`;
}

/** Marca todas as células dentro do raio de visão ao redor do jogador como exploradas. */
export function revelarAreaExplorada(
  exploradas: Set<string>,
  mundoX: number,
  mundoZ: number,
  raioTiles = RAIO_REVELACAO_MAPA,
): boolean {
  const rCel = Math.ceil(raioTiles / TAMANHO_CELULA_NEVOA);
  const cx0 = Math.floor(mundoX / TAMANHO_CELULA_NEVOA);
  const cz0 = Math.floor(mundoZ / TAMANHO_CELULA_NEVOA);
  const rSq = (raioTiles / TAMANHO_CELULA_NEVOA) ** 2;
  let adicionou = false;
  for (let dz = -rCel; dz <= rCel; dz++) {
    for (let dx = -rCel; dx <= rCel; dx++) {
      if (dx * dx + dz * dz > rSq) continue;
      const k = `${cx0 + dx},${cz0 + dz}`;
      if (!exploradas.has(k)) {
        exploradas.add(k);
        adicionou = true;
      }
    }
  }
  return adicionou;
}

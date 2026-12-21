/**
 * Regras puras para emissão de cachoeiras laterais e contenção de água
 * junto a margens secas de rios e lagos.
 */

/**
 * Quedas de até 4 lajes (1,00 bloco, idêntico ao LIMITE_RAMPA do terreno) formam rampas
 * inclinadas contínuas na água. Apenas quedas >= 5 lajes (≥ 1,25 bloco) emitem cachoeira vertical.
 */
export const LIMIAR_QUEDA_CACHOEIRA = 1.01;

/**
 * Uma face de cachoeira (cortina vertical + lábio de queda) só deve ser emitida
 * quando existe água mais baixa no tile vizinho acima do limiar de rampa (> 4 lajes).
 * Margens secas nunca recebem projeção de cachoeira lateral.
 */
export function deveEmitirCachoeiraLateral(
  vizinhoTemAgua: boolean,
  yAguaAtual: number,
  yAguaVizinho: number,
  limiar: number = LIMIAR_QUEDA_CACHOEIRA,
): boolean {
  if (!vizinhoTemAgua) return false;
  return yAguaAtual > yAguaVizinho + limiar;
}

/**
 * Código de shader da face lateral de um bloco 3D de água:
 * - 6: cachoeira vertical (somente queda água -> água)
 * - 7: parede lateral calma recuada (encostada em margem seca ou face comum)
 */
export function escolherCodigoFaceLateralAgua(
  vizinhoTemAgua: boolean,
  yAguaAtual: number,
  yAguaVizinho: number,
  limiar: number = LIMIAR_QUEDA_CACHOEIRA,
): 6 | 7 {
  return deveEmitirCachoeiraLateral(vizinhoTemAgua, yAguaAtual, yAguaVizinho, limiar) ? 6 : 7;
}

/**
 * Contém o nível da superfície de água doce (em lajes inteiras >= 1) para que
 * rios nunca fiquem suspensos acima de uma margem seca cardinal mais baixa.
 * Se não houver margem seca adjacente (minVizSeco <= 0 ou não finito), mantém o nível.
 */
export function conterNivelAguaPorMargem(
  aguaLaje: number,
  minVizSeco: number,
): number {
  if (aguaLaje <= 1) return Math.max(1, aguaLaje);
  if (!Number.isFinite(minVizSeco) || minVizSeco >= aguaLaje) return aguaLaje;
  return Math.max(1, minVizSeco);
}

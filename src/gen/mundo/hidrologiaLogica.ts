/**
 * Regras puras de hidrologia para manter córregos rasos (máx. 4 lajes abaixo da
 * superfície média local), impedir paredes d'água flutuando sobre lagos/rios e
 * traçar nascentes do ponto mais alto em direção aos relevos mais baixos
 * evitando escavações desnecessárias.
 */

export const MAX_PROF_RIO_LAJES = 4;
export const PROF_CORREGO_LAJES = 1;
export const PROF_LAGO_LAJES = 2;

export interface AvaliacaoPassoRio {
  valido: boolean;
  proxAgua: number;
  escavacao: number;
  score: number;
}

/**
 * Avalia um passo candidato de um rio vindo de nascente.
 * - Prefere fortemente os relevos mais baixos (fluxo natural descendente).
 * - Penaliza qualquer escavação necessária para atravessar pequenas elevações.
 * - Rejeita passos que exigiriam escavar mais que `maxProf` lajes abaixo do terreno.
 */
export function avaliarPassoRio(
  baseVizinho: number,
  curAgua: number,
  alinhamentoGrad: number,
  atracaoVale: number,
  jitter: number,
  maxProf: number = MAX_PROF_RIO_LAJES,
): AvaliacaoPassoRio {
  const aguaIdealTerreno = Math.max(1, baseVizinho - 1);
  // Evita ao máximo se aprofundar; só escava o mínimo necessário se o terreno subir levemente
  const escavacao = Math.max(0, baseVizinho - 1 - curAgua);
  if (escavacao > maxProf) {
    return {
      valido: false,
      proxAgua: curAgua,
      escavacao,
      score: Number.POSITIVE_INFINITY,
    };
  }

  const proxAgua = Math.min(curAgua, aguaIdealTerreno);
  // Busca sempre o menor relevo, penalizando fortemente quando precisaria escavar
  const score =
    baseVizinho +
    escavacao * 18.0 -
    alinhamentoGrad * 0.85 -
    atracaoVale * 3.0 +
    jitter;

  return {
    valido: true,
    proxAgua,
    escavacao,
    score,
  };
}

/**
 * Decide se um rio/corrente recém-gerado deve respeitar e mesclar-se à água já
 * existente no tile (evitando paredes/pontes de água acima de lagos ou valas
 * cortando o meio de uma lagoa plana).
 */
export function devePreservarLagoOuMarExistente(tipoExistente: number, tipoRio: number, tipoMar: number, tipoFoz: number, tipoLagoa: number, tipoOasis: number): boolean {
  return (
    tipoExistente === tipoMar ||
    tipoExistente === tipoFoz ||
    tipoExistente === tipoLagoa ||
    tipoExistente === tipoOasis ||
    tipoExistente === tipoRio
  );
}

/**
 * Garante que rios de encosta/corregos fiquem no máximo `maxProf` lajes abaixo
 * da altura do terreno local (ou da superfície média da região).
 */
export function calcularNivelRioShallow(
  lajesTerrenoRef: number,
  nivelAlvo: number,
  maxProf: number = MAX_PROF_RIO_LAJES,
): number {
  const teto = Math.max(1, lajesTerrenoRef - 1);
  const piso = Math.max(1, lajesTerrenoRef - maxProf);
  return Math.max(1, Math.min(teto, Math.max(piso, nivelAlvo)));
}

/**
 * Elimina qualquer coluna, ponte ou parede isolada de água que esteja acima de
 * todos os seus vizinhos de água (sem afetar cachoeiras reais, onde existe um
 * vizinho a montante >= `hAtual`).
 */
export function nivelSemPicoIsolado(hAtual: number, maxVizAgua: number, contVizAgua: number): number {
  if (contVizAgua >= 2 && maxVizAgua >= 0 && hAtual > maxVizAgua) {
    return maxVizAgua;
  }
  return hAtual;
}

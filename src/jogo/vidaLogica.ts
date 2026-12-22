/**
 * Sistema temporário de vida do jogador:
 * - 4 corações vermelhos em pixel 10×10 (cada coração = 10 pontos/colunas de vida).
 * - Dano < 10: remove pixels da direita para a esquerda no coração ativo (mais à direita vivo).
 * - Se um coração chegar a 0: explode permanentemente e não regenera mais.
 * - Dano > 10 em um único golpe: explode imediatamente o coração vivo mais à direita.
 * - Regeneração automática (lenta): corações vivos danificados (1..9) recuperam +1 pixel a cada
 *   INTERVALO_REGEN_VIDA_SEG segundos, e só depois de ATRASO_REGEN_VIDA_APOS_DANO_SEG segundos sem levar dano.
 * - Perder os 4 corações mata o jogador.
 */

export const TOTAL_CORACOES = 4;
export const VIDA_POR_CORACAO = 10;

export interface EventoExplosaoCoracao {
  id: number;
  indice: number;
}

export interface EstadoVida {
  coracoes: [number, number, number, number];
  explodido: [boolean, boolean, boolean, boolean];
  morto: boolean;
  seqExplosao: number;
  explosoes: EventoExplosaoCoracao[];
  seqDano: number;
  ultimoDanoValor: number;
  ultimoDanoFonte: string;
  /** Segundos desde o último dano recebido (conta o atraso antes de voltar a regenerar). */
  segundosSemDano: number;
  /** Segundos acumulados rumo ao próximo pixel de regeneração. */
  acumuloRegenSeg: number;
}

/** Regeneração passiva: +1 pixel por coração vivo danificado a cada 4 s (antes era +1 pixel por segundo). */
export const INTERVALO_REGEN_VIDA_SEG = 4;
/** Depois de levar dano, a regeneração passiva fica pausada por 6 s. */
export const ATRASO_REGEN_VIDA_APOS_DANO_SEG = 6;

export function criarEstadoVidaInicial(): EstadoVida {
  return {
    coracoes: [VIDA_POR_CORACAO, VIDA_POR_CORACAO, VIDA_POR_CORACAO, VIDA_POR_CORACAO],
    explodido: [false, false, false, false],
    morto: false,
    seqExplosao: 0,
    explosoes: [],
    seqDano: 0,
    ultimoDanoValor: 0,
    ultimoDanoFonte: '',
    segundosSemDano: ATRASO_REGEN_VIDA_APOS_DANO_SEG,
    acumuloRegenSeg: 0,
  };
}

export function contarCoracoesVivos(estado: EstadoVida): number {
  let total = 0;
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (!estado.explodido[i] && estado.coracoes[i] > 0) total++;
  }
  return total;
}

export function calcularVidaTotal(estado: EstadoVida): number {
  let soma = 0;
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (!estado.explodido[i]) soma += estado.coracoes[i];
  }
  return soma;
}

/**
 * Aplica um único golpe de dano ao estado de vida.
 */
export function aplicarDanoVida(estado: EstadoVida, dano: number, fonte = ''): EstadoVida {
  if (estado.morto || dano <= 0 || !Number.isFinite(dano)) {
    return estado;
  }

  const valor = Math.max(1, Math.round(dano));
  const coracoes: [number, number, number, number] = [...estado.coracoes];
  const explodido: [boolean, boolean, boolean, boolean] = [...estado.explodido];
  let seqExplosao = estado.seqExplosao;
  const novasExplosoes: EventoExplosaoCoracao[] = [];

  if (valor > VIDA_POR_CORACAO) {
    // Golpe > 10 explode imediatamente o coração vivo mais à direita
    for (let i = TOTAL_CORACOES - 1; i >= 0; i--) {
      if (!explodido[i]) {
        coracoes[i] = 0;
        explodido[i] = true;
        seqExplosao += 1;
        novasExplosoes.push({ id: seqExplosao, indice: i });
        break;
      }
    }
  } else {
    // Dano <= 10 come pixels da direita para a esquerda
    let restante = valor;
    for (let i = TOTAL_CORACOES - 1; i >= 0 && restante > 0; i--) {
      if (explodido[i]) continue;
      if (restante >= coracoes[i]) {
        restante -= coracoes[i];
        coracoes[i] = 0;
        explodido[i] = true;
        seqExplosao += 1;
        novasExplosoes.push({ id: seqExplosao, indice: i });
      } else {
        coracoes[i] -= restante;
        restante = 0;
      }
    }
  }

  const morto = explodido.every(Boolean);

  return {
    coracoes,
    explodido,
    morto,
    seqExplosao,
    explosoes: novasExplosoes.length > 0 ? novasExplosoes : [],
    seqDano: estado.seqDano + 1,
    ultimoDanoValor: valor,
    ultimoDanoFonte: fonte,
    // Levar dano reinicia o atraso e o progresso da regeneração
    segundosSemDano: 0,
    acumuloRegenSeg: 0,
  };
}

/**
 * Passo de 1 segundo da regeneração automática (lenta):
 * - Espera ATRASO_REGEN_VIDA_APOS_DANO_SEG segundos após o último dano.
 * - Depois disso, corações vivos danificados (1..9) recuperam +1 pixel a cada INTERVALO_REGEN_VIDA_SEG s.
 * - Corações explodidos nunca regeneram.
 */
export function regenerarVidaSegundo(estado: EstadoVida): EstadoVida {
  if (estado.morto) return estado;

  const semDanoAntes = estado.segundosSemDano ?? ATRASO_REGEN_VIDA_APOS_DANO_SEG;
  const segundosSemDano = Math.min(ATRASO_REGEN_VIDA_APOS_DANO_SEG, semDanoAntes + 1);

  let precisaRegen = false;
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (!estado.explodido[i] && estado.coracoes[i] > 0 && estado.coracoes[i] < VIDA_POR_CORACAO) {
      precisaRegen = true;
      break;
    }
  }

  if (!precisaRegen) {
    if (segundosSemDano === semDanoAntes && (estado.acumuloRegenSeg ?? 0) === 0) return estado;
    return { ...estado, segundosSemDano, acumuloRegenSeg: 0 };
  }

  if (segundosSemDano < ATRASO_REGEN_VIDA_APOS_DANO_SEG) {
    return { ...estado, segundosSemDano, acumuloRegenSeg: 0 };
  }

  const acumulo = (estado.acumuloRegenSeg ?? 0) + 1;
  if (acumulo < INTERVALO_REGEN_VIDA_SEG) {
    return { ...estado, segundosSemDano, acumuloRegenSeg: acumulo };
  }

  const coracoes: [number, number, number, number] = [...estado.coracoes];
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (!estado.explodido[i] && coracoes[i] > 0 && coracoes[i] < VIDA_POR_CORACAO) {
      coracoes[i] = Math.min(VIDA_POR_CORACAO, coracoes[i] + 1);
    }
  }

  return {
    ...estado,
    coracoes,
    segundosSemDano,
    acumuloRegenSeg: 0,
    explosoes: [],
  };
}

/**
 * Restaura 1 coração ao dormir: se houver coração explodido, recupera o mais à esquerda;
 * caso contrário, preenche o coração vivo mais danificado até 10/10.
 */
export function restaurarUmCoracao(estado: EstadoVida): EstadoVida {
  const coracoes: [number, number, number, number] = [...estado.coracoes];
  const explodido: [boolean, boolean, boolean, boolean] = [...estado.explodido];

  // Primeiro tenta restaurar 1 coração perdido/explodido (da esquerda para a direita)
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (explodido[i]) {
      explodido[i] = false;
      coracoes[i] = VIDA_POR_CORACAO;
      return {
        ...estado,
        coracoes,
        explodido,
        morto: false,
        explosoes: [],
      };
    }
  }

  // Senão, enche o coração vivo mais danificado
  let alvo = -1;
  let menor = VIDA_POR_CORACAO;
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (coracoes[i] < menor) {
      menor = coracoes[i];
      alvo = i;
    }
  }
  if (alvo >= 0) {
    coracoes[alvo] = VIDA_POR_CORACAO;
    return {
      ...estado,
      coracoes,
      explodido,
      morto: false,
      explosoes: [],
    };
  }

  return estado;
}


/** Altura mínima de queda (em tiles verticais) em que o jogador perde toda a energia (2 blocos = 8 tiles). */
export const ALTURA_QUEDA_ENERGIA_TILES = 8;

/** Altura mínima de queda (em tiles verticais) a partir da qual o jogador sofre dano de vida (3 blocos = 12 tiles). */
export const ALTURA_QUEDA_DANO_TILES = 12;

/** Alias legado mantido para compatibilidade. */
export const ALTURA_QUEDA_SEGURA_BLOCOS = ALTURA_QUEDA_DANO_TILES;

export interface ResultadoImpactoQueda {
  danoVida: number;
  zeraEnergia: boolean;
}

/**
 * Avalia o impacto de uma queda em tiles verticais (1 tile = ALTURA_LAJE = 0.25 u; 4 tiles = 1 bloco):
 * - Na água: 0 dano, 0 perda de energia.
 * - < 8 tiles (< 2 blocos): 0 dano, 0 perda de energia.
 * - 8 a < 12 tiles (2 a < 3 blocos): 0 dano de vida, mas zera toda a energia.
 * - >= 12 tiles (>= 3 blocos): dano progressivo de vida (~4,5 por tile a partir do 12º) + zera toda a energia.
 */
export function avaliarImpactoQueda(alturaQuedaTiles: number, naAgua: boolean): ResultadoImpactoQueda {
  if (naAgua || !Number.isFinite(alturaQuedaTiles) || alturaQuedaTiles < ALTURA_QUEDA_ENERGIA_TILES) {
    return { danoVida: 0, zeraEnergia: false };
  }
  if (alturaQuedaTiles < ALTURA_QUEDA_DANO_TILES) {
    return { danoVida: 0, zeraEnergia: true };
  }
  const danoVida = Math.max(1, Math.round((alturaQuedaTiles - (ALTURA_QUEDA_DANO_TILES - 1)) * 4.5));
  return { danoVida, zeraEnergia: true };
}

/**
 * Retorna apenas o dano de vida da queda (0 abaixo de 12 tiles ou na água).
 */
export function calcularDanoQueda(alturaQuedaTiles: number, naAgua: boolean): number {
  return avaliarImpactoQueda(alturaQuedaTiles, naAgua).danoVida;
}

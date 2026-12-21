/**
 * Sistema temporário de vida do jogador:
 * - 4 corações vermelhos em pixel 10×10 (cada coração = 10 pontos/colunas de vida).
 * - Dano < 10: remove pixels da direita para a esquerda no coração ativo (mais à direita vivo).
 * - Se um coração chegar a 0: explode permanentemente e não regenera mais.
 * - Dano > 10 em um único golpe: explode imediatamente o coração vivo mais à direita.
 * - Regeneração automática: corações vivos danificados (1..9) recuperam +1 pixel por segundo.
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
}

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
  };
}

/**
 * Regenera automaticamente +1 pixel por segundo em corações vivos danificados (1..9).
 * Corações explodidos nunca regeneram.
 */
export function regenerarVidaSegundo(estado: EstadoVida): EstadoVida {
  if (estado.morto) return estado;

  let mudou = false;
  const coracoes: [number, number, number, number] = [...estado.coracoes];
  for (let i = 0; i < TOTAL_CORACOES; i++) {
    if (!estado.explodido[i] && coracoes[i] > 0 && coracoes[i] < VIDA_POR_CORACAO) {
      coracoes[i] = Math.min(VIDA_POR_CORACAO, coracoes[i] + 1);
      mudou = true;
    }
  }

  if (!mudou) return estado;
  return {
    ...estado,
    coracoes,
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


/** Altura de queda (em blocos/tiles) a partir da qual o jogador começa a sofrer dano. */
export const ALTURA_QUEDA_SEGURA_BLOCOS = 3.5;

/**
 * Dano de queda: 0 até 3,5 blocos; acima disso cresce ~4,5 de vida por bloco extra.
 * Ex.: 5 blocos ≈ 7, 8 blocos ≈ 20, 12+ blocos é letal (40 de vida total).
 * Cair dentro d'água amortece a queda (0 de dano).
 */
export function calcularDanoQueda(alturaQuedaBlocos: number, naAgua: boolean): number {
  if (naAgua) return 0;
  if (!Number.isFinite(alturaQuedaBlocos) || alturaQuedaBlocos <= ALTURA_QUEDA_SEGURA_BLOCOS) return 0;
  return Math.max(1, Math.round((alturaQuedaBlocos - ALTURA_QUEDA_SEGURA_BLOCOS) * 4.5));
}

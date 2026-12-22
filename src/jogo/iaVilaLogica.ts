/**
 * Lógica pura do sistema de IA da Vila Nível 1 (5 casas, 10 moradores) e da Loja.
 *
 * Composição exata da Vila Nível 1 (10 moradores):
 *   - 1 Guarda Noturno (vigia a vila apenas à noite; descansa de dia)
 *   - 1 Vendedor (fica dentro da Loja atrás do balcão de dia; dorme à noite)
 *   - 2 Capinadores (andam pela vila procurando e arrancando grama dentro da área da vila)
 *   - 2 Agricultores (seguram enxada e trabalham uma horta retangular 4×7 ao lado da vila)
 *   - 1 Condutor de Gado (passeia ao redor da vila puxando vaca ou cavalo com corda no pescoço)
 *   - 1 Cuidador de Galinhas (joga sementes pelo chão com 2–3 galinhas seguindo)
 *   - 2 Moradores Livres (andam aleatoriamente pela vila e param de vez em quando)
 *
 * À noite (18:30–06:00), todos exceto o Guarda vão até a porta da sua casa e dormem lá dentro.
 */

import {
  CATALOGO_ITENS,
  adicionarItemNaMochila,
  removerItemDaMochila,
  contarItemNaMochila,
  calcularCapacidadeMochila,
  jogadorPossuiItem,
  type EstadoInventario,
  type TipoItemId,
} from './inventarioLogica';

export const NIVEL_VILA_INICIAL = 1;
export const CASAS_VILA_NIVEL_1 = 5;
export const MORADORES_VILA_NIVEL_1 = 10;

export const HORTA_COLUNAS = 4;
export const HORTA_LINHAS = 7;

/** Distância do centro da horta 4×7 ao centro da vila (poço). */
export const DIST_HORTA_CENTRO_VILA = 12.6;
/** Ângulo da horta em relação ao centro da vila (entre a Loja e a casa 1). */
export const ANGULO_HORTA_VILA = 0.35 + Math.PI / CASAS_VILA_NIVEL_1;

/**
 * Raio plano da vila: precisa cobrir a praça, as 5 casas e TODA a horta 4×7 (com estacas)
 * mais uma margem plana generosa (~3 tiles), tudo nivelado na altura do poço.
 */
export const RAIO_PLANO_VILA = (() => {
  const hx = Math.cos(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
  const hz = Math.sin(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
  const meiaX = HORTA_COLUNAS * 0.5 + 0.6;
  const meiaZ = HORTA_LINHAS * 0.5 + 0.6;
  let max = 14.0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      max = Math.max(max, Math.hypot(hx + sx * meiaX, hz + sz * meiaZ));
    }
  }
  return Math.ceil((max + 3.0) * 2) / 2;
})();

/** Raio plano do acampamento inicial (fogueira, baú, cama e margem). */
export const RAIO_PLANO_ACAMPAMENTO = 7.5;

/** Encaixa uma altura na grade de lajes de 0.25 usada pela malha do terreno. */
export function alturaNaLaje(altura: number): number {
  return Math.max(0.25, Math.round(altura * 4) / 4);
}

export type PapelMoradorVila =
  | 'guarda'
  | 'vendedor'
  | 'capinador'
  | 'agricultor'
  | 'condutor_animal'
  | 'cuidador_galinhas'
  | 'morador';

export interface DefinicaoMoradorVila {
  indice: number;
  papel: PapelMoradorVila;
  nomePapel: string;
  modelo: 'aldeao' | 'aldea' | 'guarda';
  /** Índice da casa (0..4; casa 0 é a Loja). */
  casaIdx: number;
  /** Animal acompanhante, quando houver. */
  animalCompanheiro?: 'vaca' | 'cavalo' | 'galinha';
  qtdCompanheiros?: number;
}

/**
 * Gera exatamente os 10 moradores de uma Vila Nível 1 (5 casas, 2 moradores por casa).
 */
export function criarMoradoresVilaNivel1(): DefinicaoMoradorVila[] {
  return [
    { indice: 0, papel: 'vendedor', nomePapel: 'Vendedor', modelo: 'aldeao', casaIdx: 0 },
    { indice: 1, papel: 'guarda', nomePapel: 'Guarda', modelo: 'guarda', casaIdx: 1 },
    { indice: 2, papel: 'capinador', nomePapel: 'Capinador', modelo: 'aldeao', casaIdx: 1 },
    { indice: 3, papel: 'capinador', nomePapel: 'Capinadora', modelo: 'aldea', casaIdx: 2 },
    { indice: 4, papel: 'agricultor', nomePapel: 'Agricultor', modelo: 'aldeao', casaIdx: 2 },
    { indice: 5, papel: 'agricultor', nomePapel: 'Agricultora', modelo: 'aldea', casaIdx: 3 },
    {
      indice: 6,
      papel: 'condutor_animal',
      nomePapel: 'Condutor',
      modelo: 'aldeao',
      casaIdx: 3,
      animalCompanheiro: 'vaca',
      qtdCompanheiros: 1,
    },
    {
      indice: 7,
      papel: 'cuidador_galinhas',
      nomePapel: 'Cuidadora de Galinhas',
      modelo: 'aldea',
      casaIdx: 4,
      animalCompanheiro: 'galinha',
      qtdCompanheiros: 3,
    },
    { indice: 8, papel: 'morador', nomePapel: 'Morador', modelo: 'aldeao', casaIdx: 4 },
    { indice: 9, papel: 'morador', nomePapel: 'Moradora', modelo: 'aldea', casaIdx: 0 },
  ];
}

/** Retorna true quando é noite na rotina da vila (18:30 até 06:00). */
export function ehNoiteVila(hora: number): boolean {
  const h = ((hora % 24) + 24) % 24;
  return h >= 18.5 || h < 6.0;
}

/**
 * Decide se o morador deve estar ativo no seu trabalho ou descansando/dormindo dentro da casa.
 * - Guarda: trabalha APENAS à noite; descansa durante o dia.
 * - Todos os outros moradores: trabalham durante o dia; entram nas casas e dormem à noite.
 */
export function avaliarRotinaMorador(papel: PapelMoradorVila, hora: number): 'ativo' | 'dormindo' {
  const noite = ehNoiteVila(hora);
  if (papel === 'guarda') {
    return noite ? 'ativo' : 'dormindo';
  }
  return noite ? 'dormindo' : 'ativo';
}

export interface CelulaHorta {
  col: number;
  lin: number;
  x: number;
  z: number;
}

/**
 * Gera as 28 células (4×7) da área de agricultura da vila centradas em (centroX, centroZ).
 */
export function gerarCelulasHorta4x7(
  centroX: number,
  centroZ: number,
  passo = 1.0,
): CelulaHorta[] {
  const celulas: CelulaHorta[] = [];
  const offX = ((HORTA_COLUNAS - 1) * passo) / 2;
  const offZ = ((HORTA_LINHAS - 1) * passo) / 2;
  for (let lin = 0; lin < HORTA_LINHAS; lin++) {
    for (let col = 0; col < HORTA_COLUNAS; col++) {
      celulas.push({
        col,
        lin,
        x: centroX + col * passo - offX,
        z: centroZ + lin * passo - offZ,
      });
    }
  }
  return celulas;
}

/**
 * Escolhe o ângulo (yaw em radianos, Three.js +Z = 0) mais livre para a porta de uma casa ou da Loja.
 * Testa primeiro o ângulo preferencial (voltado para a praça) e variações angulares; rejeita direções
 * com água ou degrau/bloco bloqueando a saída na frente da porta.
 */
export function escolherOrientacaoPortaLivre(
  casaX: number,
  casaZ: number,
  alturaCasa: number,
  angPreferencial: number,
  amostrarTerreno: (x: number, z: number) => { altura: number; bloqueado: boolean },
  distTeste = 2.6,
): number {
  const deslocamentos = [0, Math.PI / 3, -Math.PI / 3, (2 * Math.PI) / 3, -(2 * Math.PI) / 3, Math.PI];
  let melhorAng = angPreferencial;
  let melhorCusto = Infinity;

  for (let i = 0; i < deslocamentos.length; i++) {
    const ang = angPreferencial + deslocamentos[i];
    const fx = Math.sin(ang);
    const fz = Math.cos(ang);
    const p1 = amostrarTerreno(casaX + fx * distTeste, casaZ + fz * distTeste);
    const p2 = amostrarTerreno(casaX + fx * (distTeste + 1.1), casaZ + fz * (distTeste + 1.1));
    const desnivel = Math.max(Math.abs(p1.altura - alturaCasa), Math.abs(p2.altura - alturaCasa));
    const bloq = (p1.bloqueado ? 100 : 0) + (p2.bloqueado ? 60 : 0);
    // Pequena preferência por manter voltada para a praça quando o chão está livre e plano
    const custo = bloq + desnivel * 20 + i * 0.25;
    if (custo < melhorCusto) {
      melhorCusto = custo;
      melhorAng = ang;
    }
  }
  return melhorAng;
}

// ============================================================================
// LOJA DA VILA (COMPRA & VENDA COM MOEDAS)
// ============================================================================

export interface OfertaLojaVila {
  id: string;
  itemId: TipoItemId;
  quantidade: number;
  precoMoedas: number;
  categoriaLoja: 'bolsa' | 'ferramenta' | 'comida';
}

export const OFERTAS_LOJA_VILA: ReadonlyArray<OfertaLojaVila> = [
  { id: 'loja_bolsa_15', itemId: 'bolsa_mercador_15', quantidade: 1, precoMoedas: 85, categoriaLoja: 'bolsa' },
  { id: 'loja_machado_pedra', itemId: 'machado_pedra', quantidade: 1, precoMoedas: 16, categoriaLoja: 'ferramenta' },
  { id: 'loja_picareta_pedra', itemId: 'picareta_pedra', quantidade: 1, precoMoedas: 18, categoriaLoja: 'ferramenta' },
  { id: 'loja_martelo_pedra', itemId: 'martelo_pedra', quantidade: 1, precoMoedas: 18, categoriaLoja: 'ferramenta' },
  { id: 'loja_foice_pedra', itemId: 'foice_pedra', quantidade: 1, precoMoedas: 14, categoriaLoja: 'ferramenta' },
  { id: 'loja_pa_madeira', itemId: 'pa_madeira', quantidade: 1, precoMoedas: 12, categoriaLoja: 'ferramenta' },
  { id: 'loja_pao', itemId: 'pao', quantidade: 2, precoMoedas: 10, categoriaLoja: 'comida' },
  { id: 'loja_erva', itemId: 'erva_medicinal', quantidade: 2, precoMoedas: 12, categoriaLoja: 'comida' },
];

export function contarMoedas(inv: EstadoInventario): number {
  return contarItemNaMochila(inv, 'moeda');
}

export function calcularValorVendaItem(itemId: TipoItemId): number {
  if (itemId === 'moeda') return 0;
  const def = CATALOGO_ITENS[itemId];
  return Math.max(1, Math.round(def.valorBase * 0.7));
}

export interface ResultadoTransacaoLoja {
  sucesso: boolean;
  inventario: EstadoInventario;
  mensagem: string;
}

export function comprarItemLoja(
  inv: EstadoInventario,
  ofertaId: string,
): ResultadoTransacaoLoja {
  const oferta = OFERTAS_LOJA_VILA.find((o) => o.id === ofertaId);
  if (!oferta) {
    return { sucesso: false, inventario: inv, mensagem: 'Oferta não encontrada.' };
  }
  if (
    oferta.itemId === 'bolsa_mercador_15' &&
    (calcularCapacidadeMochila(inv).slotsMax >= 15 || jogadorPossuiItem(inv, 'bolsa_mercador_15'))
  ) {
    return {
      sucesso: false,
      inventario: inv,
      mensagem: 'Você já tem até 15 slots na mochila: a Bolsa da Loja não é necessária.',
    };
  }
  const moedas = contarMoedas(inv);
  if (moedas < oferta.precoMoedas) {
    return {
      sucesso: false,
      inventario: inv,
      mensagem: `Moedas insuficientes (precisa de ${oferta.precoMoedas}, você tem ${moedas}).`,
    };
  }
  const semMoedas = removerItemDaMochila(inv, 'moeda', oferta.precoMoedas);
  if (!semMoedas.ok) {
    return { sucesso: false, inventario: inv, mensagem: 'Moedas insuficientes.' };
  }
  const resAdd = adicionarItemNaMochila(semMoedas.inv, oferta.itemId, oferta.quantidade);
  if (resAdd.adicionados < oferta.quantidade) {
    return { sucesso: false, inventario: inv, mensagem: 'Mochila cheia para receber o item.' };
  }
  const nomeItem = CATALOGO_ITENS[oferta.itemId].nome;
  return {
    sucesso: true,
    inventario: resAdd.inv,
    mensagem: `Comprou ${oferta.quantidade}× ${nomeItem} por ${oferta.precoMoedas} moedas!`,
  };
}

export function venderItemLoja(
  inv: EstadoInventario,
  slotIdx: number,
  quantidade = 1,
): ResultadoTransacaoLoja {
  const slot = inv.mochila[slotIdx];
  if (!slot || quantidade <= 0) {
    return { sucesso: false, inventario: inv, mensagem: 'Nenhum item selecionado.' };
  }
  if (slot.itemId === 'moeda') {
    return { sucesso: false, inventario: inv, mensagem: 'Não é possível vender moedas.' };
  }
  const qtdVenda = Math.min(slot.quantidade, Math.max(1, Math.floor(quantidade)));
  const valorUnit = calcularValorVendaItem(slot.itemId);
  const totalMoedas = valorUnit * qtdVenda;

  const novaMochila = inv.mochila.map((s, idx) => {
    if (idx !== slotIdx || !s) return s;
    const rest = s.quantidade - qtdVenda;
    return rest > 0 ? { ...s, quantidade: rest } : null;
  });
  const invPosRemocao: EstadoInventario = { ...inv, mochila: novaMochila };
  const resMoeda = adicionarItemNaMochila(invPosRemocao, 'moeda', totalMoedas);
  if (resMoeda.adicionados < totalMoedas) {
    return { sucesso: false, inventario: inv, mensagem: 'Sem espaço na mochila para receber moedas.' };
  }
  const nomeItem = CATALOGO_ITENS[slot.itemId].nome;
  return {
    sucesso: true,
    inventario: resMoeda.inv,
    mensagem: `Vendeu ${qtdVenda}× ${nomeItem} por ${totalMoedas} moedas!`,
  };
}

// ---------------------------------------------------------------------------
// Capinadores da vila: escolha de tufos alcançáveis e pontos de patrulha livres
// ---------------------------------------------------------------------------

/** Raio do cilindro de colisão do poço central da vila. */
export const RAIO_COLISAO_POCO_VILA = 1.15;
/** Raio do corpo de um aldeão (calcularRaioCorpo para aldeao/aldea). */
export const RAIO_CORPO_ALDEAO_VILA = 0.45;

/**
 * Distância mínima do centro do poço para um tufo ser alcançável pelo capinador:
 * poço (1.15) + corpo do aldeão (~0.45) + alcance de arrancar (0.75) + folga.
 */
export const DIST_MIN_TUFO_POCO = RAIO_COLISAO_POCO_VILA + RAIO_CORPO_ALDEAO_VILA + 0.75 + 0.2;

export interface LayoutCapinaVila {
  centroX: number;
  centroZ: number;
  raio: number;
  casas: ReadonlyArray<{ x: number; z: number; ehLoja: boolean }>;
  celulasHorta: ReadonlyArray<{ x: number; z: number }>;
}

export interface PontoCapina {
  x: number;
  z: number;
}

/** Retorna true se um capinador consegue chegar perto o bastante do ponto (x, z) sem esbarrar em poço/casas/horta. */
export function pontoCapinaAlcancavel(layout: LayoutCapinaVila, x: number, z: number, alcance = 0.75): boolean {
  const dCentro = Math.hypot(x - layout.centroX, z - layout.centroZ);
  if (dCentro > layout.raio + 1.0) return false;
  if (dCentro < RAIO_COLISAO_POCO_VILA + RAIO_CORPO_ALDEAO_VILA + alcance + 0.2) return false;
  for (const casa of layout.casas) {
    const raioCasa = casa.ehLoja ? 2.2 : 2.38;
    if (Math.hypot(x - casa.x, z - casa.z) < raioCasa + RAIO_CORPO_ALDEAO_VILA + alcance - 0.1) return false;
  }
  for (const c of layout.celulasHorta) {
    if (Math.abs(x - c.x) <= 0.5 + 0.8 && Math.abs(z - c.z) <= 0.5 + 0.8) return false;
  }
  return true;
}

/**
 * Escolhe o tufo alcançável mais próximo do capinador, ignorando tufos reservados pelo outro
 * capinador e tufos temporariamente bloqueados (lista negra).
 */
export function escolherTufoCapinador<T extends { id: number; x: number; z: number }>(
  layout: LayoutCapinaVila,
  tufos: ReadonlyArray<T>,
  deX: number,
  deZ: number,
  reservados: ReadonlySet<number>,
  ignorados: ReadonlySet<number>,
): T | null {
  let melhor: T | null = null;
  let melhorD = Infinity;
  for (const t of tufos) {
    if (reservados.has(t.id) || ignorados.has(t.id)) continue;
    if (!pontoCapinaAlcancavel(layout, t.x, t.z)) continue;
    const d = Math.hypot(t.x - deX, t.z - deZ);
    if (d < melhorD) {
      melhorD = d;
      melhor = t;
    }
  }
  return melhor;
}

/**
 * Pontos de patrulha dos capinadores quando não há mato: anel livre entre o poço e as casas
 * (raio ~4.3) e passagens entre as casas (raio ~5.6 nos vãos). Nunca o centro (poço).
 */
export function gerarPontosPatrulhaCapinador(layout: LayoutCapinaVila): PontoCapina[] {
  const pontos: PontoCapina[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + 0.2;
    for (const r of [3.6, 4.3, 5.6]) {
      const x = layout.centroX + Math.cos(ang) * r;
      const z = layout.centroZ + Math.sin(ang) * r;
      if (pontoCapinaAlcancavel(layout, x, z, 0.5)) {
        pontos.push({ x, z });
        break;
      }
    }
  }
  return pontos;
}

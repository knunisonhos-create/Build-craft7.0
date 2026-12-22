import { aplicarComidaSobrevivencia, calcularEnergiaMaximaSobrevivencia } from './sobrevivenciaLogica';
/**
 * Sistema de inventário, equipamentos, atributos do jogador, baú e itens de construção.
 *
 * Limites por slot:
 *   - consumivel: até 20 por slot
 *   - recurso / construcao: até 99 por slot
 *   - equipamento: apenas 1 por slot
 * Peso total = soma de (peso * quantidade) de cada slot + equipamentos equipados.
 */

import { calcularVidaTotal, type EstadoVida } from './vidaLogica';

export type CategoriaItem = 'consumivel' | 'recurso' | 'equipamento' | 'construcao';

export type CategoriaEconomia =
  | 'madeira'
  | 'pedra'
  | 'minerio'
  | 'alimento'
  | 'couro_fibra'
  | 'ferramenta'
  | 'arma'
  | 'equipamento'
  | 'construcao';

export const LABEL_CATEGORIA_ECONOMIA: Record<CategoriaEconomia, string> = {
  madeira: 'Madeira',
  pedra: 'Pedra',
  minerio: 'Minério',
  alimento: 'Alimento',
  couro_fibra: 'Couro & Fibra',
  ferramenta: 'Ferramenta',
  arma: 'Arma',
  equipamento: 'Equipamento',
  construcao: 'Construção',
};

export type TipoFerramentaColeta = 'machado' | 'picareta' | 'martelo' | 'foice' | 'pa';

export type SlotEquipamentoId =
  | 'elmo'
  | 'adorno'
  | 'armadura'
  | 'botas'
  | 'arma'
  | 'escudo'
  | 'mochila';

export type AplicacaoId =
  | 'ataque'
  | 'coleta_madeira'
  | 'coleta_minerio'
  | 'coleta_fibra'
  | 'coleta_terra'
  | 'fogo'
  | 'forja'
  | 'alcance';

export const LABEL_APLICACAO: Record<AplicacaoId, string> = {
  ataque: 'Ataque',
  coleta_madeira: 'Coleta de madeira',
  coleta_minerio: 'Coleta de minério',
  coleta_fibra: 'Coleta de fibra',
  coleta_terra: 'Coleta de terra',
  fogo: 'Acender fogo',
  forja: 'Forja',
  alcance: 'Alcance',
};

export interface AplicacaoItem {
  tipo: AplicacaoId;
  nivel: number;
}

export type TipoItemId =
  | 'pao'
  | 'semente'
  | 'fibra_grama'
  | 'muda_arvore'
  | 'terra_seca'
  | 'pedra'
  | 'madeira'
  | 'carne_crua'
  | 'couro'
  | 'pena'
  | 'osso'
  | 'essencia_sombria'
  | 'adaga'
  | 'adaga_ferro'
  | 'espada'
  | 'espada_ferro'
  | 'machado_pedra'
  | 'pa_madeira'
  | 'pederneira_pedra'
  | 'martelo_pedra'
  | 'martelo_ferro'
  | 'foice_ferro'
  | 'lanca_madeira'
  | 'lanca_militar'
  | 'arco_simples'
  | 'arco_ferro'
  | 'elmo_couro'
  | 'armadura_couro'
  | 'botas_couro'
  | 'escudo_madeira'
  | 'amuleto'
  | 'mochila_simples'
  | 'forno_tijolos'
  | 'tijolo_argila'
  | 'tijolo_barro'
  | 'bloco_pedra'
  | 'tabua_madeira'
  | 'escada_madeira_amarrada'
  | 'madeira_nobre'
  | 'resina'
  | 'silex'
  | 'carvao'
  | 'minerio_cobre'
  | 'barra_cobre'
  | 'minerio_ferro'
  | 'barra_ferro'
  | 'erva_medicinal'
  | 'picareta_pedra'
  | 'picareta_cobre'
  | 'picareta_ferro'
  | 'machado_cobre'
  | 'machado_ferro'
  | 'martelo_cobre'
  | 'foice_pedra'
  | 'foice_cobre'
  | 'espada_cobre'
  | 'lanca_cobre'
  | 'forja_cobre'
  | 'forja_ferro'
  | 'minerio_prata'
  | 'barra_prata'
  | 'minerio_ouro'
  | 'barra_ouro'
  | 'mesa_artesanato'
  | 'bolsa_fibra'
  | 'bolsa_couro'
  | 'mochila_aventureiro'
  | 'mochila_expedicao'
  | 'flecha'
  | 'moeda'
  | 'bolsa_mercador_15'
  | 'cogumelo'
  | 'amora_roxa'
  | 'tigela_madeira'
  | 'odre_couro'
  | 'bancada_culinaria'
  | 'sopa_cogumelo_roxa'
  | 'forno_tijolos_profissional'
  | 'tocha_improvisada';

export type TipoBlocoConstrucao =
  | 'tijolo_argila'
  | 'tijolo_barro'
  | 'bloco_pedra'
  | 'tabua_madeira'
  | 'escada_madeira_amarrada';

/** Estações/bancadas que precisam ser posicionadas no mundo pelo modo construção. */
export type TipoEstacaoPosicionavel =
  | 'forno_tijolos'
  | 'forja_cobre'
  | 'forja_ferro'
  | 'mesa_artesanato'
  | 'bancada_culinaria'
  | 'forno_tijolos_profissional';

/** Qualquer item que pode ser equipado no atalho de construção e posicionado pelo modo construção (tecla C). */
export type TipoItemConstrucao = TipoBlocoConstrucao | TipoEstacaoPosicionavel;

export const ITENS_POSICIONAVEIS_CONSTRUCAO: readonly TipoItemConstrucao[] = [
  'tijolo_argila',
  'tijolo_barro',
  'bloco_pedra',
  'tabua_madeira',
  'escada_madeira_amarrada',
  'forno_tijolos',
  'forja_cobre',
  'forja_ferro',
  'mesa_artesanato',
  'bancada_culinaria',
  'forno_tijolos_profissional',
];

export const ESTACOES_POSICIONAVEIS_CONSTRUCAO: readonly TipoEstacaoPosicionavel[] = [
  'forno_tijolos',
  'forja_cobre',
  'forja_ferro',
  'mesa_artesanato',
  'bancada_culinaria',
  'forno_tijolos_profissional',
];

export function ehItemPosicionavelConstrucao(id: TipoItemId | null | undefined): id is TipoItemConstrucao {
  return !!id && (ITENS_POSICIONAVEIS_CONSTRUCAO as readonly string[]).includes(id);
}

export function ehEstacaoPosicionavel(id: TipoItemId | null | undefined): id is TipoEstacaoPosicionavel {
  return !!id && (ESTACOES_POSICIONAVEIS_CONSTRUCAO as readonly string[]).includes(id);
}

export type BarraConstrucao = [
  TipoItemConstrucao | null,
  TipoItemConstrucao | null,
  TipoItemConstrucao | null,
  TipoItemConstrucao | null,
  TipoItemConstrucao | null,
];
export type IndiceConstrucao = 0 | 1 | 2 | 3 | 4;

export interface DefinicaoItem {
  id: TipoItemId;
  nome: string;
  categoria: CategoriaItem;
  categoriaEconomia: CategoriaEconomia;
  valorBase: number;
  tipoFerramenta?: TipoFerramentaColeta;
  tierFerramenta?: 1 | 2 | 3;
  multiplicadorColeta?: number;
  peso: number;
  maxStack: number;
  cor: string;
  descricao: string;
  material?: string;
  durabilidadeMax?: number;
  aplicacoes?: AplicacaoItem[];
  /** Controle interno de coleta (nunca exibir ao jogador). 1 = coletável com as mãos vazias. */
  nivelColeta?: number;
  slotEquip?: SlotEquipamentoId;
  danoBonus?: number;
  protecaoBonus?: number;
  slotsBonus?: number;
  /** Capacidade TOTAL de slots da mochila com esta bolsa equipada (ex.: 15 = até 15 slots, não +15). */
  slotsTotal?: number;
  cargaBonus?: number;
  fomeAlivio?: number;
  energiaRestaura?: number;
  vidaRestaura?: number;
}

export interface SlotInventario {
  itemId: TipoItemId;
  quantidade: number;
  durabilidade?: number;
}

export interface EstadoInventario {
  mochila: Array<SlotInventario | null>;
  equipados: Record<SlotEquipamentoId, TipoItemId | null>;
  durabilidadesEquip: Record<SlotEquipamentoId, number | null>;
  armasAB: [TipoItemId | null, TipoItemId | null];
  armasABDur: [number | null, number | null];
  armaAtivaIdx: 0 | 1;
  consumiveisBarra: [TipoItemId | null, TipoItemId | null, TipoItemId | null, TipoItemId | null];
  consumivelAtivoIdx: 0 | 1 | 2 | 3;
  /** Atalhos do modo construção (tecla C): só itens equipados pelo jogador; começa vazio. */
  construcaoBarra: BarraConstrucao;
  construcaoAtivaIdx: IndiceConstrucao;
  fome: number;
  sono: number;
}

export interface AtributosJogador {
  vidaTotal: number;
  vidaMax: number;
  dano: number;
  estaminaBase: number;
  estaminaMax: number;
  fome: number;
  sono: number;
  protecao: number;
  cargaAtual: number;
  cargaMax: number;
  slotsUsados: number;
  slotsMax: number;
}

export const SLOTS_MOCHILA_PADRAO = 10;
export const SLOTS_BAU_TESTE = 16;
export const CARGA_MAX_PADRAO = 40;

export const CATALOGO_ITENS: Record<TipoItemId, DefinicaoItem> = {
  pao: {
    id: 'pao',
    nome: 'Pão',
    categoria: 'consumivel',
    categoriaEconomia: 'alimento',
    valorBase: 6,
    peso: 0.3,
    maxStack: 20,
    cor: '#d89b48',
    descricao: 'Alivia a fome (-35), recupera energia (+20) e 3 px de vida.',
    fomeAlivio: 35,
    energiaRestaura: 20,
    vidaRestaura: 3,
  },
  semente: {
    id: 'semente',
    nome: 'Sementes',
    categoria: 'recurso',
    categoriaEconomia: 'alimento',
    valorBase: 2,
    peso: 0.1,
    maxStack: 99,
    cor: '#9fb85f',
    descricao: 'Pequenas sementes silvestres.',
    nivelColeta: 1,
  },
  fibra_grama: {
    id: 'fibra_grama',
    nome: 'Fibra de grama',
    categoria: 'recurso',
    categoriaEconomia: 'couro_fibra',
    valorBase: 2,
    peso: 0.2,
    maxStack: 99,
    cor: '#6fa44c',
    descricao: 'Fibras vegetais usadas em amarrações.',
    nivelColeta: 1,
  },
  muda_arvore: {
    id: 'muda_arvore',
    nome: 'Muda de árvore',
    categoria: 'recurso',
    categoriaEconomia: 'madeira',
    valorBase: 4,
    peso: 0.2,
    maxStack: 99,
    cor: '#5a9b43',
    descricao: 'Pequena muda vegetal obtida ao coletar grama.',
    nivelColeta: 1,
  },
  terra_seca: {
    id: 'terra_seca',
    nome: 'Terra seca',
    categoria: 'recurso',
    categoriaEconomia: 'pedra',
    valorBase: 1,
    peso: 0.5,
    maxStack: 99,
    cor: '#9c714a',
    descricao: 'Recurso de fabricação. 4 un. de terra seca são usadas para fabricar 1 tijolo de argila no forno simples.',
  },
  pedra: {
    id: 'pedra',
    nome: 'Pedra',
    categoria: 'recurso',
    categoriaEconomia: 'pedra',
    valorBase: 2,
    peso: 0.2,
    maxStack: 99,
    cor: '#8c9096',
    descricao: 'Pedras e pedregulhos coletados do chão. Usada em ferramentas e fornos.',
    nivelColeta: 1,
  },
  madeira: {
    id: 'madeira',
    nome: 'Madeira',
    categoria: 'recurso',
    categoriaEconomia: 'madeira',
    valorBase: 3,
    peso: 0.2,
    maxStack: 99,
    cor: '#8c5f38',
    descricao: 'Madeira e gravetos coletados do chão. Usada em ferramentas, construções e combustível do forno.',
    nivelColeta: 1,
  },
  carne_crua: {
    id: 'carne_crua',
    nome: 'Carne crua',
    categoria: 'recurso',
    categoriaEconomia: 'alimento',
    valorBase: 8,
    peso: 0.4,
    maxStack: 99,
    cor: '#c85a4c',
    descricao: 'Carne obtida ao caçar animais.',
  },
  couro: {
    id: 'couro',
    nome: 'Couro',
    categoria: 'recurso',
    categoriaEconomia: 'couro_fibra',
    valorBase: 9,
    peso: 0.3,
    maxStack: 99,
    cor: '#8b5a34',
    descricao: 'Couro resistente obtido de animais e feras.',
  },
  pena: {
    id: 'pena',
    nome: 'Pena',
    categoria: 'recurso',
    categoriaEconomia: 'couro_fibra',
    valorBase: 4,
    peso: 0.05,
    maxStack: 99,
    cor: '#e8e4da',
    descricao: 'Pena leve obtida de aves.',
  },
  osso: {
    id: 'osso',
    nome: 'Osso',
    categoria: 'recurso',
    categoriaEconomia: 'couro_fibra',
    valorBase: 5,
    peso: 0.25,
    maxStack: 99,
    cor: '#dfd9c8',
    descricao: 'Osso obtido de monstros e feras.',
  },
  essencia_sombria: {
    id: 'essencia_sombria',
    nome: 'Essência sombria',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 35,
    peso: 0.2,
    maxStack: 99,
    cor: '#6f58b8',
    descricao: 'Material místico deixado por monstros derrotados.',
  },
  adaga: {
    id: 'adaga',
    nome: 'Adaga',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 18,
    peso: 1.0,
    maxStack: 1,
    cor: '#b6c2cf',
    material: 'Ferro',
    durabilidadeMax: 160,
    aplicacoes: [{ tipo: 'ataque', nivel: 5 }],
    descricao: 'Arma leve de corte rápido.',
    slotEquip: 'arma',
    danoBonus: 4,
  },
  adaga_ferro: {
    id: 'adaga_ferro',
    nome: 'Adaga de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 68,
    peso: 1.0,
    maxStack: 1,
    cor: '#b8c3d0',
    material: 'Ferro',
    durabilidadeMax: 180,
    aplicacoes: [
      { tipo: 'ataque', nivel: 7 },
      { tipo: 'coleta_fibra', nivel: 3 },
    ],
    descricao: 'Adaga simples de ferro com guarda e cabo de couro.',
    slotEquip: 'arma',
    danoBonus: 6,
  },
  espada: {
    id: 'espada',
    nome: 'Espada',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 24,
    peso: 3.0,
    maxStack: 1,
    cor: '#dce4ec',
    material: 'Ferro',
    durabilidadeMax: 180,
    aplicacoes: [{ tipo: 'ataque', nivel: 9 }],
    descricao: 'Arma medieval (+8 dano).',
    slotEquip: 'arma',
    danoBonus: 8,
  },
  espada_ferro: {
    id: 'espada_ferro',
    nome: 'Espada de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 110,
    peso: 5.0,
    maxStack: 1,
    cor: '#d5dde7',
    material: 'Ferro',
    durabilidadeMax: 200,
    aplicacoes: [
      { tipo: 'ataque', nivel: 15 },
      { tipo: 'coleta_madeira', nivel: 4 },
    ],
    descricao: 'Lâmina longa de dois gumes forjada em ferro.',
    slotEquip: 'arma',
    danoBonus: 14,
  },
  machado_pedra: {
    id: 'machado_pedra',
    nome: 'Machado de pedra',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 16,
    tipoFerramenta: 'machado',
    tierFerramenta: 1,
    multiplicadorColeta: 1,
    peso: 3.0,
    maxStack: 1,
    cor: '#8e908c',
    material: 'Pedra',
    durabilidadeMax: 100,
    aplicacoes: [
      { tipo: 'ataque', nivel: 4 },
      { tipo: 'coleta_madeira', nivel: 4 },
    ],
    descricao: 'Machado lascado amarrado com fibra de grama.',
    slotEquip: 'arma',
    danoBonus: 3,
  },
  pa_madeira: {
    id: 'pa_madeira',
    nome: 'Pá de madeira',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 12,
    tipoFerramenta: 'pa',
    tierFerramenta: 1,
    multiplicadorColeta: 1,
    peso: 1.5,
    maxStack: 1,
    cor: '#a87c4a',
    material: 'Madeira',
    durabilidadeMax: 45,
    aplicacoes: [
      { tipo: 'coleta_terra', nivel: 4 },
      { tipo: 'ataque', nivel: 2 },
    ],
    descricao: 'Pá simples de madeira. Aponte para um chão de terra e clique para coletar terra seca.',
    slotEquip: 'arma',
    danoBonus: 2,
  },
  pederneira_pedra: {
    id: 'pederneira_pedra',
    nome: 'Pederneira de pedra',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 10,
    peso: 0.5,
    maxStack: 1,
    cor: '#6e737b',
    material: 'Pedra',
    durabilidadeMax: 60,
    aplicacoes: [{ tipo: 'fogo', nivel: 3 }],
    descricao: 'Produz faíscas para acender fogueiras e o forno de tijolos simples.',
    slotEquip: 'arma',
    danoBonus: 1,
  },
  martelo_pedra: {
    id: 'martelo_pedra',
    nome: 'Martelo simples',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 18,
    tipoFerramenta: 'martelo',
    tierFerramenta: 1,
    multiplicadorColeta: 1,
    peso: 3.0,
    maxStack: 1,
    cor: '#7f8389',
    material: 'Ferro leve',
    durabilidadeMax: 100,
    aplicacoes: [
      { tipo: 'ataque', nivel: 3 },
      { tipo: 'coleta_minerio', nivel: 4 },
      { tipo: 'forja', nivel: 1 },
    ],
    descricao: 'Martelo de ferro simples para mineração e forja inicial.',
    slotEquip: 'arma',
    danoBonus: 2,
  },
  martelo_ferro: {
    id: 'martelo_ferro',
    nome: 'Martelo de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 96,
    tipoFerramenta: 'martelo',
    tierFerramenta: 3,
    multiplicadorColeta: 3,
    peso: 4.0,
    maxStack: 1,
    cor: '#a7b0bb',
    material: 'Ferro',
    durabilidadeMax: 200,
    aplicacoes: [
      { tipo: 'ataque', nivel: 8 },
      { tipo: 'coleta_minerio', nivel: 10 },
      { tipo: 'forja', nivel: 10 },
    ],
    descricao: 'Martelo de ferro pesado, ideal para mineração e forja.',
    slotEquip: 'arma',
    danoBonus: 7,
  },
  foice_ferro: {
    id: 'foice_ferro',
    nome: 'Foice de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 88,
    tipoFerramenta: 'foice',
    tierFerramenta: 3,
    multiplicadorColeta: 3,
    peso: 2.5,
    maxStack: 1,
    cor: '#9fa8b4',
    material: 'Ferro',
    durabilidadeMax: 180,
    aplicacoes: [
      { tipo: 'ataque', nivel: 9 },
      { tipo: 'coleta_fibra', nivel: 10 },
    ],
    descricao: 'Lâmina curva de ferro para ceifar fibras e combater.',
    slotEquip: 'arma',
    danoBonus: 8,
  },
  lanca_madeira: {
    id: 'lanca_madeira',
    nome: 'Lança de madeira',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 16,
    peso: 2.0,
    maxStack: 1,
    cor: '#9c7144',
    material: 'Madeira',
    durabilidadeMax: 45,
    aplicacoes: [
      { tipo: 'ataque', nivel: 7 },
      { tipo: 'alcance', nivel: 3 },
    ],
    descricao: 'Haste simples com ponta endurecida no fogo.',
    slotEquip: 'arma',
    danoBonus: 6,
  },
  lanca_militar: {
    id: 'lanca_militar',
    nome: 'Lança militar',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 115,
    peso: 4.5,
    maxStack: 1,
    cor: '#c63b34',
    material: 'Ferro',
    durabilidadeMax: 220,
    aplicacoes: [
      { tipo: 'ataque', nivel: 16 },
      { tipo: 'alcance', nivel: 4 },
    ],
    descricao: 'Lança de guarda com ponta de aço e anel vermelho.',
    slotEquip: 'arma',
    danoBonus: 15,
  },
  arco_simples: {
    id: 'arco_simples',
    nome: 'Arco simples',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 20,
    peso: 1.5,
    maxStack: 1,
    cor: '#9e6b38',
    material: 'Madeira',
    durabilidadeMax: 50,
    aplicacoes: [
      { tipo: 'ataque', nivel: 6 },
      { tipo: 'alcance', nivel: 6 },
    ],
    descricao: 'Arco leve de madeira com flechas simples.',
    slotEquip: 'arma',
    danoBonus: 5,
  },
  arco_ferro: {
    id: 'arco_ferro',
    nome: 'Arco reforçado',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 98,
    peso: 2.2,
    maxStack: 1,
    cor: '#7d502d',
    material: 'Madeira e ferro',
    durabilidadeMax: 140,
    aplicacoes: [
      { tipo: 'ataque', nivel: 12 },
      { tipo: 'alcance', nivel: 10 },
    ],
    descricao: 'Arco com empunhadura de couro e flechas de ferro.',
    slotEquip: 'arma',
    danoBonus: 11,
  },
  elmo_couro: {
    id: 'elmo_couro',
    nome: 'Elmo de couro',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 28,
    peso: 1.2,
    maxStack: 1,
    cor: '#9c683f',
    material: 'Couro',
    durabilidadeMax: 80,
    descricao: 'Protege a cabeça (+3 proteção).',
    slotEquip: 'elmo',
    protecaoBonus: 3,
  },
  armadura_couro: {
    id: 'armadura_couro',
    nome: 'Armadura de couro',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 45,
    peso: 4.0,
    maxStack: 1,
    cor: '#805130',
    material: 'Couro',
    durabilidadeMax: 100,
    descricao: 'Protege o tronco (+6 proteção).',
    slotEquip: 'armadura',
    protecaoBonus: 6,
  },
  botas_couro: {
    id: 'botas_couro',
    nome: 'Botas de couro',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 24,
    peso: 1.5,
    maxStack: 1,
    cor: '#6e4324',
    material: 'Couro',
    durabilidadeMax: 90,
    descricao: 'Protege os pés (+2 proteção).',
    slotEquip: 'botas',
    protecaoBonus: 2,
  },
  escudo_madeira: {
    id: 'escudo_madeira',
    nome: 'Escudo de madeira',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 26,
    peso: 2.5,
    maxStack: 1,
    cor: '#a87c4b',
    material: 'Madeira',
    durabilidadeMax: 70,
    descricao: 'Bloqueia golpes (+5 proteção).',
    slotEquip: 'escudo',
    protecaoBonus: 5,
  },
  amuleto: {
    id: 'amuleto',
    nome: 'Adorno',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 55,
    peso: 0.2,
    maxStack: 1,
    cor: '#f4c668',
    material: 'Bronze',
    durabilidadeMax: 120,
    descricao: 'Amuleto simples de viagem.',
    slotEquip: 'adorno',
    protecaoBonus: 1,
  },
  mochila_simples: {
    id: 'mochila_simples',
    nome: 'Mochila simples',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 36,
    peso: 0.8,
    maxStack: 1,
    cor: '#8a6642',
    material: 'Couro',
    durabilidadeMax: 100,
    descricao: 'Mochila de 10 slots.',
    slotEquip: 'mochila',
    slotsBonus: 4,
    cargaBonus: 10,
  },
  forno_tijolos: {
    id: 'forno_tijolos',
    nome: 'Forno de tijolos simples',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 45,
    peso: 10.0,
    maxStack: 5,
    cor: '#7d7a74',
    descricao: 'Usado para fabricar tijolos de argila. Coloque no chão e clique para usar.',
  },
  tijolo_argila: {
    id: 'tijolo_argila',
    nome: 'Tijolo de argila',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 5,
    peso: 1.0,
    maxStack: 99,
    cor: '#c86f49',
    descricao: 'Item de construção fabricado no forno. Pode ser posicionado no modo construção.',
  },
  tijolo_barro: {
    id: 'tijolo_barro',
    nome: 'Parede de tijolo',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 4,
    peso: 1.0,
    maxStack: 99,
    cor: '#b65e41',
    descricao: 'Bloco de alvenaria para paredes (até 8×10).',
  },
  bloco_pedra: {
    id: 'bloco_pedra',
    nome: 'Parede de pedra',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 4,
    peso: 1.5,
    maxStack: 99,
    cor: '#8e9399',
    descricao: 'Bloco de pedra resistente (até 8×10).',
  },
  tabua_madeira: {
    id: 'tabua_madeira',
    nome: 'Parede de madeira',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 4,
    peso: 0.8,
    maxStack: 99,
    cor: '#a47243',
    descricao: 'Tábuas de madeira para cercas e paredes (até 8×10).',
  },
  escada_madeira_amarrada: {
    id: 'escada_madeira_amarrada',
    nome: 'Escada de madeira amarrada',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 7,
    peso: 1.5,
    maxStack: 99,
    cor: '#9c6e3f',
    descricao: 'Pode ser fixada em paredes verticais e empilhada. Segure W andando em direção à escada para subir.',
  },
  madeira_nobre: {
    id: 'madeira_nobre',
    nome: 'Madeira nobre',
    categoria: 'recurso',
    categoriaEconomia: 'madeira',
    valorBase: 8,
    peso: 0.35,
    maxStack: 99,
    cor: '#6e3f23',
    descricao: 'Tora densa de árvores grandes. Exige machado de cobre ou ferro.',
    material: 'Madeira nobre',
  },
  resina: {
    id: 'resina',
    nome: 'Resina de árvore',
    categoria: 'recurso',
    categoriaEconomia: 'madeira',
    valorBase: 6,
    peso: 0.15,
    maxStack: 99,
    cor: '#d98a2b',
    descricao: 'Seiva âmbar extraída ao derrubar árvores. Útil em amarrações e tochas.',
    material: 'Resina',
  },
  silex: {
    id: 'silex',
    nome: 'Sílex',
    categoria: 'recurso',
    categoriaEconomia: 'pedra',
    valorBase: 5,
    peso: 0.2,
    maxStack: 99,
    cor: '#4b5563',
    descricao: 'Lasca mineral afiada obtida ao quebrar grandes rochas.',
    material: 'Mineral',
  },
  carvao: {
    id: 'carvao',
    nome: 'Carvão mineral',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 7,
    peso: 0.25,
    maxStack: 99,
    cor: '#262930',
    descricao: 'Combustível de alta caloria indispensável para fundir cobre e ferro.',
    material: 'Carvão',
  },
  minerio_cobre: {
    id: 'minerio_cobre',
    nome: 'Minério de cobre',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 10,
    peso: 0.45,
    maxStack: 99,
    cor: '#c96f3a',
    descricao: 'Rocha com veios alaranjados de cobre bruto. Fundida na Forja de Cobre.',
    material: 'Minério bruto',
  },
  barra_cobre: {
    id: 'barra_cobre',
    nome: 'Barra de cobre',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 22,
    peso: 0.55,
    maxStack: 99,
    cor: '#d9783c',
    descricao: 'Lingote de cobre purificado pronto para forjar ferramentas de Tier 2.',
    material: 'Cobre',
  },
  minerio_ferro: {
    id: 'minerio_ferro',
    nome: 'Minério de ferro',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 18,
    peso: 0.6,
    maxStack: 99,
    cor: '#7d8590',
    descricao: 'Minério pesado de encostas e montanhas. Exige ferramenta de cobre ou ferro.',
    material: 'Minério bruto',
  },
  barra_ferro: {
    id: 'barra_ferro',
    nome: 'Barra de ferro',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 40,
    peso: 0.75,
    maxStack: 99,
    cor: '#b6c2cf',
    descricao: 'Lingote de ferro forjado em alta temperatura para equipamentos de Tier 3.',
    material: 'Ferro',
  },
  erva_medicinal: {
    id: 'erva_medicinal',
    nome: 'Erva medicinal',
    categoria: 'consumivel',
    categoriaEconomia: 'alimento',
    valorBase: 9,
    peso: 0.1,
    maxStack: 20,
    cor: '#34a853',
    descricao: 'Folhas aromáticas colhidas de arbustos com foice. Restaura vida e energia.',
    vidaRestaura: 8,
    energiaRestaura: 14,
  },
  picareta_pedra: {
    id: 'picareta_pedra',
    nome: 'Picareta de pedra',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 18,
    tipoFerramenta: 'picareta',
    tierFerramenta: 1,
    multiplicadorColeta: 1,
    peso: 1.5,
    maxStack: 1,
    cor: '#8c9096',
    descricao: 'Tier 1 (×1). Quebra rochas grandes, carvão e veios de cobre.',
    material: 'Pedra e madeira',
    durabilidadeMax: 100,
    slotEquip: 'arma',
    danoBonus: 3,
    aplicacoes: [
      { tipo: 'coleta_minerio', nivel: 1 },
      { tipo: 'ataque', nivel: 1 },
    ],
  },
  picareta_cobre: {
    id: 'picareta_cobre',
    nome: 'Picareta de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 48,
    tipoFerramenta: 'picareta',
    tierFerramenta: 2,
    multiplicadorColeta: 2,
    peso: 1.7,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Tier 2 (×2). Dobra a coleta mineral e extrai veios de ferro.',
    material: 'Cobre e madeira',
    durabilidadeMax: 160,
    slotEquip: 'arma',
    danoBonus: 5,
    aplicacoes: [
      { tipo: 'coleta_minerio', nivel: 2 },
      { tipo: 'ataque', nivel: 2 },
    ],
  },
  picareta_ferro: {
    id: 'picareta_ferro',
    nome: 'Picareta de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 95,
    tipoFerramenta: 'picareta',
    tierFerramenta: 3,
    multiplicadorColeta: 3,
    peso: 2.0,
    maxStack: 1,
    cor: '#c3cedb',
    descricao: 'Tier 3 (×3). Triplica a extração em rochas e veios metálicos.',
    material: 'Ferro forjado',
    durabilidadeMax: 280,
    slotEquip: 'arma',
    danoBonus: 7,
    aplicacoes: [
      { tipo: 'coleta_minerio', nivel: 3 },
      { tipo: 'ataque', nivel: 2 },
    ],
  },
  machado_cobre: {
    id: 'machado_cobre',
    nome: 'Machado de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 46,
    tipoFerramenta: 'machado',
    tierFerramenta: 2,
    multiplicadorColeta: 2,
    peso: 1.6,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Tier 2 (×2). Dobra a madeira coletada e derruba árvores nobres.',
    material: 'Cobre e madeira',
    durabilidadeMax: 155,
    slotEquip: 'arma',
    danoBonus: 6,
    aplicacoes: [
      { tipo: 'coleta_madeira', nivel: 2 },
      { tipo: 'ataque', nivel: 2 },
    ],
  },
  machado_ferro: {
    id: 'machado_ferro',
    nome: 'Machado de ferro',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 92,
    tipoFerramenta: 'machado',
    tierFerramenta: 3,
    multiplicadorColeta: 3,
    peso: 1.9,
    maxStack: 1,
    cor: '#c3cedb',
    descricao: 'Tier 3 (×3). Derruba rapidamente qualquer árvore com alto rendimento.',
    material: 'Ferro forjado',
    durabilidadeMax: 270,
    slotEquip: 'arma',
    danoBonus: 9,
    aplicacoes: [
      { tipo: 'coleta_madeira', nivel: 3 },
      { tipo: 'ataque', nivel: 3 },
    ],
  },
  martelo_cobre: {
    id: 'martelo_cobre',
    nome: 'Martelo de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 50,
    tipoFerramenta: 'martelo',
    tierFerramenta: 2,
    multiplicadorColeta: 2,
    peso: 2.0,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Tier 2 (×2). Minera cobre/ferro e forja equipamentos nas forjas.',
    material: 'Cobre e madeira',
    durabilidadeMax: 170,
    slotEquip: 'arma',
    danoBonus: 5,
    aplicacoes: [
      { tipo: 'forja', nivel: 2 },
      { tipo: 'coleta_minerio', nivel: 2 },
    ],
  },
  foice_pedra: {
    id: 'foice_pedra',
    nome: 'Foice de pedra',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 16,
    tipoFerramenta: 'foice',
    tierFerramenta: 1,
    multiplicadorColeta: 1,
    peso: 1.0,
    maxStack: 1,
    cor: '#95999e',
    descricao: 'Tier 1 (×1). Colhe arbustos com espinhos sem sofrer dano.',
    material: 'Pedra e madeira',
    durabilidadeMax: 80,
    slotEquip: 'arma',
    danoBonus: 3,
    aplicacoes: [{ tipo: 'coleta_fibra', nivel: 1 }],
  },
  foice_cobre: {
    id: 'foice_cobre',
    nome: 'Foice de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'ferramenta',
    valorBase: 44,
    tipoFerramenta: 'foice',
    tierFerramenta: 2,
    multiplicadorColeta: 2,
    peso: 1.15,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Tier 2 (×2). Colhe fibras, ervas e sementes em dobro sem se ferir nos espinhos.',
    material: 'Cobre e madeira',
    durabilidadeMax: 150,
    slotEquip: 'arma',
    danoBonus: 5,
    aplicacoes: [{ tipo: 'coleta_fibra', nivel: 2 }],
  },
  espada_cobre: {
    id: 'espada_cobre',
    nome: 'Espada de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 58,
    peso: 1.65,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Lâmina forjada em cobre balanceada para combate intermediário.',
    material: 'Cobre',
    durabilidadeMax: 175,
    slotEquip: 'arma',
    danoBonus: 10,
    aplicacoes: [{ tipo: 'ataque', nivel: 2 }],
  },
  lanca_cobre: {
    id: 'lanca_cobre',
    nome: 'Lança de cobre',
    categoria: 'equipamento',
    categoriaEconomia: 'arma',
    valorBase: 56,
    peso: 1.75,
    maxStack: 1,
    cor: '#d9783c',
    descricao: 'Lança com ponta de cobre de bom alcance e perfuração.',
    material: 'Cobre e madeira',
    durabilidadeMax: 170,
    slotEquip: 'arma',
    danoBonus: 11,
    aplicacoes: [
      { tipo: 'ataque', nivel: 2 },
      { tipo: 'alcance', nivel: 2 },
    ],
  },
  forja_cobre: {
    id: 'forja_cobre',
    nome: 'Forja de cobre',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 65,
    peso: 8.5,
    maxStack: 5,
    cor: '#c86a34',
    descricao: 'Forja de média temperatura para fundir cobre e forjar itens de cobre (requer martelo).',
    material: 'Pedra e argila',
  },
  forja_ferro: {
    id: 'forja_ferro',
    nome: 'Forja de ferro',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 145,
    peso: 12.0,
    maxStack: 5,
    cor: '#525b66',
    descricao: 'Alto-forno de alta temperatura para fundir ferro com carvão e forjar itens de ferro (requer martelo).',
    material: 'Tijolo, pedra e cobre',
  },
  minerio_prata: {
    id: 'minerio_prata',
    nome: 'Minério de prata',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 16,
    peso: 0.75,
    maxStack: 99,
    cor: '#d7e2f0',
    descricao: 'Rocha com veios metálicos de prata pura. Funde em barra de prata nas forjas.',
    material: 'Prata bruta',
  },
  barra_prata: {
    id: 'barra_prata',
    nome: 'Barra de prata',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 38,
    peso: 0.65,
    maxStack: 99,
    cor: '#eef4fc',
    descricao: 'Lingote de prata refinada para comércio, adornos e equipamentos especiais.',
    material: 'Prata',
  },
  minerio_ouro: {
    id: 'minerio_ouro',
    nome: 'Minério de ouro',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 26,
    peso: 0.9,
    maxStack: 99,
    cor: '#f5c542',
    descricao: 'Pepitas e veios de ouro encravados em quartzo. Muito valioso após fundição.',
    material: 'Ouro bruto',
  },
  barra_ouro: {
    id: 'barra_ouro',
    nome: 'Barra de ouro',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 68,
    peso: 0.85,
    maxStack: 99,
    cor: '#ffd84d',
    descricao: 'Lingote de ouro puro forjado em alta temperatura.',
    material: 'Ouro',
  },
  mesa_artesanato: {
    id: 'mesa_artesanato',
    nome: 'Mesa de artesanato',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 32,
    peso: 5.5,
    maxStack: 5,
    cor: '#9c6638',
    descricao: 'Bancada de trabalho para fabricar bolsas maiores, arcos, flechas, equipamentos de couro e estações.',
    material: 'Madeira, fibra e pedra',
  },
  bolsa_fibra: {
    id: 'bolsa_fibra',
    nome: 'Bolsa de fibra',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 28,
    peso: 0.5,
    maxStack: 1,
    cor: '#9aa85c',
    material: 'Fibra trançada',
    durabilidadeMax: 120,
    descricao: 'Bolsa leve trançada (+6 espaços na mochila e +15 kg de carga).',
    slotEquip: 'mochila',
    slotsBonus: 6,
    cargaBonus: 15,
  },
  bolsa_couro: {
    id: 'bolsa_couro',
    nome: 'Bolsa de couro',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 64,
    peso: 0.9,
    maxStack: 1,
    cor: '#8c5128',
    material: 'Couro curtido',
    durabilidadeMax: 180,
    descricao: 'Bolsa de couro costurada com 3 couros de animal: permite até 15 slots na mochila (+30 kg de carga).',
    slotEquip: 'mochila',
    slotsBonus: 5,
    slotsTotal: 15,
    cargaBonus: 30,
  },
  mochila_aventureiro: {
    id: 'mochila_aventureiro',
    nome: 'Mochila de aventureiro',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 115,
    peso: 1.2,
    maxStack: 1,
    cor: '#614228',
    material: 'Couro e cobre',
    durabilidadeMax: 240,
    descricao: 'Mochila ampla com fivelas de cobre (+18 espaços na mochila e +45 kg de carga).',
    slotEquip: 'mochila',
    slotsBonus: 18,
    cargaBonus: 45,
  },
  mochila_expedicao: {
    id: 'mochila_expedicao',
    nome: 'Mochila de expedição',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 195,
    peso: 1.5,
    maxStack: 1,
    cor: '#3f5163',
    material: 'Couro, ferro e prata',
    durabilidadeMax: 320,
    descricao: 'Mochila de grande porte reforçada (+24 espaços na mochila e +65 kg de carga).',
    slotEquip: 'mochila',
    slotsBonus: 24,
    cargaBonus: 65,
  },
  flecha: {
    id: 'flecha',
    nome: 'Flecha',
    categoria: 'recurso',
    categoriaEconomia: 'ferramenta',
    valorBase: 3,
    peso: 0.06,
    maxStack: 99,
    cor: '#c9a66b',
    descricao: 'Flecha simples feita só de madeira. Munição para arco simples e arco de ferro.',
    material: 'Madeira',
  },
  moeda: {
    id: 'moeda',
    nome: 'Moeda',
    categoria: 'recurso',
    categoriaEconomia: 'minerio',
    valorBase: 1,
    peso: 0,
    maxStack: 999,
    cor: '#f5c542',
    descricao: 'Moeda de ouro usada para comprar e vender itens na Loja da vila.',
  },
  bolsa_mercador_15: {
    id: 'bolsa_mercador_15',
    nome: 'Bolsa da Loja (15 slots)',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 85,
    peso: 0.7,
    maxStack: 1,
    cor: '#a86b32',
    material: 'Couro reforçado',
    durabilidadeMax: 220,
    descricao: 'Bolsa vendida na Loja da vila: permite até 15 slots na mochila (+35 kg de carga).',
    slotEquip: 'mochila',
    slotsBonus: 5,
    slotsTotal: 15,
    cargaBonus: 35,
  },
  cogumelo: {
    id: 'cogumelo',
    nome: 'Cogumelo',
    categoria: 'consumivel',
    categoriaEconomia: 'alimento',
    valorBase: 4,
    peso: 0.1,
    maxStack: 20,
    cor: '#c95c48',
    descricao: 'Cogumelo silvestre de florestas, pântanos e clareiras sombreadas. Alivia a fome (-8). Ingrediente da Sopa de Cogumelo Roxa.',
    fomeAlivio: 8,
    nivelColeta: 1,
  },
  amora_roxa: {
    id: 'amora_roxa',
    nome: 'Amora roxa',
    categoria: 'consumivel',
    categoriaEconomia: 'alimento',
    valorBase: 5,
    peso: 0.1,
    maxStack: 20,
    cor: '#7b3fbf',
    descricao: 'Fruta silvestre roxa colhida de arbustos com espinhos usando foice. Alivia a fome (-12) e recupera energia (+6).',
    fomeAlivio: 12,
    energiaRestaura: 6,
  },
  tigela_madeira: {
    id: 'tigela_madeira',
    nome: 'Tigela de madeira',
    categoria: 'recurso',
    categoriaEconomia: 'madeira',
    valorBase: 6,
    peso: 0.3,
    maxStack: 20,
    cor: '#a86b32',
    descricao: 'Tigela entalhada em madeira. Recipiente para sopas na Bancada Culinária.',
    material: 'Madeira',
  },
  odre_couro: {
    id: 'odre_couro',
    nome: 'Odre de couro',
    categoria: 'recurso',
    categoriaEconomia: 'couro_fibra',
    valorBase: 14,
    peso: 0.4,
    maxStack: 10,
    cor: '#8a5a32',
    descricao: 'Bolsa de couro costurada para carregar líquidos.',
    material: 'Couro e fibra',
  },
  bancada_culinaria: {
    id: 'bancada_culinaria',
    nome: 'Bancada Culinária',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 36,
    peso: 5.0,
    maxStack: 5,
    cor: '#b87640',
    descricao: 'Bancada de cozinha com fogão a lenha e panela. Coloque no chão para preparar sopas e receitas culinárias.',
    material: 'Madeira e pedra',
  },
  sopa_cogumelo_roxa: {
    id: 'sopa_cogumelo_roxa',
    nome: 'Sopa de Cogumelo Roxa',
    categoria: 'consumivel',
    categoriaEconomia: 'alimento',
    valorBase: 24,
    peso: 0.5,
    maxStack: 20,
    cor: '#8e4fc4',
    descricao: 'Sopa feita na Bancada Culinária (tigela de madeira + cogumelo + amora roxa). Alivia a fome (-40), recupera energia (+15) e reduz em 50% o consumo de energia em trabalhos de madeira e pedra por 5 minutos.',
    fomeAlivio: 40,
    energiaRestaura: 15,
  },
  tocha_improvisada: {
    id: 'tocha_improvisada',
    nome: 'Tocha Improvisada',
    categoria: 'equipamento',
    categoriaEconomia: 'equipamento',
    valorBase: 8,
    peso: 0.4,
    maxStack: 10,
    cor: '#e08a2a',
    material: 'Madeira, seiva e fibra',
    descricao: 'Tocha de madeira com a ponta enrolada em fibra e seiva. Equipe na mão esquerda: fica acesa no lado esquerdo da tela e ilumina ao redor por 5 minutos.',
  },
  forno_tijolos_profissional: {
    id: 'forno_tijolos_profissional',
    nome: 'Forno de Tijolos Profissional',
    categoria: 'construcao',
    categoriaEconomia: 'construcao',
    valorBase: 90,
    peso: 12.0,
    maxStack: 5,
    cor: '#b4553a',
    descricao: 'Forno de tijolos de barro com cúpula e chaminé. Coloque no chão e clique para queimar tijolos de argila com mais eficiência e produzir carvão vegetal a partir de madeira.',
    material: 'Tijolo de argila e pedra',
  },
};

export function criarSlotEquipamento(itemId: TipoItemId): SlotInventario {
  const def = CATALOGO_ITENS[itemId];
  return {
    itemId,
    quantidade: 1,
    durabilidade: def.durabilidadeMax,
  };
}

/**
 * Baú inicial de teste colocado no chão próximo ao acampamento,
 * contendo os 8 equipamentos dos modelos anexados + os 2 martelos solicitados.
 */
export function criarBauTesteInicial(): Array<SlotInventario | null> {
  const itensEquip: TipoItemId[] = [
    'pa_madeira',
    'pederneira_pedra',
    'machado_pedra',
    'espada_ferro',
    'martelo_pedra',
    'martelo_ferro',
    'adaga_ferro',
    'foice_ferro',
    'lanca_madeira',
    'lanca_militar',
    'arco_simples',
    'arco_ferro',
  ];
  const slots: Array<SlotInventario | null> = Array.from(
    { length: SLOTS_BAU_TESTE },
    () => null,
  );
  let idx = 0;
  for (let i = 0; i < itensEquip.length && idx < slots.length; i++, idx++) {
    slots[idx] = criarSlotEquipamento(itensEquip[i]);
  }
  if (idx < slots.length) slots[idx++] = { itemId: 'pedra', quantidade: 55 };
  if (idx < slots.length) slots[idx++] = { itemId: 'madeira', quantidade: 40 };
  if (idx < slots.length) slots[idx++] = { itemId: 'fibra_grama', quantidade: 15 };
  if (idx < slots.length) slots[idx++] = { itemId: 'terra_seca', quantidade: 12 };
  return slots;
}

export function criarEstadoInventarioInicial(): EstadoInventario {
  const mochila: Array<SlotInventario | null> = Array.from(
    { length: SLOTS_MOCHILA_PADRAO },
    () => null,
  );
  // Jogador inicia apenas com 3 pães ocupando 1 único slot (sem flechas: elas são fabricadas)
  mochila[0] = { itemId: 'pao', quantidade: 3 };
  return {
    mochila,
    equipados: {
      elmo: null,
      adorno: null,
      armadura: null,
      botas: null,
      arma: null,
      escudo: null,
      mochila: null,
    },
    durabilidadesEquip: {
      elmo: null,
      adorno: null,
      armadura: null,
      botas: null,
      arma: null,
      escudo: null,
      mochila: null,
    },
    armasAB: [null, null],
    armasABDur: [null, null],
    armaAtivaIdx: 0,
    consumiveisBarra: ['pao', null, null, null],
    consumivelAtivoIdx: 0,
    construcaoBarra: [null, null, null, null, null],
    construcaoAtivaIdx: 0,
    fome: 100,
    sono: 100,
  };
}

export function contarItemNaMochila(inv: EstadoInventario, itemId: TipoItemId | null): number {
  if (!itemId) return 0;
  let total = 0;
  for (let i = 0; i < inv.mochila.length; i++) {
    const s = inv.mochila[i];
    if (s && s.itemId === itemId) total += s.quantidade;
  }
  return total;
}

export function calcularPesoTotal(inv: EstadoInventario): number {
  let peso = 0;
  for (let i = 0; i < inv.mochila.length; i++) {
    const s = inv.mochila[i];
    if (!s) continue;
    peso += CATALOGO_ITENS[s.itemId].peso * s.quantidade;
  }
  const chaves = Object.keys(inv.equipados) as SlotEquipamentoId[];
  for (let i = 0; i < chaves.length; i++) {
    const slot = chaves[i];
    const itemId = inv.equipados[slot];
    if (itemId) peso += CATALOGO_ITENS[itemId].peso;
  }
  // Inclui arma reserva em B se diferente do slot equipado atual
  const outraIdx: 0 | 1 = inv.armaAtivaIdx === 0 ? 1 : 0;
  const armaReserva = inv.armasAB[outraIdx];
  if (armaReserva) {
    peso += CATALOGO_ITENS[armaReserva].peso;
  }
  return Math.round(peso * 100) / 100;
}

export function obterArmaAtiva(inv: EstadoInventario): {
  itemId: TipoItemId | null;
  durabilidade: number | null;
} {
  const itemId = inv.armasAB[inv.armaAtivaIdx] ?? inv.equipados.arma;
  const durabilidade =
    inv.armasAB[inv.armaAtivaIdx] !== null
      ? inv.armasABDur[inv.armaAtivaIdx]
      : inv.durabilidadesEquip.arma;
  return { itemId, durabilidade };
}

export function calcularCapacidadeMochila(inv: Pick<EstadoInventario, 'equipados'>): {
  slotsMax: number;
  cargaMax: number;
} {
  const bagId = inv.equipados.mochila;
  const defBag = bagId ? CATALOGO_ITENS[bagId] : null;
  return {
    slotsMax:
      defBag?.slotsTotal !== undefined
        ? Math.max(SLOTS_MOCHILA_PADRAO, defBag.slotsTotal)
        : SLOTS_MOCHILA_PADRAO + (defBag?.slotsBonus ?? 0),
    cargaMax: CARGA_MAX_PADRAO + (defBag?.cargaBonus ?? 0),
  };
}

export function redimensionarMochilaParaEquipados(inv: EstadoInventario): EstadoInventario {
  const { slotsMax } = calcularCapacidadeMochila(inv);
  if (inv.mochila.length === slotsMax) return inv;
  if (inv.mochila.length < slotsMax) {
    const expandida = inv.mochila.slice();
    while (expandida.length < slotsMax) expandida.push(null);
    return { ...inv, mochila: expandida };
  }
  // Ao encolher, compacta itens dos slots extras para espaços vazios nos primeiros slotsMax
  const compactada = inv.mochila.slice(0, slotsMax);
  for (let i = slotsMax; i < inv.mochila.length; i++) {
    const s = inv.mochila[i];
    if (!s) continue;
    const vazio = compactada.findIndex((x) => x === null);
    if (vazio >= 0) {
      compactada[vazio] = s;
    } else {
      // Ainda há itens ocupando os slots extras: mantém tamanho atual para nunca perder itens!
      return inv;
    }
  }
  return { ...inv, mochila: compactada };
}

export function calcularAtributosJogador(
  inv: EstadoInventario,
  vida: EstadoVida,
): AtributosJogador {
  const { itemId: armaAtiva } = obterArmaAtiva(inv);
  const danoArma = armaAtiva ? (CATALOGO_ITENS[armaAtiva].danoBonus ?? 0) : 0;

  let protecao = 0;
  const slotsProtecao: SlotEquipamentoId[] = ['elmo', 'adorno', 'armadura', 'botas', 'escudo'];
  for (let i = 0; i < slotsProtecao.length; i++) {
    const itemId = inv.equipados[slotsProtecao[i]];
    if (itemId) protecao += CATALOGO_ITENS[itemId].protecaoBonus ?? 0;
  }

  let slotsUsados = 0;
  for (let i = 0; i < inv.mochila.length; i++) {
    if (inv.mochila[i] !== null) slotsUsados++;
  }

  const cap = calcularCapacidadeMochila(inv);
  const estaminaMax = Math.round(calcularEnergiaMaximaSobrevivencia({ fome: inv.fome, sono: inv.sono }));

  return {
    vidaTotal: calcularVidaTotal(vida),
    vidaMax: 40,
    dano: 1 + danoArma,
    estaminaBase: 100,
    estaminaMax,
    fome: Math.round(inv.fome),
    sono: Math.round(inv.sono),
    protecao,
    cargaAtual: calcularPesoTotal(inv),
    cargaMax: cap.cargaMax,
    slotsUsados,
    slotsMax: cap.slotsMax,
  };
}

export function consumirItemAtivo(
  inv: EstadoInventario,
  itemId: TipoItemId,
): { inv: EstadoInventario; consumiu: boolean; def: DefinicaoItem | null } {
  const def = CATALOGO_ITENS[itemId];
  if (!def || def.categoria !== 'consumivel') {
    return { inv, consumiu: false, def: null };
  }

  const idx = inv.mochila.findIndex((s) => s !== null && s.itemId === itemId && s.quantidade > 0);
  if (idx < 0) return { inv, consumiu: false, def: null };

  const mochila = inv.mochila.slice();
  const slot = mochila[idx]!;
  if (slot.quantidade <= 1) {
    mochila[idx] = null;
  } else {
    mochila[idx] = { ...slot, quantidade: slot.quantidade - 1 };
  }

  return {
    inv: {
      ...inv,
      mochila,
      fome: def.fomeAlivio ? aplicarComidaSobrevivencia({ fome: inv.fome, sono: inv.sono }, def.fomeAlivio).fome : inv.fome,
    },
    consumiu: true,
    def,
  };
}

/**
 * Arco e escudo não podem ficar equipados juntos (os dois ocupam as duas mãos).
 * - Equipar um arco na mão ativa guarda o escudo na mochila.
 * - Equipar o escudo guarda na mochila qualquer arco que esteja nas mãos A/B.
 * Se a mochila não tiver espaço para guardar o item conflitante, a ação é recusada
 * (nada muda), para nunca perder itens nem deixar arco + escudo equipados.
 */
export function ehArco(itemId: TipoItemId | null | undefined): boolean {
  return itemId === 'arco_simples' || itemId === 'arco_ferro';
}

export function temArcoEquipado(inv: Pick<EstadoInventario, 'armasAB' | 'equipados'>): boolean {
  return ehArco(inv.armasAB[0]) || ehArco(inv.armasAB[1]) || ehArco(inv.equipados.arma);
}

export function arcoEEscudoConflitam(inv: Pick<EstadoInventario, 'armasAB' | 'equipados'>): boolean {
  return inv.equipados.escudo !== null && temArcoEquipado(inv);
}

function guardarNaMochila(
  mochila: Array<SlotInventario | null>,
  itemId: TipoItemId,
  durabilidade: number | null | undefined,
): boolean {
  const vazio = mochila.findIndex((s) => s === null);
  if (vazio < 0) return false;
  mochila[vazio] = {
    itemId,
    quantidade: 1,
    durabilidade: durabilidade ?? CATALOGO_ITENS[itemId].durabilidadeMax,
  };
  return true;
}

/**
 * Remove o conflito arco × escudo. 'prioridade' diz qual dos dois acabou de ser equipado
 * e portanto fica; o outro volta para a mochila. Retorna null se não houver espaço.
 */
export function resolverConflitoArcoEscudo(
  inv: EstadoInventario,
  prioridade: 'arco' | 'escudo',
): EstadoInventario | null {
  if (!arcoEEscudoConflitam(inv)) return inv;
  const mochila = inv.mochila.slice();
  const equipados = { ...inv.equipados };
  const durabilidadesEquip = { ...inv.durabilidadesEquip };
  const armasAB: [TipoItemId | null, TipoItemId | null] = [...inv.armasAB];
  const armasABDur: [number | null, number | null] = [...inv.armasABDur];

  if (prioridade === 'arco') {
    const escudo = equipados.escudo!;
    if (!guardarNaMochila(mochila, escudo, durabilidadesEquip.escudo)) return null;
    equipados.escudo = null;
    durabilidadesEquip.escudo = null;
  } else {
    const armaEquipAntes = equipados.arma;
    const estavaNasMaosAB = armasAB.includes(armaEquipAntes);
    for (const i of [0, 1] as const) {
      const a = armasAB[i];
      if (a && ehArco(a)) {
        if (!guardarNaMochila(mochila, a, armasABDur[i])) return null;
        armasAB[i] = null;
        armasABDur[i] = null;
      }
    }
    // Arco guardado só em equipados.arma (estado antigo sem A/B)
    if (ehArco(armaEquipAntes) && !estavaNasMaosAB) {
      if (!guardarNaMochila(mochila, armaEquipAntes!, durabilidadesEquip.arma)) return null;
    }
    equipados.arma = armasAB[inv.armaAtivaIdx];
    durabilidadesEquip.arma = armasAB[inv.armaAtivaIdx] !== null ? armasABDur[inv.armaAtivaIdx] : null;
  }

  return redimensionarMochilaParaEquipados({
    ...inv,
    mochila,
    equipados,
    durabilidadesEquip,
    armasAB,
    armasABDur,
  });
}

/** Normaliza um estado garantindo que arco e escudo nunca fiquem equipados juntos. */
export function normalizarArcoEscudo(inv: EstadoInventario): EstadoInventario {
  if (!arcoEEscudoConflitam(inv)) return inv;
  const ativoEhArco = ehArco(inv.armasAB[inv.armaAtivaIdx] ?? inv.equipados.arma);
  return (
    resolverConflitoArcoEscudo(inv, ativoEhArco ? 'arco' : 'escudo') ??
    resolverConflitoArcoEscudo(inv, ativoEhArco ? 'escudo' : 'arco') ??
    inv
  );
}

export function alternarArmaAB(inv: EstadoInventario): EstadoInventario {
  const proximoIdx: 0 | 1 = inv.armaAtivaIdx === 0 ? 1 : 0;
  const proximo: EstadoInventario = {
    ...inv,
    armaAtivaIdx: proximoIdx,
    equipados: {
      ...inv.equipados,
      arma: inv.armasAB[proximoIdx],
    },
    durabilidadesEquip: {
      ...inv.durabilidadesEquip,
      arma: inv.armasABDur[proximoIdx],
    },
  };
  // Trocar para o arco com escudo equipado guarda o escudo (se couber na mochila)
  if (arcoEEscudoConflitam(proximo)) {
    if (ehArco(proximo.armasAB[proximoIdx])) {
      // Sem espaço para guardar o escudo: não troca (mantém arco e escudo separados)
      return resolverConflitoArcoEscudo(proximo, 'arco') ?? inv;
    }
    return normalizarArcoEscudo(proximo);
  }
  return proximo;
}

export function equiparItemDaMochila(inv: EstadoInventario, slotIdx: number): EstadoInventario {
  const slot = inv.mochila[slotIdx];
  if (!slot) return inv;
  const def = CATALOGO_ITENS[slot.itemId];
  if (def.categoria !== 'equipamento' || !def.slotEquip) return inv;

  const mochila = inv.mochila.slice();
  const equipados = { ...inv.equipados };
  const durabilidadesEquip = { ...inv.durabilidadesEquip };
  const armasAB: [TipoItemId | null, TipoItemId | null] = [...inv.armasAB];
  const armasABDur: [number | null, number | null] = [...inv.armasABDur];
  let armaAtivaIdx = inv.armaAtivaIdx;

  const durNova = slot.durabilidade ?? def.durabilidadeMax ?? null;

  if (def.slotEquip === 'arma') {
    // Se A está livre ou B está livre, preenche primeiro o slot vazio para facilitar alternar com '1'
    if (armasAB[0] === null) {
      armasAB[0] = slot.itemId;
      armasABDur[0] = durNova;
      armaAtivaIdx = 0;
      mochila[slotIdx] = null;
    } else if (armasAB[1] === null) {
      armasAB[1] = slot.itemId;
      armasABDur[1] = durNova;
      armaAtivaIdx = 1;
      mochila[slotIdx] = null;
    } else {
      const anteriorId = armasAB[armaAtivaIdx]!;
      const anteriorDur = armasABDur[armaAtivaIdx] ?? CATALOGO_ITENS[anteriorId].durabilidadeMax;
      armasAB[armaAtivaIdx] = slot.itemId;
      armasABDur[armaAtivaIdx] = durNova;
      mochila[slotIdx] = {
        itemId: anteriorId,
        quantidade: 1,
        durabilidade: anteriorDur ?? undefined,
      };
    }
    equipados.arma = armasAB[armaAtivaIdx];
    durabilidadesEquip.arma = armasABDur[armaAtivaIdx];
  } else {
    const anterior = equipados[def.slotEquip];
    const anteriorDur = durabilidadesEquip[def.slotEquip];
    equipados[def.slotEquip] = slot.itemId;
    durabilidadesEquip[def.slotEquip] = durNova;
    mochila[slotIdx] = anterior
      ? {
          itemId: anterior,
          quantidade: 1,
          durabilidade: anteriorDur ?? CATALOGO_ITENS[anterior].durabilidadeMax,
        }
      : null;
  }

  const resultado = redimensionarMochilaParaEquipados({
    ...inv,
    mochila,
    equipados,
    durabilidadesEquip,
    armasAB,
    armasABDur,
    armaAtivaIdx,
  });

  if (def.slotEquip === 'arma' && ehArco(slot.itemId)) {
    return resolverConflitoArcoEscudo(resultado, 'arco') ?? inv;
  }
  if (def.slotEquip === 'escudo') {
    return resolverConflitoArcoEscudo(resultado, 'escudo') ?? inv;
  }
  return resultado;
}

export function desequiparSlot(inv: EstadoInventario, slotEquip: SlotEquipamentoId): EstadoInventario {
  const itemId = slotEquip === 'arma' ? inv.armasAB[inv.armaAtivaIdx] ?? inv.equipados.arma : inv.equipados[slotEquip];
  if (!itemId) return inv;
  const vazio = inv.mochila.findIndex((s) => s === null);
  if (vazio < 0) return inv;

  const mochila = inv.mochila.slice();
  const dur =
    slotEquip === 'arma'
      ? inv.armasABDur[inv.armaAtivaIdx] ?? inv.durabilidadesEquip.arma
      : inv.durabilidadesEquip[slotEquip];

  mochila[vazio] = {
    itemId,
    quantidade: 1,
    durabilidade: dur ?? CATALOGO_ITENS[itemId].durabilidadeMax,
  };

  const equipados = { ...inv.equipados };
  const durabilidadesEquip = { ...inv.durabilidadesEquip };
  const armasAB: [TipoItemId | null, TipoItemId | null] = [...inv.armasAB];
  const armasABDur: [number | null, number | null] = [...inv.armasABDur];

  if (slotEquip === 'arma') {
    armasAB[inv.armaAtivaIdx] = null;
    armasABDur[inv.armaAtivaIdx] = null;
    equipados.arma = null;
    durabilidadesEquip.arma = null;
  } else {
    equipados[slotEquip] = null;
    durabilidadesEquip[slotEquip] = null;
  }

  return redimensionarMochilaParaEquipados({
    ...inv,
    mochila,
    equipados,
    durabilidadesEquip,
    armasAB,
    armasABDur,
  });
}

export function descartarSlotMochila(inv: EstadoInventario, slotIdx: number): EstadoInventario {
  if (!inv.mochila[slotIdx]) return inv;
  const mochila = inv.mochila.slice();
  mochila[slotIdx] = null;
  return limparAtalhosConstrucaoSemEstoque({ ...inv, mochila });
}

export function desgastarArmaAtiva(inv: EstadoInventario, pontos = 1): EstadoInventario {
  const idx = inv.armaAtivaIdx;
  const itemId = inv.armasAB[idx] ?? inv.equipados.arma;
  if (!itemId) return inv;
  const def = CATALOGO_ITENS[itemId];
  if (!def.durabilidadeMax) return inv;

  const atual =
    inv.armasAB[idx] !== null
      ? (inv.armasABDur[idx] ?? def.durabilidadeMax)
      : (inv.durabilidadesEquip.arma ?? def.durabilidadeMax);
  const nova = Math.max(0, atual - pontos);

  const armasAB: [TipoItemId | null, TipoItemId | null] = [...inv.armasAB];
  const armasABDur: [number | null, number | null] = [...inv.armasABDur];
  const equipados = { ...inv.equipados };
  const durabilidadesEquip = { ...inv.durabilidadesEquip };

  if (nova <= 0) {
    armasAB[idx] = null;
    armasABDur[idx] = null;
    equipados.arma = null;
    durabilidadesEquip.arma = null;
  } else {
    if (armasAB[idx] !== null) {
      armasABDur[idx] = nova;
    }
    equipados.arma = itemId;
    durabilidadesEquip.arma = nova;
  }

  return {
    ...inv,
    armasAB,
    armasABDur,
    equipados,
    durabilidadesEquip,
  };
}

export function transferirDoBauParaMochila(
  inv: EstadoInventario,
  bau: Array<SlotInventario | null>,
  bauIdx: number,
): { inv: EstadoInventario; bau: Array<SlotInventario | null>; transferiu: boolean } {
  const origem = bau[bauIdx];
  if (!origem) return { inv, bau, transferiu: false };

  const vazio = inv.mochila.findIndex((s) => s === null);
  if (vazio < 0) return { inv, bau, transferiu: false };

  const mochila = inv.mochila.slice();
  const novoBau = bau.slice();
  mochila[vazio] = { ...origem };
  novoBau[bauIdx] = null;

  return {
    inv: { ...inv, mochila },
    bau: novoBau,
    transferiu: true,
  };
}

export function transferirTodosDoBauParaMochila(
  inv: EstadoInventario,
  bau: Array<SlotInventario | null>,
): { inv: EstadoInventario; bau: Array<SlotInventario | null>; qtd: number } {
  const mochila = inv.mochila.slice();
  const novoBau = bau.slice();
  let qtd = 0;

  for (let i = 0; i < novoBau.length; i++) {
    const origem = novoBau[i];
    if (!origem) continue;
    const vazio = mochila.findIndex((s) => s === null);
    if (vazio < 0) break;
    mochila[vazio] = { ...origem };
    novoBau[i] = null;
    qtd++;
  }

  if (qtd === 0) return { inv, bau, qtd: 0 };
  return {
    inv: { ...inv, mochila },
    bau: novoBau,
    qtd,
  };
}

export function transferirDaMochilaParaBau(
  inv: EstadoInventario,
  bau: Array<SlotInventario | null>,
  mochilaIdx: number,
): { inv: EstadoInventario; bau: Array<SlotInventario | null>; transferiu: boolean } {
  const origem = inv.mochila[mochilaIdx];
  if (!origem) return { inv, bau, transferiu: false };

  const vazio = bau.findIndex((s) => s === null);
  if (vazio < 0) return { inv, bau, transferiu: false };

  const mochila = inv.mochila.slice();
  const novoBau = bau.slice();
  novoBau[vazio] = { ...origem };
  mochila[mochilaIdx] = null;

  return {
    inv: limparAtalhosConstrucaoSemEstoque({ ...inv, mochila }),
    bau: novoBau,
    transferiu: true,
  };
}

// ============================================================================
// Helpers de pilha, verificação de posse e sistema de fabricação manual/forno
// ============================================================================

export function calcularPesoItemNaMochila(inv: EstadoInventario, itemId: TipoItemId): number {
  const qtd = contarItemNaMochila(inv, itemId);
  return Math.round(qtd * CATALOGO_ITENS[itemId].peso * 100) / 100;
}

export function jogadorPossuiItem(inv: EstadoInventario, itemId: TipoItemId): boolean {
  if (contarItemNaMochila(inv, itemId) > 0) return true;
  if (inv.armasAB[0] === itemId || inv.armasAB[1] === itemId) return true;
  const chaves = Object.keys(inv.equipados) as SlotEquipamentoId[];
  for (let i = 0; i < chaves.length; i++) {
    if (inv.equipados[chaves[i]] === itemId) return true;
  }
  return false;
}

export function adicionarItemNaMochila(
  inv: EstadoInventario,
  itemId: TipoItemId,
  quantidade: number,
  durabilidade?: number,
): { inv: EstadoInventario; adicionados: number } {
  const def = CATALOGO_ITENS[itemId];
  if (!def || quantidade <= 0) return { inv, adicionados: 0 };

  const mochila = inv.mochila.slice();
  let restante = quantidade;

  // Empilha em slots existentes primeiro (se maxStack > 1)
  if (def.maxStack > 1) {
    for (let i = 0; i < mochila.length && restante > 0; i++) {
      const s = mochila[i];
      if (!s || s.itemId !== itemId) continue;
      const espaco = def.maxStack - s.quantidade;
      if (espaco <= 0) continue;
      const add = Math.min(espaco, restante);
      mochila[i] = { ...s, quantidade: s.quantidade + add };
      restante -= add;
    }
  }

  // Ocupa slots vazios com o restante
  for (let i = 0; i < mochila.length && restante > 0; i++) {
    if (mochila[i] !== null) continue;
    const add = Math.min(def.maxStack, restante);
    mochila[i] = {
      itemId,
      quantidade: add,
      durabilidade: def.categoria === 'equipamento' ? (durabilidade ?? def.durabilidadeMax) : undefined,
    };
    restante -= add;
  }

  const adicionados = quantidade - restante;
  if (adicionados <= 0) return { inv, adicionados: 0 };
  return { inv: { ...inv, mochila }, adicionados };
}

export function removerItemDaMochila(
  inv: EstadoInventario,
  itemId: TipoItemId,
  quantidade: number,
): { inv: EstadoInventario; ok: boolean } {
  if (quantidade <= 0) return { inv, ok: true };
  if (contarItemNaMochila(inv, itemId) < quantidade) return { inv, ok: false };

  const mochila = inv.mochila.slice();
  let restante = quantidade;

  for (let i = mochila.length - 1; i >= 0 && restante > 0; i--) {
    const s = mochila[i];
    if (!s || s.itemId !== itemId) continue;
    if (s.quantidade <= restante) {
      restante -= s.quantidade;
      mochila[i] = null;
    } else {
      mochila[i] = { ...s, quantidade: s.quantidade - restante };
      restante = 0;
    }
  }

  return { inv: limparAtalhosConstrucaoSemEstoque({ ...inv, mochila }), ok: true };
}

export interface IngredienteReceita {
  itemId: TipoItemId;
  quantidade: number;
}

export interface ReceitaFabricacao {
  id: string;
  resultadoId: TipoItemId;
  resultadoQtd: number;
  ingredientes: IngredienteReceita[];
  equipamentoNecessario?: TipoItemId;
  tempoSegundos?: number;
  nota?: string;
}

/**
 * Lista de receitas manuais (não precisa de mesa nem fornalha).
 * Baseadas em pedra, madeira e fibra vegetal.
 */
export const RECEITAS_MANUAIS: ReceitaFabricacao[] = [
  {
    id: 'machado_pedra',
    resultadoId: 'machado_pedra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 5 },
      { itemId: 'madeira', quantidade: 5 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Ferramenta para corte e coleta de madeira.',
  },
  {
    id: 'pa_madeira',
    resultadoId: 'pa_madeira',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    nota: 'Equipe em A ou B para cavar terra seca no chão.',
  },
  {
    id: 'arco_simples',
    resultadoId: 'arco_simples',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 4 },
    ],
    nota: 'Arma à distância leve.',
  },
  {
    id: 'flecha_simples',
    resultadoId: 'flecha',
    resultadoQtd: 4,
    ingredientes: [{ itemId: 'madeira', quantidade: 1 }],
    nota: 'Flecha simples: 4 flechas feitas só com 1 un. de madeira, sem mesa.',
  },
  {
    id: 'tocha_improvisada',
    resultadoId: 'tocha_improvisada',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 1 },
      { itemId: 'resina', quantidade: 1 },
      { itemId: 'fibra_grama', quantidade: 1 },
    ],
    nota: 'Equipamento da mão esquerda: ilumina ao redor por 5 minutos. Equipe para acender.',
  },
  {
    id: 'lanca_madeira',
    resultadoId: 'lanca_madeira',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    nota: 'Arma de bom alcance.',
  },
  {
    id: 'pederneira_pedra',
    resultadoId: 'pederneira_pedra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 1 },
    ],
    nota: 'Necessária para acender o forno de tijolos simples.',
  },
  {
    id: 'forno_tijolos',
    resultadoId: 'forno_tijolos',
    resultadoQtd: 1,
    ingredientes: [{ itemId: 'pedra', quantidade: 50 }],
    nota: 'Usado para criar tijolos de argila (custa 50 un. de pedra).'
  },
  {
    id: 'martelo_pedra',
    resultadoId: 'martelo_pedra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 6 },
      { itemId: 'madeira', quantidade: 5 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Mineração e forja inicial.',
  },
  {
    id: 'escudo_madeira',
    resultadoId: 'escudo_madeira',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 10 },
      { itemId: 'fibra_grama', quantidade: 4 },
    ],
    nota: 'Aumenta a proteção do personagem (+5).',
  },
  {
    id: 'escada_madeira_amarrada',
    resultadoId: 'escada_madeira_amarrada',
    resultadoQtd: 2,
    ingredientes: [
      { itemId: 'madeira', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Fixada em paredes verticais e empilhável. Segure W para subir.',
  },
  {
    id: 'tijolo_barro',
    resultadoId: 'tijolo_barro',
    resultadoQtd: 2,
    ingredientes: [{ itemId: 'terra_seca', quantidade: 2 }],
    nota: 'Bloco de alvenaria para paredes, pisos e escadas. Equipe no atalho de construção e posicione com a tecla C.',
  },
  {
    id: 'bloco_pedra',
    resultadoId: 'bloco_pedra',
    resultadoQtd: 2,
    ingredientes: [{ itemId: 'pedra', quantidade: 2 }],
    nota: 'Bloco de pedra para paredes, pisos e escadas. Equipe no atalho de construção e posicione com a tecla C.',
  },
  {
    id: 'tabua_madeira',
    resultadoId: 'tabua_madeira',
    resultadoQtd: 2,
    ingredientes: [{ itemId: 'madeira', quantidade: 2 }],
    nota: 'Tábuas para paredes, pisos e cercas. Equipe no atalho de construção e posicione com a tecla C.',
  },
  {
    id: 'picareta_pedra',
    resultadoId: 'picareta_pedra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 6 },
      { itemId: 'madeira', quantidade: 5 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Tier 1 (×1). Quebra rochas grandes, veios de carvão e cobre.',
  },
  {
    id: 'foice_pedra',
    resultadoId: 'foice_pedra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 4 },
      { itemId: 'madeira', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Tier 1 (×1). Colhe arbustos com espinhos sem sofrer dano.',
  },
  {
    id: 'mesa_artesanato',
    resultadoId: 'mesa_artesanato',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 4 },
      { itemId: 'pedra', quantidade: 2 },
    ],
    nota: 'Bancada de artesanato para fabricar bolsas maiores, flechas, arcos e equipamentos de couro.',
  },
  {
    id: 'forja_cobre',
    resultadoId: 'forja_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'pedra', quantidade: 30 },
      { itemId: 'tijolo_argila', quantidade: 10 },
      { itemId: 'madeira', quantidade: 10 },
    ],
    nota: 'Forja de média temperatura: funde cobre e forja ferramentas de cobre (requer martelo).',
  },
  {
    id: 'forja_ferro',
    resultadoId: 'forja_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'tijolo_argila', quantidade: 25 },
      { itemId: 'pedra', quantidade: 35 },
      { itemId: 'barra_cobre', quantidade: 6 },
    ],
    nota: 'Alto-forno de alta temperatura: funde ferro com carvão e forja itens de ferro (requer martelo).',
  },
  {
    id: 'tigela_madeira',
    resultadoId: 'tigela_madeira',
    resultadoQtd: 1,
    ingredientes: [{ itemId: 'madeira', quantidade: 3 }],
    nota: 'Recipiente de madeira para preparar sopas na Bancada Culinária.',
  },
  {
    id: 'odre_couro',
    resultadoId: 'odre_couro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 2 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    nota: 'Bolsa de couro costurada com fibra para carregar líquidos.',
  },
  {
    id: 'bancada_culinaria',
    resultadoId: 'bancada_culinaria',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 8 },
      { itemId: 'pedra', quantidade: 6 },
    ],
    nota: 'Bancada de cozinha colocável no chão para preparar sopas (ex.: Sopa de Cogumelo Roxa).',
  },
  {
    id: 'forno_tijolos_profissional',
    resultadoId: 'forno_tijolos_profissional',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'tijolo_argila', quantidade: 10 },
      { itemId: 'pedra', quantidade: 10 },
    ],
    nota: 'Forno profissional: 10 un. de tijolo de argila (barro queimado) + 10 un. de pedra. Queima tijolos com mais eficiência e produz carvão vegetal.',
  },
];

/**
 * Sub-abas da aba Criação (fabricação manual) do inventário.
 */
export type SubAbaCriacao = 'equipamentos' | 'construcao' | 'fabricacao';

export const SUBABAS_CRIACAO: ReadonlyArray<{ id: SubAbaCriacao; label: string }> = [
  { id: 'equipamentos', label: 'Equipamentos' },
  { id: 'construcao', label: 'Construção' },
  { id: 'fabricacao', label: 'Fabricação' },
];

/**
 * Estações de produção/artesanato e componentes de fabricação: vão para a sub-aba Fabricação,
 * mesmo quando são posicionáveis no mundo (servem para fazer outros itens).
 */
const ESTACOES_E_COMPONENTES_FABRICACAO = new Set<TipoItemId>([
  'mesa_artesanato',
  'bancada_culinaria',
  'forja_cobre',
  'forja_ferro',
  'forno_tijolos',
  'forno_tijolos_profissional',
  'tigela_madeira',
  'odre_couro',
]);

/** Itens de equipamento que não usam a categoria "equipamento" (ex.: munição). */
const ITENS_EQUIPAMENTO_EXTRA = new Set<TipoItemId>(['flecha', 'tocha_improvisada']);

/**
 * Classifica uma receita da aba Criação em uma das 3 sub-abas:
 * - Equipamentos: ferramentas, armas, armaduras, escudos, mochilas, arcos, flechas.
 * - Construção: itens equipados na barra de construção e posicionados no mundo que NÃO produzem
 *   outros itens (escadas, peças estruturais, baús, fogueiras/camas...).
 * - Fabricação: estações de produção (mesa de artesanato, bancada culinária, forjas, fornos) e
 *   componentes/recipientes usados para fazer outros itens (tigela, odre, tábuas, barras...).
 * Toda receita cai em exatamente uma sub-aba.
 */
export function classificarReceitaCriacao(receita: Pick<ReceitaFabricacao, 'resultadoId'>): SubAbaCriacao {
  const def = CATALOGO_ITENS[receita.resultadoId];
  if (def.categoria === 'equipamento' || ITENS_EQUIPAMENTO_EXTRA.has(def.id) || def.slotEquip) {
    return 'equipamentos';
  }
  if (ESTACOES_E_COMPONENTES_FABRICACAO.has(def.id)) return 'fabricacao';
  if (def.categoria === 'construcao') return 'construcao';
  return 'fabricacao';
}

export function receitasCriacaoDaSubAba(
  subAba: SubAbaCriacao,
  receitas: readonly ReceitaFabricacao[] = RECEITAS_MANUAIS,
): ReceitaFabricacao[] {
  return receitas.filter((r) => classificarReceitaCriacao(r) === subAba);
}

/**
 * Receita do tijolo de argila fabricado no forno de tijolos simples:
 * 4 un. de terra seca + 3 un. de madeira + equipamento pederneira.
 * Tempo de fabricação: 3 segundos por tijolo.
 */
export const RECEITA_TIJOLO_ARGILA: ReceitaFabricacao = {
  id: 'tijolo_argila',
  resultadoId: 'tijolo_argila',
  resultadoQtd: 1,
  ingredientes: [
    { itemId: 'terra_seca', quantidade: 4 },
    { itemId: 'madeira', quantidade: 3 },
  ],
  equipamentoNecessario: 'pederneira_pedra',
  tempoSegundos: 3,
};

export function podeFabricarReceita(
  inv: EstadoInventario,
  receita: ReceitaFabricacao,
  qtd = 1,
): { pode: boolean; motivo?: string } {
  if (qtd <= 0) return { pode: false, motivo: 'Quantidade inválida' };
  if (
    receita.equipamentoNecessario &&
    !jogadorPossuiItem(inv, receita.equipamentoNecessario)
  ) {
    return {
      pode: false,
      motivo: `Requer ${CATALOGO_ITENS[receita.equipamentoNecessario].nome}`,
    };
  }
  for (let i = 0; i < receita.ingredientes.length; i++) {
    const ing = receita.ingredientes[i];
    if (contarItemNaMochila(inv, ing.itemId) < ing.quantidade * qtd) {
      return {
        pode: false,
        motivo: `Falta ${CATALOGO_ITENS[ing.itemId].nome}`,
      };
    }
  }
  return { pode: true };
}

export function fabricarReceitaManual(
  inv: EstadoInventario,
  receita: ReceitaFabricacao,
): { inv: EstadoInventario; ok: boolean; erro?: string } {
  const check = podeFabricarReceita(inv, receita, 1);
  if (!check.pode) {
    return { inv, ok: false, erro: check.motivo };
  }

  let temp = inv;
  for (let i = 0; i < receita.ingredientes.length; i++) {
    const ing = receita.ingredientes[i];
    const r = removerItemDaMochila(temp, ing.itemId, ing.quantidade);
    if (!r.ok) {
      return { inv, ok: false, erro: `Falta ${CATALOGO_ITENS[ing.itemId].nome}` };
    }
    temp = r.inv;
  }

  const add = adicionarItemNaMochila(temp, receita.resultadoId, receita.resultadoQtd);
  if (add.adicionados < receita.resultadoQtd) {
    return { inv, ok: false, erro: 'Mochila cheia' };
  }

  return { inv: add.inv, ok: true };
}

export function maxFabricavelReceita(inv: EstadoInventario, receita: ReceitaFabricacao): number {
  if (
    receita.equipamentoNecessario &&
    !jogadorPossuiItem(inv, receita.equipamentoNecessario)
  ) {
    return 0;
  }
  let max = Infinity;
  for (let i = 0; i < receita.ingredientes.length; i++) {
    const ing = receita.ingredientes[i];
    const disponivel = contarItemNaMochila(inv, ing.itemId);
    const possivel = Math.floor(disponivel / ing.quantidade);
    if (possivel < max) max = possivel;
  }
  return Number.isFinite(max) ? Math.max(0, max) : 0;
}

const TILES_TERRA_COLETAVEL = new Set<string>([
  'terra_fertil_escura',
  'terra_fertil',
  'terra_comum',
  'terra_arida',
  'terra_humus',
  'terra_vermelha',
  'terra_ocre',
  'terra_rachada',
  'terra_vermelha_seca',
  'terra_arada_natural',
  'terra_encharcada',
  'terra_fertil_fria',
  'terra_rochosa',
  'trilha_de_terra',
  'trilha_de_animais',
  'ilhota_de_terra',
  'argila_seca',
  'lama_umida',
  'lama_tropical',
  'lama_densa',
  'lama_com_pocas',
  'poca_de_lama',
  'margem_de_rio_lama',
  'margem_lagoa_lama',
  'turfa',
]);

export function ehTileDeTerra(tileId: string): boolean {
  return TILES_TERRA_COLETAVEL.has(tileId);
}



// ---------------------------------------------------------------------------
// Atalhos do modo construção (tecla C)
// ---------------------------------------------------------------------------

export interface ResultadoEquiparConstrucao {
  inv: EstadoInventario;
  ok: boolean;
  erro?: string;
  slot?: IndiceConstrucao;
  jaEquipado?: boolean;
}

/**
 * Remove dos atalhos de construção qualquer item cuja quantidade na mochila chegou a 0
 * (após posicionar o último, descartar, usar em receita etc.). Itens com 0 nunca ficam no modo construção.
 */
export function limparAtalhosConstrucaoSemEstoque(inv: EstadoInventario): EstadoInventario {
  let mudou = false;
  const barra = inv.construcaoBarra.map((id) => {
    if (id && contarItemNaMochila(inv, id) <= 0) {
      mudou = true;
      return null;
    }
    return id;
  }) as BarraConstrucao;
  if (!mudou) return inv;
  let ativo = inv.construcaoAtivaIdx;
  if (!barra[ativo]) {
    const prox = barra.findIndex((id) => id !== null);
    ativo = (prox >= 0 ? prox : 0) as IndiceConstrucao;
  }
  return { ...inv, construcaoBarra: barra, construcaoAtivaIdx: ativo };
}

/**
 * Equipa um item posicionável (tijolo/bloco, escada, bancada, forja, forno) da mochila num atalho
 * de construção. Se já estiver equipado, apenas o seleciona. Usa o primeiro atalho vazio; se todos
 * estiverem ocupados, substitui o atalho ativo. O item continua na mochila (é consumido ao posicionar).
 */
export function equiparConstrucaoDaMochila(
  inv: EstadoInventario,
  slotMochilaIdx: number,
  slotAlvo?: IndiceConstrucao,
): ResultadoEquiparConstrucao {
  const base = limparAtalhosConstrucaoSemEstoque(inv);
  const slot = base.mochila[slotMochilaIdx];
  if (!slot || slot.quantidade <= 0) return { inv: base, ok: false, erro: 'Slot vazio.' };
  if (!ehItemPosicionavelConstrucao(slot.itemId)) {
    return { inv: base, ok: false, erro: 'Este item não é posicionável no modo construção.' };
  }
  const barra = [...base.construcaoBarra] as BarraConstrucao;
  const existente = barra.findIndex((id) => id === slot.itemId);
  if (existente >= 0) {
    return {
      inv: { ...base, construcaoAtivaIdx: existente as IndiceConstrucao },
      ok: true,
      slot: existente as IndiceConstrucao,
      jaEquipado: true,
    };
  }
  let destino: number;
  if (slotAlvo !== undefined) destino = slotAlvo;
  else {
    const vazio = barra.findIndex((id) => id === null);
    destino = vazio >= 0 ? vazio : base.construcaoAtivaIdx;
  }
  barra[destino] = slot.itemId;
  return {
    inv: { ...base, construcaoBarra: barra, construcaoAtivaIdx: destino as IndiceConstrucao },
    ok: true,
    slot: destino as IndiceConstrucao,
  };
}

/** Tira o item de um atalho de construção (o item continua na mochila). */
export function desequiparConstrucao(inv: EstadoInventario, idx: IndiceConstrucao): EstadoInventario {
  const base = limparAtalhosConstrucaoSemEstoque(inv);
  if (base.construcaoBarra[idx] === null) return base;
  const barra = [...base.construcaoBarra] as BarraConstrucao;
  barra[idx] = null;
  let ativo = base.construcaoAtivaIdx;
  if (ativo === idx) {
    const prox = barra.findIndex((id) => id !== null);
    ativo = (prox >= 0 ? prox : 0) as IndiceConstrucao;
  }
  return { ...base, construcaoBarra: barra, construcaoAtivaIdx: ativo };
}

/** Seleciona um atalho de construção (só se estiver ocupado). */
export function selecionarAtalhoConstrucao(inv: EstadoInventario, idx: IndiceConstrucao): EstadoInventario {
  const base = limparAtalhosConstrucaoSemEstoque(inv);
  if (!base.construcaoBarra[idx]) return base;
  return { ...base, construcaoAtivaIdx: idx };
}

/** Avança para o próximo atalho ocupado (tecla 3 no modo construção). */
export function proximoAtalhoConstrucao(inv: EstadoInventario): EstadoInventario {
  const base = limparAtalhosConstrucaoSemEstoque(inv);
  const n = base.construcaoBarra.length;
  for (let passo = 1; passo <= n; passo++) {
    const i = (base.construcaoAtivaIdx + passo) % n;
    if (base.construcaoBarra[i]) return { ...base, construcaoAtivaIdx: i as IndiceConstrucao };
  }
  return base;
}

/** Item atualmente selecionado no modo construção (ou null se nada estiver equipado). */
export function obterItemConstrucaoAtivo(inv: EstadoInventario): TipoItemConstrucao | null {
  const base = limparAtalhosConstrucaoSemEstoque(inv);
  return base.construcaoBarra[base.construcaoAtivaIdx] ?? null;
}

/**
 * Regras de coleta ativa de recursos (árvores, rochas, veios de minério, arbustos com espinhos),
 * multiplicadores por tier de ferramenta, regra estrita de não-regeneração (apenas moitas reaparecem)
 * e sistema das duas forjas (Forja de Cobre e Forja de Ferro) com exigência de martelo.
 */

import type { TipoProp } from '../tipos';
import {
  CATALOGO_ITENS,
  adicionarItemNaMochila,
  contarItemNaMochila,
  jogadorPossuiItem,
  removerItemDaMochila,
  type EstadoInventario,
  type IngredienteReceita,
  type TipoFerramentaColeta,
  type TipoItemId,
} from './inventarioLogica';

export type TipoForja =
  | 'forja_cobre'
  | 'forja_ferro'
  | 'mesa_artesanato'
  | 'bancada_culinaria'
  | 'forno_tijolos_profissional';

export interface ReceitaForja {
  id: string;
  forja: TipoForja;
  categoriaForja: 'fundicao' | 'forja';
  resultadoId: TipoItemId;
  resultadoQtd: number;
  ingredientes: IngredienteReceita[];
  requerMartelo: boolean;
  nota: string;
}

export interface DropColeta {
  itemId: TipoItemId;
  quantidade: number;
}

export interface InfoNodoColeta {
  nome: string;
  categoria: 'arvore' | 'arvore_nobre' | 'rocha' | 'carvao' | 'cobre' | 'ferro' | 'prata' | 'ouro' | 'moita' | 'moita_espinhos' | 'cogumelo';
  ferramentaEsperada: TipoFerramentaColeta | 'qualquer' | 'foice';
  tierMinimo: 0 | 1 | 2;
  vidaMaxima: number;
  reaparece: boolean;
  dica: string;
}

export interface ResultadoAvaliacaoColeta {
  permitido: boolean;
  danoJogador: number;
  causaDano?: string;
  aviso?: string;
  multiplicador: number;
  danoAoNodo: number;
}

/** Apenas moitas/arbustos reaparecem após 16 horas de jogo. Rochas, minérios, árvores e galhos NUNCA reaparecem. */
export const HORAS_RESPAWN_MOITA = 16;

export const DANO_ARBUSTO_ESPINHOS = 2;

export const MARTELOS_VALIDOS: ReadonlyArray<TipoItemId> = [
  'martelo_pedra',
  'martelo_cobre',
  'martelo_ferro',
];

export const FOICES_VALIDAS: ReadonlyArray<TipoItemId> = [
  'foice_pedra',
  'foice_cobre',
  'foice_ferro',
];

const ARVORES_NORMAIS = new Set<TipoProp>([
  'arvore_temperada',
  'arvore_carvalho',
  'pinheiro',
  'pinheiro_neve',
  'betula',
  'arvore_tropical',
  'palmeira',
  'bambu',
  'acacia',
  'baoba',
  'cipreste',
  'arvore_morta',
  'arvore_outonal',
  'arvore_salgueiro',
  'tronco',
]);

const ROCHAS_COMUNS = new Set<TipoProp>([
  'pedra_grande',
  'rocha_grande',
  'mesa_rocha',
]);

const MOITAS_NORMAIS = new Set<TipoProp>(['arbusto', 'arbusto_frutas']);

export function obterInfoFerramenta(itemId: TipoItemId | null): {
  tipo: TipoFerramentaColeta | null;
  tier: 0 | 1 | 2 | 3;
  multiplicador: number;
} {
  if (!itemId) return { tipo: null, tier: 0, multiplicador: 1 };
  const def = CATALOGO_ITENS[itemId];
  if (!def || !def.tipoFerramenta) {
    return { tipo: null, tier: 0, multiplicador: 1 };
  }
  const tier = def.tierFerramenta ?? 1;
  const multiplicador = def.multiplicadorColeta ?? tier;
  return { tipo: def.tipoFerramenta, tier, multiplicador };
}

export function ehFoice(itemId: TipoItemId | null): boolean {
  return itemId !== null && FOICES_VALIDAS.includes(itemId);
}

export function ehMartelo(itemId: TipoItemId | null): boolean {
  return itemId !== null && MARTELOS_VALIDOS.includes(itemId);
}

/** Verifica se o jogador tem um martelo equipado (mão A/B ou slot arma) ou guardado na mochila. */
export function obterMarteloDoJogador(inv: EstadoInventario): TipoItemId | null {
  for (const m of MARTELOS_VALIDOS) {
    if (jogadorPossuiItem(inv, m)) return m;
  }
  return null;
}

export function jogadorPossuiMartelo(inv: EstadoInventario): boolean {
  return obterMarteloDoJogador(inv) !== null;
}

/** Regra estrita: apenas moitas e arbustos (incluindo espinhosos) podem reaparecer. */
export function nodoReaparece(tipo: TipoProp | 'graveto' | 'pedregulho'): boolean {
  return tipo === 'arbusto' || tipo === 'arbusto_frutas' || tipo === 'arbusto_espinhos' || tipo === 'cogumelo';
}

/**
 * Dano por golpe de machado em árvores.
 * Árvore comum (vida 70): pedra 7/golpe → 10 golpes; cobre 10/golpe → 7 golpes; ferro 14/golpe → 5 golpes.
 * Árvore nobre (vida 70): cobre 7/golpe → 10 golpes; ferro 10/golpe → 7 golpes.
 */
export function calcularDanoMachadoArvore(tier: number, nobre: boolean): number {
  if (nobre) return tier >= 3 ? 10 : 7;
  if (tier >= 3) return 14;
  if (tier >= 2) return 10;
  return 7;
}

/** Madeira obtida ao derrubar uma árvore comum conforme o tier do machado. */
export function obterRendimentoMadeiraArvore(tier: number): number {
  if (tier >= 3) return 18;
  if (tier >= 2) return 13;
  return 10;
}

/**
 * Dano por golpe de picareta ou martelo em rochas e veios.
 * Rocha comum / carvão / cobre (vida 70): pedra 7 → 10 golpes; cobre 10 → 7 golpes; ferro 14 → 5 golpes.
 * Veios raros (ferro / prata / ouro, vida 70, Tier 2+): cobre 7 → 10 golpes; ferro 10 → 7 golpes.
 */
export function calcularDanoMineracaoRocha(tier: number, raro: boolean): number {
  if (raro) return tier >= 3 ? 10 : 7;
  if (tier >= 3) return 14;
  if (tier >= 2) return 10;
  return 7;
}

/** Pedras obtidas ao quebrar uma rocha grande ou veio conforme o tier da ferramenta. */
export function obterRendimentoPedraRocha(tier: number): number {
  if (tier >= 3) return 18;
  if (tier >= 2) return 13;
  return 10;
}

export function obterInfoNodoColeta(tipo: TipoProp): InfoNodoColeta | null {
  if (tipo === 'arvore_nobre') {
    return {
      nome: 'Árvore grande (madeira nobre)',
      categoria: 'arvore_nobre',
      ferramentaEsperada: 'machado',
      tierMinimo: 2,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Requer machado de cobre ou ferro (Tier 2+)',
    };
  }
  if (ARVORES_NORMAIS.has(tipo)) {
    return {
      nome: 'Árvore',
      categoria: 'arvore',
      ferramentaEsperada: 'machado',
      tierMinimo: 1,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Use um machado para derrubar',
    };
  }
  if (tipo === 'veio_ouro') {
    return {
      nome: 'Veio de ouro',
      categoria: 'ouro',
      ferramentaEsperada: 'picareta',
      tierMinimo: 2,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Requer picareta ou martelo de cobre/ferro (Tier 2+)',
    };
  }
  if (tipo === 'veio_prata') {
    return {
      nome: 'Veio de prata',
      categoria: 'prata',
      ferramentaEsperada: 'picareta',
      tierMinimo: 2,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Requer picareta ou martelo de cobre/ferro (Tier 2+)',
    };
  }
  if (tipo === 'veio_ferro') {
    return {
      nome: 'Veio de ferro',
      categoria: 'ferro',
      ferramentaEsperada: 'picareta',
      tierMinimo: 2,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Requer picareta ou martelo de cobre/ferro (Tier 2+)',
    };
  }
  if (tipo === 'veio_cobre' || tipo === 'veio_minerio') {
    return {
      nome: 'Veio de cobre',
      categoria: 'cobre',
      ferramentaEsperada: 'picareta',
      tierMinimo: 1,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Use picareta ou martelo para extrair cobre',
    };
  }
  if (tipo === 'veio_carvao') {
    return {
      nome: 'Veio de carvão',
      categoria: 'carvao',
      ferramentaEsperada: 'picareta',
      tierMinimo: 1,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Use picareta ou martelo para extrair carvão',
    };
  }
  if (ROCHAS_COMUNS.has(tipo)) {
    return {
      nome: tipo === 'rocha_grande' ? 'Rocha grande de mineração' : 'Rocha',
      categoria: 'rocha',
      ferramentaEsperada: 'picareta',
      tierMinimo: 1,
      vidaMaxima: 70,
      reaparece: false,
      dica: 'Use picareta ou martelo para quebrar pedra e sílex',
    };
  }
  if (tipo === 'arbusto_espinhos') {
    return {
      nome: 'Arbusto com espinhos',
      categoria: 'moita_espinhos',
      ferramentaEsperada: 'foice',
      tierMinimo: 1,
      vidaMaxima: 1,
      reaparece: true,
      dica: 'Use uma foice para colher sem sofrer dano',
    };
  }
  if (tipo === 'cogumelo') {
    return {
      nome: 'Cogumelos',
      categoria: 'cogumelo',
      ferramentaEsperada: 'qualquer',
      tierMinimo: 0,
      vidaMaxima: 1,
      reaparece: true,
      dica: 'Colha com a mão',
    };
  }
  if (MOITAS_NORMAIS.has(tipo)) {
    return {
      nome: tipo === 'arbusto_frutas' ? 'Moita frutífera' : 'Moita',
      categoria: 'moita',
      ferramentaEsperada: 'qualquer',
      tierMinimo: 0,
      vidaMaxima: 1,
      reaparece: true,
      dica: 'Colha com a mão ou use foice para maior rendimento',
    };
  }
  return null;
}

export function avaliarColetaNodo(
  tipo: TipoProp,
  ferramentaEquipada: TipoItemId | null,
): ResultadoAvaliacaoColeta {
  const info = obterInfoNodoColeta(tipo);
  if (!info) {
    return { permitido: false, danoJogador: 0, multiplicador: 1, danoAoNodo: 0 };
  }

  const f = obterInfoFerramenta(ferramentaEquipada);

  // Arbusto com espinhos: só foice colhe sem dano!
  if (info.categoria === 'moita_espinhos') {
    if (f.tipo === 'foice') {
      return {
        permitido: true,
        danoJogador: 0,
        multiplicador: f.multiplicador,
        danoAoNodo: 1,
      };
    }
    return {
      permitido: false,
      danoJogador: DANO_ARBUSTO_ESPINHOS,
      causaDano: 'Arbusto com espinhos',
      aviso: 'Use uma foice para colher arbustos com espinhos sem se ferir!',
      multiplicador: 1,
      danoAoNodo: 0,
    };
  }

  // Moita normal: mão funciona (1×), foice multiplica (1×/2×/3×)
  if (info.categoria === 'moita') {
    return {
      permitido: true,
      danoJogador: 0,
      multiplicador: f.tipo === 'foice' ? f.multiplicador : 1,
      danoAoNodo: 1,
    };
  }

  // Árvores exigem machado
  if (info.categoria === 'arvore' || info.categoria === 'arvore_nobre') {
    if (f.tipo !== 'machado') {
      return {
        permitido: false,
        danoJogador: 0,
        aviso:
          info.categoria === 'arvore_nobre'
            ? 'Árvore de madeira nobre exige machado de cobre ou ferro!'
            : 'Use um machado para derrubar árvores!',
        multiplicador: 1,
        danoAoNodo: 0,
      };
    }
    if (f.tier < info.tierMinimo) {
      return {
        permitido: false,
        danoJogador: 0,
        aviso: 'Esta árvore nobre exige machado de cobre ou ferro (Tier 2+)!',
        multiplicador: 1,
        danoAoNodo: 0,
      };
    }
    return {
      permitido: true,
      danoJogador: 0,
      multiplicador: f.multiplicador,
      danoAoNodo: calcularDanoMachadoArvore(f.tier, info.categoria === 'arvore_nobre'),
    };
  }

  // Cogumelos: coletáveis com a mão
  if (info.categoria === 'cogumelo') {
    return { permitido: true, danoJogador: 0, multiplicador: 1, danoAoNodo: 1 };
  }

  // Rochas e veios minerais exigem picareta ou martelo
  const ferramentaMineral = f.tipo === 'picareta' || f.tipo === 'martelo';
  if (!ferramentaMineral) {
    return {
      permitido: false,
      danoJogador: 0,
      aviso:
        info.categoria === 'ferro'
          ? 'Veio de ferro exige picareta ou martelo de cobre/ferro!'
          : 'Use uma picareta ou martelo para minerar esta rocha!',
      multiplicador: 1,
      danoAoNodo: 0,
    };
  }
  const ehRaro = info.categoria === 'ferro' || info.categoria === 'prata' || info.categoria === 'ouro';
  if (f.tier < info.tierMinimo) {
    return {
      permitido: false,
      danoJogador: 0,
      aviso: `${info.nome} exige picareta ou martelo de cobre ou ferro (Tier 2+)!`,
      multiplicador: 1,
      danoAoNodo: 0,
    };
  }

  return {
    permitido: true,
    danoJogador: 0,
    multiplicador: f.multiplicador,
    danoAoNodo: calcularDanoMineracaoRocha(f.tier, ehRaro),
  };
}

export function calcularDropsColetaNodo(
  tipo: TipoProp,
  ferramentaEquipada: TipoItemId | null,
  sementeAleatoria = 0.5,
): DropColeta[] {
  const info = obterInfoNodoColeta(tipo);
  if (!info) return [];
  const f = obterInfoFerramenta(ferramentaEquipada);
  const mult = Math.max(1, f.multiplicador);

  switch (info.categoria) {
    case 'arvore': {
      const drops: DropColeta[] = [
        { itemId: 'madeira', quantidade: obterRendimentoMadeiraArvore(f.tipo === 'machado' ? f.tier : 1) },
        { itemId: 'muda_arvore', quantidade: 1 },
      ];
      if (sementeAleatoria < 0.45) {
        drops.push({ itemId: 'resina', quantidade: mult });
      }
      return drops;
    }
    case 'arvore_nobre': {
      const tierNobre = f.tipo === 'machado' ? Math.max(2, f.tier) : 2;
      return [
        { itemId: 'madeira_nobre', quantidade: tierNobre >= 3 ? 14 : 10 },
        { itemId: 'madeira', quantidade: tierNobre >= 3 ? 5 : 3 },
        { itemId: 'resina', quantidade: mult },
        { itemId: 'muda_arvore', quantidade: 1 },
      ];
    }
    case 'rocha': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? f.tier : 1;
      const drops: DropColeta[] = [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
      ];
      if (sementeAleatoria < 0.55) {
        drops.push({ itemId: 'silex', quantidade: mult });
      }
      return drops;
    }
    case 'carvao': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? f.tier : 1;
      return [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
        { itemId: 'carvao', quantidade: tierMin >= 3 ? 10 : tierMin >= 2 ? 7 : 4 },
      ];
    }
    case 'cobre': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? f.tier : 1;
      return [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
        { itemId: 'minerio_cobre', quantidade: tierMin >= 3 ? 9 : tierMin >= 2 ? 6 : 3 },
      ];
    }
    case 'ferro': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? Math.max(2, f.tier) : 2;
      return [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
        { itemId: 'minerio_ferro', quantidade: tierMin >= 3 ? 7 : 4 },
      ];
    }
    case 'prata': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? Math.max(2, f.tier) : 2;
      return [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
        { itemId: 'minerio_prata', quantidade: tierMin >= 3 ? 6 : 3 },
      ];
    }
    case 'ouro': {
      const tierMin = f.tipo === 'picareta' || f.tipo === 'martelo' ? Math.max(2, f.tier) : 2;
      return [
        { itemId: 'pedra', quantidade: obterRendimentoPedraRocha(tierMin) },
        { itemId: 'minerio_ouro', quantidade: tierMin >= 3 ? 5 : 2 },
      ];
    }
    case 'cogumelo':
      return [{ itemId: 'cogumelo', quantidade: 1 + (sementeAleatoria < 0.35 ? 1 : 0) }];
    case 'moita_espinhos':
      return [
        { itemId: 'amora_roxa', quantidade: 2 * mult },
        { itemId: 'fibra_grama', quantidade: 2 * mult },
        { itemId: 'erva_medicinal', quantidade: mult },
        { itemId: 'semente', quantidade: mult },
      ];
    case 'moita': {
      const m = f.tipo === 'foice' ? mult : 1;
      const drops: DropColeta[] = [
        { itemId: 'fibra_grama', quantidade: 2 * m },
        { itemId: 'semente', quantidade: m },
      ];
      if (f.tipo === 'foice' || sementeAleatoria < 0.4) {
        drops.push({ itemId: 'erva_medicinal', quantidade: 1 });
      }
      return drops;
    }
  }
}

/** Receitas da Forja de Cobre (temperatura média: funde cobre com madeira ou carvão, forja Tier 2 com martelo). */
export const RECEITAS_FORJA_COBRE: ReceitaForja[] = [
  {
    id: 'cobre_fundir_carvao',
    forja: 'forja_cobre',
    categoriaForja: 'fundicao',
    resultadoId: 'barra_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'minerio_cobre', quantidade: 2 },
      { itemId: 'carvao', quantidade: 1 },
    ],
    requerMartelo: false,
    nota: 'Fundição eficiente de cobre usando carvão mineral.',
  },
  {
    id: 'cobre_fundir_madeira',
    forja: 'forja_cobre',
    categoriaForja: 'fundicao',
    resultadoId: 'barra_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'minerio_cobre', quantidade: 2 },
      { itemId: 'madeira', quantidade: 3 },
    ],
    requerMartelo: false,
    nota: 'Forja de cobre opera em temperatura menor e aceita lenha.',
  },
  {
    id: 'forjar_picareta_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'picareta_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 3 },
      { itemId: 'madeira', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 2 (×2). Permite extrair minério de ferro.',
  },
  {
    id: 'forjar_machado_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'machado_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 3 },
      { itemId: 'madeira', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 2 (×2). Permite derrubar árvores grandes de madeira nobre.',
  },
  {
    id: 'forjar_martelo_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'martelo_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 4 },
      { itemId: 'madeira', quantidade: 4 },
    ],
    requerMartelo: true,
    nota: 'Tier 2 (×2). Martelo reforçado para mineração e forja.',
  },
  {
    id: 'forjar_foice_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'foice_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 2 },
      { itemId: 'madeira', quantidade: 3 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 2 (×2). Colhe arbustos com espinhos em dobro sem dano.',
  },
  {
    id: 'forjar_espada_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'espada_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 4 },
      { itemId: 'madeira', quantidade: 2 },
      { itemId: 'couro', quantidade: 1 },
    ],
    requerMartelo: true,
    nota: 'Espada resistente de cobre (+10 de dano).',
  },
  {
    id: 'forjar_lanca_cobre',
    forja: 'forja_cobre',
    categoriaForja: 'forja',
    resultadoId: 'lanca_cobre',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_cobre', quantidade: 3 },
      { itemId: 'madeira', quantidade: 5 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Lança de cobre com alcance estendido (+11 de dano).',
  },
];

/** Receitas da Forja de Ferro (alta temperatura: exige carvão para ferro, forja Tier 3 com martelo). */
export const RECEITAS_FORJA_FERRO: ReceitaForja[] = [
  {
    id: 'ferro_fundir_carvao',
    forja: 'forja_ferro',
    categoriaForja: 'fundicao',
    resultadoId: 'barra_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'minerio_ferro', quantidade: 2 },
      { itemId: 'carvao', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Alta temperatura com carvão mineral para purificar ferro.',
  },
  {
    id: 'ferro_fundir_cobre_rapido',
    forja: 'forja_ferro',
    categoriaForja: 'fundicao',
    resultadoId: 'barra_cobre',
    resultadoQtd: 2,
    ingredientes: [
      { itemId: 'minerio_cobre', quantidade: 3 },
      { itemId: 'carvao', quantidade: 1 },
    ],
    requerMartelo: false,
    nota: 'Funde cobre em lote com melhor rendimento.',
  },
  {
    id: 'forjar_picareta_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'picareta_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 3 },
      { itemId: 'madeira_nobre', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 3 (×3). Máxima extração de rochas e minérios.',
  },
  {
    id: 'forjar_machado_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'machado_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 3 },
      { itemId: 'madeira_nobre', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 3 (×3). Corte pesado de árvores comuns e nobres.',
  },
  {
    id: 'forjar_martelo_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'martelo_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 4 },
      { itemId: 'madeira_nobre', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 3 (×3). Martelo mestre para forja e mineração.',
  },
  {
    id: 'forjar_foice_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'foice_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 2 },
      { itemId: 'madeira_nobre', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Tier 3 (×3). Colheita tripla de fibras, ervas e espinheiros.',
  },
  {
    id: 'forjar_espada_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'espada_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 4 },
      { itemId: 'madeira_nobre', quantidade: 1 },
      { itemId: 'couro', quantidade: 2 },
    ],
    requerMartelo: true,
    nota: 'Lâmina pesada de ferro forjado (+14 de dano).',
  },
  {
    id: 'forjar_adaga_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'adaga_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 2 },
      { itemId: 'couro', quantidade: 1 },
    ],
    requerMartelo: true,
    nota: 'Adaga rápida de ferro (+6 de dano).',
  },
  {
    id: 'forjar_lanca_militar',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'lanca_militar',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 3 },
      { itemId: 'madeira_nobre', quantidade: 3 },
      { itemId: 'couro', quantidade: 1 },
    ],
    requerMartelo: true,
    nota: 'Lança militar de ferro com alcance estendido (+15 de dano).',
  },
  {
    id: 'forjar_arco_ferro',
    forja: 'forja_ferro',
    categoriaForja: 'forja',
    resultadoId: 'arco_ferro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ferro', quantidade: 2 },
      { itemId: 'madeira_nobre', quantidade: 3 },
      { itemId: 'fibra_grama', quantidade: 4 },
    ],
    requerMartelo: true,
    nota: 'Arco composto reforçado em ferro (+11 de dano).',
  },
];

export const RECEITAS_MESA_ARTESANATO: ReceitaForja[] = [
  {
    id: 'artesanato_bolsa_fibra',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'bolsa_fibra',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'fibra_grama', quantidade: 12 },
      { itemId: 'madeira', quantidade: 3 },
    ],
    requerMartelo: false,
    nota: 'Expande sua mochila em +6 espaços e +15 kg de carga.',
  },
  {
    id: 'artesanato_bolsa_couro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'bolsa_couro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 8 },
    ],
    requerMartelo: false,
    nota: 'Expande sua mochila em +12 espaços e +30 kg de carga.',
  },
  {
    id: 'artesanato_mochila_aventureiro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'mochila_aventureiro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 10 },
      { itemId: 'fibra_grama', quantidade: 10 },
      { itemId: 'barra_cobre', quantidade: 3 },
    ],
    requerMartelo: false,
    nota: 'Expande sua mochila em +18 espaços e +45 kg de carga.',
  },
  {
    id: 'artesanato_mochila_expedicao',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'mochila_expedicao',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 14 },
      { itemId: 'barra_ferro', quantidade: 4 },
      { itemId: 'barra_prata', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Mochila máxima: +24 espaços e +65 kg de carga.',
  },
  {
    id: 'artesanato_flechas',
    forja: 'mesa_artesanato',
    categoriaForja: 'fundicao',
    resultadoId: 'flecha',
    resultadoQtd: 10,
    ingredientes: [
      { itemId: 'madeira', quantidade: 3 },
      { itemId: 'pedra', quantidade: 2 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Fabrica um pacote com 10 flechas.',
  },
  {
    id: 'artesanato_arco_simples',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'arco_simples',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 6 },
      { itemId: 'fibra_grama', quantidade: 6 },
    ],
    requerMartelo: false,
    nota: 'Arco de madeira leve (segure para puxar, solte para disparar).',
  },
  {
    id: 'artesanato_elmo_couro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'elmo_couro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 3 },
    ],
    requerMartelo: false,
    nota: 'Proteção leve para a cabeça (+3 proteção).',
  },
  {
    id: 'artesanato_armadura_couro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'armadura_couro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 8 },
      { itemId: 'fibra_grama', quantidade: 6 },
    ],
    requerMartelo: false,
    nota: 'Armadura de couro curtido (+6 proteção).',
  },
  {
    id: 'artesanato_botas_couro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'botas_couro',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'couro', quantidade: 4 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Botas resistentes de couro (+2 proteção).',
  },
  {
    id: 'artesanato_escudo_madeira',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'escudo_madeira',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'madeira', quantidade: 8 },
      { itemId: 'couro', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Escudo de madeira reforçado (+4 proteção).',
  },
  {
    id: 'artesanato_amuleto_ouro',
    forja: 'mesa_artesanato',
    categoriaForja: 'forja',
    resultadoId: 'amuleto',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'barra_ouro', quantidade: 1 },
      { itemId: 'fibra_grama', quantidade: 2 },
    ],
    requerMartelo: false,
    nota: 'Amuleto de viagem forjado com ouro (+1 proteção).',
  },
];

/** Receitas da Bancada Culinária. */
export const RECEITAS_BANCADA_CULINARIA: ReceitaForja[] = [
  {
    id: 'culinaria_sopa_cogumelo_roxa',
    forja: 'bancada_culinaria',
    categoriaForja: 'forja',
    resultadoId: 'sopa_cogumelo_roxa',
    resultadoQtd: 1,
    ingredientes: [
      { itemId: 'tigela_madeira', quantidade: 1 },
      { itemId: 'cogumelo', quantidade: 1 },
      { itemId: 'amora_roxa', quantidade: 1 },
    ],
    requerMartelo: false,
    nota: 'Reduz em 50% o consumo de energia em trabalhos de madeira e pedra por 5 minutos.',
  },
];

/**
 * Receitas do Forno de Tijolos Profissional (queima instantânea, sem exigir martelo).
 * Mais eficiente que o forno simples (4 un. terra seca + 3 un. madeira -> 1 tijolo):
 * aqui 3 un. terra seca + 1 un. madeira rendem 2 tijolos.
 */
export const RECEITAS_FORNO_TIJOLOS_PROFISSIONAL: ReceitaForja[] = [
  {
    id: 'forno_prof_tijolo_argila',
    forja: 'forno_tijolos_profissional',
    categoriaForja: 'fundicao',
    resultadoId: 'tijolo_argila',
    resultadoQtd: 2,
    ingredientes: [
      { itemId: 'terra_seca', quantidade: 3 },
      { itemId: 'madeira', quantidade: 1 },
    ],
    requerMartelo: false,
    nota: 'Queima eficiente: 3 un. de terra seca + 1 un. de madeira rendem 2 un. de tijolo de argila.',
  },
  {
    id: 'forno_prof_carvao_vegetal',
    forja: 'forno_tijolos_profissional',
    categoriaForja: 'fundicao',
    resultadoId: 'carvao',
    resultadoQtd: 2,
    ingredientes: [{ itemId: 'madeira', quantidade: 4 }],
    requerMartelo: false,
    nota: 'Carboniza 4 un. de madeira em 2 un. de carvão vegetal para as forjas.',
  },
  {
    id: 'forno_prof_lote_tijolos',
    forja: 'forno_tijolos_profissional',
    categoriaForja: 'fundicao',
    resultadoId: 'tijolo_argila',
    resultadoQtd: 6,
    ingredientes: [
      { itemId: 'terra_seca', quantidade: 8 },
      { itemId: 'madeira', quantidade: 2 },
      { itemId: 'carvao', quantidade: 1 },
    ],
    requerMartelo: false,
    nota: 'Lote grande: 8 un. de terra seca + 2 un. de madeira + 1 un. de carvão rendem 6 un. de tijolo de argila.',
  },
];

export function obterReceitasForja(tipo: TipoForja): ReceitaForja[] {
  if (tipo === 'forno_tijolos_profissional') return RECEITAS_FORNO_TIJOLOS_PROFISSIONAL;
  if (tipo === 'mesa_artesanato') return RECEITAS_MESA_ARTESANATO;
  if (tipo === 'bancada_culinaria') return RECEITAS_BANCADA_CULINARIA;
  return tipo === 'forja_cobre' ? RECEITAS_FORJA_COBRE : RECEITAS_FORJA_FERRO;
}

export function podeFabricarNaForja(
  inv: EstadoInventario,
  receita: ReceitaForja,
): { ok: boolean; motivo?: string } {
  if (receita.requerMartelo && !jogadorPossuiMartelo(inv)) {
    return {
      ok: false,
      motivo: 'Requer um martelo (pedra, cobre ou ferro) equipado ou na mochila.',
    };
  }
  for (const ing of receita.ingredientes) {
    const tem = contarItemNaMochila(inv, ing.itemId);
    if (tem < ing.quantidade) {
      const def = CATALOGO_ITENS[ing.itemId];
      return {
        ok: false,
        motivo: `Falta ${def.nome} (${tem}/${ing.quantidade}).`,
      };
    }
  }
  return { ok: true };
}

export function fabricarNaForja(
  inv: EstadoInventario,
  receita: ReceitaForja,
): { inv: EstadoInventario; ok: boolean; erro?: string } {
  const check = podeFabricarNaForja(inv, receita);
  if (!check.ok) return { inv, ok: false, erro: check.motivo };

  let atual = inv;
  for (const ing of receita.ingredientes) {
    const r = removerItemDaMochila(atual, ing.itemId, ing.quantidade);
    if (!r.ok) return { inv, ok: false, erro: 'Ingredientes insuficientes.' };
    atual = r.inv;
  }

  const add = adicionarItemNaMochila(atual, receita.resultadoId, receita.resultadoQtd);
  if (add.adicionados < receita.resultadoQtd) {
    return { inv, ok: false, erro: 'Mochila cheia ou sem espaço para o item forjado.' };
  }
  return { inv: add.inv, ok: true };
}

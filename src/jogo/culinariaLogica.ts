/**
 * Lógica da culinária, dos slots de consumíveis e dos espinhos:
 * - Botão "Equipar" de todo consumível nos 4 slots de consumíveis.
 * - Buff da Sopa de Cogumelo Roxa (5 min, -50% de energia em trabalhos de madeira/pedra).
 * - Dano dos arbustos com espinhos ao atravessá-los.
 */
import {
  CATALOGO_ITENS,
  type EstadoInventario,
  type TipoItemId,
} from './inventarioLogica';
import type { TipoProp } from '../tipos';

export type IndiceConsumivel = 0 | 1 | 2 | 3;

export function ehItemConsumivel(itemId: TipoItemId | null | undefined): boolean {
  if (!itemId) return false;
  return CATALOGO_ITENS[itemId]?.categoria === 'consumivel';
}

/** Todos os consumíveis do catálogo podem ser equipados nos 4 slots de consumíveis. */
export function listarConsumiveisDoCatalogo(): TipoItemId[] {
  return (Object.keys(CATALOGO_ITENS) as TipoItemId[]).filter((id) => ehItemConsumivel(id));
}

export interface ResultadoEquiparConsumivel {
  inv: EstadoInventario;
  ok: boolean;
  slot?: IndiceConsumivel;
  /** true quando o item já estava equipado (apenas seleciona o slot). */
  jaEquipado?: boolean;
  /** Item que foi substituído quando todos os 4 slots estavam ocupados. */
  substituiu?: TipoItemId | null;
  erro?: string;
}

/**
 * Equipa um consumível da mochila em um dos 4 slots de consumíveis.
 * O slot guarda apenas a referência do item; a quantidade exibida é a da mochila.
 * Ordem: se já estiver equipado, seleciona esse slot; senão usa o primeiro slot vazio;
 * se todos estiverem ocupados, substitui o slot alvo (ou o slot ativo) e o seleciona.
 */
export function equiparConsumivelDaMochila(
  inv: EstadoInventario,
  slotMochilaIdx: number,
  slotAlvo?: IndiceConsumivel,
): ResultadoEquiparConsumivel {
  const slot = inv.mochila[slotMochilaIdx];
  if (!slot || slot.quantidade <= 0) return { inv, ok: false, erro: 'Slot vazio.' };
  if (!ehItemConsumivel(slot.itemId)) {
    return { inv, ok: false, erro: 'Este item não é consumível.' };
  }
  const barra = [...inv.consumiveisBarra] as EstadoInventario['consumiveisBarra'];
  const existente = barra.findIndex((id) => id === slot.itemId);
  if (existente >= 0) {
    return {
      inv: { ...inv, consumivelAtivoIdx: existente as IndiceConsumivel },
      ok: true,
      slot: existente as IndiceConsumivel,
      jaEquipado: true,
    };
  }
  let destino: number;
  if (slotAlvo !== undefined) {
    destino = slotAlvo;
  } else {
    const vazio = barra.findIndex((id) => id === null);
    destino = vazio >= 0 ? vazio : inv.consumivelAtivoIdx;
  }
  const substituiu = barra[destino];
  barra[destino] = slot.itemId;
  return {
    inv: {
      ...inv,
      consumiveisBarra: barra,
      consumivelAtivoIdx: destino as IndiceConsumivel,
    },
    ok: true,
    slot: destino as IndiceConsumivel,
    substituiu,
  };
}

/** Remove o consumível de um dos 4 slots (o item continua na mochila). */
export function desequiparConsumivel(inv: EstadoInventario, idx: IndiceConsumivel): EstadoInventario {
  if (inv.consumiveisBarra[idx] === null) return inv;
  const barra = [...inv.consumiveisBarra] as EstadoInventario['consumiveisBarra'];
  barra[idx] = null;
  return { ...inv, consumiveisBarra: barra };
}

// ---------------------------------------------------------------------------
// Buff da Sopa de Cogumelo Roxa
// ---------------------------------------------------------------------------

export const DURACAO_BUFF_SOPA_ROXA_SEG = 300;
export const MULTIPLICADOR_ENERGIA_SOPA_ROXA = 0.5;

export interface EstadoBuffSopaRoxa {
  /** Segundos restantes (0 = inativo). */
  restanteSeg: number;
}

export const BUFF_SOPA_ROXA_INATIVO: EstadoBuffSopaRoxa = { restanteSeg: 0 };

/** Consumir a sopa (re)inicia o buff em 5 minutos. */
export function ativarBuffSopaRoxa(): EstadoBuffSopaRoxa {
  return { restanteSeg: DURACAO_BUFF_SOPA_ROXA_SEG };
}

export function avancarBuffSopaRoxa(buff: EstadoBuffSopaRoxa, dtSeg: number): EstadoBuffSopaRoxa {
  if (buff.restanteSeg <= 0) return buff.restanteSeg === 0 ? buff : BUFF_SOPA_ROXA_INATIVO;
  const restante = Math.max(0, buff.restanteSeg - Math.max(0, dtSeg));
  return { restanteSeg: restante };
}

export function buffSopaRoxaAtivo(buff: EstadoBuffSopaRoxa | null | undefined): boolean {
  return Boolean(buff && buff.restanteSeg > 0);
}

export type TipoTrabalhoEnergia = 'madeira' | 'pedra' | 'outro';

const NODOS_MADEIRA = new Set<string>([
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
  'arvore_nobre',
  'arvore_outonal',
  'arvore_salgueiro',
  'tronco',
]);

const NODOS_PEDRA = new Set<string>([
  'pedra_grande',
  'rocha_grande',
  'mesa_rocha',
  'veio_minerio',
  'veio_carvao',
  'veio_cobre',
  'veio_ferro',
  'veio_prata',
  'veio_ouro',
]);

export function classificarTrabalhoNodo(tipo: TipoProp | string): TipoTrabalhoEnergia {
  if (NODOS_MADEIRA.has(tipo)) return 'madeira';
  if (NODOS_PEDRA.has(tipo)) return 'pedra';
  return 'outro';
}

/** Custo de energia de um golpe após aplicar o buff (só madeira/pedra são reduzidos). */
export function custoEnergiaComBuffSopaRoxa(
  custoBase: number,
  buffAtivo: boolean,
  trabalho: TipoTrabalhoEnergia,
): number {
  if (!buffAtivo) return custoBase;
  if (trabalho !== 'madeira' && trabalho !== 'pedra') return custoBase;
  return custoBase * MULTIPLICADOR_ENERGIA_SOPA_ROXA;
}

/** "4:59" */
export function formatarTempoBuff(seg: number): string {
  const s = Math.max(0, Math.ceil(seg));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Arbustos com espinhos: dano ao atravessar
// ---------------------------------------------------------------------------

export const DANO_ESPINHOS_PASSAGEM = 1;
export const COOLDOWN_ESPINHOS_PASSAGEM_MS = 1100;

export interface ResultadoPassagemEspinhos {
  dano: number;
  ultimoDanoMs: number;
}

/**
 * Avalia se o jogador, dentro de um arbusto com espinhos, deve levar dano agora.
 * `distHorizontal` é a distância do jogador ao centro do arbusto.
 */
export function avaliarPassagemArbustoEspinhos(
  distHorizontal: number,
  raioArbusto: number,
  agoraMs: number,
  ultimoDanoMs: number,
): ResultadoPassagemEspinhos {
  if (distHorizontal > raioArbusto) return { dano: 0, ultimoDanoMs };
  if (agoraMs - ultimoDanoMs < COOLDOWN_ESPINHOS_PASSAGEM_MS) return { dano: 0, ultimoDanoMs };
  return { dano: DANO_ESPINHOS_PASSAGEM, ultimoDanoMs: agoraMs };
}

/**
 * Catálogo unificado de todas as 27 criaturas hexagonais do jogo,
 * com distribuição realista por bioma (0..22), raridade, ciclo dia/noite e combate.
 */

import type { FabricaCriaturaHex } from './helpersHex';
import { criar_aldea, criar_aldeao, criar_guarda } from './modelos/aldeiaModelos';
import {
  criar_cavalo,
  criar_coelho,
  criar_formiga,
  criar_galinha,
  criar_lagarto,
  criar_pombo,
  criar_raposa,
  criar_slime,
  criar_vaca,
} from './modelos/passivosModelos';
import {
  criar_cacto,
  criar_crocodilo,
  criar_goblin,
  criar_goblin_neve,
  criar_harpia,
  criar_javali,
  criar_monstro_neves,
  criar_monstro_pantano,
  criar_troll,
} from './modelos/monstrosDiaNoiteModelos';
import {
  criar_bruxa,
  criar_esqueleto,
  criar_gosma,
  criar_ladra,
  criar_lobisomem_bipe,
  criar_lobisomem_quad,
  criar_lobo,
} from './modelos/monstrosNoiteModelos';

export type TipoCriatura =
  | 'aldea'
  | 'aldeao'
  | 'guarda'
  | 'pombo'
  | 'galinha'
  | 'coelho'
  | 'vaca'
  | 'cavalo'
  | 'raposa'
  | 'lagarto'
  | 'formiga'
  | 'slime'
  | 'cacto'
  | 'crocodilo'
  | 'javali'
  | 'goblin'
  | 'goblin_neve'
  | 'harpia'
  | 'monstro_pantano'
  | 'monstro_neves'
  | 'troll'
  | 'bruxa'
  | 'esqueleto'
  | 'gosma'
  | 'ladra'
  | 'lobo'
  | 'lobisomem_quad'
  | 'lobisomem_bipe';

export type ComportamentoCriatura = 'passivo' | 'aldeao' | 'guarda' | 'hostil';
export type HorarioCriatura = 'dia' | 'noite' | 'ambos';
export type RaridadeCriatura = 'abundante' | 'comum' | 'incomum' | 'raro' | 'muito_raro';

export interface DefinicaoCriatura {
  id: TipoCriatura;
  nome: string;
  comportamento: ComportamentoCriatura;
  horario: HorarioCriatura;
  raridade: RaridadeCriatura;
  pesoSpawn: number;
  maxAtivos: number;
  /** Índices de bioma (0..22) ou 'todos'. */
  biomas: readonly string[] | 'todos';
  velocidade: number;
  velocidadePerseguicao: number;
  dano: number;
  vida: number;
  raioDeteccao: number;
  raioAtaque: number;
  cooldownAtaque: number;
  escala: number;
  voa?: boolean;
  alturaVooMin?: number;
  alturaVooMax?: number;
  /** Define se animais passivos permanecem calmos perto do jogador ('docil') ou fogem por proximidade ('arisco'). */
  temperamento?: 'docil' | 'arisco';
  /** Tempo máximo (s) perseguindo sem acertar golpe antes de desistir e voltar ao território. */
  tempoDesistenciaSeg?: number;
  criarModelo: FabricaCriaturaHex;
}

/**
 * Biomas do mundo (src/dados/biomas.ts):
 *  floresta_temperada, floresta_tropical, savana, deserto, planicie, pantano,
 *  taiga, montanha_roxa, costa_dunas, floresta_outonal, floresta_bambu, manguezal,
 *  tundra, geleira, floresta_nevada, estepe, chapada, canion_vermelho,
 *  deserto_salgado, oasis_tropical, pradaria_florida, pico_alpino, terras_vulcanicas
 */
const BIOMAS_TEMPERADOS = ['floresta_temperada', 'planicie', 'pradaria_florida', 'floresta_outonal', 'estepe', 'chapada'] as const;
const BIOMAS_FLORESTA = ['floresta_temperada', 'floresta_tropical', 'floresta_outonal', 'floresta_bambu', 'taiga'] as const;
const BIOMAS_CAMPO = ['planicie', 'pradaria_florida', 'savana', 'estepe', 'chapada', 'oasis_tropical'] as const;
const BIOMAS_ARIDOS = ['deserto', 'canion_vermelho', 'deserto_salgado', 'savana', 'chapada'] as const;
const BIOMAS_UMIDOS = ['pantano', 'manguezal', 'floresta_tropical', 'oasis_tropical'] as const;
const BIOMAS_NEVE = ['tundra', 'geleira', 'floresta_nevada', 'pico_alpino', 'taiga'] as const;
const BIOMAS_MONTANHA = ['montanha_roxa', 'pico_alpino', 'canion_vermelho', 'chapada', 'terras_vulcanicas'] as const;
const BIOMAS_SOMBRIOS = ['pantano', 'floresta_temperada', 'floresta_outonal', 'taiga', 'montanha_roxa', 'terras_vulcanicas', 'floresta_nevada', 'manguezal'] as const;

export const CATALOGO_CRIATURAS: Record<TipoCriatura, DefinicaoCriatura> = {
  // === ALDEIA ===
  aldea: {
    id: 'aldea',
    nome: 'Aldeã',
    comportamento: 'aldeao',
    horario: 'ambos',
    raridade: 'comum',
    pesoSpawn: 0,
    maxAtivos: 4,
    biomas: BIOMAS_CAMPO,
    velocidade: 0.75,
    velocidadePerseguicao: 1.55,
    dano: 0,
    vida: 30,
    raioDeteccao: 10,
    raioAtaque: 1.4,
    cooldownAtaque: 1.2,
    escala: 0.96,
    criarModelo: criar_aldea,
  },
  aldeao: {
    id: 'aldeao',
    nome: 'Aldeão',
    comportamento: 'aldeao',
    horario: 'ambos',
    raridade: 'comum',
    pesoSpawn: 0,
    maxAtivos: 4,
    biomas: BIOMAS_CAMPO,
    velocidade: 0.8,
    velocidadePerseguicao: 1.6,
    dano: 0,
    vida: 32,
    raioDeteccao: 10,
    raioAtaque: 1.4,
    cooldownAtaque: 1.2,
    escala: 0.98,
    criarModelo: criar_aldeao,
  },
  guarda: {
    id: 'guarda',
    nome: 'Guarda da Aldeia',
    comportamento: 'guarda',
    horario: 'ambos',
    raridade: 'incomum',
    pesoSpawn: 0,
    maxAtivos: 4,
    biomas: BIOMAS_CAMPO,
    velocidade: 1.15,
    velocidadePerseguicao: 2.5,
    dano: 10,
    vida: 60,
    raioDeteccao: 20,
    raioAtaque: 2.3,
    cooldownAtaque: 0.95,
    escala: 1.05,
    criarModelo: criar_guarda,
  },

  // === PASSIVOS E FAUNA COMUM ===
  pombo: {
    id: 'pombo',
    nome: 'Pombo',
    comportamento: 'passivo',
    horario: 'dia',
    raridade: 'abundante',
    pesoSpawn: 14,
    maxAtivos: 10,
    biomas: 'todos',
    velocidade: 1.4,
    velocidadePerseguicao: 4.5,
    dano: 0,
    vida: 4,
    raioDeteccao: 5,
    raioAtaque: 1.0,
    cooldownAtaque: 1,
    escala: 0.72,
    voa: true,
    alturaVooMin: 2.4,
    alturaVooMax: 7.5,
    temperamento: 'arisco',
    criarModelo: criar_pombo,
  },
  galinha: {
    id: 'galinha',
    nome: 'Galinha',
    comportamento: 'passivo',
    horario: 'dia',
    raridade: 'comum',
    pesoSpawn: 6.5,
    maxAtivos: 7,
    biomas: [...BIOMAS_CAMPO, 'floresta_temperada', 'floresta_outonal'],
    velocidade: 1.4,
    velocidadePerseguicao: 3.6,
    dano: 0,
    vida: 6,
    raioDeteccao: 5,
    raioAtaque: 1.0,
    cooldownAtaque: 1,
    escala: 0.85,
    temperamento: 'docil',
    criarModelo: criar_galinha,
  },
  coelho: {
    id: 'coelho',
    nome: 'Coelho',
    comportamento: 'passivo',
    horario: 'ambos',
    raridade: 'comum',
    pesoSpawn: 6,
    maxAtivos: 6,
    biomas: [...BIOMAS_TEMPERADOS, 'taiga', 'tundra', 'floresta_nevada'],
    velocidade: 2.0,
    velocidadePerseguicao: 4.8,
    dano: 0,
    vida: 6,
    raioDeteccao: 7,
    raioAtaque: 1.0,
    cooldownAtaque: 1,
    escala: 0.78,
    temperamento: 'arisco',
    criarModelo: criar_coelho,
  },
  vaca: {
    id: 'vaca',
    nome: 'Vaca',
    comportamento: 'passivo',
    horario: 'dia',
    raridade: 'comum',
    pesoSpawn: 4.5,
    maxAtivos: 5,
    biomas: [...BIOMAS_CAMPO, 'floresta_temperada'],
    velocidade: 1.15,
    velocidadePerseguicao: 2.5,
    dano: 0,
    vida: 24,
    raioDeteccao: 6,
    raioAtaque: 1.5,
    cooldownAtaque: 1,
    escala: 1.05,
    temperamento: 'docil',
    criarModelo: criar_vaca,
  },
  cavalo: {
    id: 'cavalo',
    nome: 'Cavalo',
    comportamento: 'passivo',
    horario: 'dia',
    raridade: 'incomum',
    pesoSpawn: 3.2,
    maxAtivos: 4,
    biomas: ['planicie', 'pradaria_florida', 'savana', 'estepe', 'chapada'],
    velocidade: 1.9,
    velocidadePerseguicao: 5.5,
    dano: 0,
    vida: 26,
    raioDeteccao: 8,
    raioAtaque: 1.5,
    cooldownAtaque: 1,
    escala: 1.08,
    temperamento: 'docil',
    criarModelo: criar_cavalo,
  },
  raposa: {
    id: 'raposa',
    nome: 'Raposa',
    comportamento: 'passivo',
    horario: 'ambos',
    raridade: 'incomum',
    pesoSpawn: 3.8,
    maxAtivos: 4,
    biomas: ['floresta_temperada', 'floresta_outonal', 'taiga', 'floresta_nevada', 'pradaria_florida', 'floresta_bambu'],
    velocidade: 2.1,
    velocidadePerseguicao: 4.8,
    dano: 0,
    vida: 12,
    raioDeteccao: 7,
    raioAtaque: 1.3,
    cooldownAtaque: 1,
    escala: 0.85,
    temperamento: 'arisco',
    criarModelo: criar_raposa,
  },
  lagarto: {
    id: 'lagarto',
    nome: 'Lagarto',
    comportamento: 'passivo',
    horario: 'dia',
    raridade: 'comum',
    pesoSpawn: 5,
    maxAtivos: 5,
    biomas: [...BIOMAS_ARIDOS, 'costa_dunas', 'floresta_tropical', 'oasis_tropical'],
    velocidade: 1.8,
    velocidadePerseguicao: 4.2,
    dano: 0,
    vida: 8,
    raioDeteccao: 6,
    raioAtaque: 1.1,
    cooldownAtaque: 1,
    escala: 0.85,
    temperamento: 'arisco',
    criarModelo: criar_lagarto,
  },
  formiga: {
    id: 'formiga',
    nome: 'Formiga Gigante',
    comportamento: 'hostil',
    horario: 'dia',
    raridade: 'incomum',
    pesoSpawn: 0.65,
    maxAtivos: 1,
    biomas: [...BIOMAS_ARIDOS, 'floresta_tropical', 'costa_dunas', 'estepe'],
    velocidade: 1.5,
    velocidadePerseguicao: 2.85,
    dano: 2,
    vida: 20,
    raioDeteccao: 8,
    raioAtaque: 1.6,
    cooldownAtaque: 1.0,
    escala: 0.72,
    criarModelo: criar_formiga,
  },
  slime: {
    id: 'slime',
    nome: 'Slime Azul',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'incomum',
    pesoSpawn: 0.6,
    maxAtivos: 1,
    biomas: ['planicie', 'pradaria_florida', 'pantano', 'manguezal', 'costa_dunas', 'oasis_tropical', 'floresta_bambu'],
    velocidade: 1.0,
    velocidadePerseguicao: 2.05,
    dano: 3,
    vida: 24,
    raioDeteccao: 9,
    raioAtaque: 1.65,
    cooldownAtaque: 1.15,
    escala: 0.82,
    criarModelo: criar_slime,
  },

  // === MONSTROS (DIA / AMBOS) ===
  cacto: {
    id: 'cacto',
    nome: 'Cacto Corcunda',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'raro',
    pesoSpawn: 0.35,
    maxAtivos: 1,
    biomas: ['deserto', 'canion_vermelho', 'deserto_salgado', 'costa_dunas'],
    velocidade: 0.55,
    velocidadePerseguicao: 1.25,
    dano: 12, // forte (> 10: explode um coração imediatamente!)
    vida: 130,
    raioDeteccao: 10,
    raioAtaque: 3.1,
    cooldownAtaque: 2.0,
    escala: 2.0,
    criarModelo: criar_cacto,
  },
  crocodilo: {
    id: 'crocodilo',
    nome: 'Crocodilo',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'raro',
    pesoSpawn: 0.45,
    maxAtivos: 1,
    biomas: [...BIOMAS_UMIDOS, 'costa_dunas'],
    velocidade: 1.0,
    velocidadePerseguicao: 2.55,
    dano: 7,
    vida: 52,
    raioDeteccao: 12,
    raioAtaque: 2.2,
    cooldownAtaque: 1.3,
    escala: 1.0,
    tempoDesistenciaSeg: 20,
    criarModelo: criar_crocodilo,
  },
  javali: {
    id: 'javali',
    nome: 'Javali Selvagem',
    comportamento: 'hostil',
    horario: 'dia',
    raridade: 'raro',
    pesoSpawn: 0.45,
    maxAtivos: 1,
    biomas: ['floresta_temperada', 'floresta_outonal', 'savana', 'floresta_bambu', 'estepe'],
    velocidade: 1.35,
    velocidadePerseguicao: 3.4,
    dano: 5,
    vida: 42,
    raioDeteccao: 11,
    raioAtaque: 1.9,
    cooldownAtaque: 1.15,
    escala: 0.96,
    tempoDesistenciaSeg: 20,
    criarModelo: criar_javali,
  },
  goblin: {
    id: 'goblin',
    nome: 'Goblin',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'raro',
    pesoSpawn: 0.4,
    maxAtivos: 6,
    biomas: ['floresta_temperada', 'floresta_tropical', 'floresta_outonal', 'montanha_roxa', 'chapada', 'planicie'],
    velocidade: 1.45,
    velocidadePerseguicao: 3.1,
    dano: 4,
    vida: 30,
    raioDeteccao: 10,
    raioAtaque: 1.9,
    cooldownAtaque: 1.05,
    escala: 0.88,
    tempoDesistenciaSeg: 30,
    criarModelo: criar_goblin,
  },
  goblin_neve: {
    id: 'goblin_neve',
    nome: 'Goblin da Neve',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'raro',
    pesoSpawn: 0.4,
    maxAtivos: 6,
    biomas: [...BIOMAS_NEVE],
    velocidade: 1.45,
    velocidadePerseguicao: 3.0,
    dano: 5,
    vida: 34,
    raioDeteccao: 10,
    raioAtaque: 1.9,
    cooldownAtaque: 1.1,
    escala: 0.9,
    tempoDesistenciaSeg: 30,
    criarModelo: criar_goblin_neve,
  },
  harpia: {
    id: 'harpia',
    nome: 'Harpia',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'muito_raro',
    pesoSpawn: 0.22,
    maxAtivos: 1,
    biomas: [...BIOMAS_MONTANHA, 'savana', 'costa_dunas'],
    velocidade: 2.1,
    velocidadePerseguicao: 3.85,
    dano: 6,
    vida: 40,
    raioDeteccao: 18,
    raioAtaque: 2.4,
    cooldownAtaque: 1.35,
    escala: 0.95,
    voa: true,
    alturaVooMin: 3.0,
    alturaVooMax: 7.0,
    criarModelo: criar_harpia,
  },
  monstro_pantano: {
    id: 'monstro_pantano',
    nome: 'Monstro do Pântano',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'muito_raro',
    pesoSpawn: 0.2,
    maxAtivos: 1,
    biomas: ['pantano', 'manguezal', 'floresta_tropical'],
    velocidade: 0.5,
    velocidadePerseguicao: 1.15,
    dano: 14, // forte (> 10: explode um coração imediatamente!)
    vida: 190,
    raioDeteccao: 14,
    raioAtaque: 3.4,
    cooldownAtaque: 2.2,
    escala: 2.16,
    criarModelo: criar_monstro_pantano,
  },
  troll: {
    id: 'troll',
    nome: 'Troll Gigante',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'muito_raro',
    pesoSpawn: 0.16,
    maxAtivos: 1,
    biomas: [
      'floresta_temperada',
      'floresta_outonal',
      'floresta_bambu',
      'montanha_roxa',
      'taiga',
      'chapada',
      'pantano',
      'canion_vermelho',
      'planicie',
    ],
    velocidade: 0.48,
    velocidadePerseguicao: 1.12,
    dano: 16, // golpe colossal (> 10: explode um coração imediatamente!)
    vida: 220,
    raioDeteccao: 16,
    raioAtaque: 3.5,
    cooldownAtaque: 2.3,
    escala: 2.0,
    tempoDesistenciaSeg: 38,
    criarModelo: criar_troll,
  },
  monstro_neves: {
    id: 'monstro_neves',
    nome: 'Monstro das Neves',
    comportamento: 'hostil',
    horario: 'ambos',
    raridade: 'muito_raro',
    pesoSpawn: 0.14,
    maxAtivos: 1,
    biomas: ['geleira', 'tundra', 'floresta_nevada', 'pico_alpino'],
    velocidade: 1.0,
    velocidadePerseguicao: 2.65,
    dano: 12, // > 10: explode um coração imediatamente!
    vida: 125,
    raioDeteccao: 15,
    raioAtaque: 2.4,
    cooldownAtaque: 1.6,
    escala: 1.18,
    criarModelo: criar_monstro_neves,
  },

  // === MONSTROS NOTURNOS ===
  bruxa: {
    id: 'bruxa',
    nome: 'Bruxa Sombria',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'muito_raro',
    pesoSpawn: 0.22,
    maxAtivos: 1,
    biomas: ['pantano', 'floresta_temperada', 'floresta_outonal', 'montanha_roxa', 'manguezal'],
    velocidade: 1.1,
    velocidadePerseguicao: 2.4,
    dano: 8,
    vida: 48,
    raioDeteccao: 15,
    raioAtaque: 2.5,
    cooldownAtaque: 1.35,
    escala: 0.98,
    criarModelo: criar_bruxa,
  },
  esqueleto: {
    id: 'esqueleto',
    nome: 'Esqueleto Zumbi',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'raro',
    pesoSpawn: 0.55,
    maxAtivos: 1,
    biomas: 'todos',
    velocidade: 1.15,
    velocidadePerseguicao: 2.55,
    dano: 5,
    vida: 38,
    raioDeteccao: 13,
    raioAtaque: 2.0,
    cooldownAtaque: 1.15,
    escala: 0.98,
    tempoDesistenciaSeg: 30,
    criarModelo: criar_esqueleto,
  },
  gosma: {
    id: 'gosma',
    nome: 'Gosma Sombria',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'raro',
    pesoSpawn: 0.35,
    maxAtivos: 1,
    biomas: [...BIOMAS_SOMBRIOS, 'deserto', 'planicie'],
    velocidade: 0.95,
    velocidadePerseguicao: 2.2,
    dano: 6,
    vida: 45,
    raioDeteccao: 12,
    raioAtaque: 2.1,
    cooldownAtaque: 1.2,
    escala: 0.96,
    criarModelo: criar_gosma,
  },
  ladra: {
    id: 'ladra',
    nome: 'Ladra Arruaceira',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'raro',
    pesoSpawn: 0.32,
    maxAtivos: 1,
    biomas: [...BIOMAS_CAMPO, 'floresta_temperada', 'deserto', 'canion_vermelho', 'costa_dunas'],
    velocidade: 1.65,
    velocidadePerseguicao: 3.45,
    dano: 6,
    vida: 42,
    raioDeteccao: 14,
    raioAtaque: 1.9,
    cooldownAtaque: 0.9,
    escala: 0.96,
    criarModelo: criar_ladra,
  },
  lobo: {
    id: 'lobo',
    nome: 'Lobo Cinzento',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'raro',
    pesoSpawn: 0.5,
    maxAtivos: 5,
    biomas: [...BIOMAS_FLORESTA, ...BIOMAS_NEVE, 'estepe', 'planicie', 'montanha_roxa'],
    velocidade: 1.75,
    velocidadePerseguicao: 3.75,
    dano: 6,
    vida: 36,
    raioDeteccao: 16,
    raioAtaque: 1.9,
    cooldownAtaque: 1.0,
    escala: 0.95,
    tempoDesistenciaSeg: 30,
    criarModelo: criar_lobo,
  },
  lobisomem_quad: {
    id: 'lobisomem_quad',
    nome: 'Lobisomem Fera',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'muito_raro',
    pesoSpawn: 0.14,
    maxAtivos: 1,
    biomas: [...BIOMAS_FLORESTA, ...BIOMAS_NEVE, 'montanha_roxa', 'terras_vulcanicas', 'planicie'],
    velocidade: 1.6,
    velocidadePerseguicao: 4.0,
    dano: 12, // > 10: explode um coração imediatamente!
    vida: 95,
    raioDeteccao: 18,
    raioAtaque: 2.4,
    cooldownAtaque: 1.25,
    escala: 1.05,
    tempoDesistenciaSeg: 35,
    criarModelo: criar_lobisomem_quad,
  },
  lobisomem_bipe: {
    id: 'lobisomem_bipe',
    nome: 'Lobisomem Ancião',
    comportamento: 'hostil',
    horario: 'noite',
    raridade: 'muito_raro',
    pesoSpawn: 0.1,
    maxAtivos: 1,
    biomas: [...BIOMAS_SOMBRIOS, 'floresta_tropical', 'savana', 'chapada'],
    velocidade: 1.4,
    velocidadePerseguicao: 3.7,
    dano: 14, // > 10: explode um coração imediatamente!
    vida: 115,
    raioDeteccao: 19,
    raioAtaque: 2.4,
    cooldownAtaque: 1.35,
    escala: 1.12,
    tempoDesistenciaSeg: 40,
    criarModelo: criar_lobisomem_bipe,
  },
};

export const LISTA_CRIATURAS_SPAWN = Object.values(CATALOGO_CRIATURAS).filter(
  (c) => c.pesoSpawn > 0,
);

export function obterCandidatasParaBioma(
  biomaId: string,
  ehNoite: boolean,
): DefinicaoCriatura[] {
  return LISTA_CRIATURAS_SPAWN.filter((c) => {
    const okHorario =
      c.horario === 'ambos' || (ehNoite ? c.horario === 'noite' : c.horario === 'dia');
    if (!okHorario) return false;
    if (c.biomas === 'todos') return true;
    return c.biomas.includes(biomaId);
  });
}

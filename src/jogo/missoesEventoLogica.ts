/**
 * Lógica pura do sistema de Missões de Evento da Vila.
 *
 * Regras principais:
 * - Um aldeão desocupado da vila fica parado perto de uma casa durante o dia com um
 *   ponto de exclamação amarelo ('!') piscando sobre a cabeça quando há missão disponível
 *   ou pronta para entrega.
 * - Missões NÃO são progressivas: são sorteadas aleatoriamente por nível conforme os dias
 *   de jogo:
 *     • Dias 1 a 5: apenas missões de Nível 1 (5 tipos):
 *         1. construir_estacao  — construir e posicionar uma estação de fabricação na vila
 *         2. eliminar_goblins   — eliminar um grupo de goblins numa área laranja no mapa
 *         3. eliminar_lobos     — derrotar uma alcateia de lobos numa área laranja no mapa
 *         4. vender_loja        — vender itens coletáveis na loja da vila
 *         5. trazer_carne       — caçar um animal e trazer carne crua ao aldeão
 *     • Dia 6 em diante: sorteio misto entre Nível 1 e Nível 2 (+3 tipos):
 *         6. eliminar_monstros_fortes — derrotar monstros mais fortes numa área laranja distante
 *         7. item_perdido             — recuperar um item perdido bem longe e trazer de volta
 *         8. mensagem_outra_vila      — levar mensagem para outra vila bem longe (gerada com
 *                                       as mesmas regras oficiais de terreno seco/plano de vila)
 * - Após entregar a missão e receber as moedas, o '!' some pelo resto do dia e só reaparece
 *   no dia seguinte com uma nova tarefa aleatória.
 */

import { LISTA_BIOMAS } from '../dados/biomas';
import { LISTA_TILES } from '../dados/tiles';
import {
  criarContextoGeracaoMundo,
  gerarDadosChunkPuro,
} from '../gen/mundo/alturaChunk';
import { AGUA_NENHUMA } from '../gen/rios';
import { hashSeed, mulberry32 } from '../gen/ruido';
import type { TipoCriatura } from '../render/criaturas/catalogo';
import {
  ALTURA_LAJE,
  MUNDO_MAX_X,
  MUNDO_MAX_Z,
  MUNDO_MIN_X,
  MUNDO_MIN_Z,
  TAMANHO_CHUNK,
  type DadosChunkPuro,
  type ParametrosGeracao,
} from '../tipos';
import { RAIO_CHECAGEM_VILA } from './escolhaLocalEstrutura';
import { alturaNaLaje } from './iaVilaLogica';
import {
  adicionarItemNaMochila,
  contarItemNaMochila,
  removerItemDaMochila,
  type EstadoInventario,
  type TipoItemId,
} from './inventarioLogica';

export type NivelMissaoEvento = 1 | 2;

export type TipoMissaoNivel1 =
  | 'construir_estacao'
  | 'eliminar_goblins'
  | 'eliminar_lobos'
  | 'vender_loja'
  | 'trazer_carne';

export type TipoMissaoNivel2 =
  | 'eliminar_monstros_fortes'
  | 'item_perdido'
  | 'mensagem_outra_vila';

export type TipoMissaoEvento = TipoMissaoNivel1 | TipoMissaoNivel2;

export const TIPOS_MISSAO_NIVEL_1: readonly TipoMissaoNivel1[] = [
  'construir_estacao',
  'eliminar_goblins',
  'eliminar_lobos',
  'vender_loja',
  'trazer_carne',
];

export const TIPOS_MISSAO_NIVEL_2: readonly TipoMissaoNivel2[] = [
  'eliminar_monstros_fortes',
  'item_perdido',
  'mensagem_outra_vila',
];

export const DIAS_APENAS_NIVEL_1 = 5;

/** Raio máximo a partir do centro da vila para uma estação construída contar para a missão. */
export const RAIO_VILA_CONSTRUCAO_MISSAO = 34;

export type StatusMissaoEvento = 'disponivel' | 'ativa' | 'pronta_entrega' | 'concluida_dia';

export interface AreaMapaMissao {
  mundoX: number;
  mundoZ: number;
  raio: number;
  tipoVisual: 'area_laranja' | 'item_perdido' | 'outra_vila';
  rotulo: string;
}

export interface DadosOutraVila {
  mundoX: number;
  mundoZ: number;
  alturaBase: number;
  nome: string;
  aguaCount: number;
}

export interface MissaoEvento {
  id: string;
  diaGerada: number;
  nivel: NivelMissaoEvento;
  tipo: TipoMissaoEvento;
  titulo: string;
  historia: string;
  pedidoResumo: string;
  recompensaMoedas: number;
  progresso: number;
  alvo: number;
  itemAlvo?: TipoItemId;
  nomeItemAlvo?: string;
  animalAlvoNome?: string;
  criaturaAlvo?: TipoCriatura;
  nomeCriaturaAlvo?: string;
  areaMapa?: AreaMapaMissao;
  nomeItemPerdido?: string;
  nomeOutraVila?: string;
}

export interface EstadoMissoesEvento {
  diaAtual: number;
  horasAcumuladas: number;
  status: StatusMissaoEvento;
  missao: MissaoEvento | null;
  ultimoTipo?: TipoMissaoEvento;
  outraVila?: DadosOutraVila | null;
}

export interface ResultadoLocalOutraVila {
  mundoX: number;
  mundoZ: number;
  alturaBase: number;
  aguaCount: number;
  spanLajes: number;
  degrausIngremes: number;
  distDaVilaOrigem: number;
}

export interface ResultadoLocalDistante {
  mundoX: number;
  mundoZ: number;
  alturaBase: number;
}

const ESTACOES_NIVEL_1: ReadonlyArray<{
  itemId: TipoItemId;
  nome: string;
  historia: string;
  recompensa: number;
}> = [
  {
    itemId: 'bancada_culinaria',
    nome: 'Bancada Culinária',
    historia:
      'Os moradores estão cansados de comer só pão frio depois do trabalho na horta. Se você montar uma Bancada Culinária aqui na vila, vamos preparar sopas quentinhas para todos!',
    recompensa: 22,
  },
  {
    itemId: 'mesa_artesanato',
    nome: 'Mesa de Artesanato',
    historia:
      'Nossa antiga bancada rachou durante a última chuva forte e ninguém consegue consertar ferramentas. Pode construir e posicionar uma Mesa de Artesanato na vila?',
    recompensa: 20,
  },
  {
    itemId: 'forno_tijolos',
    nome: 'Forno de Tijolos Simples',
    historia:
      'Queremos reforçar os muros das casas com tijolos novos, mas falta um forno por aqui. Construa um Forno de Tijolos Simples na vila e eu pago bem pelo serviço!',
    recompensa: 24,
  },
  {
    itemId: 'forja_cobre',
    nome: 'Forja de Cobre',
    historia:
      'O guarda comentou que as lâminas da vila estão perdendo o fio rápido demais. Se você posicionar uma Forja de Cobre aqui na vila, vai ajudar todo mundo!',
    recompensa: 26,
  },
];

const VENDAS_LOJA_NIVEL_1: ReadonlyArray<{
  itemId: TipoItemId;
  nome: string;
  qtd: number;
  historia: string;
  recompensa: number;
}> = [
  {
    itemId: 'amora_roxa',
    nome: 'Amora Roxa',
    qtd: 6,
    historia:
      'A padaria da vila quer fazer geleia doce para o jantar, mas o estoque da loja zerou. Venda 6 un. de Amora Roxa na Loja da Vila e venha buscar seu pagamento!',
    recompensa: 18,
  },
  {
    itemId: 'cogumelo',
    nome: 'Cogumelo',
    qtd: 6,
    historia:
      'O cozinheiro prometeu um caldo reforçado para os capinadores hoje, só que faltam cogumelos na loja. Venda 6 un. de Cogumelo na Loja da Vila para ajudar!',
    recompensa: 18,
  },
  {
    itemId: 'madeira',
    nome: 'Madeira',
    qtd: 10,
    historia:
      'Estamos reformando as cercas da horta e o mercador precisa de madeira boa no estoque. Venda 10 un. de Madeira na Loja da Vila e eu te recompenso em moedas.',
    recompensa: 16,
  },
  {
    itemId: 'pedra',
    nome: 'Pedra',
    qtd: 10,
    historia:
      'Algumas pedras da borda do poço soltaram e precisamos repor o estoque da loja. Venda 10 un. de Pedra na Loja da Vila e volte falar comigo!',
    recompensa: 16,
  },
  {
    itemId: 'couro',
    nome: 'Couro',
    qtd: 4,
    historia:
      'O sapateiro da vila precisa de couro para remendar botas antes da próxima chuva. Venda 4 un. de Couro na Loja da Vila que eu pago pelo esforço!',
    recompensa: 22,
  },
];

const CACADAS_CARNE_NIVEL_1: ReadonlyArray<{
  animal: string;
  qtd: number;
  historia: string;
  recompensa: number;
}> = [
  {
    animal: 'javali',
    qtd: 3,
    historia:
      'Um bando de javalis anda fuçando perto das trilhas e a despensa da vila está quase vazia. Cace javalis e traga 3 un. de Carne Crua para mim!',
    recompensa: 22,
  },
  {
    animal: 'coelho',
    qtd: 3,
    historia:
      'As crianças adoram ensopado de caça no fim da tarde, mas ninguém teve tempo de ir ao campo. Cace coelhos e me traga 3 un. de Carne Crua!',
    recompensa: 19,
  },
  {
    animal: 'vaca',
    qtd: 4,
    historia:
      'Precisamos abastecer a cozinha comunitária da vila para os próximos dias. Cace gado selvagem e traga 4 un. de Carne Crua para eu preparar a reserva!',
    recompensa: 24,
  },
  {
    animal: 'galinha',
    qtd: 3,
    historia:
      'Nosso estoque de carnes acabou bem antes do esperado. Saia para caçar aves ou animais selvagens e traga 3 un. de Carne Crua aqui para a vila!',
    recompensa: 18,
  },
];

const MONSTROS_FORTES_NIVEL_2: ReadonlyArray<{
  tipo: TipoCriatura;
  nome: string;
  qtd: number;
  historia: string;
  recompensa: number;
}> = [
  {
    tipo: 'troll',
    nome: 'Troll Gigante',
    qtd: 2,
    historia:
      'Viajantes chegaram assustados dizendo que Trolls Gigantes bloquearam a passagem além das colinas. Marquei a região em laranja no seu mapa — derrote-os antes que cheguem à vila!',
    recompensa: 60,
  },
  {
    tipo: 'monstro_pantano',
    nome: 'Monstro do Pântano',
    qtd: 2,
    historia:
      'Criaturas enormes saíram das águas turvas e estão atacando quem passa pela região marcada em laranja no mapa. Elimine esses Monstros do Pântano e a vila vai te recompensar muito bem!',
    recompensa: 56,
  },
  {
    tipo: 'monstro_neves',
    nome: 'Monstro das Neves',
    qtd: 2,
    historia:
      'Monstros das Neves desceram do norte e montaram toca na área marcada em laranja no mapa. Precisamos de alguém corajoso para acabar com eles!',
    recompensa: 54,
  },
  {
    tipo: 'lobisomem_bipe',
    nome: 'Lobisomem Alfa',
    qtd: 2,
    historia:
      'Uivos terríveis têm ecoado longe da praça — Lobisomens Alfa estão rondando a zona laranja do mapa. Se conseguir derrotá-los, pago uma bolsa cheia de moedas!',
    recompensa: 58,
  },
];

const ITENS_PERDIDOS_NIVEL_2: ReadonlyArray<{
  nome: string;
  historia: string;
  recompensa: number;
}> = [
  {
    nome: 'Bússola de Latão do Avô',
    historia:
      'Perdi a Bússola de Latão do meu avô numa expedição muito longe daqui, quando precisei fugir de monstros. Marquei o ponto exato no seu mapa — traga-a de volta e eu pago muito bem!',
    recompensa: 48,
  },
  {
    nome: 'Medalhão Antigo da Vila',
    historia:
      'Um mensageiro derrubou o Medalhão Antigo da Vila em terras distantes e não conseguiu voltar para buscar. Vá até o ponto marcado no mapa, recupere o medalhão e devolva para mim!',
    recompensa: 52,
  },
  {
    nome: 'Diário do Mercador',
    historia:
      'O mercador perdeu seu Diário de Rotas numa viagem longa e lá estão todas as anotações de comércio. Recupere o diário no local distante marcado no mapa e traga aqui!',
    recompensa: 50,
  },
];

const NOMES_OUTRA_VILA: readonly string[] = [
  'Vila do Horizonte',
  'Aldeia da Colina',
  'Vila das Brumas',
  'Aldeia do Vale',
];

const BIOMAS_PREFERIDOS_OUTRA_VILA = new Set<string>([
  'planicie',
  'pradaria',
  'floresta_temperada',
  'savana',
  'colinas_verdes',
]);

const BIOMAS_PENALIZADOS_OUTRA_VILA = new Set<string>([
  'oceano',
  'pantano',
  'pico_nevado',
  'vulcao',
  'mangue',
]);

/** Retorna o nível máximo permitido para o dia informado (1 nos 5 primeiros dias; 2 a partir do dia 6). */
export function nivelMaximoParaDia(diaAtual: number): NivelMissaoEvento {
  return diaAtual <= DIAS_APENAS_NIVEL_1 ? 1 : 2;
}

/** Verifica se o tile de um chunk puro é água ou não andável. */
function ehTileAguaChunk(dados: DadosChunkPuro, lx: number, lz: number): boolean {
  const i = lz * TAMANHO_CHUNK + lx;
  if (dados.tipoAgua[i] !== AGUA_NENHUMA) return true;
  const def = LISTA_TILES[dados.tile[i]];
  return Boolean(!def || def.ehAgua || !def.andavel);
}

/**
 * Escolhe um ponto de terra seca distante no mundo infinito usando a geração determinística
 * de chunks puros (sem precisar que o chunk já esteja renderizado no WebGL).
 */
export function escolherLocalSecoDistanteNoMundo(
  parametros: ParametrosGeracao | undefined,
  origemMundoX: number,
  origemMundoZ: number,
  distMin: number,
  distMax: number,
  seedSal: string,
  raioCheck = 4,
): ResultadoLocalDistante {
  const rng = mulberry32(hashSeed((parametros?.seed ?? 'mundo') + '::' + seedSal));
  const angBase = rng() * Math.PI * 2;

  if (!parametros) {
    const dist = (distMin + distMax) * 0.5;
    return {
      mundoX: Math.round(origemMundoX + Math.cos(angBase) * dist),
      mundoZ: Math.round(origemMundoZ + Math.sin(angBase) * dist),
      alturaBase: 1.5,
    };
  }

  const seedNum = hashSeed(parametros.seed);
  const ctx = criarContextoGeracaoMundo(parametros.seed, seedNum, parametros);
  const cacheChunks = new Map<string, DadosChunkPuro>();
  const obterChunk = (cx: number, cz: number): DadosChunkPuro => {
    const chave = cx + ',' + cz;
    let c = cacheChunks.get(chave);
    if (!c) {
      c = gerarDadosChunkPuro(cx, cz, 0, parametros, ctx);
      cacheChunks.set(chave, c);
    }
    return c;
  };
  const lerTile = (gx: number, gz: number) => {
    const cx = Math.floor(gx / TAMANHO_CHUNK);
    const cz = Math.floor(gz / TAMANHO_CHUNK);
    const c = obterChunk(cx, cz);
    const lx = gx - cx * TAMANHO_CHUNK;
    const lz = gz - cz * TAMANHO_CHUNK;
    const i = lz * TAMANHO_CHUNK + lx;
    return {
      agua: ehTileAguaChunk(c, lx, lz),
      laje: c.lajes[i],
    };
  };

  let melhor: ResultadoLocalDistante | null = null;
  let melhorAgua = Infinity;

  const tentativas = 28;
  for (let t = 0; t < tentativas; t++) {
    const ang = angBase + (t / tentativas) * Math.PI * 2 + (rng() - 0.5) * 0.2;
    const dist = distMin + rng() * (distMax - distMin);
    const gx = Math.round(
      Math.max(MUNDO_MIN_X + 48, Math.min(MUNDO_MAX_X - 48, origemMundoX + Math.cos(ang) * dist)),
    );
    const gz = Math.round(
      Math.max(MUNDO_MIN_Z + 48, Math.min(MUNDO_MAX_Z - 48, origemMundoZ + Math.sin(ang) * dist)),
    );
    const centro = lerTile(gx, gz);
    if (centro.agua && melhorAgua === 0) continue;

    let aguaCount = centro.agua ? 1 : 0;
    for (let dz = -raioCheck; dz <= raioCheck; dz += 2) {
      for (let dx = -raioCheck; dx <= raioCheck; dx += 2) {
        if (dx * dx + dz * dz > raioCheck * raioCheck) continue;
        if (lerTile(gx + dx, gz + dz).agua) aguaCount++;
      }
    }

    if (aguaCount < melhorAgua) {
      melhorAgua = aguaCount;
      melhor = {
        mundoX: gx + 0.5,
        mundoZ: gz + 0.5,
        alturaBase: alturaNaLaje(Math.max(0.5, centro.laje * ALTURA_LAJE)),
      };
      if (aguaCount === 0) return melhor;
    }
  }

  return (
    melhor ?? {
      mundoX: Math.round(origemMundoX + Math.cos(angBase) * ((distMin + distMax) * 0.5)) + 0.5,
      mundoZ: Math.round(origemMundoZ + Math.sin(angBase) * ((distMin + distMax) * 0.5)) + 0.5,
      alturaBase: 1.5,
    }
  );
}

/**
 * Escolhe o local de uma SEGUNDA VILA distante usando as MESMAS regras oficiais de geração
 * de vila (RAIO_CHECAGEM_VILA = 27 tiles, 0 tiles de água, terreno suave e bioma favorável),
 * mantendo-a bem longe da vila principal (180..280 tiles).
 */
export function escolherLocalOutraVilaNoMundo(
  parametros: ParametrosGeracao | undefined,
  vilaOrigemMundoX: number,
  vilaOrigemMundoZ: number,
  distMin = 180,
  distMax = 280,
  seedSal = 'outra-vila-v1',
): ResultadoLocalOutraVila {
  const rng = mulberry32(hashSeed((parametros?.seed ?? 'mundo') + '::' + seedSal));
  const angBase = rng() * Math.PI * 2;

  if (!parametros) {
    const dist = (distMin + distMax) * 0.5;
    const mx = Math.round(vilaOrigemMundoX + Math.cos(angBase) * dist) + 0.5;
    const mz = Math.round(vilaOrigemMundoZ + Math.sin(angBase) * dist) + 0.5;
    return {
      mundoX: mx,
      mundoZ: mz,
      alturaBase: 1.5,
      aguaCount: 0,
      spanLajes: 1,
      degrausIngremes: 0,
      distDaVilaOrigem: Math.hypot(mx - vilaOrigemMundoX, mz - vilaOrigemMundoZ),
    };
  }

  const seedNum = hashSeed(parametros.seed);
  const ctx = criarContextoGeracaoMundo(parametros.seed, seedNum, parametros);
  const cacheChunks = new Map<string, DadosChunkPuro>();
  const obterChunk = (cx: number, cz: number): DadosChunkPuro => {
    const chave = cx + ',' + cz;
    let c = cacheChunks.get(chave);
    if (!c) {
      c = gerarDadosChunkPuro(cx, cz, 0, parametros, ctx);
      cacheChunks.set(chave, c);
    }
    return c;
  };
  const lerTile = (gx: number, gz: number) => {
    const cx = Math.floor(gx / TAMANHO_CHUNK);
    const cz = Math.floor(gz / TAMANHO_CHUNK);
    const c = obterChunk(cx, cz);
    const lx = gx - cx * TAMANHO_CHUNK;
    const lz = gz - cz * TAMANHO_CHUNK;
    const i = lz * TAMANHO_CHUNK + lx;
    return {
      agua: ehTileAguaChunk(c, lx, lz),
      laje: c.lajes[i],
      biomaId: LISTA_BIOMAS[c.bioma[i]]?.id ?? 'planicie',
    };
  };

  const raioCheck = RAIO_CHECAGEM_VILA;
  const r2 = raioCheck * raioCheck;
  let melhor: ResultadoLocalOutraVila | null = null;
  let melhorCusto = Infinity;
  let achouSeco = false;

  const raios = [distMin + 20, (distMin + distMax) * 0.5, distMax - 18];
  const direcoes = 18;

  for (let ri = 0; ri < raios.length; ri++) {
    const dist = raios[ri];
    for (let di = 0; di < direcoes; di++) {
      const ang = angBase + (di / direcoes) * Math.PI * 2 + ri * 0.17;
      const gx = Math.round(vilaOrigemMundoX + Math.cos(ang) * dist);
      const gz = Math.round(vilaOrigemMundoZ + Math.sin(ang) * dist);
      if (
        gx < MUNDO_MIN_X + raioCheck + 16 ||
        gx > MUNDO_MAX_X - raioCheck - 16 ||
        gz < MUNDO_MIN_Z + raioCheck + 16 ||
        gz > MUNDO_MAX_Z - raioCheck - 16
      ) {
        continue;
      }

      const centro = lerTile(gx, gz);
      let aguaRapida = centro.agua ? 4 : 0;
      for (const r of [12, 20, raioCheck - 1]) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const tx = Math.round(gx + Math.cos(a) * r);
          const tz = Math.round(gz + Math.sin(a) * r);
          if (lerTile(tx, tz).agua) aguaRapida++;
        }
      }
      if (achouSeco && aguaRapida > 0) continue;

      let aguaCount = 0;
      let minLaje = centro.laje;
      let maxLaje = centro.laje;
      let somaDesvio = 0;
      let degrausIngremes = 0;
      let totalTiles = 0;

      for (let dz = -raioCheck; dz <= raioCheck; dz++) {
        for (let dx = -raioCheck; dx <= raioCheck; dx++) {
          if (dx * dx + dz * dz > r2) continue;
          const t = lerTile(gx + dx, gz + dz);
          totalTiles++;
          if (t.agua) aguaCount++;
          if (t.laje < minLaje) minLaje = t.laje;
          if (t.laje > maxLaje) maxLaje = t.laje;
          somaDesvio += Math.abs(t.laje - centro.laje);
          if (dx < raioCheck) {
            const tx = lerTile(gx + dx + 1, gz + dz);
            if (Math.abs(tx.laje - t.laje) >= 3) degrausIngremes++;
          }
          if (dz < raioCheck) {
            const tz = lerTile(gx + dx, gz + dz + 1);
            if (Math.abs(tz.laje - t.laje) >= 3) degrausIngremes++;
          }
        }
      }

      if (aguaCount === 0) achouSeco = true;
      const spanLajes = Math.max(0, maxLaje - minLaje);
      const mediaDesvio = totalTiles > 0 ? somaDesvio / totalTiles : 0;
      const bonusBioma = BIOMAS_PREFERIDOS_OUTRA_VILA.has(centro.biomaId)
        ? -14
        : BIOMAS_PENALIZADOS_OUTRA_VILA.has(centro.biomaId)
          ? 28
          : 0;
      const custo =
        aguaCount * 10000 +
        degrausIngremes * 65 +
        spanLajes * 10 +
        mediaDesvio * 16 +
        bonusBioma;

      if (custo < melhorCusto) {
        melhorCusto = custo;
        const mx = gx + 0.5;
        const mz = gz + 0.5;
        melhor = {
          mundoX: mx,
          mundoZ: mz,
          alturaBase: alturaNaLaje(Math.max(0.5, centro.laje * ALTURA_LAJE)),
          aguaCount,
          spanLajes,
          degrausIngremes,
          distDaVilaOrigem: Math.hypot(mx - vilaOrigemMundoX, mz - vilaOrigemMundoZ),
        };
        if (aguaCount === 0 && degrausIngremes === 0 && spanLajes <= 6) {
          return melhor;
        }
      }
    }
  }

  return (
    melhor ?? {
      mundoX: Math.round(vilaOrigemMundoX + Math.cos(angBase) * distMin) + 0.5,
      mundoZ: Math.round(vilaOrigemMundoZ + Math.sin(angBase) * distMin) + 0.5,
      alturaBase: 1.5,
      aguaCount: 0,
      spanLajes: 0,
      degrausIngremes: 0,
      distDaVilaOrigem: distMin,
    }
  );
}

/**
 * Sorteia aleatoriamente uma Missão de Evento para o dia informado.
 * - Dias 1..5: somente Nível 1.
 * - Dia 6+: mistura aleatória entre Nível 1 e Nível 2.
 * - Evita repetir exatamente o último tipo sorteado quando possível.
 */
export function gerarMissaoEventoParaDia(
  diaAtual: number,
  seed: string,
  vilaMundoX: number,
  vilaMundoZ: number,
  ultimoTipo?: TipoMissaoEvento,
  parametros?: ParametrosGeracao,
  outraVilaExistente?: DadosOutraVila | null,
  tipoForcado?: TipoMissaoEvento,
): { missao: MissaoEvento; outraVilaGerada?: DadosOutraVila } {
  const rng = mulberry32(hashSeed(seed + '::missao-evento::dia-' + diaAtual));
  const nivelMax = nivelMaximoParaDia(diaAtual);

  let tipo: TipoMissaoEvento;
  if (tipoForcado) {
    tipo = tipoForcado;
  } else {
    let pool: TipoMissaoEvento[];
    if (nivelMax === 1) {
      pool = [...TIPOS_MISSAO_NIVEL_1];
    } else {
      const escolherNivel2 = rng() < 0.55;
      pool = escolherNivel2 ? [...TIPOS_MISSAO_NIVEL_2] : [...TIPOS_MISSAO_NIVEL_1];
    }
    const filtrado = ultimoTipo ? pool.filter((t) => t !== ultimoTipo) : pool;
    const lista = filtrado.length > 0 ? filtrado : pool;
    tipo = lista[Math.floor(rng() * lista.length)];
  }

  const id = 'evento-d' + diaAtual + '-' + tipo;

  if (tipo === 'construir_estacao') {
    const est = ESTACOES_NIVEL_1[Math.floor(rng() * ESTACOES_NIVEL_1.length)];
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 1,
        tipo,
        titulo: 'Construir ' + est.nome,
        historia: est.historia,
        pedidoResumo: 'Posicione 1 un. de ' + est.nome + ' na vila',
        recompensaMoedas: est.recompensa,
        progresso: 0,
        alvo: 1,
        itemAlvo: est.itemId,
        nomeItemAlvo: est.nome,
      },
    };
  }

  if (tipo === 'eliminar_goblins') {
    const qtd = rng() < 0.5 ? 3 : 4;
    const loc = escolherLocalSecoDistanteNoMundo(
      parametros,
      vilaMundoX,
      vilaMundoZ,
      45,
      82,
      'dia-' + diaAtual + '-goblins',
      4,
    );
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 1,
        tipo,
        titulo: 'Bando de Goblins',
        historia:
          'Um grupo de goblins está causando pânico nas pessoas perto da vila! Marquei a área laranja no seu mapa onde eles foram vistos. Livre-se deles e volte para receber suas moedas!',
        pedidoResumo: 'Derrote ' + qtd + ' Goblins na área laranja',
        recompensaMoedas: qtd === 4 ? 26 : 22,
        progresso: 0,
        alvo: qtd,
        criaturaAlvo: 'goblin',
        nomeCriaturaAlvo: 'Goblin',
        areaMapa: {
          mundoX: loc.mundoX,
          mundoZ: loc.mundoZ,
          raio: 16,
          tipoVisual: 'area_laranja',
          rotulo: 'Goblins (Missão)',
        },
      },
    };
  }

  if (tipo === 'eliminar_lobos') {
    const qtd = rng() < 0.5 ? 3 : 4;
    const loc = escolherLocalSecoDistanteNoMundo(
      parametros,
      vilaMundoX,
      vilaMundoZ,
      45,
      85,
      'dia-' + diaAtual + '-lobos',
      4,
    );
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 1,
        tipo,
        titulo: 'Alcateia de Lobos',
        historia:
          'Uma alcateia de lobos anda rondando os arredores e assustando quem cuida do gado! Marquei a área laranja no seu mapa — derrote os lobos e volte falar comigo.',
        pedidoResumo: 'Derrote ' + qtd + ' Lobos na área laranja',
        recompensaMoedas: qtd === 4 ? 26 : 22,
        progresso: 0,
        alvo: qtd,
        criaturaAlvo: 'lobo',
        nomeCriaturaAlvo: 'Lobo Cinzento',
        areaMapa: {
          mundoX: loc.mundoX,
          mundoZ: loc.mundoZ,
          raio: 16,
          tipoVisual: 'area_laranja',
          rotulo: 'Lobos (Missão)',
        },
      },
    };
  }

  if (tipo === 'vender_loja') {
    const v = VENDAS_LOJA_NIVEL_1[Math.floor(rng() * VENDAS_LOJA_NIVEL_1.length)];
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 1,
        tipo,
        titulo: 'Abastecer a Loja: ' + v.nome,
        historia: v.historia,
        pedidoResumo: 'Venda ' + v.qtd + ' un. de ' + v.nome + ' na Loja da Vila',
        recompensaMoedas: v.recompensa,
        progresso: 0,
        alvo: v.qtd,
        itemAlvo: v.itemId,
        nomeItemAlvo: v.nome,
      },
    };
  }

  if (tipo === 'trazer_carne') {
    const c = CACADAS_CARNE_NIVEL_1[Math.floor(rng() * CACADAS_CARNE_NIVEL_1.length)];
    const nomeCap = c.animal.charAt(0).toUpperCase() + c.animal.slice(1);
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 1,
        tipo,
        titulo: 'Caçada de ' + nomeCap,
        historia: c.historia,
        pedidoResumo: 'Traga ' + c.qtd + ' un. de Carne Crua (caça de ' + c.animal + ')',
        recompensaMoedas: c.recompensa,
        progresso: 0,
        alvo: c.qtd,
        itemAlvo: 'carne_crua',
        nomeItemAlvo: 'Carne Crua',
        animalAlvoNome: c.animal,
      },
    };
  }

  if (tipo === 'eliminar_monstros_fortes') {
    const m = MONSTROS_FORTES_NIVEL_2[Math.floor(rng() * MONSTROS_FORTES_NIVEL_2.length)];
    const loc = escolherLocalSecoDistanteNoMundo(
      parametros,
      vilaMundoX,
      vilaMundoZ,
      78,
      128,
      'dia-' + diaAtual + '-monstro-forte',
      5,
    );
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 2,
        tipo,
        titulo: 'Ameaça: ' + m.nome,
        historia: m.historia,
        pedidoResumo: 'Derrote ' + m.qtd + ' ' + m.nome + ' na área laranja',
        recompensaMoedas: m.recompensa,
        progresso: 0,
        alvo: m.qtd,
        criaturaAlvo: m.tipo,
        nomeCriaturaAlvo: m.nome,
        areaMapa: {
          mundoX: loc.mundoX,
          mundoZ: loc.mundoZ,
          raio: 18,
          tipoVisual: 'area_laranja',
          rotulo: m.nome + ' (Nível 2)',
        },
      },
    };
  }

  if (tipo === 'item_perdido') {
    const item = ITENS_PERDIDOS_NIVEL_2[Math.floor(rng() * ITENS_PERDIDOS_NIVEL_2.length)];
    const loc = escolherLocalSecoDistanteNoMundo(
      parametros,
      vilaMundoX,
      vilaMundoZ,
      145,
      215,
      'dia-' + diaAtual + '-item-perdido',
      4,
    );
    return {
      missao: {
        id,
        diaGerada: diaAtual,
        nivel: 2,
        tipo,
        titulo: 'Recuperar: ' + item.nome,
        historia: item.historia,
        pedidoResumo: 'Recupere ' + item.nome + ' no ponto distante do mapa',
        recompensaMoedas: item.recompensa,
        progresso: 0,
        alvo: 1,
        nomeItemPerdido: item.nome,
        areaMapa: {
          mundoX: loc.mundoX,
          mundoZ: loc.mundoZ,
          raio: 12,
          tipoVisual: 'item_perdido',
          rotulo: item.nome,
        },
      },
    };
  }

  // tipo === 'mensagem_outra_vila' (Nível 2)
  let outraVila = outraVilaExistente ?? null;
  if (!outraVila) {
    const localOutra = escolherLocalOutraVilaNoMundo(
      parametros,
      vilaMundoX,
      vilaMundoZ,
      180,
      280,
      'outra-vila-d' + diaAtual,
    );
    const nomeVila = NOMES_OUTRA_VILA[Math.floor(rng() * NOMES_OUTRA_VILA.length)];
    outraVila = {
      mundoX: localOutra.mundoX,
      mundoZ: localOutra.mundoZ,
      alturaBase: localOutra.alturaBase,
      nome: nomeVila,
      aguaCount: localOutra.aguaCount,
    };
  }

  return {
    missao: {
      id,
      diaGerada: diaAtual,
      nivel: 2,
      tipo: 'mensagem_outra_vila',
      titulo: 'Mensagem para ' + outraVila.nome,
      historia:
        'Precisamos enviar uma carta selada urgente para os moradores de ' +
        outraVila.nome +
        ', que fica bem longe daqui. Marquei a vila no seu mapa — entregue a mensagem a um morador lá e volte para receber suas moedas!',
      pedidoResumo: 'Entregue a mensagem em ' + outraVila.nome,
      recompensaMoedas: 64,
      progresso: 0,
      alvo: 1,
      nomeOutraVila: outraVila.nome,
      areaMapa: {
        mundoX: outraVila.mundoX,
        mundoZ: outraVila.mundoZ,
        raio: 18,
        tipoVisual: 'outra_vila',
        rotulo: outraVila.nome,
      },
    },
    outraVilaGerada: outraVila,
  };
}

/** Cria o estado inicial de Missões de Evento no Dia 1 com uma missão de Nível 1 pronta no NPC. */
export function criarEstadoMissoesInicial(
  seed: string,
  vilaMundoX: number,
  vilaMundoZ: number,
  parametros?: ParametrosGeracao,
  diaInicial = 1,
): EstadoMissoesEvento {
  const { missao, outraVilaGerada } = gerarMissaoEventoParaDia(
    diaInicial,
    seed,
    vilaMundoX,
    vilaMundoZ,
    undefined,
    parametros,
  );
  return {
    diaAtual: diaInicial,
    horasAcumuladas: 0,
    status: 'disponivel',
    missao,
    outraVila: outraVilaGerada ?? null,
  };
}

/** Aceita a missão disponível do dia. */
export function aceitarMissaoEvento(estado: EstadoMissoesEvento): EstadoMissoesEvento {
  if (estado.status !== 'disponivel' || !estado.missao) return estado;
  return {
    ...estado,
    status: 'ativa',
  };
}

/** Retorna true quando a missão atual está pronta para ser entregue ao NPC. */
export function missaoProntaParaEntrega(
  estado: EstadoMissoesEvento,
  inventario?: EstadoInventario,
): boolean {
  if (!estado.missao) return false;
  if (estado.status === 'pronta_entrega') return true;
  if (
    estado.status === 'ativa' &&
    estado.missao.tipo === 'trazer_carne' &&
    estado.missao.itemAlvo &&
    inventario
  ) {
    return contarItemNaMochila(inventario, estado.missao.itemAlvo) >= estado.missao.alvo;
  }
  return false;
}

/**
 * Define se o ponto de exclamação amarelo ('!') deve aparecer piscando sobre a cabeça do NPC:
 * - true quando há uma nova missão disponível no dia OU quando a missão está pronta para entrega;
 * - false quando a missão do dia já foi concluída/paga (só volta no dia seguinte!) ou em andamento.
 */
export function deveMostrarExclamacaoNpc(
  estado: EstadoMissoesEvento,
  inventario?: EstadoInventario,
): boolean {
  if (estado.status === 'concluida_dia') return false;
  if (estado.status === 'disponivel' && estado.missao !== null) return true;
  return missaoProntaParaEntrega(estado, inventario);
}

/** Registra o posicionamento de uma estação de fabricação no mundo. */
export function registrarEstacaoConstruidaMissao(
  estado: EstadoMissoesEvento,
  itemId: TipoItemId,
  posMundoX: number,
  posMundoZ: number,
  vilaMundoX: number,
  vilaMundoZ: number,
): EstadoMissoesEvento {
  if (estado.status !== 'ativa' || !estado.missao) return estado;
  if (estado.missao.tipo !== 'construir_estacao') return estado;
  if (estado.missao.itemAlvo !== itemId) return estado;
  const dist = Math.hypot(posMundoX - vilaMundoX, posMundoZ - vilaMundoZ);
  if (dist > RAIO_VILA_CONSTRUCAO_MISSAO) return estado;
  const progresso = Math.min(estado.missao.alvo, estado.missao.progresso + 1);
  return {
    ...estado,
    status: progresso >= estado.missao.alvo ? 'pronta_entrega' : 'ativa',
    missao: { ...estado.missao, progresso },
  };
}

/** Registra o abate de uma criatura hostil para missões de combate (goblins, lobos, monstros fortes). */
export function registrarAbateCriaturaMissao(
  estado: EstadoMissoesEvento,
  tipoCriatura: TipoCriatura,
  posMundoX: number,
  posMundoZ: number,
): EstadoMissoesEvento {
  if (estado.status !== 'ativa' || !estado.missao) return estado;
  const { tipo, criaturaAlvo, areaMapa } = estado.missao;
  if (
    tipo !== 'eliminar_goblins' &&
    tipo !== 'eliminar_lobos' &&
    tipo !== 'eliminar_monstros_fortes'
  ) {
    return estado;
  }
  if (!criaturaAlvo) return estado;
  const correspondeTipo =
    tipoCriatura === criaturaAlvo ||
    (criaturaAlvo === 'goblin' && tipoCriatura === 'goblin_neve');
  if (!correspondeTipo) return estado;

  if (areaMapa) {
    const dist = Math.hypot(posMundoX - areaMapa.mundoX, posMundoZ - areaMapa.mundoZ);
    if (dist > areaMapa.raio + 28) return estado;
  }

  const progresso = Math.min(estado.missao.alvo, estado.missao.progresso + 1);
  return {
    ...estado,
    status: progresso >= estado.missao.alvo ? 'pronta_entrega' : 'ativa',
    missao: { ...estado.missao, progresso },
  };
}

/** Registra venda de itens na Loja da Vila para missões do tipo 'vender_loja'. */
export function registrarVendaLojaMissao(
  estado: EstadoMissoesEvento,
  itemId: TipoItemId,
  quantidade: number,
): EstadoMissoesEvento {
  if (estado.status !== 'ativa' || !estado.missao) return estado;
  if (estado.missao.tipo !== 'vender_loja') return estado;
  if (estado.missao.itemAlvo !== itemId || quantidade <= 0) return estado;
  const progresso = Math.min(estado.missao.alvo, estado.missao.progresso + quantidade);
  return {
    ...estado,
    status: progresso >= estado.missao.alvo ? 'pronta_entrega' : 'ativa',
    missao: { ...estado.missao, progresso },
  };
}

/** Registra a recuperação do item perdido no ponto distante. */
export function registrarColetaItemPerdidoMissao(estado: EstadoMissoesEvento): EstadoMissoesEvento {
  if (estado.status !== 'ativa' || !estado.missao) return estado;
  if (estado.missao.tipo !== 'item_perdido') return estado;
  return {
    ...estado,
    status: 'pronta_entrega',
    missao: { ...estado.missao, progresso: estado.missao.alvo },
  };
}

/** Registra a entrega da mensagem ao aldeão da outra vila distante. */
export function registrarEntregaMensagemOutraVilaMissao(
  estado: EstadoMissoesEvento,
): EstadoMissoesEvento {
  if (estado.status !== 'ativa' || !estado.missao) return estado;
  if (estado.missao.tipo !== 'mensagem_outra_vila') return estado;
  return {
    ...estado,
    status: 'pronta_entrega',
    missao: { ...estado.missao, progresso: estado.missao.alvo },
  };
}

/**
 * Conclui a missão ao falar novamente com o NPC, consome carne (em 'trazer_carne'),
 * paga em moedas na mochila e esconde o '!' até o dia seguinte.
 */
export function resgatarRecompensaMissaoEvento(
  estado: EstadoMissoesEvento,
  inventario: EstadoInventario,
): {
  ok: boolean;
  motivo?: string;
  estado: EstadoMissoesEvento;
  inv: EstadoInventario;
  moedasPagas: number;
} {
  if (!estado.missao) {
    return { ok: false, motivo: 'Nenhuma missão ativa.', estado, inv: inventario, moedasPagas: 0 };
  }
  if (!missaoProntaParaEntrega(estado, inventario)) {
    return {
      ok: false,
      motivo: 'Você ainda não concluiu o pedido da missão.',
      estado,
      inv: inventario,
      moedasPagas: 0,
    };
  }

  let invAtual = inventario;
  if (estado.missao.tipo === 'trazer_carne' && estado.missao.itemAlvo) {
    const rem = removerItemDaMochila(invAtual, estado.missao.itemAlvo, estado.missao.alvo);
    if (!rem.ok) {
      return {
        ok: false,
        motivo:
          'Você precisa de ' +
          estado.missao.alvo +
          ' un. de ' +
          (estado.missao.nomeItemAlvo ?? 'Carne Crua') +
          '.',
        estado,
        inv: inventario,
        moedasPagas: 0,
      };
    }
    invAtual = rem.inv;
  }

  const recompensa = estado.missao.recompensaMoedas;
  const add = adicionarItemNaMochila(invAtual, 'moeda', recompensa);
  if (add.adicionados <= 0) {
    return {
      ok: false,
      motivo: 'Mochila cheia! Libere um espaço para receber as moedas.',
      estado,
      inv: inventario,
      moedasPagas: 0,
    };
  }

  return {
    ok: true,
    estado: {
      ...estado,
      status: 'concluida_dia',
      ultimoTipo: estado.missao.tipo,
      missao: null,
    },
    inv: add.inv,
    moedasPagas: add.adicionados,
  };
}

/**
 * Avança o relógio do sistema de Missões de Evento.
 * Sempre que cruzar a meia-noite (novo dia de jogo), incrementa diaAtual e, se a missão do
 * dia anterior já foi concluída (ou não havia missão aceita), sorteia uma nova missão aleatória!
 */
export function avancarTempoMissoesEvento(
  estado: EstadoMissoesEvento,
  horaAnterior: number,
  horasPassadas: number,
  seed: string,
  vilaMundoX: number,
  vilaMundoZ: number,
  parametros?: ParametrosGeracao,
): { estado: EstadoMissoesEvento; novoDia: boolean; outraVilaGerada?: DadosOutraVila } {
  if (horasPassadas <= 0 || !Number.isFinite(horasPassadas)) {
    return { estado, novoDia: false };
  }

  const hNorm = ((horaAnterior % 24) + 24) % 24;
  const diasInteiros = Math.floor((hNorm + horasPassadas) / 24);
  const horasAcumuladas = estado.horasAcumuladas + horasPassadas;

  if (diasInteiros <= 0) {
    return {
      estado: { ...estado, horasAcumuladas },
      novoDia: false,
    };
  }

  const novoDiaAtual = estado.diaAtual + diasInteiros;

  if (estado.status === 'ativa' || estado.status === 'pronta_entrega') {
    return {
      estado: {
        ...estado,
        diaAtual: novoDiaAtual,
        horasAcumuladas,
      },
      novoDia: true,
    };
  }

  const { missao, outraVilaGerada } = gerarMissaoEventoParaDia(
    novoDiaAtual,
    seed,
    vilaMundoX,
    vilaMundoZ,
    estado.ultimoTipo ?? estado.missao?.tipo,
    parametros,
    estado.outraVila,
  );

  return {
    estado: {
      ...estado,
      diaAtual: novoDiaAtual,
      horasAcumuladas,
      status: 'disponivel',
      missao,
      outraVila: outraVilaGerada ?? estado.outraVila ?? null,
    },
    novoDia: true,
    outraVilaGerada,
  };
}

/** Retorna um texto curto para o badge compacto do HUD (sem rolagem). */
export function formatarResumoHudMissao(
  estado: EstadoMissoesEvento,
  inventario?: EstadoInventario,
): string | null {
  if (!estado.missao) return null;
  if (estado.status !== 'ativa' && estado.status !== 'pronta_entrega') return null;

  const m = estado.missao;
  if (missaoProntaParaEntrega(estado, inventario)) {
    return 'Missão: ' + m.titulo + ' · Volte ao aldeão da vila';
  }

  if (m.tipo === 'trazer_carne' && m.itemAlvo && inventario) {
    const atual = Math.min(m.alvo, contarItemNaMochila(inventario, m.itemAlvo));
    return 'Missão: ' + m.titulo + ' (' + atual + '/' + m.alvo + ' un.)';
  }

  if (m.alvo > 1) {
    const sufixo = m.tipo === 'vender_loja' ? ' un.' : '';
    return 'Missão: ' + m.titulo + ' (' + m.progresso + '/' + m.alvo + sufixo + ')';
  }

  return 'Missão: ' + m.pedidoResumo;
}

/** Sanitiza dados vindos de saves antigos (retrocompatibilidade). */
export function sanitizarEstadoMissoesEvento(raw: unknown): EstadoMissoesEvento | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<EstadoMissoesEvento>;
  if (typeof r.diaAtual !== 'number' || r.diaAtual < 1) return null;
  const statusValidos: ReadonlySet<string> = new Set([
    'disponivel',
    'ativa',
    'pronta_entrega',
    'concluida_dia',
  ]);
  const status: StatusMissaoEvento =
    typeof r.status === 'string' && statusValidos.has(r.status)
      ? (r.status as StatusMissaoEvento)
      : 'disponivel';
  return {
    diaAtual: Math.floor(r.diaAtual),
    horasAcumuladas: typeof r.horasAcumuladas === 'number' ? Math.max(0, r.horasAcumuladas) : 0,
    status,
    missao: r.missao && typeof r.missao === 'object' ? (r.missao as MissaoEvento) : null,
    ultimoTipo: r.ultimoTipo,
    outraVila:
      r.outraVila &&
      typeof r.outraVila === 'object' &&
      typeof r.outraVila.mundoX === 'number' &&
      typeof r.outraVila.mundoZ === 'number'
        ? r.outraVila
        : null,
  };
}

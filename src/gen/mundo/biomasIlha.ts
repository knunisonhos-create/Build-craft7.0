/**
 * Atribuição pura e determinística de 2 a 3 biomas por ilha usando âncoras Voronoi
 * com distância distorcida (warp de 20–40 tiles) e zonas de transição de 20–50 tiles
 * misturadas por limiar ruidoso (zero linhas retas e zero quadrados).
 *
 * Também calcula clima local físico: queda de temperatura com altitude (lapse rate),
 * aumento de umidade próximo à costa (usando m(x,z)), encosta a barlavento mais úmida,
 * e refinamento altitudinal (temperada -> taiga -> topo nevado sob TEMP_MAX_NEVE).
 */

import { TEMP_MAX_NEVE } from '../../tipos';
import { RuidoSimplex2D, clamp, lerp, smoothstep } from '../ruido';
import { LIMITES_ALTURA_BIOMA, type IlhaMacro } from './macrocelulas';

export interface AmostraBioma {
  /** Índice final do bioma (0..8, conforme src/dados/biomas.ts). */
  bioma: number;
  /** Dois biomas envolvidos na transição (para interpolar envelope de altura). */
  biomaA: number;
  biomaB: number;
  /** Peso de mistura em [0, 1] de biomaB sobre biomaA. */
  pesoB: number;
  /** Temperatura local normalizada [0, 1]. */
  temperatura: number;
  /** Umidade local normalizada [0, 1]. */
  umidade: number;
  /** Limites de altura [minH, maxHBase, maxHRaro] interpolados entre biomaA e biomaB. */
  altMinBioma: number;
  altMaxBioma: number;
  altMaxRaroBioma: number;
}

export interface ContextoRuidoBiomas {
  ruidoWarp: RuidoSimplex2D;
  ruidoTransicao: RuidoSimplex2D;
  ruidoClima: RuidoSimplex2D;
}

export function criarContextoRuidoBiomas(seedNum: number): ContextoRuidoBiomas {
  return {
    ruidoWarp: new RuidoSimplex2D((seedNum ^ 0x452821e6) >>> 0),
    ruidoTransicao: new RuidoSimplex2D((seedNum ^ 0x38d01377) >>> 0),
    ruidoClima: new RuidoSimplex2D((seedNum ^ 0xbe5466cf) >>> 0),
  };
}

/**
 * Seleciona as 2 âncoras mais próximas com distância warped (20–40 tiles de deslocamento)
 * e mistura em uma zona de transição de 20–50 tiles via limiar ruidoso.
 */
export function avaliarBiomaAncoras(
  ilha: IlhaMacro | null,
  ctx: ContextoRuidoBiomas,
  x: number,
  z: number,
  mascaraTerra: number,
  margemCosta: number,
  tempGlobal: number,
  umidGlobal: number,
): AmostraBioma {
  if (!ilha || ilha.ancoras.length === 0) {
    return {
      bioma: 8,
      biomaA: 8,
      biomaB: 8,
      pesoB: 0,
      temperatura: clamp(0.55 + tempGlobal, 0, 1),
      umidade: clamp(0.65 + umidGlobal, 0, 1),
      altMinBioma: 3,
      altMaxBioma: 8,
      altMaxRaroBioma: 10,
    };
  }

  // Warping orgânico de 20–40 tiles para quebrar fronteiras retas entre âncoras
  const wx = x + ctx.ruidoWarp.ruidoSigned(x * 0.014 + 5.2, z * 0.014 - 8.1) * 34;
  const wz = z + ctx.ruidoWarp.ruidoSigned(x * 0.014 - 13.4, z * 0.014 + 3.9) * 34;

  const ancoras = ilha.ancoras;
  let d1Sq = Infinity;
  let d2Sq = Infinity;
  let a1 = ancoras[0];
  let a2 = ancoras[0];

  for (let i = 0; i < ancoras.length; i++) {
    const a = ancoras[i];
    const dx = wx - a.x;
    const dz = wz - a.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < d1Sq) {
      d2Sq = d1Sq;
      a2 = a1;
      d1Sq = dSq;
      a1 = a;
    } else if (dSq < d2Sq) {
      d2Sq = dSq;
      a2 = a;
    }
  }
  const d1 = Math.sqrt(d1Sq);
  const d2 = Math.sqrt(d2Sq);

  // Zona de transição de 20–50 tiles controlada por ruído (pula ruído fora da faixa máxima)
  const diffDist = d2 - d1;
  const biomaA = a1.bioma;
  const biomaB = a2.bioma;
  let pesoB = 0;
  let biomaBase = biomaA;
  if (ancoras.length > 1 && diffDist < 54 && biomaA !== biomaB) {
    const larguraTransicao = 24 + ctx.ruidoTransicao.ruido(x * 0.008 + 11.7, z * 0.008 - 4.3) * 26;
    if (diffDist < larguraTransicao * 1.15) {
      const tRaw = clamp(1 - diffDist / larguraTransicao, 0, 1) * 0.5;
      const ruidoLimiar = ctx.ruidoTransicao.fbm(wx * 0.042 + 21.1, wz * 0.042 - 17.5, 2, 2.0, 0.5);
      pesoB = smoothstep(0.0, 0.5, tRaw + (ruidoLimiar - 0.5) * 0.16);
      // Escolha discreta por limiar ruidoso na zona de transição (evita linha reta!)
      if (diffDist < larguraTransicao && ruidoLimiar > 0.5 + (diffDist / larguraTransicao) * 0.42) {
        biomaBase = biomaB;
      }
    }
  }

  // Mistura suave dos limites de altura entre biomaA e biomaB
  const limA = LIMITES_ALTURA_BIOMA[biomaA] ?? [4, 14, 16];
  const limB = LIMITES_ALTURA_BIOMA[biomaB] ?? [4, 14, 16];
  let altMinBioma = lerp(limA[0], limB[0], pesoB);
  let altMaxBioma = lerp(limA[1], limB[1], pesoB);
  let altMaxRaroBioma = lerp(limA[2], limB[2], pesoB);

  // Clima base da âncora + ruído de baixa frequência + umidade costeira (m(x,z))
  const nTemp = ctx.ruidoClima.ruidoSigned(x * 0.006 + 3.7, z * 0.006 - 9.2) * 0.12;
  const nUmid = ctx.ruidoClima.ruidoSigned(x * 0.006 - 15.1, z * 0.006 + 12.6) * 0.14;
  const bonusCosteiro = (1 - smoothstep(0.24, 0.72, mascaraTerra)) * 0.22;

  const tOff = lerp(a1.tempOffset, a2.tempOffset, pesoB);
  const uOff = lerp(a1.umidOffset, a2.umidOffset, pesoB);
  const temperatura = clamp(ilha.tempBase + tOff + nTemp + tempGlobal * 0.4, 0.02, 0.98);
  const umidade = clamp(ilha.umidBase + uOff + nUmid + bonusCosteiro + umidGlobal * 0.4, 0.02, 0.98);

  // Faixa costeira imediata (costa_dunas) nos primeiros ~10–15 tiles quando baixo
  let biomaFinal = biomaBase;
  const preservaCosta =
    biomaBase === 5 || // pantano
    biomaBase === 7 || // montanha_roxa
    biomaBase === 11 || // manguezal
    biomaBase === 13 || // geleira
    biomaBase === 21 || // pico_alpino
    biomaBase === 22;   // terras_vulcanicas
  if (margemCosta >= -2 && margemCosta <= 12 && !preservaCosta) {
    const nCosta = ctx.ruidoTransicao.fbm(x * 0.06, z * 0.06, 2);
    if (margemCosta <= 6 + nCosta * 7) {
      biomaFinal = 8; // costa_dunas
      const tC = smoothstep(4, 13, margemCosta);
      altMinBioma = lerp(3, altMinBioma, tC);
      altMaxBioma = lerp(8, altMaxBioma, tC);
      altMaxRaroBioma = lerp(10, altMaxRaroBioma, tC);
    }
  }

  return {
    bioma: biomaFinal,
    biomaA,
    biomaB,
    pesoB,
    temperatura,
    umidade,
    altMinBioma,
    altMaxBioma,
    altMaxRaroBioma,
  };
}

/**
 * Refinamento físico final de clima e bioma após calcular a altitude real:
 * - Temperatura cai com a altitude (lapse rate)
 * - Encosta a barlavento fica mais úmida; sotavento mais seca (sombra orográfica)
 * - Altitude elevada transita naturalmente para taiga / pico_alpino / montanha_roxa
 *   sem apagar biomas de planalto/cânion/vulcão/geleira
 */
export function refinarClimaEBiomaComRelevo(
  amostra: AmostraBioma,
  ilha: IlhaMacro | null,
  alturaBlocos: number,
  gradX: number,
  gradZ: number,
  margemCosta: number,
): { bioma: number; temperatura: number; umidade: number } {
  // Lapse rate realista: ~0.0062 por bloco -> pico de 100 blocos fica ~0.62 mais frio
  const quedaAlt = clamp(alturaBlocos / 100, 0, 1) * 0.62;
  const temperatura = clamp(amostra.temperatura - quedaAlt, 0.0, 1.0);

  let modVento = 0;
  if (ilha) {
    const dot = -(gradX * ilha.ventoCos + gradZ * ilha.ventoSin);
    modVento = clamp(dot * 0.22, -0.18, 0.20);
  }
  const umidade = clamp(amostra.umidade + modVento, 0.0, 1.0);

  let bioma = amostra.bioma;

  // Transição altitudinal orgânica preservando biomas montanhosos/áridos próprios
  const mantemNoPico =
    bioma === 3 ||  // deserto
    bioma === 13 || // geleira
    bioma === 16 || // chapada
    bioma === 17 || // canion_vermelho
    bioma === 21 || // pico_alpino
    bioma === 22;   // terras_vulcanicas

  if (alturaBlocos >= 56 && !mantemNoPico) {
    bioma = 7; // montanha_roxa
  } else if (alturaBlocos >= 36 && temperatura <= TEMP_MAX_NEVE && (bioma === 0 || bioma === 4 || bioma === 1 || bioma === 9 || bioma === 20)) {
    bioma = 6; // taiga subalpina
  } else if (alturaBlocos >= 16 && bioma === 8) {
    bioma = amostra.biomaA !== 8 ? amostra.biomaA : 4;
  } else if (alturaBlocos <= 6 && margemCosta >= 0 && margemCosta <= 8 && bioma === 7) {
    bioma = 8;
  }

  return { bioma, temperatura, umidade };
}

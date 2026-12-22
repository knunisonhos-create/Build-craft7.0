/**
 * Funções puras de combate em primeira pessoa (sem dependência de Three.js/DOM):
 *   - Teste de acerto em cone frontal para armas corpo a corpo.
 *   - Teste de interseção segmento × cilindro vertical para projéteis (flechas).
 *   - Tabela de drops por tipo de criatura.
 */

import type { TipoItemId } from '../jogo/inventarioLogica';
import type { TipoCriatura } from './criaturas/catalogo';

export interface Ponto3D {
  x: number;
  y: number;
  z: number;
}

export interface CilindroCriatura {
  x: number;
  /** Altura da base (pés) da criatura. */
  y: number;
  z: number;
  raio: number;
  altura: number;
}

export interface ItemDropCriatura {
  itemId: TipoItemId;
  quantidade: number;
}

export interface ResultadoTesteCone {
  acertou: boolean;
  distancia: number;
  cosAngulo: number;
}

/**
 * Avalia se uma criatura (cilindro vertical) está dentro do alcance e do cone frontal
 * do golpe corpo a corpo do jogador.
 */
export function testarAcertoCone(
  origem: Ponto3D,
  direcao: Ponto3D,
  alcance: number,
  anguloConeRad: number,
  alvo: CilindroCriatura,
): ResultadoTesteCone {
  const lenDir = Math.hypot(direcao.x, direcao.y, direcao.z);
  if (lenDir < 1e-6 || alcance <= 0) {
    return { acertou: false, distancia: Infinity, cosAngulo: -1 };
  }
  const dxN = direcao.x / lenDir;
  const dyN = direcao.y / lenDir;
  const dzN = direcao.z / lenDir;

  // Ponto vertical mais próximo no eixo da criatura (considera criaturas voadoras ou baixas)
  const yMin = alvo.y;
  const yMax = alvo.y + Math.max(0.2, alvo.altura);
  const yRef = Math.max(yMin, Math.min(yMax, origem.y + dyN * Math.min(alcance, 1.8)));

  const rx = alvo.x - origem.x;
  const ry = yRef - origem.y;
  const rz = alvo.z - origem.z;
  const distCentro = Math.hypot(rx, ry, rz);

  // Distância efetiva descontando o raio do corpo da criatura
  const distSuperficie = Math.max(0, distCentro - alvo.raio);
  if (distSuperficie > alcance) {
    return { acertou: false, distancia: distCentro, cosAngulo: -1 };
  }

  if (distCentro < 1e-4) {
    return { acertou: true, distancia: 0, cosAngulo: 1 };
  }

  const cosAngulo = (rx * dxN + ry * dyN + rz * dzN) / distCentro;
  const meioCone = Math.max(0.01, anguloConeRad * 0.5);
  // Se a criatura estiver encostada ao corpo, amplia tolerância angular para não atravessar sem acertar
  const cosLimite = Math.cos(meioCone);
  const acertou = distSuperficie < 0.35 ? cosAngulo >= -0.15 : cosAngulo >= cosLimite;

  return { acertou, distancia: distCentro, cosAngulo };
}

/**
 * Testa interseção de um segmento 3D `[p0, p1]` com um cilindro vertical (criatura),
 * devolvendo o parâmetro `t` em `[0, 1]` do primeiro ponto de impacto ou `null`.
 */
export function intersecarSegmentoCilindroVertical(
  p0: Ponto3D,
  p1: Ponto3D,
  raioProjetil: number,
  alvo: CilindroCriatura,
): number | null {
  const rTotal = Math.max(0.05, alvo.raio + Math.max(0, raioProjetil));
  const yMin = alvo.y - Math.max(0, raioProjetil);
  const yMax = alvo.y + Math.max(0.2, alvo.altura) + Math.max(0, raioProjetil);

  const sx = p0.x - alvo.x;
  const sz = p0.z - alvo.z;
  const vx = p1.x - p0.x;
  const vy = p1.y - p0.y;
  const vz = p1.z - p0.z;

  // Caso o segmento já comece dentro do cilindro
  if (sx * sx + sz * sz <= rTotal * rTotal && p0.y >= yMin && p0.y <= yMax) {
    return 0;
  }

  // Resolve tMin/tMax em XZ (disco de raio rTotal)
  const a = vx * vx + vz * vz;
  let tEnterXZ = 0;
  let tExitXZ = 1;

  if (a < 1e-10) {
    if (sx * sx + sz * sz > rTotal * rTotal) return null;
  } else {
    const b = 2 * (sx * vx + sz * vz);
    const c = sx * sx + sz * sz - rTotal * rTotal;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtDisc = Math.sqrt(disc);
    const t0 = (-b - sqrtDisc) / (2 * a);
    const t1 = (-b + sqrtDisc) / (2 * a);
    tEnterXZ = Math.max(0, Math.min(t0, t1));
    tExitXZ = Math.min(1, Math.max(t0, t1));
    if (tEnterXZ > tExitXZ) return null;
  }

  // Interseção com o intervalo vertical [yMin, yMax]
  let tEnterY = 0;
  let tExitY = 1;
  if (Math.abs(vy) < 1e-10) {
    if (p0.y < yMin || p0.y > yMax) return null;
  } else {
    const ty0 = (yMin - p0.y) / vy;
    const ty1 = (yMax - p0.y) / vy;
    tEnterY = Math.max(0, Math.min(ty0, ty1));
    tExitY = Math.min(1, Math.max(ty0, ty1));
    if (tEnterY > tExitY) return null;
  }

  const tEnter = Math.max(tEnterXZ, tEnterY);
  const tExit = Math.min(tExitXZ, tExitY);
  if (tEnter > tExit || tEnter < 0 || tEnter > 1) return null;
  return tEnter;
}

/**
 * Drops deixados ao derrotar uma criatura. Aldeões e guardas nunca deixam drop.
 */
export function obterDropsCriatura(tipo: TipoCriatura, rng: () => number = Math.random): ItemDropCriatura[] {
  const randInt = (min: number, max: number) =>
    min + Math.floor(rng() * (max - min + 1));

  switch (tipo) {
    case 'aldea':
    case 'aldeao':
    case 'guarda':
      return [];
    case 'pombo':
      return rng() < 0.55
        ? [
            { itemId: 'pena', quantidade: randInt(1, 2) },
            { itemId: 'carne_crua', quantidade: 1 },
          ]
        : [{ itemId: 'pena', quantidade: randInt(1, 2) }];
    case 'galinha':
      return [
        { itemId: 'carne_crua', quantidade: 1 },
        { itemId: 'pena', quantidade: randInt(1, 2) },
      ];
    case 'coelho':
      return [
        { itemId: 'carne_crua', quantidade: 1 },
        { itemId: 'couro', quantidade: 1 },
      ];
    case 'vaca':
      return [
        { itemId: 'carne_crua', quantidade: randInt(2, 3) },
        { itemId: 'couro', quantidade: randInt(1, 2) },
      ];
    case 'cavalo':
      return [
        { itemId: 'couro', quantidade: randInt(2, 3) },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'raposa':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'lagarto':
      return [{ itemId: 'couro', quantidade: 1 }];
    case 'formiga':
      return [{ itemId: 'essencia_sombria', quantidade: 1 }];
    case 'slime':
      return [{ itemId: 'essencia_sombria', quantidade: randInt(1, 2) }];
    case 'cacto':
      return [
        { itemId: 'fibra_grama', quantidade: randInt(2, 3) },
        { itemId: 'semente', quantidade: 1 },
      ];
    case 'crocodilo':
      return [
        { itemId: 'couro', quantidade: 2 },
        { itemId: 'carne_crua', quantidade: 1 },
      ];
    case 'javali':
      return [
        { itemId: 'carne_crua', quantidade: 2 },
        { itemId: 'couro', quantidade: 1 },
      ];
    case 'goblin':
    case 'goblin_neve':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'pedra', quantidade: randInt(1, 2) },
      ];
    case 'harpia':
      return [
        { itemId: 'pena', quantidade: randInt(2, 3) },
        { itemId: 'essencia_sombria', quantidade: 1 },
      ];
    case 'monstro_pantano':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'fibra_grama', quantidade: 2 },
      ];
    case 'monstro_neves':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'couro', quantidade: 2 },
      ];
    case 'troll':
      return [
        { itemId: 'osso', quantidade: randInt(2, 3) },
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'pedra', quantidade: 2 },
      ];
    case 'bruxa':
      return [
        { itemId: 'essencia_sombria', quantidade: 2 },
        { itemId: 'osso', quantidade: 1 },
      ];
    case 'esqueleto':
      return [{ itemId: 'osso', quantidade: randInt(1, 2) }];
    case 'gosma':
      return [{ itemId: 'essencia_sombria', quantidade: randInt(1, 2) }];
    case 'ladra':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'madeira', quantidade: 2 },
      ];
    case 'lobo':
      return [
        { itemId: 'couro', quantidade: 1 },
        { itemId: 'osso', quantidade: 1 },
      ];
    case 'lobisomem_quad':
    case 'lobisomem_bipe':
      return [
        { itemId: 'couro', quantidade: 2 },
        { itemId: 'osso', quantidade: 2 },
        { itemId: 'essencia_sombria', quantidade: 1 },
      ];
  }
}

export interface ParametrosAtaqueArma {
  custoEnergia: number;
  cooldownSeg: number;
}

/**
 * Retorna o custo de energia (stamina) e o tempo de recarga (cooldown em segundos)
 * de acordo com o peso/tipo da arma ou ferramenta equipada.
 */
export const PAUSA_RECUPERACAO_ATAQUE_SEG = 0.9;
export const REGEN_ENERGIA_PARADO_SEG = 19.5;
export const REGEN_ENERGIA_ANDANDO_SEG = 12;

export function obterParametrosAtaqueArma(itemId?: TipoItemId | null): ParametrosAtaqueArma {
  if (!itemId) return { custoEnergia: 12, cooldownSeg: 0.42 };
  if (itemId === 'adaga' || itemId === 'adaga_ferro' || itemId.startsWith('foice_')) {
    return { custoEnergia: 14, cooldownSeg: 0.44 };
  }
  if (itemId.startsWith('espada')) {
    return { custoEnergia: 17, cooldownSeg: 0.52 };
  }
  if (itemId.startsWith('lanca_')) {
    return { custoEnergia: 19, cooldownSeg: 0.64 };
  }
  if (itemId.startsWith('arco_')) {
    return { custoEnergia: 16, cooldownSeg: 0.55 };
  }
  if (itemId.startsWith('machado_') || itemId.startsWith('picareta_') || itemId.startsWith('martelo_')) {
    return { custoEnergia: 20, cooldownSeg: 0.64 };
  }
  if (itemId === 'pa_madeira') {
    return { custoEnergia: 15, cooldownSeg: 0.52 };
  }
  return { custoEnergia: 16, cooldownSeg: 0.52 };
}

/**
 * Atualiza a barra de energia com pausa de exaustão pós-ataque.
 * Durante a pausa (>0), a energia não regenera; após a pausa, regenera gradualmente.
 */
export function atualizarRegenEnergia(
  energia: number,
  energiaMax: number,
  pausaRestanteSeg: number,
  dt: number,
  movendo: boolean,
  travadaSobrevivencia: boolean,
): { energia: number; pausaRestanteSeg: number } {
  const dtLim = Math.max(0, dt);
  if (travadaSobrevivencia) {
    return { energia: 0, pausaRestanteSeg: Math.max(0, pausaRestanteSeg - dtLim) };
  }
  if (pausaRestanteSeg > 0) {
    return {
      energia: Math.max(0, Math.min(energiaMax, energia)),
      pausaRestanteSeg: Math.max(0, pausaRestanteSeg - dtLim),
    };
  }
  const taxa = movendo ? REGEN_ENERGIA_ANDANDO_SEG : REGEN_ENERGIA_PARADO_SEG;
  return {
    energia: Math.min(energiaMax, Math.max(0, energia) + taxa * dtLim),
    pausaRestanteSeg: 0,
  };
}

export interface EstadoTensaoArco {
  puxando: boolean;
  tensao: number; // 0..1
  armaId: TipoItemId | null;
}

export const TEMPO_PUXADA_COMPLETA_ARCO_SEG = 0.85;

export function criarEstadoTensaoArco(): EstadoTensaoArco {
  return { puxando: false, tensao: 0, armaId: null };
}

export function iniciarPuxadaArco(
  estado: EstadoTensaoArco,
  armaId: TipoItemId | null,
  temFlecha: boolean,
  temEnergia: boolean,
): EstadoTensaoArco {
  if ((armaId !== 'arco_simples' && armaId !== 'arco_ferro') || !temFlecha || !temEnergia) {
    return { puxando: false, tensao: 0, armaId: null };
  }
  if (estado.puxando && estado.armaId === armaId) return estado;
  return { puxando: true, tensao: 0.08, armaId };
}

export function atualizarPuxadaArco(estado: EstadoTensaoArco, dt: number): EstadoTensaoArco {
  if (!estado.puxando) return estado;
  const prox = Math.min(1, estado.tensao + Math.max(0, dt) / TEMPO_PUXADA_COMPLETA_ARCO_SEG);
  return { ...estado, tensao: prox };
}

export function cancelarPuxadaArco(): EstadoTensaoArco {
  return { puxando: false, tensao: 0, armaId: null };
}

export function soltarPuxadaArco(
  estado: EstadoTensaoArco,
  danoBase: number,
): {
  disparou: boolean;
  velocidade: number;
  dano: number;
  tensaoFinal: number;
  proximo: EstadoTensaoArco;
} {
  if (!estado.puxando) {
    return { disparou: false, velocidade: 0, dano: 0, tensaoFinal: 0, proximo: estado };
  }
  const t = Math.max(0.1, Math.min(1, estado.tensao));
  const velocidade = 16 + t * 20;
  const dano = Math.max(2, Math.round(danoBase * (0.4 + 0.6 * t)));
  return {
    disparou: true,
    velocidade,
    dano,
    tensaoFinal: t,
    proximo: { puxando: false, tensao: 0, armaId: null },
  };
}

export function obterTamanhoBandoCriatura(
  tipo: TipoCriatura,
  rng: () => number = Math.random,
): number {
  const r = Math.max(0, Math.min(0.999999, rng()));
  if (tipo === 'goblin' || tipo === 'goblin_neve') {
    return 3 + Math.floor(r * 3); // 3, 4 ou 5
  }
  if (tipo === 'lobo') {
    return 2 + Math.floor(r * 2); // 2 ou 3
  }
  return 1;
}

export interface ResultadoColisaoArmaMonstro {
  emJanelaAtiva: boolean;
  acertou: boolean;
  pontoArma: Ponto3D;
}

/**
 * Calcula a posição mundial do ponto de colisão da arma/garra de um monstro durante
 * sua animação de ataque (progresso 0..1) e verifica se esse ponto colide com o corpo
 * do jogador durante a janela ativa do golpe (0.36..0.64).
 */
export function avaliarColisaoArmaMonstro(params: {
  monstroX: number;
  monstroY: number;
  monstroZ: number;
  monstroYaw: number;
  escala: number;
  alcanceArma: number;
  progressoAnim: number;
  jogadorX: number;
  jogadorY: number;
  jogadorZ: number;
  raioCorpoJogador?: number;
  /** Golpe diagonal (ex.: Troll / Monstro das Neves): varre do alto à direita até embaixo à esquerda. */
  golpeDiagonal?: boolean;
}): ResultadoColisaoArmaMonstro {
  const {
    monstroX,
    monstroY,
    monstroZ,
    monstroYaw,
    escala,
    alcanceArma,
    progressoAnim,
    jogadorX,
    jogadorY,
    jogadorZ,
    raioCorpoJogador = 0.42,
    golpeDiagonal = false,
  } = params;

  // Direção frontal do monstro (Three.js: yaw=0 aponta para +Z)
  const fx = Math.sin(monstroYaw);
  const fz = Math.cos(monstroYaw);
  // Eixo lateral direito para varredura do golpe
  const rx = Math.cos(monstroYaw);
  const rz = -Math.sin(monstroYaw);

  const emJanelaAtiva = progressoAnim >= 0.36 && progressoAnim <= 0.64;
  // Durante a janela ativa, a arma varre à frente do monstro
  const tVarredura = Math.max(0, Math.min(1, (progressoAnim - 0.36) / 0.28));
  const escBase = Math.max(0.7, escala);
  // Diagonal: começa à direita (+lateral) no alto e termina à esquerda (-lateral) embaixo
  const arcoLateral = golpeDiagonal
    ? (0.5 - tVarredura) * 1.9 * escBase
    : Math.sin((tVarredura - 0.5) * Math.PI) * (0.45 * escBase);
  const deslocVertical = golpeDiagonal ? (0.5 - tVarredura) * 1.5 * escBase : 0;
  const avanco = Math.max(0.85, alcanceArma * 0.68) * (0.75 + 0.25 * Math.sin(tVarredura * Math.PI));

  const pontoArma: Ponto3D = {
    x: monstroX + fx * avanco + rx * arcoLateral,
    y: monstroY + 0.85 * Math.max(0.75, escala) + deslocVertical,
    z: monstroZ + fz * avanco + rz * arcoLateral,
  };

  if (!emJanelaAtiva) {
    return { emJanelaAtiva: false, acertou: false, pontoArma };
  }

  const dx = jogadorX - pontoArma.x;
  const dz = jogadorZ - pontoArma.z;
  const distHoriz = Math.hypot(dx, dz);
  const distVert = Math.abs((jogadorY - 0.5) - pontoArma.y);
  const raioArma = Math.max(0.58, 0.48 * escala);
  const acertou = distHoriz <= raioArma + raioCorpoJogador && distVert <= Math.max(1.5, 1.15 * escala);

  return { emJanelaAtiva: true, acertou, pontoArma };
}

/**
 * Combate com inimigo por perto: enquanto houver monstro hostil vivo perto do jogador,
 * o clique/ação de ataque NÃO coleta itens do chão nem colhe recursos — ele ataca.
 */
export const RAIO_COMBATE_INIMIGO_PROXIMO = 8;
/** Inimigo que está perseguindo o jogador conta como "em combate" até um pouco mais longe. */
export const RAIO_COMBATE_INIMIGO_PERSEGUINDO = 12;

export interface InimigoCombateInfo {
  x: number;
  z: number;
  vivo: boolean;
  hostil: boolean;
  perseguindo?: boolean;
}

export function estaEmCombateComInimigoProximo(
  jogadorX: number,
  jogadorZ: number,
  inimigos: ReadonlyArray<InimigoCombateInfo>,
  raio: number = RAIO_COMBATE_INIMIGO_PROXIMO,
  raioPerseguindo: number = RAIO_COMBATE_INIMIGO_PERSEGUINDO,
): boolean {
  for (let i = 0; i < inimigos.length; i++) {
    const e = inimigos[i];
    if (!e.vivo || !e.hostil) continue;
    const d = Math.hypot(e.x - jogadorX, e.z - jogadorZ);
    if (d <= raio) return true;
    if (e.perseguindo && d <= raioPerseguindo) return true;
  }
  return false;
}

export type AcaoCliquePrincipal = 'coletar' | 'atacar';

/**
 * Decide o que o clique principal faz quando há algo coletável na mira:
 * em combate com inimigo próximo, sempre ataca; fora de combate, coleta normalmente.
 */
export function decidirAcaoCliquePrincipal(
  temColetavelNaMira: boolean,
  emCombateComInimigoProximo: boolean,
): AcaoCliquePrincipal {
  if (temColetavelNaMira && !emCombateComInimigoProximo) return 'coletar';
  return 'atacar';
}

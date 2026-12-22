/**
 * Gerenciador de criaturas hexagonais, IA, ciclo dia/noite, combate e proteção da aldeia.
 *
 * - Usa cache compartilhado de texturas/materiais por espécie.
 * - Analisa o bioma sob cada ponto candidato (mapa inicial ou streaming infinito).
 * - Filtra monstros noturnos e diurnos automaticamente conforme a hora do dia.
 * - Espalha bastante pombos (pousados e voando) e mantém monstros raros realmente raros.
 * - Guardas da aldeia perseguem e derrotam monstros hostis próximos aos aldeões.
 */

import * as THREE from 'three';
import { LISTA_BIOMAS } from '../dados/biomas';
import {
  obterParametrosEncontroInimigos,
  type ParametrosEncontroInimigos,
} from '../jogo/encontroInimigosLogica';
import {
  CATALOGO_CRIATURAS,
  obterCandidatasParaBioma,
  type DefinicaoCriatura,
  type TipoCriatura,
} from './criaturas/catalogo';
import {
  criarCacheMateriaisEspecie,
  descartarGeometriasCriatura,
  type CacheMateriaisEspecie,
  type InstanciaCriaturaHex,
  type ModoAnimacaoCriatura,
} from './criaturas/helpersHex';
import {
  avaliarColisaoArmaMonstro,
  intersecarSegmentoCilindroVertical,
  obterTamanhoBandoCriatura,
  testarAcertoCone,
} from './combateLogica';
import type { VilaHexagonal } from './vila';
import {
  avaliarRotinaMorador,
  criarMoradoresVilaNivel1,
  escolherTufoCapinador,
  gerarPontosPatrulhaCapinador,
  type PapelMoradorVila,
} from '../jogo/iaVilaLogica';
import {
  criarEstadoCaminhoAgente,
  proximoWaypointAgente,
  type ConsultaTilesPathfinder,
  type EstadoCaminhoAgente,
} from '../jogo/pathfinderTiles';
import { criarMalhaEnxadaMao } from './criaturas/enxadaMao';

export interface ResultadoAtaque {
  uid: number;
  tipo: TipoCriatura;
  nome: string;
  dano: number;
  morreu: boolean;
  x: number;
  y: number;
  z: number;
}

export interface InfoAmostraMundoCriatura {
  altura: number;
  ehAgua: boolean;
  biomaId: string;
}

export interface ContextoAtualizacaoCriaturas {
  dt: number;
  tempo: number;
  hora: number;
  /** Horas de jogo decorridas desde o início do mundo (Dia 1 = < 24 h). */
  horasNoMundo?: number;
  jogadorX: number;
  jogadorY: number;
  jogadorZ: number;
  jogadorMorto: boolean;
  modoAtivo: boolean;
  isSoftwareGl: boolean;
  usarSombras: boolean;
  vila: VilaHexagonal;
  acampamento?: { ativo: boolean; centroX: number; centroZ: number };
  amostrarMundo: (sx: number, sz: number) => InfoAmostraMundoCriatura | null;
  resolverColisao?: (
    x: number,
    z: number,
    footY: number,
    altura: number,
    raio: number,
  ) => [number, number];
  onDanoJogador: (dano: number, fonte: string) => void;
  /** Busca um tufo de grama dentro da área da vila para os capinadores arrancarem. */
  buscarGramaNaVila?: (cx: number, cz: number, raio: number) => { id: number; x: number; z: number } | null;
  /** Remove um tufo de grama arrancado por um capinador da vila. */
  arrancarGramaNaVila?: (id: number) => boolean;
  /** Lista os tufos vivos dentro da área da vila (cada capinador escolhe um alcançável e não reservado). */
  listarGramaNaVila?: (cx: number, cz: number, raio: number) => Array<{ id: number; x: number; z: number }>;
  /** Emite partículas de sementes jogadas pelo cuidador de galinhas. */
  emitirParticulasSementes?: (x: number, y: number, z: number) => void;
}

/** Raio do passeio pelo lado de fora da vila (fora das casas ~10.8, cerca 12.2 e da horta ~16.9). */
export function raioPerimetroExternoVila(raioVila: number): number {
  return Math.max(18.5, raioVila + 5.0);
}

const DIST_VACA_COMECAR_SEGUIR = 2.45;
const DIST_VACA_PARAR_SEGUIR = 2.05;

interface EntidadeAtiva {
  uid: number;
  def: DefinicaoCriatura;
  inst: InstanciaCriaturaHex;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vida: number;
  ehAldeia: boolean;
  faseAnim: number;
  modoAnim: ModoAnimacaoCriatura;
  alvoX: number;
  alvoZ: number;
  tempoDecisao: number;
  cooldownAtaque: number;
  tempoAtaqueAnim: number;
  ataqueEmAndamento: boolean;
  ataqueDuracao: number;
  ataqueProgresso: number;
  ataqueJaAcertou: boolean;
  tempoVoo: number;
  voando: boolean;
  alturaVoo: number;
  anguloVoo: number;
  raioVoo: number;
  knockX: number;
  knockZ: number;
  danoFlash: number;
  flashAtivo: boolean;
  matsOriginais: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
  tempoFuga: number;
  fugaOrigemX: number;
  fugaOrigemZ: number;
  origemX: number;
  origemZ: number;
  estadoHostil: 'patrulha' | 'perseguindo' | 'retornando';
  tempoSemAcertarGolpe: number;
  cooldownReagressao: number;
  /** Tempo restante (s) em que a criatura foi provocada por um golpe do jogador e persegue mesmo de longe. */
  tempoProvocado: number;
  provocadoDeX: number;
  provocadoDeZ: number;
  cooldownCaca: number;
  ySoloCache: number;
  ultSoloX: number;
  ultSoloZ: number;
  ultSecoX: number;
  ultSecoZ: number;
  raioCorpo: number;
  alturaCorpo: number;
  papelVila?: PapelMoradorVila;
  casaVilaIdx?: number;
  dormindoNaCasa: boolean;
  mestreUid?: number;
  cordaMesh?: THREE.Mesh;
  tufoAlvoId?: number;
  /** Capinador: posição do tufo alvo (para detectar quando ele sumiu) e controle de travamento. */
  capinadorTravadoPor: number;
  capinadorUltX: number;
  capinadorUltZ: number;
  capinadorTempoSemMato: number;
  capinadorIgnorados?: Map<number, number>;
  hortaCelulaIdx: number;
  tempoTrabalhoVila: number;
  anguloPasseioVila: number;
  /** Vaca na corda: está caminhando para alcançar o condutor (histerese anti-tremor). */
  seguindoMestre: boolean;
  ultXSeguidor: number;
  ultZSeguidor: number;
  /** Caminho A* por tiles até o destino atual (waypoints). */
  caminho: EstadoCaminhoAgente;
  /** Morador designado como NPC de Missões de Evento (fica parado perto da casa com '!' amarelo piscando). */
  ehNpcMissaoEvento?: boolean;
  /** Morador destinatário na segunda vila distante (missão de mensagem). */
  ehNpcOutraVila?: boolean;
  /** Criatura gerada por uma Missão de Evento (não desaparece fora de horário nem despawna cedo). */
  ehCriaturaMissao?: boolean;
  /** Marcador 3D de ponto de exclamação amarelo ('!') flutuando sobre a cabeça do NPC. */
  marcadorExclamacao?: THREE.Group;
}

function calcularRaioCorpo(def: DefinicaoCriatura): number {
  let base = 0.44;
  if (def.id === 'pombo' || def.id === 'galinha') base = 0.28;
  else if (def.id === 'aldeao' || def.id === 'aldea' || def.id === 'guarda' || def.id === 'esqueleto') base = 0.45;
  else if (def.id === 'lobisomem_quad' || def.id === 'crocodilo') base = 0.54;
  return Math.max(0.28, Math.min(0.85, base * Math.max(0.85, def.escala * 0.92)));
}

const TEMPO_PROVOCADO_SEG = 30;
const RAIO_ALERTA_MATILHA = 15;
const CRIATURAS_DE_MATILHA: ReadonlySet<string> = new Set(['goblin', 'goblin_neve', 'lobo', 'lobisomem_quad', 'lobisomem_bipe', 'formiga']);
const CRIATURAS_GOLPE_DIAGONAL: ReadonlySet<string> = new Set(['troll', 'monstro_neves']);
const RAIO_SPAWN_MIN = 25;
const RAIO_SPAWN_MAX = 75;
const RAIO_MIN_HOSTIL_JOGADOR = 55;
const RAIO_SPAWN_HOSTIL_MAX = 100;
const RAIO_DESPAWN = 125;
const RAIO_SEGURO_ACAMPAMENTO = 24;
const RAIO_SEGURO_VILA = 20;
const DIST_ANIM_COMPLETA_SQ = 34 * 34;
const COOLDOWN_DANO_JOGADOR = 0.85;
const TEMPO_DESISTENCIA_PADRAO = 30;
const COOLDOWN_REAGRESSAO_SEG = 6.5;
const RAIO_CACA_RAPOSA = 10;
const RAIO_CACA_LOBO = 12;
const DESVIOS_FUGA = [
  0,
  Math.PI / 4,
  -Math.PI / 4,
  Math.PI / 2,
  -Math.PI / 2,
  (3 * Math.PI) / 4,
  -(3 * Math.PI) / 4,
] as const;

function normalizarAngulo(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function aproximarAngulo(atual: number, alvo: number, passo: number): number {
  const diff = normalizarAngulo(alvo - atual);
  if (Math.abs(diff) <= passo) return alvo;
  return atual + Math.sign(diff) * passo;
}

export class GerenciadorCriaturas {
  readonly grupo = new THREE.Group();
  private readonly entidades: EntidadeAtiva[] = [];
  private readonly cachesPorEspecie = new Map<TipoCriatura, CacheMateriaisEspecie>();
  private readonly matFlashDano = new THREE.MeshPhongMaterial({
    color: 0xff6b5a,
    emissive: 0xff2211,
    emissiveIntensity: 0.72,
    flatShading: true,
    shininess: 0,
  });
  private proximoUid = 1;
  private acumuladorSpawn = 0;
  private cooldownSpawnHostil = 18;
  private cooldownGlobalDano = 0;
  private aldeiaPopulada = false;
  private frameCount = 0;
  private exclamacaoMissaoAtiva = true;
  private exclamacaoOutraVilaAtiva = false;
  private outraVilaPopulada = false;
  private filaAldeia: Array<{
    tipo: TipoCriatura;
    x: number;
    z: number;
    raio: number;
    ang: number;
    papelVila?: PapelMoradorVila;
    casaVilaIdx?: number;
    vincularAoPapel?: PapelMoradorVila;
    ehNpcMissaoEvento?: boolean;
    ehNpcOutraVila?: boolean;
  }> = [];

  private obterCache(tipo: TipoCriatura): CacheMateriaisEspecie {
    let c = this.cachesPorEspecie.get(tipo);
    if (!c) {
      c = criarCacheMateriaisEspecie();
      this.cachesPorEspecie.set(tipo, c);
    }
    return c;
  }

  limpar(): void {
    for (const e of this.entidades) {
      if (e.cordaMesh) {
        this.grupo.remove(e.cordaMesh);
        e.cordaMesh.geometry.dispose();
        (e.cordaMesh.material as THREE.Material).dispose();
      }
      this.grupo.remove(e.inst.root);
      descartarGeometriasCriatura(e.inst.root);
    }
    this.entidades.length = 0;
    this.filaAldeia.length = 0;
    this.aldeiaPopulada = false;
    this.outraVilaPopulada = false;
    this.cooldownGlobalDano = 0;
    this.acumuladorSpawn = 0;
    this.cooldownSpawnHostil = 18;
  }

  private criarEntidade(
    tipo: TipoCriatura,
    x: number,
    z: number,
    yBase: number,
    ehAldeia: boolean,
    usarSombras: boolean,
  ): EntidadeAtiva {
    const def = CATALOGO_CRIATURAS[tipo];
    const cache = this.obterCache(tipo);
    const inst = def.criarModelo(cache, usarSombras);
    inst.root.scale.setScalar(def.escala);
    const voandoInicial = Boolean(def.voa && (tipo === 'harpia' || Math.random() < 0.65));
    const alturaVoo = def.voa
      ? (def.alturaVooMin ?? 2.5) + Math.random() * ((def.alturaVooMax ?? 6.5) - (def.alturaVooMin ?? 2.5))
      : 0;
    const y = voandoInicial ? yBase + alturaVoo : yBase;
    const yaw = Math.random() * Math.PI * 2;
    inst.root.position.set(x, y, z);
    inst.root.rotation.y = yaw;
    this.grupo.add(inst.root);

    const entidade: EntidadeAtiva = {
      uid: this.proximoUid++,
      def,
      inst,
      x,
      y,
      z,
      yaw,
      vida: def.vida,
      ehAldeia,
      faseAnim: Math.random() * 100,
      modoAnim: voandoInicial ? 'fly' : 'idle',
      alvoX: x,
      alvoZ: z,
      tempoDecisao: 0.4 + Math.random() * 3.0,
      cooldownAtaque: 0,
      tempoAtaqueAnim: 0,
      ataqueEmAndamento: false,
      ataqueDuracao: 0.68,
      ataqueProgresso: 0,
      ataqueJaAcertou: false,
      tempoVoo: 3 + Math.random() * 7,
      voando: voandoInicial,
      alturaVoo,
      anguloVoo: Math.random() * Math.PI * 2,
      raioVoo: 6 + Math.random() * 9,
      knockX: 0,
      knockZ: 0,
      danoFlash: 0,
      flashAtivo: false,
      matsOriginais: new Map(),
      tempoFuga: 0,
      fugaOrigemX: x,
      fugaOrigemZ: z,
      origemX: x,
      origemZ: z,
      estadoHostil: 'patrulha',
      tempoSemAcertarGolpe: 0,
      cooldownReagressao: 0,
      tempoProvocado: 0,
      provocadoDeX: 0,
      provocadoDeZ: 0,
      cooldownCaca: 0,
      ySoloCache: yBase,
      ultSoloX: x,
      ultSoloZ: z,
      ultSecoX: x,
      ultSecoZ: z,
      raioCorpo: calcularRaioCorpo(def),
      alturaCorpo: def.id === 'pombo' || def.id === 'galinha' ? 0.85 : 1.72,
      dormindoNaCasa: false,
      hortaCelulaIdx: 0,
      tempoTrabalhoVila: 0,
      capinadorTravadoPor: 0,
      capinadorUltX: x,
      capinadorUltZ: z,
      capinadorTempoSemMato: 0,
      anguloPasseioVila: yaw,
      seguindoMestre: false,
      ultXSeguidor: x,
      ultZSeguidor: z,
      caminho: criarEstadoCaminhoAgente(),
    };
    this.entidades.push(entidade);
    return entidade;
  }

  private removerEntidade(idx: number): void {
    const e = this.entidades[idx];
    this.restaurarMaterialFlash(e);
    e.matsOriginais.clear();
    if (e.cordaMesh) {
      this.grupo.remove(e.cordaMesh);
      e.cordaMesh.geometry.dispose();
      (e.cordaMesh.material as THREE.Material).dispose();
    }
    this.grupo.remove(e.inst.root);
    descartarGeometriasCriatura(e.inst.root);
    this.entidades.splice(idx, 1);
  }

  private aplicarMaterialFlash(e: EntidadeAtiva): void {
    if (e.flashAtivo) return;
    e.flashAtivo = true;
    e.inst.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!e.matsOriginais.has(obj)) {
          e.matsOriginais.set(obj, obj.material);
        }
        obj.material = this.matFlashDano;
      }
    });
  }

  private restaurarMaterialFlash(e: EntidadeAtiva): void {
    if (!e.flashAtivo) return;
    e.flashAtivo = false;
    e.inst.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const orig = e.matsOriginais.get(obj);
        if (orig) {
          obj.material = orig;
        }
      }
    });
  }

  /** Lista resumida dos monstros hostis (vivos ou não) para decidir se o jogador está em combate. */
  listarHostisParaCombate(): Array<{ x: number; z: number; vivo: boolean; hostil: boolean; perseguindo: boolean }> {
    const lista: Array<{ x: number; z: number; vivo: boolean; hostil: boolean; perseguindo: boolean }> = [];
    for (const e of this.entidades) {
      if (e.def.comportamento !== 'hostil' || e.ehAldeia) continue;
      lista.push({
        x: e.x,
        z: e.z,
        vivo: e.vida > 0,
        hostil: true,
        perseguindo: e.estadoHostil === 'perseguindo',
      });
    }
    return lista;
  }

  /**
   * Aplica dano corpo a corpo às criaturas hostis ou passivas dentro de um cone frontal.
   * Aldeões e guardas nunca são atingidos pelo jogador.
   */
  atingirCriaturasNaArea(
    origem: THREE.Vector3,
    direcao: THREE.Vector3,
    alcance: number,
    anguloCone: number,
    dano: number,
    forcaEmpurrao: number,
  ): ResultadoAtaque[] {
    const resultados: ResultadoAtaque[] = [];
    const dirLenXZ = Math.hypot(direcao.x, direcao.z);
    const dirEmpX = dirLenXZ > 1e-4 ? direcao.x / dirLenXZ : 0;
    const dirEmpZ = dirLenXZ > 1e-4 ? direcao.z / dirLenXZ : 0;

    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (e.vida <= 0) continue;
      if (e.def.comportamento === 'aldeao' || e.def.comportamento === 'guarda') continue;

      const teste = testarAcertoCone(origem, direcao, alcance, anguloCone, {
        x: e.x,
        y: e.y,
        z: e.z,
        raio: e.raioCorpo,
        altura: e.alturaCorpo * e.def.escala,
      });
      if (!teste.acertou) continue;

      const danoFinal = Math.max(1, dano);
      e.vida -= danoFinal;
      e.danoFlash = 0.22;
      this.aplicarMaterialFlash(e);

      // Empurra na direção do golpe (fallback radial se golpe vertical)
      let kx = dirEmpX;
      let kz = dirEmpZ;
      if (Math.hypot(kx, kz) < 1e-3) {
        const rx = e.x - origem.x;
        const rz = e.z - origem.z;
        const rn = Math.hypot(rx, rz) || 1;
        kx = rx / rn;
        kz = rz / rn;
      }
      e.knockX = kx * forcaEmpurrao;
      e.knockZ = kz * forcaEmpurrao;

      if (e.def.comportamento === 'passivo') {
        this.assustarEntidade(e, origem.x, origem.z, 4.5 + Math.random() * 2.5);
      } else if (e.def.comportamento === 'hostil' && e.vida > 0) {
        this.provocarPerseguicao(e, origem.x, origem.z, true);
      }

      resultados.push({
        uid: e.uid,
        tipo: e.def.id,
        nome: e.def.nome,
        dano: danoFinal,
        morreu: e.vida <= 0,
        x: e.x,
        y: e.y,
        z: e.z,
      });
    }

    return resultados;
  }

  /**
   * Testa impacto de um projétil (ex.: flecha) contra criaturas hostis ou passivas
   * ao longo do segmento [posAnterior, posAtual]. Aldeões e guardas são ignorados.
   */
  atingirCriaturaPorProjetil(
    posAnterior: THREE.Vector3,
    posAtual: THREE.Vector3,
    raio: number,
    dano: number,
  ): ResultadoAtaque | null {
    let melhor: EntidadeAtiva | null = null;
    let melhorT = Infinity;

    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (e.vida <= 0) continue;
      if (e.def.comportamento === 'aldeao' || e.def.comportamento === 'guarda') continue;

      const t = intersecarSegmentoCilindroVertical(posAnterior, posAtual, raio, {
        x: e.x,
        y: e.y,
        z: e.z,
        raio: e.raioCorpo,
        altura: e.alturaCorpo * e.def.escala,
      });
      if (t !== null && t < melhorT) {
        melhorT = t;
        melhor = e;
      }
    }

    if (!melhor) return null;

    const danoFinal = Math.max(1, dano);
    melhor.vida -= danoFinal;
    melhor.danoFlash = 0.22;
    this.aplicarMaterialFlash(melhor);

    const vx = posAtual.x - posAnterior.x;
    const vz = posAtual.z - posAnterior.z;
    const vn = Math.hypot(vx, vz) || 1;
    melhor.knockX = (vx / vn) * 4.5;
    melhor.knockZ = (vz / vn) * 4.5;

    if (melhor.def.comportamento === 'passivo') {
      this.assustarEntidade(melhor, posAnterior.x, posAnterior.z, 4.5 + Math.random() * 2.5);
    } else if (melhor.def.comportamento === 'hostil' && melhor.vida > 0) {
      // Flechada de longe: provoca a perseguição mesmo fora do raio normal de detecção
      this.provocarPerseguicao(melhor, melhor.x - vx, melhor.z - vz, true);
    }

    return {
      uid: melhor.uid,
      tipo: melhor.def.id,
      nome: melhor.def.nome,
      dano: danoFinal,
      morreu: melhor.vida <= 0,
      x: melhor.x,
      y: melhor.y,
      z: melhor.z,
    };
  }

  /**
   * Força uma criatura hostil a perseguir o jogador depois de levar dano dele,
   * mesmo que o ataque tenha vindo de longe (flecha) fora do raio de detecção.
   */
  private provocarPerseguicao(e: EntidadeAtiva, jogadorX: number, jogadorZ: number, alertarMatilha: boolean): void {
    e.estadoHostil = 'perseguindo';
    e.tempoSemAcertarGolpe = 0;
    e.tempoProvocado = TEMPO_PROVOCADO_SEG;
    e.cooldownReagressao = 0;
    e.provocadoDeX = jogadorX;
    e.provocadoDeZ = jogadorZ;
    if (alertarMatilha && CRIATURAS_DE_MATILHA.has(e.def.id)) {
      for (const o of this.entidades) {
        if (o === e || o.vida <= 0 || o.def.id !== e.def.id) continue;
        if (Math.hypot(o.x - e.x, o.z - e.z) <= RAIO_ALERTA_MATILHA) {
          this.provocarPerseguicao(o, jogadorX, jogadorZ, false);
        }
      }
    }
  }

  private contarPorTipo(tipo: TipoCriatura): number {
    let n = 0;
    for (const e of this.entidades) {
      if (e.def.id === tipo) n++;
    }
    return n;
  }

  popularAldeia(
    vila: VilaHexagonal,
    _amostrarMundo: (sx: number, sz: number) => InfoAmostraMundoCriatura | null,
    _usarSombras: boolean,
  ): void {
    if (!vila.ativa || this.aldeiaPopulada) return;
    this.aldeiaPopulada = true;

    const moradores = criarMoradoresVilaNivel1();
    this.filaAldeia.length = 0;

    for (const m of moradores) {
      const casa = vila.casas[m.casaIdx];
      const ang = (m.indice / moradores.length) * Math.PI * 2 + 0.2;
      let x = casa ? casa.portaX : vila.centroX + Math.cos(ang) * 5.0;
      let z = casa ? casa.portaZ : vila.centroZ + Math.sin(ang) * 5.0;
      let raio = 5.0;

      if (m.papel === 'vendedor' && casa) {
        x = casa.interiorX;
        z = casa.interiorZ;
        raio = 0;
      } else if (m.papel === 'guarda') {
        x = vila.centroX + 14.4;
        z = vila.centroZ;
        raio = 14.4;
      } else if (m.papel === 'agricultor' && vila.celulasHorta.length > 0) {
        const cel = vila.celulasHorta[m.indice % vila.celulasHorta.length];
        x = cel.x;
        z = cel.z;
        raio = 3.0;
      } else if (m.papel === 'condutor_animal') {
        x = vila.centroX + Math.cos(ang) * 11.0;
        z = vila.centroZ + Math.sin(ang) * 11.0;
        raio = 11.0;
      }

      const ehNpcMissaoEvento = m.papel === 'morador' && m.indice === 8;
      if (ehNpcMissaoEvento && casa) {
        // Fica parado perto da sua casa o dia todo com o ponto de exclamação amarelo piscando
        const angLado = casa.yaw + Math.PI * 0.35;
        x = casa.portaX + Math.sin(angLado) * 1.15;
        z = casa.portaZ + Math.cos(angLado) * 1.15;
        raio = 0;
      }

      this.filaAldeia.push({
        tipo: m.modelo,
        x,
        z,
        raio,
        ang,
        papelVila: m.papel,
        casaVilaIdx: m.casaIdx,
        ehNpcMissaoEvento,
      });

      // Animais acompanhantes (vaca na corda para o condutor; 3 galinhas para a cuidadora)
      if (m.animalCompanheiro && m.qtdCompanheiros) {
        for (let k = 0; k < m.qtdCompanheiros; k++) {
          const aOff = ang - 0.18 - k * 0.22;
          const distOff = m.animalCompanheiro === 'galinha' ? 1.4 + k * 0.6 : 2.1;
          this.filaAldeia.push({
            tipo: m.animalCompanheiro,
            x: x - Math.cos(aOff) * distOff,
            z: z - Math.sin(aOff) * distOff,
            raio,
            ang: aOff,
            vincularAoPapel: m.papel,
          });
        }
      }
    }
  }

  private assustarEntidade(
    e: EntidadeAtiva,
    origemX: number,
    origemZ: number,
    duracao: number,
  ): void {
    e.tempoFuga = Math.max(e.tempoFuga, duracao);
    e.fugaOrigemX = origemX;
    e.fugaOrigemZ = origemZ;
    if (e.def.voa) {
      e.voando = true;
      e.tempoVoo = Math.max(e.tempoVoo, duracao + 2.0);
    }
  }

  /** Parâmetros do spawner de hostis conforme as horas decorridas no mundo (Dia 1 x Dia 2+). */
  private parametrosEncontro: ParametrosEncontroInimigos = obterParametrosEncontroInimigos(0);

  private estaLongeDeOutrosHostis(sx: number, sz: number): boolean {
    const distMin = this.parametrosEncontro.distMinEntreHostis;
    const distMinSq = distMin * distMin;
    for (let i = 0; i < this.entidades.length; i++) {
      const o = this.entidades[i];
      if (o.def.comportamento !== 'hostil') continue;
      const dx = o.x - sx;
      const dz = o.z - sz;
      if (dx * dx + dz * dz < distMinSq) return false;
    }
    return true;
  }

  private estaEmZonaSegura(ctx: ContextoAtualizacaoCriaturas, sx: number, sz: number): boolean {
    const dvX = sx - ctx.vila.centroX;
    const dvZ = sz - ctx.vila.centroZ;
    if (ctx.vila.ativa && dvX * dvX + dvZ * dvZ < RAIO_SEGURO_VILA * RAIO_SEGURO_VILA) {
      return true;
    }
    const ac = ctx.acampamento;
    if (
      ac?.ativo &&
      (sx - ac.centroX) * (sx - ac.centroX) + (sz - ac.centroZ) * (sz - ac.centroZ) <
        RAIO_SEGURO_ACAMPAMENTO * RAIO_SEGURO_ACAMPAMENTO
    ) {
      return true;
    }
    return false;
  }

  prePopularArredores(ctx: ContextoAtualizacaoCriaturas): void {
    const qtdPassivos = ctx.isSoftwareGl ? 2 : 3;
    for (let i = 0; i < qtdPassivos; i++) {
      this.tentarSpawnAleatorio(ctx, 25, 60, false, 'passivo');
    }
    // Pré-popula 1–2 hostis distantes para ocuparem territórios antes da chegada do jogador
    const qtdHostis = ctx.isSoftwareGl ? 1 : 2;
    for (let i = 0; i < qtdHostis; i++) {
      this.tentarSpawnAleatorio(ctx, 60, 95, true, 'hostil');
    }
  }

  private tentarSpawnHostilDistante(
    ctx: ContextoAtualizacaoCriaturas,
    ehNoite: boolean,
    rMin: number,
    rMax: number,
    atualizarCooldown: boolean,
  ): boolean {
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = rMin + Math.random() * (rMax - rMin);
      const sx = ctx.jogadorX + Math.cos(ang) * dist;
      const sz = ctx.jogadorZ + Math.sin(ang) * dist;

      const amostra = ctx.amostrarMundo(sx, sz);
      if (!amostra || amostra.ehAgua) continue;
      if (this.estaEmZonaSegura(ctx, sx, sz)) continue;
      if (!this.estaLongeDeOutrosHostis(sx, sz)) continue;

      const candidatasBase = obterCandidatasParaBioma(amostra.biomaId, ehNoite);
      const candidatas: DefinicaoCriatura[] = [];
      let pesoTotal = 0;
      for (let i = 0; i < candidatasBase.length; i++) {
        const c = candidatasBase[i];
        if (c.comportamento !== 'hostil') continue;
        if (this.contarPorTipo(c.id) >= c.maxAtivos) continue;
        candidatas.push(c);
        pesoTotal += c.pesoSpawn;
      }
      if (candidatas.length === 0) continue;

      let sorteio = Math.random() * pesoTotal;
      let escolhida = candidatas[0];
      for (let i = 0; i < candidatas.length; i++) {
        const c = candidatas[i];
        sorteio -= c.pesoSpawn;
        if (sorteio <= 0) {
          escolhida = c;
          break;
        }
      }

      if (atualizarCooldown) {
        this.cooldownSpawnHostil =
          this.parametrosEncontro.cooldownSpawnMin +
          Math.random() * this.parametrosEncontro.cooldownSpawnVar;
      }
      const tamBando = obterTamanhoBandoCriatura(escolhida.id);
      const restantesPermitidos = Math.max(1, escolhida.maxAtivos - this.contarPorTipo(escolhida.id));
      const qtdCriar = Math.min(tamBando, restantesPermitidos);
      this.criarEntidade(escolhida.id, sx, sz, amostra.altura, false, ctx.usarSombras);
      for (let b = 1; b < qtdCriar; b++) {
        const angB = (b / Math.max(1, qtdCriar - 1)) * Math.PI * 2 + Math.random() * 0.9;
        const raioB = 1.8 + Math.random() * 2.8;
        const bx = sx + Math.cos(angB) * raioB;
        const bz = sz + Math.sin(angB) * raioB;
        const amB = ctx.amostrarMundo(bx, bz);
        if (amB && !amB.ehAgua && !this.estaEmZonaSegura(ctx, bx, bz)) {
          this.criarEntidade(escolhida.id, bx, bz, amB.altura, false, ctx.usarSombras);
        }
      }
      return true;
    }
    return false;
  }

  private tentarSpawnAleatorio(
    ctx: ContextoAtualizacaoCriaturas,
    rMin = RAIO_SPAWN_MIN,
    rMax = RAIO_SPAWN_MAX,
    permitirHostis = true,
    modo: 'auto' | 'passivo' | 'hostil' = 'auto',
  ): boolean {
    const ehNoite = ctx.hora < 5.5 || ctx.hora >= 18.5;

    let hostisAtivos = 0;
    for (let i = 0; i < this.entidades.length; i++) {
      if (this.entidades[i].def.comportamento === 'hostil') hostisAtivos++;
    }

    if (modo === 'hostil') {
      if (!permitirHostis || hostisAtivos >= this.parametrosEncontro.maxHostisRegiao) return false;
      return this.tentarSpawnHostilDistante(
        ctx,
        ehNoite,
        Math.max(RAIO_MIN_HOSTIL_JOGADOR, rMin),
        Math.min(RAIO_SPAWN_HOSTIL_MAX, Math.max(RAIO_MIN_HOSTIL_JOGADOR, rMax)),
        false,
      );
    }

    if (
      modo === 'auto' &&
      permitirHostis &&
      hostisAtivos < this.parametrosEncontro.maxHostisRegiao &&
      this.cooldownSpawnHostil <= 0 &&
      Math.random() < this.parametrosEncontro.chancePermitirHostil
    ) {
      if (
        this.tentarSpawnHostilDistante(
          ctx,
          ehNoite,
          RAIO_MIN_HOSTIL_JOGADOR,
          RAIO_SPAWN_HOSTIL_MAX,
          true,
        )
      ) {
        return true;
      }
    }

    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = rMin + Math.random() * (rMax - rMin);
      const sx = ctx.jogadorX + Math.cos(ang) * dist;
      const sz = ctx.jogadorZ + Math.sin(ang) * dist;

      const amostra = ctx.amostrarMundo(sx, sz);
      if (!amostra) continue;
      if (amostra.ehAgua) {
        // Permite apenas pombo sobrevoando água
        if (Math.random() < 0.35 && this.contarPorTipo('pombo') < CATALOGO_CRIATURAS.pombo.maxAtivos) {
          const pombo = this.criarEntidade('pombo', sx, sz, amostra.altura, false, ctx.usarSombras);
          pombo.voando = true;
          pombo.y = amostra.altura + pombo.alturaVoo;
          return true;
        }
        continue;
      }

      const candidatasBase = obterCandidatasParaBioma(amostra.biomaId, ehNoite);
      const candidatas: DefinicaoCriatura[] = [];
      let pesoTotal = 0;
      for (let i = 0; i < candidatasBase.length; i++) {
        const c = candidatasBase[i];
        if (c.comportamento === 'hostil') continue;
        if (this.contarPorTipo(c.id) >= c.maxAtivos) continue;
        candidatas.push(c);
        pesoTotal += c.pesoSpawn;
      }
      if (candidatas.length === 0) continue;

      let sorteio = Math.random() * pesoTotal;
      let escolhida = candidatas[0];
      for (let i = 0; i < candidatas.length; i++) {
        const c = candidatas[i];
        sorteio -= c.pesoSpawn;
        if (sorteio <= 0) {
          escolhida = c;
          break;
        }
      }

      this.criarEntidade(escolhida.id, sx, sz, amostra.altura, false, ctx.usarSombras);
      return true;
    }
    return false;
  }

  atualizar(ctx: ContextoAtualizacaoCriaturas): void {
    if (!ctx.modoAtivo) return;
    this.parametrosEncontro = obterParametrosEncontroInimigos(ctx.horasNoMundo ?? 0);

    const dt = Math.min(0.08, ctx.dt);
    const ehNoite = ctx.hora < 5.5 || ctx.hora >= 18.5;
    if (this.cooldownGlobalDano > 0) this.cooldownGlobalDano -= dt;
    if (this.cooldownSpawnHostil > 0) this.cooldownSpawnHostil -= dt;

    if (ctx.vila.ativa && !this.aldeiaPopulada) {
      this.popularAldeia(ctx.vila, ctx.amostrarMundo, ctx.usarSombras);
    }

    // Instancia moradores da aldeia aos poucos (1 por frame) para evitar picos no WebGL
    if (this.filaAldeia.length > 0) {
      const item = this.filaAldeia.shift()!;
      const ehMorador = item.tipo === 'aldeao' || item.tipo === 'aldea' || item.tipo === 'guarda';
      const defItem = CATALOGO_CRIATURAS[item.tipo];
      const raioItem = calcularRaioCorpo(defItem);

      let spawnX = item.x;
      let spawnZ = item.z;
      let info = ctx.amostrarMundo(spawnX, spawnZ);
      // Resolve colisão contra casas/poço/pedras e evita nascer sobre lagos
      if (ctx.resolverColisao && info) {
        [spawnX, spawnZ] = ctx.resolverColisao(spawnX, spawnZ, info.altura, 1.7, raioItem);
        info = ctx.amostrarMundo(spawnX, spawnZ);
      }
      if (!defItem.voa && (!info || info.ehAgua)) {
        for (let k = 0; k < 12; k++) {
          const angT = (k / 12) * Math.PI * 2;
          const rT = 1.2 + (k % 3) * 1.1;
          let cx = item.x + Math.cos(angT) * rT;
          let cz = item.z + Math.sin(angT) * rT;
          let amT = ctx.amostrarMundo(cx, cz);
          if (!amT || amT.ehAgua) continue;
          if (ctx.resolverColisao) {
            [cx, cz] = ctx.resolverColisao(cx, cz, amT.altura, 1.7, raioItem);
            amT = ctx.amostrarMundo(cx, cz);
          }
          if (amT && !amT.ehAgua) {
            spawnX = cx;
            spawnZ = cz;
            info = amT;
            break;
          }
        }
      }

      if (info && (defItem.voa || !info.ehAgua)) {
        // Vendedor fica exatamente dentro da Loja atrás do balcão sem ser empurrado pela colisão da casa
        const ehVendedor = item.papelVila === 'vendedor';
        const pxFinal = ehVendedor ? item.x : spawnX;
        const pzFinal = ehVendedor ? item.z : spawnZ;
        const ent = this.criarEntidade(
          item.tipo,
          pxFinal,
          pzFinal,
          info.altura,
          ehMorador || Boolean(item.vincularAoPapel),
          ctx.usarSombras,
        );
        ent.papelVila = item.papelVila;
        ent.casaVilaIdx = item.casaVilaIdx;
        ent.anguloPasseioVila = item.ang;
        ent.ehNpcMissaoEvento = item.ehNpcMissaoEvento;
        ent.ehNpcOutraVila = item.ehNpcOutraVila;
        if (item.ehNpcMissaoEvento) {
          ent.origemX = pxFinal;
          ent.origemZ = pzFinal;
          const marcador = this.criarMarcadorExclamacao3D(0xfacc15);
          ent.inst.root.add(marcador);
          ent.marcadorExclamacao = marcador;
          marcador.visible = this.exclamacaoMissaoAtiva;
        } else if (item.ehNpcOutraVila) {
          ent.origemX = pxFinal;
          ent.origemZ = pzFinal;
          const marcador = this.criarMarcadorExclamacao3D(0x38bdf8);
          ent.inst.root.add(marcador);
          ent.marcadorExclamacao = marcador;
          marcador.visible = this.exclamacaoOutraVilaAtiva;
        }
        if (item.papelVila === 'agricultor') {
          this.anexarEnxada3D(ent);
          ent.hortaCelulaIdx = (item.casaVilaIdx ?? 0) * 7;
        }
        if (item.vincularAoPapel) {
          const mestre = this.entidades.find((o) => o.papelVila === item.vincularAoPapel);
          if (mestre) {
            ent.mestreUid = mestre.uid;
            if (item.vincularAoPapel === 'condutor_animal') {
              ent.cordaMesh = this.criarCorda3D();
              this.grupo.add(ent.cordaMesh);
            }
          }
        }
        if (ehMorador) {
          ent.alvoX = ctx.vila.centroX + Math.cos(item.ang + 1.0) * item.raio;
          ent.alvoZ = ctx.vila.centroZ + Math.sin(item.ang + 1.0) * item.raio;
        }
      }
    }

    this.frameCount++;

    // Spawner contínuo conforme bioma atual e ciclo dia/noite
    const maxTotal = ctx.isSoftwareGl ? 12 : 20;
    this.acumuladorSpawn += dt;
    if (this.filaAldeia.length === 0 && this.acumuladorSpawn >= (ctx.isSoftwareGl ? 2.8 : 2.2)) {
      this.acumuladorSpawn = 0;
      let naoAldeia = 0;
      for (let i = 0; i < this.entidades.length; i++) {
        if (!this.entidades[i].ehAldeia) naoAldeia++;
      }
      if (naoAldeia < maxTotal) {
        this.tentarSpawnAleatorio(ctx);
      }
    }

    const rDespawnSq = RAIO_DESPAWN * RAIO_DESPAWN;

    for (let i = this.entidades.length - 1; i >= 0; i--) {
      const e = this.entidades[i];

      // Morte
      if (e.vida <= 0) {
        if (e.def.comportamento === 'hostil') {
          this.cooldownSpawnHostil = Math.max(
            this.cooldownSpawnHostil,
            this.parametrosEncontro.cooldownMorteMin +
              Math.random() * this.parametrosEncontro.cooldownMorteVar,
          );
        }
        this.removerEntidade(i);
        continue;
      }

      // Remove criaturas não-aldeia muito distantes ou fora do horário permitido
      if (!e.ehAldeia) {
        const dxJ = e.x - ctx.jogadorX;
        const dzJ = e.z - ctx.jogadorZ;
        if (e.ehCriaturaMissao) {
          // Criaturas de missão permanecem ativas na área laranja independente do horário
          if (dxJ * dxJ + dzJ * dzJ > 210 * 210) {
            this.removerEntidade(i);
            continue;
          }
        } else {
          if (dxJ * dxJ + dzJ * dzJ > rDespawnSq) {
            this.removerEntidade(i);
            continue;
          }
          const foraHorario =
            (e.def.horario === 'noite' && !ehNoite) ||
            (e.def.horario === 'dia' && ehNoite && e.def.comportamento === 'hostil');
          if (foraHorario && dxJ * dxJ + dzJ * dzJ > 16 * 16) {
            this.removerEntidade(i);
            continue;
          }
        }
      }

      // Decrementa timers
      if (e.cooldownAtaque > 0) e.cooldownAtaque -= dt;
      if (e.tempoAtaqueAnim > 0) e.tempoAtaqueAnim -= dt;
      if (e.tempoFuga > 0) e.tempoFuga -= dt;
      if (e.cooldownReagressao > 0) e.cooldownReagressao -= dt;
      if (e.tempoProvocado > 0) e.tempoProvocado -= dt;
      if (e.cooldownCaca > 0) e.cooldownCaca -= dt;
      if (e.danoFlash > 0) {
        e.danoFlash -= dt;
        this.aplicarMaterialFlash(e);
      } else if (e.flashAtivo) {
        this.restaurarMaterialFlash(e);
      }

      // Knockback suave (respeitando água, paredes e objetos sólidos)
      if (Math.abs(e.knockX) > 0.05 || Math.abs(e.knockZ) > 0.05) {
        let knx = e.x + e.knockX * dt;
        let knz = e.z + e.knockZ * dt;
        if (ctx.resolverColisao) {
          [knx, knz] = ctx.resolverColisao(knx, knz, e.ySoloCache, e.alturaCorpo, e.raioCorpo);
        }
        const amK = ctx.amostrarMundo(knx, knz);
        const bloqueouAgua = !e.def.voa && e.def.id !== 'crocodilo' && (!amK || amK.ehAgua);
        if (!bloqueouAgua) {
          e.x = knx;
          e.z = knz;
        } else {
          e.knockX = 0;
          e.knockZ = 0;
        }
        const damp = Math.exp(-8 * dt);
        e.knockX *= damp;
        e.knockZ *= damp;
      }

      // IA por comportamento
      if (e.def.voa) {
        this.atualizarVoador(e, ctx, dt);
      } else if (e.def.comportamento === 'guarda') {
        this.atualizarGuarda(e, ctx, dt);
      } else if (e.def.comportamento === 'aldeao') {
        this.atualizarAldeao(e, ctx, dt);
      } else if (e.def.comportamento === 'hostil') {
        this.atualizarHostil(e, ctx, dt);
      } else {
        this.atualizarPassivo(e, ctx, dt);
      }
    }

    // Separação física entre entidades terrestres (não atravessam umas às outras nem o jogador)
    this.separarEntidades(ctx);

    // Alinha altura exata ao terreno, impede flutuar sobre lagos e atualiza matrizes/animações
    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      const ehTerrestre = !e.def.voa || !e.voando;

      const dsX = e.x - e.ultSoloX;
      const dsZ = e.z - e.ultSoloZ;
      if (dsX * dsX + dsZ * dsZ > 0.0016) {
        const amostra = ctx.amostrarMundo(e.x, e.z);
        if (amostra) {
          if (ehTerrestre && amostra.ehAgua && e.def.id !== 'crocodilo') {
            // Reverte para a última posição seca válida para nunca caminhar/flutuar sobre lagos
            e.x = e.ultSecoX;
            e.z = e.ultSecoZ;
            e.tempoDecisao = 0.15;
          } else {
            e.ySoloCache = amostra.altura;
            if (!amostra.ehAgua) {
              e.ultSecoX = e.x;
              e.ultSecoZ = e.z;
            }
          }
        }
        e.ultSoloX = e.x;
        e.ultSoloZ = e.z;
      }

      const ySolo = e.ySoloCache;
      if (e.def.voa && e.voando) {
        const alvoY = Math.max(ySolo + 1.1, e.y);
        e.y += (alvoY - e.y) * Math.min(1, dt * 3);
      } else {
        // Desce rápido para não flutuar em descidas; sobe suavemente em degraus/rampas
        const kY = e.y > ySolo ? Math.min(1, dt * 24) : Math.min(1, dt * 15);
        e.y += (ySolo - e.y) * kY;
        if (Math.abs(e.y - ySolo) < 0.012) e.y = ySolo;
      }

      e.inst.root.position.set(e.x, e.y, e.z);
      e.inst.root.rotation.y = e.yaw;

      const djx = e.x - ctx.jogadorX;
      const djz = e.z - ctx.jogadorZ;
      const dSq = djx * djx + djz * djz;
      if (dSq <= DIST_ANIM_COMPLETA_SQ) {
        const divisor = dSq < 18 * 18 ? 1 : dSq < 28 * 28 ? 2 : 4;
        if (divisor === 1 || (this.frameCount + e.uid) % divisor === 0) {
          const modoFinal: ModoAnimacaoCriatura =
            e.tempoAtaqueAnim > 0 && !e.def.voa ? 'atk' : e.modoAnim;
          e.inst.atualizar(ctx.tempo + e.faseAnim, modoFinal);
        }
      }
    }
  }

  /** Impede que NPCs, animais e monstros atravessem uns aos outros ou invadam o jogador. */
  private separarEntidades(ctx: ContextoAtualizacaoCriaturas): void {
    const n = this.entidades.length;
    for (let i = 0; i < n; i++) {
      const a = this.entidades[i];
      if (a.def.voa && a.voando) continue;

      for (let j = i + 1; j < n; j++) {
        const b = this.entidades[j];
        if (b.def.voa && b.voando) continue;
        // Animal preso pela corda/seguindo seu dono não é empurrado por ele (evita tremor)
        if (a.mestreUid === b.uid || b.mestreUid === a.uid) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const somaR = a.raioCorpo + b.raioCorpo;
        const dSq = dx * dx + dz * dz;
        if (dSq >= somaR * somaR) continue;

        const d = Math.sqrt(dSq);
        const nx = d > 0.0001 ? dx / d : Math.cos((a.uid * 2.1 + b.uid) % (Math.PI * 2));
        const nz = d > 0.0001 ? dz / d : Math.sin((a.uid * 2.1 + b.uid) % (Math.PI * 2));
        const empurrao = (somaR - d) * 0.52;

        let ax = a.x - nx * empurrao;
        let az = a.z - nz * empurrao;
        let bx = b.x + nx * empurrao;
        let bz = b.z + nz * empurrao;

        if (ctx.resolverColisao) {
          [ax, az] = ctx.resolverColisao(ax, az, a.ySoloCache, a.alturaCorpo, a.raioCorpo);
          [bx, bz] = ctx.resolverColisao(bx, bz, b.ySoloCache, b.alturaCorpo, b.raioCorpo);
        }
        const amA = ctx.amostrarMundo(ax, az);
        if (amA && (a.def.id === 'crocodilo' || !amA.ehAgua)) {
          a.x = ax;
          a.z = az;
        }
        const amB = ctx.amostrarMundo(bx, bz);
        if (amB && (b.def.id === 'crocodilo' || !amB.ehAgua)) {
          b.x = bx;
          b.z = bz;
        }
      }

      // Evita que a criatura atravesse o corpo do jogador
      if (!ctx.jogadorMorto) {
        const dxJ = a.x - ctx.jogadorX;
        const dzJ = a.z - ctx.jogadorZ;
        const somaRJ = a.raioCorpo + 0.42;
        const dJSq = dxJ * dxJ + dzJ * dzJ;
        if (dJSq < somaRJ * somaRJ && Math.abs(ctx.jogadorY - a.y) < 1.8) {
          const dJ = Math.sqrt(dJSq);
          const nxJ = dJ > 0.0001 ? dxJ / dJ : 1;
          const nzJ = dJ > 0.0001 ? dzJ / dJ : 0;
          let ax = ctx.jogadorX + nxJ * somaRJ;
          let az = ctx.jogadorZ + nzJ * somaRJ;
          if (ctx.resolverColisao) {
            [ax, az] = ctx.resolverColisao(ax, az, a.ySoloCache, a.alturaCorpo, a.raioCorpo);
          }
          const amA = ctx.amostrarMundo(ax, az);
          if (amA && (a.def.id === 'crocodilo' || !amA.ehAgua)) {
            a.x = ax;
            a.z = az;
          }
        }
      }
    }
  }

  private moverEmDirecao(
    e: EntidadeAtiva,
    tx: number,
    tz: number,
    vel: number,
    dt: number,
    ctx: ContextoAtualizacaoCriaturas,
    evitarAgua = true,
  ): number {
    const distDestino = Math.hypot(tx - e.x, tz - e.z);
    if (distDestino < 0.08) return 0;

    // Pathfinding A* por tiles: segue a rota planejada desviando de casas, poço, árvores,
    // rochas, água e desníveis em vez de andar em linha reta contra os obstáculos.
    let alvoMovX = tx;
    let alvoMovZ = tz;
    if (!e.def.voa && distDestino > 1.1) {
      const consulta = this.obterConsultaTiles(ctx, e, evitarAgua);
      const wp = proximoWaypointAgente(e.caminho, e.x, e.z, tx, tz, ctx.tempo, consulta);
      if (wp) {
        alvoMovX = wp.x;
        alvoMovZ = wp.z;
      }
    } else if (distDestino <= 1.1) {
      e.caminho.pontos = [];
      e.caminho.indice = 0;
    }

    const dx = alvoMovX - e.x;
    const dz = alvoMovZ - e.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) return distDestino;

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const passo = Math.min(dist, vel * dt);
    const prevX = e.x;
    const prevZ = e.z;
    let nx = prevX + dirX * passo;
    let nz = prevZ + dirZ * passo;

    if (ctx.resolverColisao) {
      [nx, nz] = ctx.resolverColisao(nx, nz, e.ySoloCache, e.alturaCorpo, e.raioCorpo);
    }

    if (evitarAgua) {
      const am = ctx.amostrarMundo(nx, nz);
      const amMargem = ctx.amostrarMundo(nx + dirX * e.raioCorpo * 0.85, nz + dirZ * e.raioCorpo * 0.85);
      if (e.def.id !== 'crocodilo' && (!am || am.ehAgua || (amMargem && amMargem.ehAgua))) {
        e.tempoDecisao = 0.2;
        return dist;
      }
      if (am && Math.abs(am.altura - e.ySoloCache) > 1.35) {
        e.tempoDecisao = 0.2;
        return dist;
      }
    }

    const moveu = Math.hypot(nx - prevX, nz - prevZ);
    e.x = nx;
    e.z = nz;
    if (moveu < passo * 0.35 && !e.def.voa) {
      // Obstáculo sólido bloqueando (pedra/árvore/parede/casa) — força nova rota
      e.tempoDecisao = Math.min(e.tempoDecisao, 0.25);
    }
    e.yaw = aproximarAngulo(e.yaw, Math.atan2(dirX, dirZ), dt * 6.5);
    if (moveu < passo * 0.35 && !e.def.voa) {
      // Bateu em algo: força recálculo da rota no próximo throttle
      e.caminho.calculadoEm = Math.min(e.caminho.calculadoEm, ctx.tempo - 0.6);
    }
    return distDestino;
  }

  private readonly consultasTiles = new WeakMap<EntidadeAtiva, ConsultaTilesPathfinder>();

  /** Consulta de tiles (obstáculos sólidos, água, desníveis) usada pelo A* de cada agente. */
  private obterConsultaTiles(
    ctx: ContextoAtualizacaoCriaturas,
    e: EntidadeAtiva,
    evitarAgua: boolean,
  ): ConsultaTilesPathfinder {
    const existente = this.consultasTiles.get(e) as (ConsultaTilesPathfinder & { evitarAgua: boolean }) | undefined;
    if (existente && existente.evitarAgua === evitarAgua) return existente;
    const raio = e.raioCorpo;
    const altura = e.alturaCorpo;
    const podeAgua = e.def.id === 'crocodilo';
    void evitarAgua;
    const nova: ConsultaTilesPathfinder & { evitarAgua: boolean } = {
      evitarAgua,
      bloqueado: (tx, tz) => {
        const cx = tx + 0.5;
        const cz = tz + 0.5;
        const am = ctx.amostrarMundo(cx, cz);
        if (!am) return true;
        if (!podeAgua && am.ehAgua) return true;
        if (ctx.resolverColisao) {
          const [rx, rz] = ctx.resolverColisao(cx, cz, am.altura, altura, Math.min(0.42, raio));
          if (Math.hypot(rx - cx, rz - cz) > 0.03) return true;
        }
        return false;
      },
      altura: (tx, tz) => {
        const am = ctx.amostrarMundo(tx + 0.5, tz + 0.5);
        return am ? am.altura : null;
      },
    };
    this.consultasTiles.set(e, nova);
    return nova;
  }

  private moverEmFuga(
    e: EntidadeAtiva,
    origemX: number,
    origemZ: number,
    vel: number,
    dt: number,
    ctx: ContextoAtualizacaoCriaturas,
  ): boolean {
    const dx = e.x - origemX;
    const dz = e.z - origemZ;
    const angBase = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dz, dx) : Math.random() * Math.PI * 2;
    const passo = vel * dt;
    const distTeste = Math.max(passo, 0.75);
    const prevX = e.x;
    const prevZ = e.z;
    const podeEntrarAgua = e.def.id === 'crocodilo';

    for (let i = 0; i < DESVIOS_FUGA.length; i++) {
      const ang = angBase + DESVIOS_FUGA[i];
      const dirX = Math.cos(ang);
      const dirZ = Math.sin(ang);

      const tx = prevX + dirX * distTeste;
      const tz = prevZ + dirZ * distTeste;
      const amTeste = ctx.amostrarMundo(tx, tz);
      const amMargem = ctx.amostrarMundo(
        prevX + dirX * (distTeste + e.raioCorpo * 0.85),
        prevZ + dirZ * (distTeste + e.raioCorpo * 0.85),
      );
      if (!podeEntrarAgua && (!amTeste || amTeste.ehAgua || (amMargem && amMargem.ehAgua))) {
        continue;
      }
      if (amTeste && Math.abs(amTeste.altura - e.ySoloCache) > 1.35) {
        continue;
      }

      let nx = prevX + dirX * passo;
      let nz = prevZ + dirZ * passo;
      if (ctx.resolverColisao) {
        [nx, nz] = ctx.resolverColisao(nx, nz, e.ySoloCache, e.alturaCorpo, e.raioCorpo);
      }
      const amFinal = ctx.amostrarMundo(nx, nz);
      if (!podeEntrarAgua && (!amFinal || amFinal.ehAgua)) {
        continue;
      }
      if (amFinal && Math.abs(amFinal.altura - e.ySoloCache) > 1.35) {
        continue;
      }
      if (Math.hypot(nx - prevX, nz - prevZ) < passo * 0.35) {
        continue;
      }

      e.x = nx;
      e.z = nz;
      e.yaw = aproximarAngulo(e.yaw, Math.atan2(dirX, dirZ), dt * 8.0);
      return true;
    }

    return false;
  }

  private buscarPresaProxima(predador: EntidadeAtiva, raio: number): EntidadeAtiva | null {
    let melhor: EntidadeAtiva | null = null;
    let melhorDSq = raio * raio;
    for (let i = 0; i < this.entidades.length; i++) {
      const o = this.entidades[i];
      if (o === predador || o.vida <= 0) continue;
      if (o.def.id !== 'coelho' && o.def.id !== 'galinha') continue;
      const dx = o.x - predador.x;
      const dz = o.z - predador.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < melhorDSq) {
        melhorDSq = dSq;
        melhor = o;
      }
    }
    return melhor;
  }

  private tentarCacarPresa(
    e: EntidadeAtiva,
    raio: number,
    ctx: ContextoAtualizacaoCriaturas,
    dt: number,
  ): boolean {
    if (e.cooldownCaca > 0) return false;
    const presa = this.buscarPresaProxima(e, raio);
    if (!presa) return false;

    this.assustarEntidade(presa, e.x, e.z, 5.0);

    const d = this.moverEmDirecao(e, presa.x, presa.z, e.def.velocidadePerseguicao, dt, ctx);
    e.modoAnim = e.def.id === 'lobo' && d > 4.0 ? 'run' : 'walk';

    const alcanceCaca = Math.max(e.def.raioAtaque, 1.5);
    if (d <= alcanceCaca && e.cooldownAtaque <= 0) {
      e.cooldownAtaque = e.def.cooldownAtaque;
      e.tempoAtaqueAnim = 0.55;
      const danoCaca = Math.max(6, e.def.dano);
      presa.vida -= danoCaca;
      presa.danoFlash = 0.22;
      this.aplicarMaterialFlash(presa);
      const kx = presa.x - e.x;
      const kz = presa.z - e.z;
      const kn = Math.hypot(kx, kz) || 1;
      presa.knockX = (kx / kn) * 3.5;
      presa.knockZ = (kz / kn) * 3.5;
      e.cooldownCaca = 25 + Math.random() * 15;
    }
    return true;
  }

  private atualizarVoador(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    if (e.def.id === 'pombo') {
      const dJ = ctx.jogadorMorto
        ? Infinity
        : Math.hypot(e.x - ctx.jogadorX, e.z - ctx.jogadorZ);
      if (e.def.temperamento === 'arisco' && dJ < e.def.raioDeteccao) {
        this.assustarEntidade(e, ctx.jogadorX, ctx.jogadorZ, e.tempoFuga < 3.0 ? 4.5 + Math.random() * 2.5 : 4.5);
      }

      if (e.tempoFuga > 0) {
        const dxF = e.x - e.fugaOrigemX;
        const dzF = e.z - e.fugaOrigemZ;
        const nF = Math.hypot(dxF, dzF) || 1;
        const tx = e.x + (dxF / nF) * 10;
        const tz = e.z + (dzF / nF) * 10;
        this.moverEmDirecao(e, tx, tz, e.def.velocidadePerseguicao, dt, ctx, false);
        const am = ctx.amostrarMundo(e.x, e.z);
        const solo = am ? am.altura : 0;
        e.y += (solo + e.alturaVoo - e.y) * Math.min(1, dt * 2.4);
        e.modoAnim = 'fly';
        return;
      }

      e.tempoVoo -= dt;
      if (e.tempoVoo <= 0) {
        e.voando = !e.voando;
        e.tempoVoo = e.voando ? 5 + Math.random() * 8 : 3 + Math.random() * 6;
      }
      if (e.voando) {
        e.anguloVoo += dt * 0.55;
        const cx = ctx.vila.ativa && dJ > 28 ? ctx.vila.centroX : e.origemX;
        const cz = ctx.vila.ativa && dJ > 28 ? ctx.vila.centroZ : e.origemZ;
        const tx = cx + Math.cos(e.anguloVoo) * e.raioVoo;
        const tz = cz + Math.sin(e.anguloVoo) * e.raioVoo;
        this.moverEmDirecao(e, tx, tz, e.def.velocidade, dt, ctx, false);
        const am = ctx.amostrarMundo(e.x, e.z);
        const solo = am ? am.altura : 0;
        e.y += (solo + e.alturaVoo - e.y) * Math.min(1, dt * 1.8);
        e.modoAnim = 'fly';
      } else {
        e.modoAnim = 'idle';
      }
      return;
    }

    // Harpia (hostil voadora territorial que mergulha sobre o jogador!)
    const dJ = ctx.jogadorMorto
      ? Infinity
      : Math.hypot(e.x - ctx.jogadorX, e.z - ctx.jogadorZ);

    if (e.estadoHostil === 'retornando' && e.tempoProvocado > 0 && !ctx.jogadorMorto) {
      e.estadoHostil = 'perseguindo';
      e.tempoSemAcertarGolpe = 0;
    }
    if (e.estadoHostil === 'retornando') {
      const distOrigem = Math.hypot(e.origemX - e.x, e.origemZ - e.z);
      if (distOrigem < 3.0) {
        e.estadoHostil = 'patrulha';
      } else {
        this.moverEmDirecao(e, e.origemX, e.origemZ, e.def.velocidade * 1.2, dt, ctx, false);
        const am = ctx.amostrarMundo(e.x, e.z);
        const solo = am ? am.altura : 0;
        e.y += (solo + e.alturaVoo - e.y) * Math.min(1, dt * 1.8);
        e.modoAnim = 'fly';
        return;
      }
    }

    if (e.estadoHostil === 'patrulha' && !ctx.jogadorMorto && dJ <= e.def.raioDeteccao && e.cooldownReagressao <= 0) {
      e.estadoHostil = 'perseguindo';
      e.tempoSemAcertarGolpe = 0;
    }

    if (e.estadoHostil === 'perseguindo') {
      e.tempoSemAcertarGolpe += dt;
      const tempoMax = e.def.tempoDesistenciaSeg ?? TEMPO_DESISTENCIA_PADRAO;
      if (ctx.jogadorMorto || e.tempoSemAcertarGolpe >= tempoMax || (dJ > e.def.raioDeteccao * 2.2 && e.tempoProvocado <= 0)) {
        e.estadoHostil = 'retornando';
        e.cooldownReagressao = COOLDOWN_REAGRESSAO_SEG;
        e.tempoSemAcertarGolpe = 0;
        e.tempoProvocado = 0;
        return;
      }

      this.moverEmDirecao(e, ctx.jogadorX, ctx.jogadorZ, e.def.velocidadePerseguicao, dt, ctx, false);
      const alvoY = dJ < 4.5 ? ctx.jogadorY + 1.0 : ctx.jogadorY + 3.4;
      e.y += (alvoY - e.y) * Math.min(1, dt * 2.5);
      e.modoAnim = dJ < 6.0 ? 'swoop' : 'fly';

      if (e.ataqueEmAndamento) {
        e.ataqueProgresso += dt / Math.max(0.2, e.ataqueDuracao);
        e.modoAnim = 'atk';
        if (!e.ataqueJaAcertou && !ctx.jogadorMorto && this.cooldownGlobalDano <= 0) {
          const hit = avaliarColisaoArmaMonstro({
            monstroX: e.x,
            monstroY: e.y,
            monstroZ: e.z,
            monstroYaw: e.yaw,
            escala: e.def.escala,
            alcanceArma: e.def.raioAtaque,
            progressoAnim: e.ataqueProgresso,
            jogadorX: ctx.jogadorX,
            jogadorY: ctx.jogadorY,
            jogadorZ: ctx.jogadorZ,
            golpeDiagonal: CRIATURAS_GOLPE_DIAGONAL.has(e.def.id),
          });
          if (hit.acertou) {
            e.ataqueJaAcertou = true;
            e.tempoSemAcertarGolpe = 0;
            this.cooldownGlobalDano = COOLDOWN_DANO_JOGADOR;
            ctx.onDanoJogador(e.def.dano, e.def.nome);
          }
        }
        if (e.ataqueProgresso >= 1) {
          e.ataqueEmAndamento = false;
        }
      } else if (dJ <= e.def.raioAtaque && e.cooldownAtaque <= 0) {
        e.cooldownAtaque = e.def.cooldownAtaque;
        e.ataqueEmAndamento = true;
        e.ataqueDuracao = 0.65;
        e.ataqueProgresso = 0;
        e.ataqueJaAcertou = false;
        e.tempoAtaqueAnim = 0.65;
        e.modoAnim = 'atk';
      }
      return;
    }

    // Patrulha aérea ao redor do território inicial
    e.anguloVoo += dt * 0.48;
    const tx = e.origemX + Math.cos(e.anguloVoo) * 11;
    const tz = e.origemZ + Math.sin(e.anguloVoo) * 11;
    this.moverEmDirecao(e, tx, tz, e.def.velocidade, dt, ctx, false);
    const am = ctx.amostrarMundo(e.x, e.z);
    const solo = am ? am.altura : 0;
    e.y += (solo + e.alturaVoo - e.y) * Math.min(1, dt * 1.5);
    e.modoAnim = 'fly';
  }

  /**
   * Enxada 3D do agricultor presa DIRETAMENTE na mão direita (joint handR), então acompanha
   * 100% o braço em qualquer animação. O cabo atravessa a mão e a lâmina (a parte que vai
   * na terra) fica na ponta, perpendicular ao cabo e apontando para baixo (-Y) durante o
   * movimento de capinar.
   */
  private anexarEnxada3D(e: EntidadeAtiva): void {
    const grp = criarMalhaEnxadaMao();
    const mao = e.inst.root.getObjectByName('handR');
    if (mao) {
      grp.position.set(0, -0.02, 0);
      grp.rotation.set(0, 0, 0);
      mao.add(grp);
    } else {
      grp.position.set(0.3, 0.78, 0.1);
      e.inst.root.add(grp);
    }
  }

  /** Liga ou desliga o ponto de exclamação amarelo piscando sobre o NPC de Missão de Evento. */
  definirExclamacaoMissao(ativa: boolean): void {
    this.exclamacaoMissaoAtiva = ativa;
    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (e.ehNpcMissaoEvento && e.marcadorExclamacao) {
        e.marcadorExclamacao.visible = ativa && !e.dormindoNaCasa;
      }
    }
  }

  /** Liga ou desliga o indicador sobre o destinatário da segunda vila distante. */
  definirExclamacaoOutraVila(ativa: boolean): void {
    this.exclamacaoOutraVilaAtiva = ativa;
    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (e.ehNpcOutraVila && e.marcadorExclamacao) {
        e.marcadorExclamacao.visible = ativa;
      }
    }
  }

  /** Verifica se o jogador está mirando no NPC de Missão de Evento ou no aldeão da outra vila. */
  buscarNpcMissaoAlvo(
    orig: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 4.5,
  ): { tipo: 'npc_missao_evento' | 'npc_outra_vila'; dist: number } | null {
    let melhor: { tipo: 'npc_missao_evento' | 'npc_outra_vila'; dist: number } | null = null;
    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (!e.ehNpcMissaoEvento && !e.ehNpcOutraVila) continue;
      if (e.dormindoNaCasa || !e.inst.root.visible) continue;
      const tHit = intersecarSegmentoCilindroVertical(
        orig,
        {
          x: orig.x + dir.x * maxDist,
          y: orig.y + dir.y * maxDist,
          z: orig.z + dir.z * maxDist,
        },
        0.18,
        {
          x: e.x,
          y: e.y,
          z: e.z,
          raio: Math.max(0.65, e.raioCorpo + 0.25),
          altura: Math.max(1.9, e.alturaCorpo * e.def.escala + 0.3),
        },
      );
      const dist = tHit !== null ? tHit * maxDist : null;
      if (dist !== null && (!melhor || dist < melhor.dist)) {
        melhor = {
          tipo: e.ehNpcOutraVila ? 'npc_outra_vila' : 'npc_missao_evento',
          dist,
        };
      }
    }
    return melhor;
  }

  /** Garante o spawn do grupo de inimigos de uma Missão de Evento dentro/próximo à área laranja. */
  spawnarGrupoMissao(
    tipo: TipoCriatura,
    quantidade: number,
    centroX: number,
    centroZ: number,
    amostrarMundo: (sx: number, sz: number) => InfoAmostraMundoCriatura | null,
    usarSombras: boolean,
  ): number {
    // Conta quantas criaturas vivas de missão desse tipo já estão naquela área
    let existentes = 0;
    for (let i = 0; i < this.entidades.length; i++) {
      const e = this.entidades[i];
      if (!e.ehCriaturaMissao || e.vida <= 0) continue;
      if (e.def.id !== tipo) continue;
      if (Math.hypot(e.x - centroX, e.z - centroZ) <= 32) existentes++;
    }
    const faltam = Math.max(0, quantidade - existentes);
    let criados = 0;
    for (let k = 0; k < faltam; k++) {
      let sx = centroX;
      let sz = centroZ;
      let altura = 1.5;
      let achou = false;
      for (let t = 0; t < 16; t++) {
        const ang = ((k + t * 0.37) / Math.max(1, faltam)) * Math.PI * 2 + Math.random() * 0.4;
        const r = 3.0 + (t % 4) * 2.5 + Math.random() * 2.0;
        const cx = centroX + Math.cos(ang) * r;
        const cz = centroZ + Math.sin(ang) * r;
        const am = amostrarMundo(cx, cz);
        if (am && !am.ehAgua) {
          sx = cx;
          sz = cz;
          altura = am.altura;
          achou = true;
          break;
        }
      }
      if (!achou) {
        const amC = amostrarMundo(centroX, centroZ);
        if (amC) altura = amC.altura;
      }
      const ent = this.criarEntidade(tipo, sx, sz, altura, false, usarSombras);
      ent.ehCriaturaMissao = true;
      ent.origemX = centroX;
      ent.origemZ = centroZ;
      ent.alvoX = sx;
      ent.alvoZ = sz;
      criados++;
    }
    return criados;
  }

  /** Popula a segunda vila distante com o aldeão destinatário da mensagem + moradores básicos. */
  popularOutraVila(
    vila: VilaHexagonal,
    amostrarMundo: (sx: number, sz: number) => InfoAmostraMundoCriatura | null,
    usarSombras: boolean,
  ): void {
    if (!vila.ativa || this.outraVilaPopulada) return;
    this.outraVilaPopulada = true;

    const casa0 = vila.casas[0];
    const rx = casa0 ? casa0.portaX : vila.centroX + 3.5;
    const rz = casa0 ? casa0.portaZ : vila.centroZ + 3.5;
    const am0 = amostrarMundo(rx, rz);
    const y0 = am0 ? am0.altura : vila.alturaBase;

    const destinatario = this.criarEntidade('aldeao', rx, rz, y0, true, usarSombras);
    destinatario.ehNpcOutraVila = true;
    destinatario.origemX = rx;
    destinatario.origemZ = rz;
    const marcador = this.criarMarcadorExclamacao3D(0x38bdf8);
    destinatario.inst.root.add(marcador);
    destinatario.marcadorExclamacao = marcador;
    marcador.visible = this.exclamacaoOutraVilaAtiva;

    // Adiciona mais 3 moradores estáticos nas portas das outras casas para dar vida à segunda vila
    for (let i = 1; i < Math.min(4, vila.casas.length); i++) {
      const c = vila.casas[i];
      const am = amostrarMundo(c.portaX, c.portaZ);
      const ent = this.criarEntidade(
        i % 2 === 0 ? 'aldeao' : 'aldea',
        c.portaX,
        c.portaZ,
        am ? am.altura : vila.alturaBase,
        true,
        usarSombras,
      );
      ent.ehNpcOutraVila = true;
      ent.origemX = c.portaX;
      ent.origemZ = c.portaZ;
      ent.yaw = c.yaw;
    }
  }

  private criarMarcadorExclamacao3D(corHex: number): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(0, 2.55, 0);

    const mat = new THREE.MeshBasicMaterial({
      color: corHex,
      transparent: true,
      opacity: 1,
    });
    const matBorda = new THREE.MeshBasicMaterial({
      color: 0x1a1204,
      transparent: true,
      opacity: 0.9,
    });

    // Barra vertical do '!'
    const barra = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), mat);
    barra.position.y = 0.34;
    grp.add(barra);

    const barraBorda = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.11), matBorda);
    barraBorda.position.set(0, 0.34, -0.02);
    grp.add(barraBorda);

    // Ponto inferior do '!'
    const ponto = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), mat);
    ponto.position.y = -0.08;
    grp.add(ponto);

    const pontoBorda = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.11), matBorda);
    pontoBorda.position.set(0, -0.08, -0.02);
    grp.add(pontoBorda);

    grp.userData.matExclamacao = mat;
    return grp;
  }

  private animarMarcadorExclamacao(grp: THREE.Group, tempo: number): void {
    // Pisca claramente (pulso de opacidade e escala) + flutuação suave
    const pulso = 0.5 + 0.5 * Math.sin(tempo * 7.0);
    grp.position.y = 2.52 + Math.sin(tempo * 3.5) * 0.1;
    grp.rotation.y = tempo * 1.4;
    const escala = 0.92 + pulso * 0.22;
    grp.scale.setScalar(escala);
    const mat = grp.userData.matExclamacao as THREE.MeshBasicMaterial | undefined;
    if (mat) {
      mat.opacity = 0.3 + pulso * 0.7;
    }
  }

  private criarCorda3D(): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return mesh;
  }

  private atualizarCordaEntre(corda: THREE.Mesh, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const dist = Math.max(0.05, Math.hypot(dx, dy, dz));
    corda.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
    corda.scale.set(1, dist, 1);
    corda.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx / dist, dy / dist, dz / dist),
    );
  }

  private atualizarPassivo(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    if (e.mestreUid !== undefined) {
      const mestre = this.entidades.find((o) => o.uid === e.mestreUid);
      if (mestre) {
        if (mestre.dormindoNaCasa) {
          if (e.cordaMesh) e.cordaMesh.visible = false;
          e.modoAnim = 'idle';
          return;
        }
        if (e.def.id !== 'galinha') {
          // Vaca na corda: segue o condutor com zona morta (histerese) e velocidade amortecida,
          // sem oscilar/tremer; anda com a animação normal de caminhada enquanto se move.
          const dxM = mestre.x - e.x;
          const dzM = mestre.z - e.z;
          const angM = Math.atan2(dxM, dzM);
          const d = Math.hypot(dxM, dzM);
          if (!e.seguindoMestre && d > DIST_VACA_COMECAR_SEGUIR) e.seguindoMestre = true;
          let moveu = 0;
          if (e.seguindoMestre) {
            if (d <= DIST_VACA_PARAR_SEGUIR) {
              e.seguindoMestre = false;
            } else {
              // Ponto desejado atrás do condutor, a ~2.1 unidades
              const alvoX = mestre.x - (dxM / Math.max(d, 1e-4)) * 2.1;
              const alvoZ = mestre.z - (dzM / Math.max(d, 1e-4)) * 2.1;
              const velDesejada = Math.min(e.def.velocidade * 1.35, Math.max(0.6, (d - 2.1) * 2.2));
              moveu = this.moverEmDirecao(e, alvoX, alvoZ, velDesejada, dt, ctx);
            }
          }
          const desloc = Math.hypot(e.x - e.ultXSeguidor, e.z - e.ultZSeguidor);
          e.ultXSeguidor = e.x;
          e.ultZSeguidor = e.z;
          const andando = e.seguindoMestre && desloc > dt * 0.25;
          e.yaw = aproximarAngulo(e.yaw, angM, dt * (andando ? 4.0 : 2.5));
          e.modoAnim = andando ? 'walk' : 'idle';
          void moveu;
        } else {
        const d = Math.hypot(mestre.x - e.x, mestre.z - e.z);
        const distAlvo = 1.35;
        if (d > distAlvo) {
          this.moverEmDirecao(e, mestre.x, mestre.z, e.def.velocidade * 1.25, dt, ctx);
          e.modoAnim = 'walk';
        } else {
          const angM = Math.atan2(mestre.x - e.x, mestre.z - e.z);
          e.yaw = aproximarAngulo(e.yaw, angM, dt * 3.0);
          e.modoAnim = mestre.modoAnim === 'semear' ? 'idle' : 'idle';
        }
        }
        if (e.cordaMesh) {
          e.cordaMesh.visible = true;
          const maoX = mestre.x - Math.cos(mestre.yaw) * 0.25 + Math.sin(mestre.yaw) * 0.2;
          const maoZ = mestre.z + Math.sin(mestre.yaw) * 0.25 + Math.cos(mestre.yaw) * 0.2;
          const pescX = e.x + Math.sin(e.yaw) * 0.48;
          const pescZ = e.z + Math.cos(e.yaw) * 0.48;
          this.atualizarCordaEntre(e.cordaMesh, maoX, mestre.y + 0.92, maoZ, pescX, e.y + 0.88, pescZ);
        }
        return;
      }
    }
    const distJ = ctx.jogadorMorto
      ? Infinity
      : Math.hypot(e.x - ctx.jogadorX, e.z - ctx.jogadorZ);

    // Apenas animais ariscos fogem por proximidade; dóceis só fogem quando tomam dano
    if (e.def.temperamento === 'arisco' && distJ < e.def.raioDeteccao * 0.85) {
      const duracao = e.tempoFuga < 3.0 ? 4.5 + Math.random() * 2.5 : 4.5;
      this.assustarEntidade(e, ctx.jogadorX, ctx.jogadorZ, duracao);
    }

    // Continua fugindo com memória e desvio de obstáculos/água enquanto tempoFuga > 0
    if (e.tempoFuga > 0) {
      const moveu = this.moverEmFuga(
        e,
        e.fugaOrigemX,
        e.fugaOrigemZ,
        e.def.velocidadePerseguicao,
        dt,
        ctx,
      );
      e.modoAnim = moveu ? 'walk' : 'idle';
      return;
    }

    // Ecossistema: raposa caça coelho e galinha quando não está fugindo do jogador
    if (e.def.id === 'raposa' && this.tentarCacarPresa(e, RAIO_CACA_RAPOSA, ctx, dt)) {
      return;
    }

    e.tempoDecisao -= dt;
    const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
    if (e.tempoDecisao <= 0) {
      if (Math.random() < 0.45) {
        e.alvoX = e.x;
        e.alvoZ = e.z;
        e.tempoDecisao = 2.2 + Math.random() * 3.5;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 8;
        e.alvoX = e.x + Math.cos(ang) * r;
        e.alvoZ = e.z + Math.sin(ang) * r;
        e.tempoDecisao = 3.2 + Math.random() * 3.0;
      }
    }

    if (dAlvo > 0.45) {
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
    } else {
      e.modoAnim = 'idle';
    }
  }

  private gerenciarSonoNaCasa(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): boolean {
    const papel = e.papelVila ?? (e.def.comportamento === 'guarda' ? 'guarda' : 'morador');
    const rotina = avaliarRotinaMorador(papel, ctx.hora);
    const casa = e.casaVilaIdx !== undefined ? ctx.vila.casas[e.casaVilaIdx] : ctx.vila.casas[0];

    if (rotina === 'dormindo') {
      if (e.dormindoNaCasa) {
        e.inst.root.visible = false;
        e.modoAnim = 'idle';
        return true;
      }
      if (!casa || papel === 'vendedor') {
        e.dormindoNaCasa = true;
        e.inst.root.visible = false;
        return true;
      }
      const dPorta = Math.hypot(casa.portaX - e.x, casa.portaZ - e.z);
      if (dPorta <= 0.85) {
        e.dormindoNaCasa = true;
        e.x = casa.interiorX;
        e.z = casa.interiorZ;
        e.inst.root.visible = false;
        e.modoAnim = 'idle';
      } else {
        this.moverEmDirecao(e, casa.portaX, casa.portaZ, e.def.velocidade * 1.15, dt, ctx);
        e.modoAnim = 'walk';
      }
      return true;
    }

    if (e.dormindoNaCasa) {
      e.dormindoNaCasa = false;
      e.inst.root.visible = true;
      if (casa) {
        if (papel === 'vendedor') {
          e.x = casa.interiorX;
          e.z = casa.interiorZ;
          e.yaw = casa.yaw;
        } else {
          e.x = casa.portaX;
          e.z = casa.portaZ;
          e.yaw = casa.yaw;
        }
        const am = ctx.amostrarMundo(e.x, e.z);
        if (am) e.y = am.altura;
      }
    }
    return false;
  }

  /**
   * Capinadores da vila: escolhem um tufo ALCANÇÁVEL (fora do poço, das casas e da horta) e ainda
   * não reservado pelo outro capinador, caminham até ele desviando de obstáculos, fazem a animação
   * de capinar e arrancam o tufo. Se ficarem travados contra um obstáculo, colocam o alvo na lista
   * negra temporária e escolhem outro. Sem mato, patrulham pontos livres ao redor da praça (nunca o poço).
   */
  private atualizarCapinador(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    const vila = ctx.vila;
    const agora = ctx.tempo;
    const ignorados = (e.capinadorIgnorados ??= new Map<number, number>());
    for (const [id, ate] of ignorados) if (ate <= agora) ignorados.delete(id);

    if (e.tempoTrabalhoVila > 0) {
      e.tempoTrabalhoVila -= dt;
      e.modoAnim = 'capinar';
      if (e.tempoTrabalhoVila <= 0 && e.tufoAlvoId !== undefined) {
        ctx.arrancarGramaNaVila?.(e.tufoAlvoId);
        e.tufoAlvoId = undefined;
        e.tempoDecisao = 0;
      }
      return;
    }

    const listar = (): Array<{ id: number; x: number; z: number }> => {
      if (ctx.listarGramaNaVila) return ctx.listarGramaNaVila(vila.centroX, vila.centroZ, vila.raio + 1.0);
      const t = ctx.buscarGramaNaVila?.(vila.centroX, vila.centroZ, vila.raio + 1.0);
      return t ? [t] : [];
    };

    // Alvo atual ainda existe? (o jogador ou o outro capinador pode ter arrancado)
    let tufos: Array<{ id: number; x: number; z: number }> | null = null;
    if (e.tufoAlvoId !== undefined) {
      tufos = listar();
      const alvo = tufos.find((t) => t.id === e.tufoAlvoId);
      if (!alvo) {
        e.tufoAlvoId = undefined;
        e.tempoDecisao = 0;
      } else {
        e.alvoX = alvo.x;
        e.alvoZ = alvo.z;
      }
    }

    if (e.tufoAlvoId === undefined) {
      e.tempoDecisao -= dt;
      if (e.tempoDecisao <= 0) {
        tufos ??= listar();
        const reservados = new Set<number>();
        for (const o of this.entidades) {
          if (o !== e && o.papelVila === 'capinador' && o.tufoAlvoId !== undefined) reservados.add(o.tufoAlvoId);
        }
        const tufo = escolherTufoCapinador(vila, tufos, e.x, e.z, reservados, new Set(ignorados.keys()));
        if (tufo) {
          e.tufoAlvoId = tufo.id;
          e.alvoX = tufo.x;
          e.alvoZ = tufo.z;
          e.capinadorTempoSemMato = 0;
        } else {
          // Sem mato alcançável: patrulha pontos livres ao redor da praça, longe do poço e das casas
          const pontos = gerarPontosPatrulhaCapinador(vila);
          if (pontos.length > 0) {
            const pt = pontos[Math.floor(Math.random() * pontos.length)];
            e.alvoX = pt.x;
            e.alvoZ = pt.z;
          } else {
            const ang = Math.random() * Math.PI * 2;
            e.alvoX = vila.centroX + Math.cos(ang) * 3.6;
            e.alvoZ = vila.centroZ + Math.sin(ang) * 3.6;
          }
        }
        e.tempoDecisao = 2.5 + Math.random() * 2.5;
        e.capinadorTravadoPor = 0;
        e.caminho.pontos = [];
        e.caminho.indice = 0;
        e.caminho.calculadoEm = -Infinity;
      }
    }

    const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
    const alcance = e.tufoAlvoId !== undefined ? 0.75 : 0.6;
    if (dAlvo > alcance) {
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
      // Mantém distância do poço: se o passo aproximou demais do poço central, desliza pela borda
      // (componente tangencial) em vez de raspar/empurrar contra ele.
      const raioSeguroPoco = 2.35;
      const dpx = e.x - vila.centroX;
      const dpz = e.z - vila.centroZ;
      const dp = Math.hypot(dpx, dpz);
      if (dp < raioSeguroPoco && dp > 1e-3) {
        const nx = dpx / dp;
        const nz = dpz / dp;
        let tx = -nz;
        let tz = nx;
        const paraAlvoX = e.alvoX - e.x;
        const paraAlvoZ = e.alvoZ - e.z;
        if (tx * paraAlvoX + tz * paraAlvoZ < 0) {
          tx = -tx;
          tz = -tz;
        }
        const avanco = e.def.velocidade * dt * 0.9;
        let sx = vila.centroX + nx * raioSeguroPoco + tx * avanco;
        let sz = vila.centroZ + nz * raioSeguroPoco + tz * avanco;
        if (ctx.resolverColisao) {
          [sx, sz] = ctx.resolverColisao(sx, sz, e.ySoloCache, e.alturaCorpo, e.raioCorpo);
        }
        e.x = sx;
        e.z = sz;
      }
      const andou = Math.hypot(e.x - e.capinadorUltX, e.z - e.capinadorUltZ);
      if (andou < e.def.velocidade * dt * 0.25) e.capinadorTravadoPor += dt;
      else e.capinadorTravadoPor = Math.max(0, e.capinadorTravadoPor - dt * 0.5);
      if (e.capinadorTravadoPor > 1.8) {
        // Travado contra poço/casa/cerca: abandona este alvo por um tempo e escolhe outro
        if (e.tufoAlvoId !== undefined) ignorados.set(e.tufoAlvoId, agora + 45);
        e.tufoAlvoId = undefined;
        e.tempoDecisao = 0;
        e.capinadorTravadoPor = 0;
      }
    } else if (e.tufoAlvoId !== undefined) {
      e.tempoTrabalhoVila = 0.9;
      e.modoAnim = 'capinar';
      e.capinadorTravadoPor = 0;
      e.yaw = Math.atan2(e.alvoX - e.x, e.alvoZ - e.z);
    } else {
      e.modoAnim = 'idle';
      e.capinadorTravadoPor = 0;
    }
    e.capinadorUltX = e.x;
    e.capinadorUltZ = e.z;
  }

  private atualizarAldeao(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    if (e.ehNpcOutraVila) {
      const dJog = Math.hypot(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
      if (dJog < 9.0) {
        const yawAlvo = Math.atan2(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
        e.yaw = aproximarAngulo(e.yaw, yawAlvo, dt * 4.0);
      }
      e.modoAnim = 'idle';
      if (e.marcadorExclamacao) {
        e.marcadorExclamacao.visible = this.exclamacaoOutraVilaAtiva;
        if (this.exclamacaoOutraVilaAtiva) {
          this.animarMarcadorExclamacao(e.marcadorExclamacao, ctx.tempo);
        }
      }
      return;
    }

    if (this.gerenciarSonoNaCasa(e, ctx, dt)) {
      if (e.marcadorExclamacao) e.marcadorExclamacao.visible = false;
      return;
    }

    if (e.ehNpcMissaoEvento) {
      // Fica parado próximo à casa durante todo o dia com o '!' amarelo piscando
      const dCasa = Math.hypot(e.origemX - e.x, e.origemZ - e.z);
      if (dCasa > 0.6) {
        this.moverEmDirecao(e, e.origemX, e.origemZ, e.def.velocidade * 0.9, dt, ctx);
        e.modoAnim = 'walk';
      } else {
        const dJog = Math.hypot(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
        if (dJog < 8.0) {
          const yawAlvo = Math.atan2(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
          e.yaw = aproximarAngulo(e.yaw, yawAlvo, dt * 4.0);
        }
        e.modoAnim = 'idle';
      }
      if (e.marcadorExclamacao) {
        e.marcadorExclamacao.visible = this.exclamacaoMissaoAtiva;
        if (this.exclamacaoMissaoAtiva) {
          this.animarMarcadorExclamacao(e.marcadorExclamacao, ctx.tempo);
        }
      }
      return;
    }

    if (e.papelVila === 'vendedor') {
      const loja = ctx.vila.casas[0];
      if (loja) {
        e.x = loja.interiorX;
        e.z = loja.interiorZ;
        e.y = loja.y + 0.12;
        const dJog = Math.hypot(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
        const yawAlvo = dJog < 7.0 ? Math.atan2(ctx.jogadorX - e.x, ctx.jogadorZ - e.z) : loja.yaw;
        e.yaw = aproximarAngulo(e.yaw, yawAlvo, dt * 4.0);
      }
      e.modoAnim = 'idle';
      return;
    }

    if (e.papelVila === 'capinador') {
      this.atualizarCapinador(e, ctx, dt);
      return;
    }

    if (e.papelVila === 'agricultor' && ctx.vila.celulasHorta.length > 0) {
      const celulas = ctx.vila.celulasHorta;
      const cel = celulas[e.hortaCelulaIdx % celulas.length];
      if (e.tempoTrabalhoVila > 0) {
        e.tempoTrabalhoVila -= dt;
        e.modoAnim = 'enxada';
        if (e.tempoTrabalhoVila <= 0) {
          e.hortaCelulaIdx = (e.hortaCelulaIdx + 1) % celulas.length;
        }
        return;
      }
      const dCel = Math.hypot(cel.x - e.x, cel.z - e.z);
      if (dCel > 0.48) {
        this.moverEmDirecao(e, cel.x, cel.z, e.def.velocidade * 0.92, dt, ctx);
        e.modoAnim = 'walk';
      } else {
        e.tempoTrabalhoVila = 1.6 + Math.random() * 0.9;
        e.modoAnim = 'enxada';
      }
      return;
    }

    if (e.papelVila === 'condutor_animal') {
      e.anguloPasseioVila += dt * 0.11;
      // Passeio com a vaca pelo lado de fora da vila (fora das casas, da cerca e da horta)
      const raioPasseio = raioPerimetroExternoVila(ctx.vila.raio);
      const tx = ctx.vila.centroX + Math.cos(e.anguloPasseioVila) * raioPasseio;
      const tz = ctx.vila.centroZ + Math.sin(e.anguloPasseioVila) * raioPasseio;
      this.moverEmDirecao(e, tx, tz, e.def.velocidade * 0.85, dt, ctx);
      e.modoAnim = 'walk';
      return;
    }

    if (e.papelVila === 'cuidador_galinhas') {
      if (e.tempoTrabalhoVila > 0) {
        e.tempoTrabalhoVila -= dt;
        e.modoAnim = 'semear';
        return;
      }
      e.tempoDecisao -= dt;
      const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
      if (dAlvo > 0.55) {
        this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade * 0.85, dt, ctx);
        e.modoAnim = 'walk';
      } else {
        e.tempoTrabalhoVila = 1.25;
        ctx.emitirParticulasSementes?.(
          e.x + Math.sin(e.yaw) * 0.7,
          e.y + 0.85,
          e.z + Math.cos(e.yaw) * 0.7,
        );
        // Volta pelo lado de fora da vila (fora do anel de casas, cerca e horta)
        e.anguloPasseioVila += 0.55 + Math.random() * 0.25;
        const raioFora = raioPerimetroExternoVila(ctx.vila.raio);
        e.alvoX = ctx.vila.centroX + Math.cos(e.anguloPasseioVila) * raioFora;
        e.alvoZ = ctx.vila.centroZ + Math.sin(e.anguloPasseioVila) * raioFora;
        e.tempoDecisao = 3.5 + Math.random() * 2.5;
        e.modoAnim = 'semear';
      }
      return;
    }
    // Se houver monstro muito perto, corre em direção à praça central da vila
    let ameaca: EntidadeAtiva | null = null;
    let menorDSq = 9.0 * 9.0;
    for (let i = 0; i < this.entidades.length; i++) {
      const o = this.entidades[i];
      if (o.def.comportamento !== 'hostil') continue;
      const dx = o.x - e.x;
      const dz = o.z - e.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < menorDSq) {
        menorDSq = dSq;
        ameaca = o;
      }
    }
    if (ameaca) {
      const fx = e.x + (e.x - ameaca.x) * 2;
      const fz = e.z + (e.z - ameaca.z) * 2;
      this.moverEmDirecao(e, fx, fz, e.def.velocidadePerseguicao, dt, ctx);
      e.modoAnim = 'walk';
      return;
    }

    e.tempoDecisao -= dt;
    const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
    if (e.tempoDecisao <= 0) {
      const pts = ctx.vila.pontosPatrulha;
      if (pts.length > 0 && Math.random() < 0.72) {
        const pt = pts[Math.floor(Math.random() * pts.length)];
        e.alvoX = pt.x + (Math.random() - 0.5) * 3.0;
        e.alvoZ = pt.z + (Math.random() - 0.5) * 3.0;
      } else {
        const ang = Math.random() * Math.PI * 2;
        e.alvoX = ctx.vila.centroX + Math.cos(ang) * (2.5 + Math.random() * 5.0);
        e.alvoZ = ctx.vila.centroZ + Math.sin(ang) * (2.5 + Math.random() * 5.0);
      }
      e.tempoDecisao = 3.0 + Math.random() * 4.0;
    }

    if (dAlvo > 0.45) {
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
    } else {
      e.modoAnim = 'idle';
    }
  }

  private atualizarGuarda(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    // Guarda Nível 1 vigia a vila APENAS durante a noite; durante o dia descansa dentro de casa
    if (this.gerenciarSonoNaCasa(e, ctx, dt)) return;
    // Intercepta qualquer monstro hostil se aproximando do guarda ou da vila
    let alvoMonstro: EntidadeAtiva | null = null;
    let menorDistSq = Infinity;
    const raioDetSq = e.def.raioDeteccao * e.def.raioDeteccao;
    for (let i = 0; i < this.entidades.length; i++) {
      const o = this.entidades[i];
      if (o.def.comportamento !== 'hostil' || o.def.voa) continue;
      const dgx = o.x - e.x;
      const dgz = o.z - e.z;
      const distGuardaSq = dgx * dgx + dgz * dgz;
      const dvx = o.x - ctx.vila.centroX;
      const dvz = o.z - ctx.vila.centroZ;
      const distVilaSq = dvx * dvx + dvz * dvz;
      if (distGuardaSq <= raioDetSq || distVilaSq <= 24 * 24) {
        if (distGuardaSq < menorDistSq) {
          menorDistSq = distGuardaSq;
          alvoMonstro = o;
        }
      }
    }

    if (alvoMonstro) {
      const d = this.moverEmDirecao(e, alvoMonstro.x, alvoMonstro.z, e.def.velocidadePerseguicao, dt, ctx);
      e.modoAnim = 'walk';
      if (d <= e.def.raioAtaque && e.cooldownAtaque <= 0) {
        e.cooldownAtaque = e.def.cooldownAtaque;
        e.tempoAtaqueAnim = 0.55;
        alvoMonstro.vida -= e.def.dano;
        const kx = alvoMonstro.x - e.x;
        const kz = alvoMonstro.z - e.z;
        const kn = Math.hypot(kx, kz) || 1;
        alvoMonstro.knockX = (kx / kn) * 5.5;
        alvoMonstro.knockZ = (kz / kn) * 5.5;
        alvoMonstro.danoFlash = 0.25;
      }
      return;
    }

    // Se por acaso entrou demais na vila, volta para a parte de fora
    const distVilaAtual = Math.hypot(e.x - ctx.vila.centroX, e.z - ctx.vila.centroZ);
    if (distVilaAtual < 13.0) {
      const dx = e.x - ctx.vila.centroX;
      const dz = e.z - ctx.vila.centroZ;
      const n = Math.hypot(dx, dz) || 1;
      e.alvoX = ctx.vila.centroX + (dx / n) * 14.4;
      e.alvoZ = ctx.vila.centroZ + (dz / n) * 14.4;
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
      return;
    }

    // Patrulha apenas o anel externo fora da cerca da vila
    e.tempoDecisao -= dt;
    const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
    if (e.tempoDecisao <= 0 || dAlvo < 0.6) {
      const pts = ctx.vila.pontosPatrulhaExternos;
      if (pts.length > 0) {
        const pt = pts[Math.floor(Math.random() * pts.length)];
        e.alvoX = pt.x + (Math.random() - 0.5) * 1.4;
        e.alvoZ = pt.z + (Math.random() - 0.5) * 1.4;
      } else {
        const ang = Math.random() * Math.PI * 2;
        e.alvoX = ctx.vila.centroX + Math.cos(ang) * 14.4;
        e.alvoZ = ctx.vila.centroZ + Math.sin(ang) * 14.4;
      }
      e.tempoDecisao = 4.5 + Math.random() * 4.0;
    }

    if (dAlvo > 0.45) {
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
    } else {
      // Quando parado no posto, vira-se para fora vigiando a aproximação de monstros
      const angFora = Math.atan2(e.x - ctx.vila.centroX, e.z - ctx.vila.centroZ);
      e.yaw = aproximarAngulo(e.yaw, angFora, dt * 2.5);
      e.modoAnim = 'idle';
    }
  }

  private atualizarHostil(e: EntidadeAtiva, ctx: ContextoAtualizacaoCriaturas, dt: number): void {
    const distJog = ctx.jogadorMorto
      ? Infinity
      : Math.hypot(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);

    // Retornando ao território inicial — ignora o jogador até chegar perto da origem
    if (e.estadoHostil === 'retornando' && e.tempoProvocado > 0 && !ctx.jogadorMorto) {
      e.estadoHostil = 'perseguindo';
      e.tempoSemAcertarGolpe = 0;
    }
    if (e.estadoHostil === 'retornando') {
      const distOrigem = Math.hypot(e.origemX - e.x, e.origemZ - e.z);
      if (distOrigem < 3.0) {
        e.estadoHostil = 'patrulha';
        e.tempoDecisao = 0.5;
      } else {
        const prevX = e.x;
        const prevZ = e.z;
        this.moverEmDirecao(e, e.origemX, e.origemZ, e.def.velocidade * 1.15, dt, ctx);
        if (Math.hypot(e.x - prevX, e.z - prevZ) < e.def.velocidade * dt * 0.3) {
          // Desvia de água/obstáculos rumo ao ponto de origem
          const espelhoX = e.x - (e.origemX - e.x);
          const espelhoZ = e.z - (e.origemZ - e.z);
          this.moverEmFuga(e, espelhoX, espelhoZ, e.def.velocidade * 1.15, dt, ctx);
        }
        e.modoAnim = 'walk';
        return;
      }
    }

    if (e.estadoHostil === 'patrulha' && !ctx.jogadorMorto && distJog <= e.def.raioDeteccao && e.cooldownReagressao <= 0) {
      e.estadoHostil = 'perseguindo';
      e.tempoSemAcertarGolpe = 0;
    }

    if (e.estadoHostil === 'perseguindo') {
      e.tempoSemAcertarGolpe += dt;
      const tempoMax = e.def.tempoDesistenciaSeg ?? TEMPO_DESISTENCIA_PADRAO;
      if (ctx.jogadorMorto || e.tempoSemAcertarGolpe >= tempoMax || (distJog > e.def.raioDeteccao * 2.2 && e.tempoProvocado <= 0)) {
        e.estadoHostil = 'retornando';
        e.cooldownReagressao = COOLDOWN_REAGRESSAO_SEG;
        e.tempoSemAcertarGolpe = 0;
        e.tempoProvocado = 0;
        return;
      }

      // Enquanto executa a animação de golpe, vira-se para o jogador e testa colisão real da arma na janela ativa
      if (e.ataqueEmAndamento) {
        e.ataqueProgresso += dt / Math.max(0.2, e.ataqueDuracao);
        const angAlvo = Math.atan2(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
        e.yaw = aproximarAngulo(e.yaw, angAlvo, dt * 4.0);
        e.modoAnim = 'atk';
        if (!e.ataqueJaAcertou && !ctx.jogadorMorto && this.cooldownGlobalDano <= 0) {
          const hit = avaliarColisaoArmaMonstro({
            monstroX: e.x,
            monstroY: e.y,
            monstroZ: e.z,
            monstroYaw: e.yaw,
            escala: e.def.escala,
            alcanceArma: e.def.raioAtaque,
            progressoAnim: e.ataqueProgresso,
            jogadorX: ctx.jogadorX,
            jogadorY: ctx.jogadorY,
            jogadorZ: ctx.jogadorZ,
            golpeDiagonal: CRIATURAS_GOLPE_DIAGONAL.has(e.def.id),
          });
          if (hit.acertou) {
            e.ataqueJaAcertou = true;
            e.tempoSemAcertarGolpe = 0;
            this.cooldownGlobalDano = COOLDOWN_DANO_JOGADOR;
            ctx.onDanoJogador(e.def.dano, e.def.nome);
          }
        }
        if (e.ataqueProgresso >= 1) {
          e.ataqueEmAndamento = false;
        }
        return;
      }

      // Aproxima-se até a distância de ataque (mantendo folga mínima para não sobrepor o jogador)
      if (distJog > Math.max(0.95, e.def.raioAtaque * 0.72)) {
        this.moverEmDirecao(e, ctx.jogadorX, ctx.jogadorZ, e.def.velocidadePerseguicao, dt, ctx);
        e.modoAnim = e.def.id === 'lobisomem_quad' && distJog > 5.0 ? 'run' : 'walk';
      } else {
        const angAlvo = Math.atan2(ctx.jogadorX - e.x, ctx.jogadorZ - e.z);
        e.yaw = aproximarAngulo(e.yaw, angAlvo, dt * 6.0);
        e.modoAnim = 'idle';
      }

      if (distJog <= e.def.raioAtaque && e.cooldownAtaque <= 0) {
        e.cooldownAtaque = e.def.cooldownAtaque;
        e.ataqueEmAndamento = true;
        e.ataqueDuracao = 0.68;
        e.ataqueProgresso = 0;
        e.ataqueJaAcertou = false;
        e.tempoAtaqueAnim = 0.68;
        e.modoAnim = 'atk';
      }
      return;
    }

    // Se um guarda estiver muito próximo, enfrenta o guarda
    let guardaAlvo: EntidadeAtiva | null = null;
    let menorDSq = 9.0 * 9.0;
    for (let i = 0; i < this.entidades.length; i++) {
      const o = this.entidades[i];
      if (o.def.comportamento !== 'guarda') continue;
      const dx = o.x - e.x;
      const dz = o.z - e.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < menorDSq) {
        menorDSq = dSq;
        guardaAlvo = o;
      }
    }
    if (guardaAlvo) {
      this.moverEmDirecao(e, guardaAlvo.x, guardaAlvo.z, e.def.velocidadePerseguicao, dt, ctx);
      e.modoAnim = 'walk';
      if (menorDSq <= e.def.raioAtaque * e.def.raioAtaque && e.cooldownAtaque <= 0) {
        e.cooldownAtaque = e.def.cooldownAtaque;
        e.tempoAtaqueAnim = 0.55;
      }
      return;
    }

    // Ecossistema: lobo caça coelho e galinha quando não está perseguindo o jogador
    if (e.def.id === 'lobo' && this.tentarCacarPresa(e, RAIO_CACA_LOBO, ctx, dt)) {
      return;
    }

    // Patrulha ao redor do território inicial (raio ~10–14 blocos)
    e.tempoDecisao -= dt;
    const dAlvo = Math.hypot(e.alvoX - e.x, e.alvoZ - e.z);
    if (e.tempoDecisao <= 0) {
      const ang = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 10;
      e.alvoX = e.origemX + Math.cos(ang) * r;
      e.alvoZ = e.origemZ + Math.sin(ang) * r;
      e.tempoDecisao = 3.0 + Math.random() * 4.0;
    }

    if (dAlvo > 0.5) {
      this.moverEmDirecao(e, e.alvoX, e.alvoZ, e.def.velocidade, dt, ctx);
      e.modoAnim = 'walk';
    } else {
      e.modoAnim = 'idle';
    }
  }

  dispose(): void {
    this.limpar();
    this.matFlashDano.dispose();
    for (const c of this.cachesPorEspecie.values()) {
      c.dispor();
    }
    this.cachesPorEspecie.clear();
  }
}

export function resolverIdBiomaPorIndice(indice: number): string {
  return LISTA_BIOMAS[indice]?.id ?? 'planicie';
}

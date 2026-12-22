/**
 * Motor principal de renderização WebGL com Three.js.
 *
 * Coordena:
 *   - WebGLRenderer (guarda software WebGL + afterDraw via fenceSync, ACESFilmic, RoomEnvironment)
 *   - Chunks 32×32 de terreno com atlas procedural e shader de troca instantânea dos modos 1–8
 *   - Chunks de água + plano infinito de oceano
 *   - Props compostos em InstancedMesh com vento e LOD
 *   - Partículas por bioma e névoa baixa no pântano
 *   - Iluminação 3-pontos e ciclo de dia/noite
 *   - Pós-processamento (EffectComposer com bloom, vinheta, correção por bioma e FXAA)
 *   - Câmera ortográfica isométrica e destaque visual do tile sob o mouse/selecionado
 */

import { anexarAtributosTransicao } from './atributosTransicao';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LISTA_BIOMAS } from '../dados/biomas';
import { LISTA_TILES, TILE_RGB } from '../dados/tiles';
import { preencherMapaCoresModo } from '../gen/paletasDebug';
import {
  avaliarAlturaSuperficieMapa,
  criarGeometriaTopTileVazia,
  obterGeometriaTopTileMapa,
} from '../gen/relevoSuperficie';
import { clamp } from '../gen/ruido';
import {
  ALTURA_AGUA_MAR,
  MARGEM_BLOQUEIO_BORDA,
  MUNDO_MAX_X,
  MUNDO_MAX_Z,
  MUNDO_MIN_X,
  MUNDO_MIN_Z,
  ModoVisualizacao,
  TAMANHO_CHUNK,
  type InfoTileInspecionado,
  type LotePropInstancias,
  type QualidadeGrafica,
  type ResultadoGeracaoWorker,
} from '../tipos';
import {
  filtrarLotesPropsForaChunks,
  sincronizarChunksNoMapaInicial,
} from '../gen/mundo/sincronizarMapaAplanamento';
import {
  escolherLocalAcampamento,
  escolherLocalVila,
} from '../jogo/escolhaLocalEstrutura';
import { AcampamentoInicial } from './acampamento';
import { ArmaPrimeiraPessoa } from './armaPrimeiraPessoa';
import { TochaPrimeiraPessoa } from './tochaPrimeiraPessoa';
import { criarMaterialAgua, criarOceanoInfinito, type UniformsAgua } from './agua';
import { criarAtlasTexturas } from './atlas';
import { SistemaConstrucao, type ModoConstrucao } from './construcao';
import { GerenciadorFornos } from './forno';
import { GerenciadorForjas } from './forjas';
import { GerenciadorNodosColeta } from './nodosColeta';
import {
  avaliarPassagemArbustoEspinhos,
  classificarTrabalhoNodo,
  custoEnergiaComBuffSopaRoxa,
} from '../jogo/culinariaLogica';
import {
  avaliarColetaNodo,
  calcularDropsColetaNodo,
  obterInfoNodoColeta,
  type DropColeta,
  type TipoForja,
} from '../jogo/recursosForjasLogica';
import {
  CATALOGO_ITENS,
  ehTileDeTerra,
  ehEstacaoPosicionavel,
  type TipoBlocoConstrucao,
  type TipoEstacaoPosicionavel,
  type TipoItemConstrucao,
  type TipoItemId,
} from '../jogo/inventarioLogica';
import { MATERIAL_BLOCO_PADRAO } from './texturasBlocos';
import { ControladorCameraIsometrica, FRUSTUM_BASE } from './camera';
import {
  ControladorPrimeiraPessoa,
  type InfoTerrenoFP,
} from './cameraPrimeiraPessoa';
import { MAX_ZONAS_CHUVA, type ZonaChuva } from '../jogo/mundoAtivo';
import { ControladorCeuELuz } from './ceu';
import { HORA_INICIAL_JOGO, avancarHoraCiclo } from './ceuLogica';
import { SistemaChuva } from './chuva';
import { CoberturaGrama, alturaCoberturaGramaTile } from './coberturaGrama';
import { ColisaoProps3D } from './colisaoProps';
import {
  atualizarPuxadaArco,
  cancelarPuxadaArco,
  decidirAcaoCliquePrincipal,
  estaEmCombateComInimigoProximo,
  criarEstadoTensaoArco,
  iniciarPuxadaArco,
  obterDropsCriatura,
  obterParametrosAtaqueArma,
  soltarPuxadaArco,
  type EstadoTensaoArco,
} from './combateLogica';
import {
  GerenciadorCriaturas,
  type InfoAmostraMundoCriatura,
  type ResultadoAtaque,
} from './gerenciadorCriaturas';
import { NeblinaPantano } from './neblinaPantano';
import { SistemaParticulas } from './particulas';
import { PipelinePosProcessamento } from './posProcessamento';
import { SistemaProjeteisEImpactos } from './projeteis';
import { GerenciadorProps } from './props';
import { RecursosChao, type SubtipoRecursoChao } from './recursosChao';
import { StreamingMundo, type TelemetriaStreaming } from './streamingMundo';
import { centroGlobalChunkJanela } from './exclusaoJanelaLogica';
import { VilaHexagonal } from './vila';
import type { TipoCriatura } from './criaturas/catalogo';
import type {
  AreaMapaMissao,
  DadosOutraVila,
  MissaoEvento,
  StatusMissaoEvento,
} from '../jogo/missoesEventoLogica';
import { RAIO_PLANO_VILA, RAIO_PLANO_ACAMPAMENTO, alturaNaLaje } from '../jogo/iaVilaLogica';
import {
  ErroInicializacaoWebGL,
  OPCOES_CONTEXTO_WEBGL2,
  classificarFalhaWebGL,
  deveInterromperFallbackWebGL,
  montarDiagnosticoFalhaWebGL,
} from './webglStatus';

export interface CallbacksPrimeiraPessoaEngine {
  onTentarCruzarTile: (novoX: number, novoZ: number, antigoX: number, antigoZ: number) => boolean;
  onObterInfoTerreno: (gx: number, gz: number) => InfoTerrenoFP;
  onPointerLockChange: (ativo: boolean) => void;
  onEnergiaChange?: (energia: number) => void;
}

export interface ViewportMinimap {
  mundoX: number;
  mundoZ: number;
  cantosMundo: Array<[number, number]>;
  versaoChunks: number;
  seedKey: string;
  acampamento?: { mundoX: number; mundoZ: number } | null;
  areaMissao?: AreaMapaMissao | null;
  outraVila?: { mundoX: number; mundoZ: number; nome: string } | null;
}

export type AlvoMiraFP =
  | { tipo: 'nenhum' }
  | { tipo: 'terra'; gx: number; gz: number }
  | { tipo: 'grama'; id: number }
  | { tipo: 'recurso_chao'; id: number; subtipo: SubtipoRecursoChao }
  | { tipo: 'drop'; id: number; itemId: TipoItemId; quantidade: number }
  | { tipo: 'forno'; fornoId: string }
  | { tipo: 'forja'; forjaId: string; forjaTipo: TipoForja }
  | { tipo: 'nodo_coleta'; nome: string; dica: string; vida: number; vidaMax: number }
  | { tipo: 'bau' }
  | { tipo: 'saco_dormir' }
  | { tipo: 'loja_vila' }
  | { tipo: 'npc_missao_evento' }
  | { tipo: 'npc_outra_vila' }
  | { tipo: 'item_perdido_missao'; nome: string };

export interface CallbacksEngine {
  onHoverTile: (info: InfoTileInspecionado | null) => void;
  onCliqueTile: (info: InfoTileInspecionado | null) => void;
  onTelemetria: (fps: number, camX: number, camY: number, zoom: number) => void;
  onCantosMinimap: (cantos: Array<[number, number]>) => void;
  onViewportMinimap?: (vp: ViewportMinimap) => void;
  onContextoPerdido: (perdido: boolean) => void;
  onHoraAuto?: (hora: number) => void;
  onDanoJogador?: (dano: number, fonte: string) => void;
  onQuedaComDano?: (alturaTiles: number, dano: number, zeraEnergia: boolean) => void;
  onInteragirSacoDormir?: () => void;
  onInteragirBau?: () => void;
  onInteragirForno?: (fornoId: string) => void;
  onInteragirForja?: (forjaId: string) => void;
  onInteragirLojaVila?: () => void;
  onInteragirNpcMissaoEvento?: () => void;
  onInteragirNpcOutraVila?: () => void;
  onColetarItemPerdidoMissao?: () => void;
  onColetarDropsNodo?: (drops: DropColeta[], nomeNodo: string) => void;
  onAvisoColeta?: (mensagem: string) => void;
  onColetarTerra?: (gx: number, gz: number) => void;
  onColetarGrama?: () => boolean;
  onColetarRecursoChao?: (subtipo: SubtipoRecursoChao) => boolean;
  onColetarDrop?: (itemId: TipoItemId, quantidade: number) => boolean;
  onAcertoCriatura?: (resultados: ResultadoAtaque[]) => void;
  onAlvoMiraChange?: (alvo: AlvoMiraFP) => void;
  onConfirmarConstrucao?: (tipo: TipoBlocoConstrucao, qtdBlocos: number) => boolean;
  /** Clique no modo construção com uma estação/bancada selecionada: posiciona no ponto mirado. */
  onColocarEstacaoConstrucao?: (
    tipo: TipoEstacaoPosicionavel,
    pos: { x: number; y: number; z: number; yaw: number },
  ) => boolean;
  onVerificarDisponivelConstrucao?: (tipo: TipoBlocoConstrucao, qtdBlocos: number) => boolean;
  onAtaqueArma?: () => void;
  onVerificarFlecha?: () => boolean;
  onConsumirFlecha?: () => boolean;
  onTensaoArcoChange?: (tensao: number) => void;
  onBotaoDireito?: () => void;
  onEstadoConstrucao?: (info: {
    ativo: boolean;
    modo: ModoConstrucao;
    ancorado: boolean;
    altura: number;
    comprimento: number;
    custo: number;
  }) => void;
  onAmbienteAudio?: (info: {
    biomaId: string;
    ehAgua: boolean;
    intensidadeChuva: number;
  }) => void;
  onAtingirLimiteMundo?: () => void;
}

function detectarSoftwareWebGLPorContexto(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  if (gl.isContextLost()) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function liberarContextoWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined): void {
  if (!gl) return;
  try {
    if (!gl.isContextLost()) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // ignora falha ao liberar contexto WebGL
  }
}

/**
 * Cria um contexto WebGL2 diretamente antes de instanciar THREE.WebGLRenderer,
 * tentando alternativas mais leves caso MSAA ou alpha: false sejam rejeitados,
 * mas interrompendo imediatamente quando a GPU/WebGL está desativada ou bloqueada.
 */
function criarWebGLRendererSeguro(): THREE.WebGLRenderer {
  const possuiWebGL2Global = typeof WebGL2RenderingContext !== 'undefined';
  let ultimoDetalhe = '';

  if (!possuiWebGL2Global) {
    throw new ErroInicializacaoWebGL(montarDiagnosticoFalhaWebGL('sem_suporte', ''));
  }

  for (const opcao of OPCOES_CONTEXTO_WEBGL2) {
    const canvas = document.createElement('canvas');
    let detalheTentativa = '';
    const onCreationError = (ev: Event) => {
      const msg = (ev as WebGLContextEvent).statusMessage;
      if (msg) {
        detalheTentativa = msg;
        ultimoDetalhe = msg;
      }
    };

    canvas.addEventListener('webglcontextcreationerror', onCreationError, false);
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = (
        opcao.atributos
          ? canvas.getContext('webgl2', opcao.atributos)
          : canvas.getContext('webgl2')
      ) as WebGL2RenderingContext | null;
    } catch (err) {
      detalheTentativa = err instanceof Error ? err.message : String(err);
      ultimoDetalhe = detalheTentativa;
    } finally {
      canvas.removeEventListener('webglcontextcreationerror', onCreationError, false);
    }

    if (gl && !gl.isContextLost()) {
      try {
        return new THREE.WebGLRenderer({
          canvas,
          context: gl,
          antialias: opcao.antialias,
          alpha: opcao.alpha,
          powerPreference: opcao.atributos?.powerPreference ?? 'default',
        });
      } catch (err) {
        detalheTentativa = err instanceof Error ? err.message : String(err);
        ultimoDetalhe = detalheTentativa;
        liberarContextoWebGL(gl);
        continue;
      }
    }

    if (deveInterromperFallbackWebGL(detalheTentativa)) {
      break;
    }
  }

  const motivo = classificarFalhaWebGL(ultimoDetalhe, possuiWebGL2Global);
  throw new ErroInicializacaoWebGL(montarDiagnosticoFalhaWebGL(motivo, ultimoDetalhe));
}

interface UniformsTerreno {
  uMapaDebug: { value: THREE.DataTexture };
  uUsarDebug: { value: number };
  uTamanhoMapa: { value: number };
  uLodDistante: { value: number };
  uNumZonasChuva: { value: number };
  uZonasChuva: { value: THREE.Vector4[] };
}

function criarMaterialTerreno(
  atlas: THREE.CanvasTexture,
  bumpMap: THREE.CanvasTexture,
  mapaDebug: THREE.DataTexture,
  tamanhoMapa: number,
): { material: THREE.MeshStandardMaterial; uniforms: UniformsTerreno } {
  const uniforms: UniformsTerreno = {
    uMapaDebug: { value: mapaDebug },
    uUsarDebug: { value: 0 },
    uTamanhoMapa: { value: tamanhoMapa },
    uLodDistante: { value: 0 },
    uNumZonasChuva: { value: 0 },
    uZonasChuva: {
      value: Array.from({ length: MAX_ZONAS_CHUVA }, () => new THREE.Vector4(0, 0, 0, 0)),
    },
  };

  const material = new THREE.MeshStandardMaterial({
    map: atlas,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });
  void bumpMap;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMapaDebug = uniforms.uMapaDebug;
    shader.uniforms.uUsarDebug = uniforms.uUsarDebug;
    shader.uniforms.uTamanhoMapa = uniforms.uTamanhoMapa;
    shader.uniforms.uLodDistante = uniforms.uLodDistante;
    shader.uniforms.uNumZonasChuva = uniforms.uNumZonasChuva;
    shader.uniforms.uZonasChuva = uniforms.uZonasChuva;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        varying vec2 vWorldXZ;
        varying float vNormalY;
        attribute vec2 aTransLocal;
        attribute float aTransTopo;
        attribute float aTransLados;
        attribute vec4 aTransViz0;
        attribute vec4 aTransViz1;
        attribute vec4 aTransViz2;
        attribute vec4 aTransViz3;
        varying vec2 vTransLocal;
        varying float vTransTopo;
        varying float vTransLados;
        varying vec4 vTransViz[4];
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wpTerreno = modelMatrix * vec4(transformed, 1.0);
        vWorldXZ = wpTerreno.xz;
        vNormalY = normal.y;
        vTransLocal = aTransLocal;
        vTransTopo = aTransTopo;
        vTransLados = aTransLados;
        vTransViz[0] = aTransViz0;
        vTransViz[1] = aTransViz1;
        vTransViz[2] = aTransViz2;
        vTransViz[3] = aTransViz3;
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uMapaDebug;
        uniform float uUsarDebug;
        uniform float uTamanhoMapa;
        uniform float uLodDistante;
        uniform float uNumZonasChuva;
        uniform vec4 uZonasChuva[4];
        varying vec2 vWorldXZ;
        varying float vNormalY;
        varying vec2 vTransLocal;
        varying float vTransTopo;
        varying float vTransLados;
        varying vec4 vTransViz[4];

        `,
      )
      .replace(
        '#include <map_pars_fragment>',
        `#include <map_pars_fragment>
        float hashTransicao(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        // Amostra a textura do vizinho na mesma posição local do tile (mantém o padrão pixel-art alinhado)
        vec3 amostrarVizinhoTransicao(vec4 rect, vec2 loc) {
          vec2 uvN = vec2(mix(rect.x, rect.z, loc.x), mix(rect.w, rect.y, loc.y));
          return texture2D(map, uvN).rgb;
        }
        `,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          // Em zoom muito distante, suaviza levemente para a cor média do mapa
          if (uLodDistante > 0.01 && vNormalY > 0.2 && uUsarDebug < 0.5) {
            vec2 uvLod = clamp((vWorldXZ + uTamanhoMapa * 0.5) / uTamanhoMapa, 0.0, 1.0);
            vec3 corLod = pow(texture2D(uMapaDebug, uvLod).rgb, vec3(2.2));
            sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, corLod, uLodDistante * 0.55);
          }
          diffuseColor *= sampledDiffuseColor;
        #endif
        // Transição suave (faixa de 2 tiles) entre terrenos/biomas vizinhos diferentes:
        // manchas pixel-art da textura do vizinho invadem o tile, mais densas junto à borda.
        #ifdef USE_MAP
        if (vTransTopo > 0.5 && vTransLados > 0.5 && uUsarDebug < 0.5) {
          vec2 loc = clamp(vTransLocal, 0.0, 1.0);
          vec2 pix = floor(loc * 16.0);
          float ruidoPix = hashTransicao(pix + floor(vWorldXZ - loc) * 16.0);
          float melhorPeso = -1.0;
          int melhorLado = -1;
          for (int k = 0; k < 4; k++) {
            float bit = pow(2.0, float(k));
            if (mod(floor(vTransLados / bit), 2.0) < 0.5) continue;
            float d = k == 0 ? loc.y : (k == 1 ? 1.0 - loc.x : (k == 2 ? 1.0 - loc.y : loc.x));
            float peso = 0.66 - 0.46 * d;
            // leve irregularidade orgânica na fronteira das manchas
            peso += (hashTransicao(pix * 1.7 + float(k) * 5.3 + floor(vWorldXZ - loc) * 3.1) - 0.5) * 0.16;
            if (peso > melhorPeso) {
              melhorPeso = peso;
              melhorLado = k;
            }
          }
          if (melhorLado >= 0 && ruidoPix < melhorPeso) {
            vec4 rect = vTransViz[0];
            if (melhorLado == 1) rect = vTransViz[1];
            else if (melhorLado == 2) rect = vTransViz[2];
            else if (melhorLado == 3) rect = vTransViz[3];
            diffuseColor.rgb = amostrarVizinhoTransicao(rect, loc);
          }
        }
        #endif
        if (uUsarDebug < 0.5 && uNumZonasChuva > 0.5) {
          float maskChuva = 0.0;
          for (int k = 0; k < 4; k++) {
            if (float(k) < uNumZonasChuva && uZonasChuva[k].z > 0.5) {
              float d = distance(vWorldXZ, uZonasChuva[k].xy);
              float m = smoothstep(uZonasChuva[k].z, uZonasChuva[k].z * 0.78, d) * uZonasChuva[k].w;
              maskChuva = max(maskChuva, m);
            }
          }
          if (maskChuva > 0.005) {
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.68, 0.75, 0.85), maskChuva * 0.65);
          }
        }
        if (uUsarDebug > 0.5) {
          vec2 uvDbg = clamp((vWorldXZ + uTamanhoMapa * 0.5) / uTamanhoMapa, 0.0, 1.0);
          vec3 dbgLin = pow(texture2D(uMapaDebug, uvDbg).rgb, vec3(2.2));
          if (vNormalY < 0.2) dbgLin *= 0.76;
          diffuseColor.rgb = mix(diffuseColor.rgb, dbgLin, uUsarDebug);
        }
        `,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #if defined( USE_COLOR_ALPHA )
          diffuseColor *= vColor;
        #elif defined( USE_COLOR )
          float aoProxy = clamp(dot(vColor.rgb, vec3(0.3333)) * 0.48 + 0.56, 0.55, 1.05);
          diffuseColor.rgb *= mix(vColor.rgb, vec3(aoProxy), uUsarDebug);
        #endif
        `,
      );
  };
  material.customProgramCacheKey = () => 'terreno-atlas-debug-transicao-v4';
  return { material, uniforms };
}

function criarDestaqueTile(): THREE.LineSegments {
  const r = 0.51;
  // 8 segmentos de borda acompanhando os 4 cantos + 4 pontos médios do tile
  const verts = new Float32Array([
    -r, 0, -r,  0, 0, -r,
     0, 0, -r,  r, 0, -r,
     r, 0, -r,  r, 0,  0,
     r, 0,  0,  r, 0,  r,
     r, 0,  r,  0, 0,  r,
     0, 0,  r, -r, 0,  r,
    -r, 0,  r, -r, 0,  0,
    -r, 0,  0, -r, 0, -r,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const mat = new THREE.LineBasicMaterial({
    color: '#f7cf78',
    transparent: true,
    opacity: 0.95,
    depthTest: true,
  });
  const seg = new THREE.LineSegments(geo, mat);
  seg.visible = false;
  seg.frustumCulled = false;
  seg.renderOrder = 6;
  return seg;
}

export class EngineIlha {
  readonly isSoftwareGl: boolean;
  readonly cameraCtrl: ControladorCameraIsometrica;
  readonly cameraFP: ControladorPrimeiraPessoa;

  private readonly container: HTMLElement;
  private readonly callbacks: CallbacksEngine;
  private callbacksFP: CallbacksPrimeiraPessoaEngine | null = null;
  private readonly frenteFPTemp = new THREE.Vector3();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly ceu: ControladorCeuELuz;
  private readonly atlas: THREE.CanvasTexture;
  private readonly atlasBump: THREE.CanvasTexture;
  private readonly grupoTerreno = new THREE.Group();
  private readonly grupoAgua = new THREE.Group();
  private readonly props: GerenciadorProps;
  private readonly colisaoProps = new ColisaoProps3D();
  private readonly coberturaGrama: CoberturaGrama;
  private readonly recursosChao: RecursosChao;
  private readonly vila = new VilaHexagonal();
  private readonly outraVila = new VilaHexagonal();
  private outraVilaConstruida = false;
  private outraVilaInfo: { mundoX: number; mundoZ: number; nome: string } | null = null;
  private areaMissaoAtiva: AreaMapaMissao | null = null;
  private readonly grupoItemPerdido = new THREE.Group();
  private itemPerdidoAtivo: { sx: number; y: number; sz: number; nome: string } | null = null;
  private spawnMissaoPendente: {
    missaoId: string;
    tipo: TipoCriatura;
    quantidade: number;
    mundoX: number;
    mundoZ: number;
    spawnado: boolean;
  } | null = null;
  private readonly acampamento = new AcampamentoInicial();
  private readonly construcao = new SistemaConstrucao();
  private readonly fornos = new GerenciadorFornos();
  private readonly forjas = new GerenciadorForjas();
  private readonly nodosColeta = new GerenciadorNodosColeta();
  private readonly armaFP: ArmaPrimeiraPessoa;
  /** Tocha Improvisada na mão esquerda (independente da arma da mão direita). */
  private tochaFP: TochaPrimeiraPessoa | null = null;
  private tochaMaoEsquerdaAtiva = false;
  private readonly luzTochaMundo = new THREE.PointLight(0xff9a40, 0, 18, 1.15);
  private armaEquipadaAtual: TipoItemId | null = null;
  /** Buff da Sopa de Cogumelo Roxa ativo (metade da energia em trabalhos de madeira/pedra). */
  private buffSopaRoxaAtivo = false;
  private ultimoDanoEspinhosMs = -1e9;
  private ultimoAlvoMiraChave = 'nenhum';
  private ultimoCheckMiraMs = 0;
  private ultimaPosFPArmaX = NaN;
  private ultimaPosFPTochaX = NaN;
  private ultimaPosFPTochaZ = NaN;
  private ultimaPosFPArmaZ = NaN;
  private readonly criaturas = new GerenciadorCriaturas();
  private readonly projeteis = new SistemaProjeteisEImpactos();
  private readonly tmpOrigCombate = new THREE.Vector3();
  private readonly tmpDirCombate = new THREE.Vector3();
  private readonly raycasterInteracao = new THREE.Raycaster();
  private readonly ndcInteracao = new THREE.Vector2();
  private ultimoCompConstrucao = -1;
  private ultimaAncoraConstrucao = false;
  private ultimoModoConstrucao: ModoConstrucao = 'parede';
  private ultimoCustoConstrucao = -1;
  private jogadorMorto = false;
  private inputBloqueadoUI = false;
  private ultimoSpawnTile: [number, number] | null = null;
  private readonly particulas: SistemaParticulas;
  private readonly chuva: SistemaChuva;
  private readonly neblinaPantano: NeblinaPantano;
  private posProc: PipelinePosProcessamento | null = null;
  private readonly destaqueHover: THREE.LineSegments;
  private readonly destaqueFixo: THREE.LineSegments;
  private readonly auxGeoDestaque = criarGeometriaTopTileVazia();
  private modoJogo = false;

  private mapaDebugTex: THREE.DataTexture;
  private mapaDebugBuf: Uint8Array;
  private mapaMetaTex: THREE.DataTexture;
  private readonly matTerreno: THREE.MeshStandardMaterial;
  private readonly uniformsTerreno: UniformsTerreno;
  private readonly matAgua: THREE.ShaderMaterial;
  private readonly uniformsAgua: UniformsAgua;
  private oceanoInfinito: THREE.Mesh;
  private readonly streaming: StreamingMundo;
  private origemJanelaX = 0;
  private origemJanelaZ = 0;
  private offsetCenaX = 0;
  private offsetCenaZ = 0;
  private raioRenderAtual = 10;
  private readonly fwdTempStreaming = new THREE.Vector3();

  private mapaAtual: ResultadoGeracaoWorker | null = null;
  private mapaVersao = 0;
  private readonly cantosMundoTemp: Array<[number, number]> = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  private modo: ModoVisualizacao = ModoVisualizacao.TilesFinais;
  private qualidade: QualidadeGrafica = 'media';
  private hora = HORA_INICIAL_JOGO;
  private horaTotalJogo = HORA_INICIAL_JOGO;
  /** Horas de jogo decorridas desde o início do mundo (ciclo automático + sono + saltos de tempo). */
  private horasDecorridasMundo = 0;
  private cicloAutomatico = false;
  private reduzMovimento = false;
  private ventoX = Math.cos((38 * Math.PI) / 180);
  private ventoZ = Math.sin((38 * Math.PI) / 180);
  private tileFixo: [number, number] | null = null;
  private ultimoHoverKey = -1;

  private destruido = false;
  private contextoPerdido = false;
  private frameId = 0;
  private tempoAnteriorMs = 0;
  private tempoAcumulado = 0;
  private framesJanela = 0;
  private inicioJanelaFps = 0;
  private ultimoSyncHoraMs = 0;
  private ultimoSyncAudioMs = 0;
  private proxAtaquePermitidoMs = 0;
  private estadoArco: EstadoTensaoArco = criarEstadoTensaoArco();
  private ultimaTensaoArcoEmitida = 0;
  private ultimoVisChunkX = Number.NaN;
  private ultimoVisChunkZ = Number.NaN;
  private ultimoVisChunkEmFP = false;
  private ultimoMinimapMs = 0;
  private ultimoMinimapX = Number.NaN;
  private ultimoMinimapZ = Number.NaN;
  private ultimoMinimapVersao = -1;
  private ultimoMinimapYaw = Number.NaN;
  private readonly resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: CallbacksEngine) {
    this.container = container;
    this.callbacks = callbacks;
    this.reduzMovimento =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

    const largura = Math.max(1, container.clientWidth || window.innerWidth);
    const altura = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = criarWebGLRendererSeguro();
    try {
      this.isSoftwareGl = detectarSoftwareWebGLPorContexto(this.renderer.getContext());
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.02;
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.setSize(largura, altura);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      container.appendChild(this.renderer.domElement);
    } catch (err) {
      const gl = this.renderer.getContext();
      this.renderer.dispose();
      liberarContextoWebGL(gl);
      throw err;
    }

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);

    this.scene = new THREE.Scene();

    // Ambiente PBR procedural (RoomEnvironment) em todos os dispositivos
    this.gerarAmbientePBR();

    this.ceu = new ControladorCeuELuz(this.scene);

    // Texturas placeholder 1×1 até o primeiro mapa chegar do Web Worker
    this.mapaDebugBuf = new Uint8Array([20, 56, 92, 255]);
    this.mapaDebugTex = new THREE.DataTexture(this.mapaDebugBuf, 1, 1, THREE.RGBAFormat);
    this.mapaDebugTex.needsUpdate = true;

    this.mapaMetaTex = new THREE.DataTexture(new Uint8Array([0, 255, 0, 0]), 1, 1, THREE.RGBAFormat);
    this.mapaMetaTex.magFilter = THREE.NearestFilter;
    this.mapaMetaTex.minFilter = THREE.NearestFilter;
    this.mapaMetaTex.needsUpdate = true;

    const atlasRes = criarAtlasTexturas(this.renderer.capabilities.getMaxAnisotropy());
    this.atlas = atlasRes.map;
    this.atlasBump = atlasRes.bumpMap;
    const terreno = criarMaterialTerreno(this.atlas, this.atlasBump, this.mapaDebugTex, 256);
    this.matTerreno = terreno.material;
    this.uniformsTerreno = terreno.uniforms;

    const agua = criarMaterialAgua(this.mapaDebugTex, 256);
    this.matAgua = agua.material;
    this.uniformsAgua = agua.uniforms;

    this.oceanoInfinito = criarOceanoInfinito(256, this.matAgua);
    this.scene.add(this.oceanoInfinito);
    this.scene.add(this.grupoTerreno);
    this.scene.add(this.grupoAgua);

    this.props = new GerenciadorProps();
    this.scene.add(this.props.grupo);

    this.streaming = new StreamingMundo(
      this.matTerreno,
      this.matAgua,
      (lotes, sombras) => this.props.criarGrupoPropsChunk(lotes, sombras),
      {
        criarGramaChunk: (chave, dados, seedNum, ox, oz, nivelMar, tamanhoPlanicies, lotesProps) =>
          this.coberturaGrama.criarMeshChunkStreaming(chave, dados, seedNum, ox, oz, nivelMar, tamanhoPlanicies, lotesProps),
        criarRecursosChunk: (chave, dados, lotesProps, ox, oz, seedNum, nivelMar, tamanhoPlanicies) =>
          this.recursosChao.criarGrupoRecursosChunk(chave, dados, lotesProps, ox, oz, seedNum, nivelMar, tamanhoPlanicies),
        aoCarregarPropsChunk: (chave, lotes, ox, oz, grupoProps) => {
          this.colisaoProps.registrarChunk(chave, lotes, ox, oz);
          if (grupoProps) {
            this.nodosColeta.registrarChunk(chave, lotes, grupoProps, this.horaTotalJogo, ox, oz);
          }
        },
        aoRemoverChunk: (chave) => {
          this.colisaoProps.removerGrupo(chave);
          this.nodosColeta.removerChunk(chave);
          this.coberturaGrama.removerChunk(chave);
          this.recursosChao.removerChunk(chave);
        },
      },
    );
    this.scene.add(this.streaming.grupo);

    this.coberturaGrama = new CoberturaGrama();
    this.scene.add(this.coberturaGrama.grupo);

    this.recursosChao = new RecursosChao();
    this.scene.add(this.recursosChao.grupo);

    this.scene.add(this.vila.grupo);
    this.scene.add(this.outraVila.grupo);
    this.grupoItemPerdido.visible = false;
    this.scene.add(this.grupoItemPerdido);
    this.scene.add(this.acampamento.grupo);
    this.scene.add(this.construcao.grupo);
    this.scene.add(this.fornos.grupo);
    this.scene.add(this.forjas.grupo);
    this.scene.add(this.criaturas.grupo);
    this.scene.add(this.projeteis.grupo);
    this.armaFP = new ArmaPrimeiraPessoa(largura, altura);
    this.tochaFP = new TochaPrimeiraPessoa(this.armaFP.cena);
    this.luzTochaMundo.visible = false;
    this.scene.add(this.luzTochaMundo);

    this.neblinaPantano = new NeblinaPantano(256, this.mapaMetaTex);
    this.scene.add(this.neblinaPantano.mesh);

    this.particulas = new SistemaParticulas(256, this.mapaMetaTex, 380);
    this.scene.add(this.particulas.pontos);

    this.chuva = new SistemaChuva(256, this.mapaMetaTex, 1800);
    this.scene.add(this.chuva.pontos);
    this.scene.add(this.chuva.linhas);

    this.destaqueHover = criarDestaqueTile();
    this.destaqueFixo = criarDestaqueTile();
    (this.destaqueFixo.material as THREE.LineBasicMaterial).color.set('#ffffff');
    this.scene.add(this.destaqueHover);
    this.scene.add(this.destaqueFixo);

    this.cameraCtrl = new ControladorCameraIsometrica(
      this.renderer.domElement,
      largura,
      altura,
      {
        onHoverTile: (gx, gz) => this.tratarHover(gx, gz),
        onCliqueTile: (gx, gz) => this.tratarClique(gx, gz),
        onAvaliarAlturaGlobal: (wx, wz) =>
          this.streaming.obterElevacaoInterpoladaGlobal(wx - this.offsetCenaX, wz - this.offsetCenaZ),
      },
    );

    this.cameraFP = new ControladorPrimeiraPessoa(
      this.renderer.domElement,
      largura,
      altura,
      {
        onHoverTile: (gx, gz) => this.tratarHover(gx, gz),
        onCliqueTile: (gx, gz) => this.tratarClique(gx, gz),
        onTentarCruzarTile: (nx, nz, ox, oz) =>
          this.callbacksFP?.onTentarCruzarTile(nx, nz, ox, oz) ?? true,
        onObterInfoTerreno: (gx, gz) =>
          this.callbacksFP?.onObterInfoTerreno(gx, gz) ?? {
            naAgua: false,
            naPonte: false,
            naJangada: false,
            lentoFloresta: false,
            lentoSubida: false,
          },
        onPointerLockChange: (ativo) => this.callbacksFP?.onPointerLockChange(ativo),
        onQuedaComDano: (alturaTiles, dano, zeraEnergia) => this.callbacks.onQuedaComDano?.(alturaTiles, dano, zeraEnergia),
        onAvaliarAlturaGlobal: (wx, wz) =>
          this.streaming.obterElevacaoInterpoladaGlobal(wx - this.offsetCenaX, wz - this.offsetCenaZ),
        onAmostraBordaGlobal: (gx, gz) =>
          this.streaming.obterAmostraBordaGlobal(gx + this.origemJanelaX, gz + this.origemJanelaZ),
        onResolverColisao3D: (x, z, footY, alturaJogador, raioJogador) =>
          this.colisaoProps.resolverColisaoHorizontal(x, z, footY, alturaJogador, raioJogador),
        onObterTopoObjeto3D: (x, z, footY, raioJogador) =>
          this.colisaoProps.obterTopoSobPonto(x, z, footY, raioJogador),
        onConsultarEscadaParede: (x, footY, z, dirFrenteX, dirFrenteZ) =>
          this.construcao.consultarEscadaParaSubida(x, footY, z, dirFrenteX, dirFrenteZ),
        onEnergiaChange: (energia) => this.callbacksFP?.onEnergiaChange?.(energia),
        onBotaoDireito: () => {
          this.cancelarArcoAtivo();
          this.callbacks.onBotaoDireito?.();
        },
        onCliqueEsquerdoEspecial: (clientX, clientY, usarCentro) =>
          this.tratarCliqueEsquerdoEspecial(clientX, clientY, usarCentro),
        onBotaoEsquerdoSolto: () => this.tratarSolturaArco(),
        onAtingirLimiteMundo: () => this.callbacks.onAtingirLimiteMundo?.(),
      },
    );

    this.definirQualidade('media');

    this.resizeObserver = new ResizeObserver(() => this.redimensionar());
    this.resizeObserver.observe(container);

    this.tempoAnteriorMs = performance.now();
    this.inicioJanelaFps = this.tempoAnteriorMs;
    this.iniciarLoop();
  }

  private gerarAmbientePBR(): void {
    if (this.renderer.getContext().isContextLost()) return;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const novoEnvRT = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    if (this.envRT) {
      this.envRT.dispose();
    }
    this.envRT = novoEnvRT;
    this.scene.environment = novoEnvRT.texture;
  }

  private garantirPosProc(camera: THREE.Camera): PipelinePosProcessamento {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    if (!this.posProc) {
      this.posProc = new PipelinePosProcessamento(this.renderer, this.scene, camera, w, h);
      this.posProc.configurarQualidade(this.qualidade);
    } else {
      this.posProc.definirCamera(camera);
    }
    return this.posProc;
  }

  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextoPerdido = true;
    this.callbacks.onContextoPerdido(true);
  };

  private readonly onContextRestored = () => {
    if (this.destruido) return;
    this.contextoPerdido = false;
    this.atlas.needsUpdate = true;
    this.atlasBump.needsUpdate = true;
    this.mapaDebugTex.needsUpdate = true;
    this.mapaMetaTex.needsUpdate = true;
    this.gerarAmbientePBR();
    this.callbacks.onContextoPerdido(false);
    this.agendarProximoFrame();
  };

  private montarInfoTile(gx: number, gz: number): InfoTileInspecionado | null {
    const m = this.mapaAtual;
    if (!m || gx < 0 || gz < 0 || gx >= m.tamanho || gz >= m.tamanho) {
      if (m) {
        return this.streaming.obterInfoTileGlobal(gx + this.origemJanelaX, gz + this.origemJanelaZ);
      }
      return null;
    }
    const i = gz * m.tamanho + gx;
    const tDef = LISTA_TILES[m.tile[i]];
    const bDef = LISTA_BIOMAS[m.bioma[i]];
    return {
      x: gx,
      y: gz,
      tileId: tDef.id,
      tileNome: tDef.nome,
      tileCor: tDef.cor,
      andavel: tDef.andavel,
      ehAgua: Boolean(tDef.ehAgua || m.tipoAgua[i] !== 0),
      biomaId: bDef.id,
      biomaNome: m.tipoAgua[i] === 1 ? 'Oceano' : bDef.nome,
      biomaCor: m.tipoAgua[i] === 1 ? tDef.cor : bDef.corMapa,
      altitude: m.altitude[i],
      lajes: m.lajes[i],
      elevacao: m.elevacao[i],
      inclinacao: m.inclinacao[i],
      temperatura: m.temperatura[i],
      umidade: m.umidade[i],
      vegetacao: m.vegetacao[i],
      fertilidade: m.fertilidade[i],
      pedregosidade: m.pedregosidade[i],
      fluxo: m.fluxo[i],
    };
  }

  private posicionarDestaque(mesh: THREE.LineSegments, gx: number, gz: number): void {
    const m = this.mapaAtual;
    if (!m || gx < 0 || gz < 0 || gx >= m.tamanho || gz >= m.tamanho) {
      mesh.visible = false;
      return;
    }
    const metade = m.tamanho * 0.5;
    const cob =
      this.modo === ModoVisualizacao.TilesFinais && (this.modoJogo || this.cameraCtrl.zoomAtual >= 0.56)
        ? alturaCoberturaGramaTile(m, gx, gz)
        : 0;
    const offset = cob > 0 ? cob + 0.04 : 0.05;
    const g = obterGeometriaTopTileMapa(m, gx, gz, this.auxGeoDestaque);
    const yNW = Math.max(ALTURA_AGUA_MAR, g.yNW) + offset;
    const ySW = Math.max(ALTURA_AGUA_MAR, g.ySW) + offset;
    const ySE = Math.max(ALTURA_AGUA_MAR, g.ySE) + offset;
    const yNE = Math.max(ALTURA_AGUA_MAR, g.yNE) + offset;
    const midN = Math.max(ALTURA_AGUA_MAR, g.midN) + offset;
    const midW = Math.max(ALTURA_AGUA_MAR, g.midW) + offset;
    const midS = Math.max(ALTURA_AGUA_MAR, g.midS) + offset;
    const midE = Math.max(ALTURA_AGUA_MAR, g.midE) + offset;

    const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setY(0, yNW); posAttr.setY(1, midN);
    posAttr.setY(2, midN); posAttr.setY(3, yNE);
    posAttr.setY(4, yNE); posAttr.setY(5, midE);
    posAttr.setY(6, midE); posAttr.setY(7, ySE);
    posAttr.setY(8, ySE); posAttr.setY(9, midS);
    posAttr.setY(10, midS); posAttr.setY(11, ySW);
    posAttr.setY(12, ySW); posAttr.setY(13, midW);
    posAttr.setY(14, midW); posAttr.setY(15, yNW);
    posAttr.needsUpdate = true;

    mesh.position.set(gx - metade + 0.5, 0, gz - metade + 0.5);
    mesh.visible = true;
  }

  private tratarHover(gx: number, gz: number): void {
    const key = gx < 0 ? -1 : gz * 2048 + gx;
    if (key === this.ultimoHoverKey) return;
    this.ultimoHoverKey = key;
    this.posicionarDestaque(this.destaqueHover, gx, gz);
    this.callbacks.onHoverTile(this.montarInfoTile(gx, gz));
  }

  private tratarClique(gx: number, gz: number): void {
    if (gx < 0) {
      this.limparSelecao();
      return;
    }
    if (!this.modoJogo) {
      this.tileFixo = [gx, gz];
      this.posicionarDestaque(this.destaqueFixo, gx, gz);
    }
    this.callbacks.onCliqueTile(this.montarInfoTile(gx, gz));
  }

  limparSelecao(): void {
    this.tileFixo = null;
    this.destaqueFixo.visible = false;
    this.callbacks.onCliqueTile(null);
  }

  private limparGrupo(grupo: THREE.Group): void {
    while (grupo.children.length > 0) {
      const obj = grupo.children[grupo.children.length - 1];
      grupo.remove(obj);
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    }
  }

  /** Carrega na GPU os chunks 32×32, água, props e texturas retornados pelo Web Worker. */
  carregarMapa(resultado: ResultadoGeracaoWorker, centralizarCamera = true): void {
    this.mapaAtual = resultado;
    this.mapaVersao++;
    this.tileFixo = null;
    this.destaqueFixo.visible = false;
    this.destaqueHover.visible = false;
    this.ultimoHoverKey = -1;

    const tam = resultado.tamanho;
    const metade = tam * 0.5;
    const origX = resultado.origemX ?? 0;
    const origZ = resultado.origemZ ?? 0;
    this.origemJanelaX = origX;
    this.origemJanelaZ = origZ;
    const offsetCenaX = -origX - metade;
    const offsetCenaZ = -origZ - metade;
    this.offsetCenaX = offsetCenaX;
    this.offsetCenaZ = offsetCenaZ;
    const rad = (resultado.parametros.direcaoVento * Math.PI) / 180;
    this.ventoX = Math.cos(rad);
    this.ventoZ = Math.sin(rad);

    // Recria textura de metadados para partículas e névoa do pântano
    this.mapaMetaTex.dispose();
    this.mapaMetaTex = new THREE.DataTexture(resultado.metaShaderRgba, tam, tam, THREE.RGBAFormat);
    this.mapaMetaTex.magFilter = THREE.NearestFilter;
    this.mapaMetaTex.minFilter = THREE.NearestFilter;
    this.mapaMetaTex.needsUpdate = true;

    // Recria textura de cores de depuração / LOD
    this.mapaDebugTex.dispose();
    this.mapaDebugBuf = new Uint8Array(tam * tam * 4);
    this.mapaDebugTex = new THREE.DataTexture(this.mapaDebugBuf, tam, tam, THREE.RGBAFormat);
    this.mapaDebugTex.magFilter = THREE.NearestFilter;
    this.mapaDebugTex.minFilter = THREE.LinearFilter;
    this.uniformsTerreno.uMapaDebug.value = this.mapaDebugTex;
    this.uniformsTerreno.uTamanhoMapa.value = tam;
    this.uniformsAgua.uMapaDebug.value = this.mapaDebugTex;
    this.uniformsAgua.uTamanhoMapa.value = tam;
    this.atualizarTexturaDebug();

    // Reconstrói oceano infinito amplo e centralizado sob a câmera ao longo da exploração
    this.scene.remove(this.oceanoInfinito);
    this.oceanoInfinito.geometry.dispose();
    this.oceanoInfinito = criarOceanoInfinito(Math.max(tam, 1600), this.matAgua);
    this.scene.add(this.oceanoInfinito);

    // Alinha grupos da janela central ao espaço de cena (chunks usam coordenadas globais de mundo)
    this.grupoTerreno.position.set(offsetCenaX, 0, offsetCenaZ);
    this.grupoAgua.position.set(offsetCenaX, 0, offsetCenaZ);

    // Monta malhas dos chunks 16×16 de terreno com bounding box em coordenadas globais
    this.limparGrupo(this.grupoTerreno);
    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    for (const c of resultado.chunksTerreno) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(c.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(c.normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(c.uvs, 2));
      geo.setAttribute('color', new THREE.BufferAttribute(c.colors, 3));
      anexarAtributosTransicao(geo, c);
      geo.setIndex(new THREE.BufferAttribute(c.indices, 1));

      const x0 = c.cx * TAMANHO_CHUNK;
      const z0 = c.cz * TAMANHO_CHUNK;
      geo.boundingBox = new THREE.Box3(
        new THREE.Vector3(x0, c.minY, z0),
        new THREE.Vector3(x0 + TAMANHO_CHUNK, c.maxY, z0 + TAMANHO_CHUNK),
      );
      geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());

      const mesh = new THREE.Mesh(geo, this.matTerreno);
      mesh.castShadow = usarSombras;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      mesh.userData.cx = x0 + TAMANHO_CHUNK * 0.5 + offsetCenaX;
      mesh.userData.cz = z0 + TAMANHO_CHUNK * 0.5 + offsetCenaZ;
      this.grupoTerreno.add(mesh);
    }

    // Monta malhas dos chunks 16×16 de água em coordenadas globais
    this.limparGrupo(this.grupoAgua);
    for (const w of resultado.chunksAgua) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(w.positions, 3));
      geo.setAttribute('aTipo', new THREE.BufferAttribute(w.tipos, 1));
      geo.setAttribute('aProfundidade', new THREE.BufferAttribute(w.profundidades, 1));
      geo.setAttribute('aFluxo', new THREE.BufferAttribute(w.fluxos, 2));
      geo.setAttribute('aEspuma', new THREE.BufferAttribute(w.espumas, 1));
      geo.setIndex(new THREE.BufferAttribute(w.indices, 1));

      const x0 = w.cx * TAMANHO_CHUNK;
      const z0 = w.cz * TAMANHO_CHUNK;
      geo.boundingBox = new THREE.Box3(
        new THREE.Vector3(x0, w.minY - 0.2, z0),
        new THREE.Vector3(x0 + TAMANHO_CHUNK, w.maxY + 0.2, z0 + TAMANHO_CHUNK),
      );
      geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());

      const mesh = new THREE.Mesh(geo, this.matAgua);
      mesh.renderOrder = 1;
      mesh.frustumCulled = true;
      mesh.userData.cx = x0 + TAMANHO_CHUNK * 0.5 + offsetCenaX;
      mesh.userData.cz = z0 + TAMANHO_CHUNK * 0.5 + offsetCenaZ;
      this.grupoAgua.add(mesh);
    }

    // Ajusta lotes de props da janela central para o espaço de cena
    const lotesCena = resultado.lotesProps.map((lp) => {
      const copia = new Float32Array(lp.dados.length);
      for (let i = 0; i < lp.dados.length; i += 9) {
        copia[i] = lp.dados[i] + offsetCenaX;
        copia[i + 1] = lp.dados[i + 1];
        copia[i + 2] = lp.dados[i + 2] + offsetCenaZ;
        copia[i + 3] = lp.dados[i + 3];
        copia[i + 4] = lp.dados[i + 4];
        copia[i + 5] = lp.dados[i + 5];
        copia[i + 6] = lp.dados[i + 6];
        copia[i + 7] = lp.dados[i + 7];
        copia[i + 8] = lp.dados[i + 8];
      }
      return { tipo: lp.tipo, quantidade: lp.quantidade, dados: copia };
    });




    const cxMinJanela = Math.round(origX / TAMANHO_CHUNK);
    const czMinJanela = Math.round(origZ / TAMANHO_CHUNK);
    const ladoJanela = Math.round(tam / TAMANHO_CHUNK);
    this.streaming.configurarMundo(
      resultado.parametros,
      offsetCenaX,
      offsetCenaZ,
      usarSombras,
      ladoJanela > 0
        ? {
            cxMin: cxMinJanela,
            cxMax: cxMinJanela + ladoJanela - 1,
            czMin: czMinJanela,
            czMax: czMinJanela + ladoJanela - 1,
          }
        : null,
    );

    this.chunksTerrenoJanelaRemovidos.clear();
    this.chunksAguaJanelaRemovidos.clear();
    this.lotesCenaJanela = lotesCena;

    this.colisaoProps.limparTudo();
    this.colisaoProps.definirJanelaInicial(lotesCena);
    this.props.carregarLotes(lotesCena, usarSombras);
    this.nodosColeta.limpar();
    this.nodosColeta.registrarChunk('inicial', lotesCena, this.props.grupo, this.horaTotalJogo);
    this.coberturaGrama.carregarMapa(resultado);
    this.recursosChao.carregarMapa(resultado, lotesCena);
    this.vila.limpar();
    this.outraVila.limpar();
    this.outraVilaConstruida = false;
    this.outraVilaInfo = null;
    this.areaMissaoAtiva = null;
    this.itemPerdidoAtivo = null;
    this.spawnMissaoPendente = null;
    this.grupoItemPerdido.visible = false;
    this.acampamento.limpar();
    this.construcao.limpar();
    this.fornos.limpar();
    this.forjas.limpar();
    this.criaturas.limpar();
    this.projeteis.limpar();

    // Atualiza névoa do pântano, chuva e partículas
    this.neblinaPantano.atualizarTamanho(tam, this.mapaMetaTex);
    this.particulas.atualizarMapa(tam, this.mapaMetaTex);
    this.chuva.atualizarMapa(tam, this.mapaMetaTex);

    // Configura câmeras
    this.cameraCtrl.configurarMapa(tam, resultado.centroIlha, resultado.elevacao, centralizarCamera, resultado);
    this.cameraFP.configurarMapa(tam, resultado);
    this.cameraFP.definirLimitesMundo(
      MUNDO_MIN_X + MARGEM_BLOQUEIO_BORDA + this.offsetCenaX,
      MUNDO_MAX_X - MARGEM_BLOQUEIO_BORDA + this.offsetCenaX,
      MUNDO_MIN_Z + MARGEM_BLOQUEIO_BORDA + this.offsetCenaZ,
      MUNDO_MAX_Z - MARGEM_BLOQUEIO_BORDA + this.offsetCenaZ,
    );
    this.ceu.definirModoPrimeiraPessoa(this.modoJogo, tam);
    if (this.modoJogo) {
      // Neblina sincronizada ao raio de carregamento LOD dos chunks 16×16
      this.uniformsAgua.uFogNear.value = 84.0;
      this.uniformsAgua.uFogFar.value = TAMANHO_CHUNK * Math.max(12, this.raioRenderAtual + 2);
    } else {
      this.uniformsAgua.uFogNear.value = 1900.0;
      this.uniformsAgua.uFogFar.value = 4200.0;
    }

    // Pré-aquecimento de shaders em GPU real (ignorado em software WebGL ou contexto perdido)
    if (!this.isSoftwareGl && !this.contextoPerdido && !this.renderer.getContext().isContextLost()) {
      this.renderer.compile(this.scene, this.modoJogo ? this.cameraFP.camera : this.cameraCtrl.camera);
    }
  }

  /**
   * Preenche um buffer RGBA 16×16 para um chunk global `(cx, cz)` no minimapa dinâmico.
   * Usa `mapaAtual` na janela inicial, depois os chunks carregados/LRU do `StreamingMundo`
   * e, se ainda não gerado, uma prévia macro (marcada como `provisorio: true`).
   */
  preencherChunkMinimapRgba(
    cx: number,
    cz: number,
    outRgba: Uint8ClampedArray,
  ): { ok: boolean; provisorio: boolean } {
    const m = this.mapaAtual;
    if (m) {
      const tam = m.tamanho;
      const baseX = cx * TAMANHO_CHUNK - this.origemJanelaX;
      const baseZ = cz * TAMANHO_CHUNK - this.origemJanelaZ;
      if (baseX >= 0 && baseZ >= 0 && baseX + TAMANHO_CHUNK <= tam && baseZ + TAMANHO_CHUNK <= tam) {
        const tiles = m.tile;
        for (let lz = 0; lz < TAMANHO_CHUNK; lz++) {
          const srcRow = (baseZ + lz) * tam + baseX;
          const dstRow = lz * TAMANHO_CHUNK;
          for (let lx = 0; lx < TAMANHO_CHUNK; lx++) {
            const tIdx = tiles[srcRow + lx] * 3;
            const o4 = (dstRow + lx) * 4;
            outRgba[o4] = TILE_RGB[tIdx];
            outRgba[o4 + 1] = TILE_RGB[tIdx + 1];
            outRgba[o4 + 2] = TILE_RGB[tIdx + 2];
            outRgba[o4 + 3] = 255;
          }
        }
        return { ok: true, provisorio: false };
      }
    }

    const tilesChunk = this.streaming.obterTilesChunkGlobal(cx, cz);
    if (tilesChunk) {
      const total = TAMANHO_CHUNK * TAMANHO_CHUNK;
      for (let i = 0; i < total; i++) {
        const tIdx = tilesChunk[i] * 3;
        const o4 = i * 4;
        outRgba[o4] = TILE_RGB[tIdx];
        outRgba[o4 + 1] = TILE_RGB[tIdx + 1];
        outRgba[o4 + 2] = TILE_RGB[tIdx + 2];
        outRgba[o4 + 3] = 255;
      }
      return { ok: true, provisorio: false };
    }

    const okMacro = this.streaming.preencherRgbaMacroChunk(cx, cz, outRgba);
    return { ok: okMacro, provisorio: true };
  }

  private atualizarTexturaDebug(): void {
    const m = this.mapaAtual;
    if (!m) return;
    // No modo 1 (Tiles finais), preenche com cores médias de tile para o LOD de zoom distante
    preencherMapaCoresModo(m, this.modo, this.mapaDebugBuf);
    this.mapaDebugTex.needsUpdate = true;
    const usarDbg = this.modo === ModoVisualizacao.TilesFinais ? 0 : 1;
    this.uniformsTerreno.uUsarDebug.value = usarDbg;
    this.uniformsAgua.uUsarDebug.value = usarDbg;
  }

  definirModo(modo: ModoVisualizacao): void {
    if (this.modo === modo) return;
    this.modo = modo;
    this.atualizarTexturaDebug();
  }

  definirQualidade(qualidade: QualidadeGrafica): void {
    this.qualidade = qualidade;
    const prMax = qualidade === 'alta' ? 1.5 : 1;
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, prMax);
    this.renderer.setPixelRatio(pr);

    const sombras = !this.isSoftwareGl && qualidade !== 'baixa';
    this.renderer.shadowMap.enabled = sombras;
    this.ceu.sol.castShadow = sombras;
    for (const c of this.grupoTerreno.children) {
      if (c instanceof THREE.Mesh) c.castShadow = sombras;
    }
    this.props.definirSombras(sombras);
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    if (!this.isSoftwareGl && qualidade === 'alta') {
      const cameraAtiva = this.modoJogo ? this.cameraFP.camera : this.cameraCtrl.camera;
      const posProc = this.garantirPosProc(cameraAtiva);
      posProc.configurarQualidade(qualidade);
      posProc.redimensionar(w, h, pr);
    } else if (this.posProc) {
      this.posProc.dispose();
      this.posProc = null;
    }
  }

  definirParametrosStreaming(raioRenderChunks: number, uploadsPorFrame: number): void {
    this.raioRenderAtual = Math.max(4, Math.min(14, Math.round(raioRenderChunks)));
    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    this.streaming.definirParametrosStreaming(this.raioRenderAtual, uploadsPorFrame, usarSombras);
    if (this.modoJogo) {
      this.uniformsAgua.uFogFar.value = TAMANHO_CHUNK * Math.max(12, this.raioRenderAtual + 2);
    }
  }

  obterTelemetriaStreaming(): TelemetriaStreaming {
    return this.streaming.obterTelemetria();
  }

  definirMargemEsquerda(px: number): void {
    this.cameraCtrl.margemEsquerdaPx = px;
  }

  definirHora(hora: number): void {
    this.hora = ((hora % 24) + 24) % 24;
  }

  /** Soma horas de jogo decorridas no mundo (ex.: tempo dormido). */
  adicionarHorasDecorridasMundo(horas: number): void {
    if (Number.isFinite(horas) && horas > 0) this.horasDecorridasMundo += horas;
  }

  /** Define as horas de jogo decorridas no mundo (ex.: ao carregar um save ou começar mundo novo). */
  definirHorasDecorridasMundo(horas: number): void {
    this.horasDecorridasMundo = Number.isFinite(horas) && horas > 0 ? horas : 0;
  }

  obterHorasDecorridasMundo(): number {
    return this.horasDecorridasMundo;
  }

  definirCicloAutomatico(ativo: boolean): void {
    this.cicloAutomatico = ativo;
  }

  definirEdgeScrolling(ativo: boolean): void {
    this.cameraCtrl.edgeScrolling = ativo;
  }

  definirCallbacksPrimeiraPessoa(callbacks: CallbacksPrimeiraPessoaEngine): void {
    this.callbacksFP = callbacks;
  }

  definirPermitirPointerLock(permitir: boolean): void {
    this.cameraFP.definirPermitirPointerLock(permitir);
  }

  sairPointerLock(): void {
    this.cameraFP.sairPointerLock();
  }

  private cancelarArcoAtivo(): void {
    if (!this.estadoArco.puxando && this.ultimaTensaoArcoEmitida <= 0) return;
    this.estadoArco = cancelarPuxadaArco();
    this.armaFP.definirTensaoArco(0);
    if (this.ultimaTensaoArcoEmitida !== 0) {
      this.ultimaTensaoArcoEmitida = 0;
      this.callbacks.onTensaoArcoChange?.(0);
    }
  }

  private tratarSolturaArco(): void {
    if (!this.estadoArco.puxando) return;
    const arma = this.armaEquipadaAtual;
    if (arma !== 'arco_simples' && arma !== 'arco_ferro') {
      this.cancelarArcoAtivo();
      return;
    }
    const defArma = CATALOGO_ITENS[arma];
    const danoBase = 1 + (defArma?.danoBonus ?? 0);
    const paramsArma = obterParametrosAtaqueArma(arma);
    const res = soltarPuxadaArco(this.estadoArco, danoBase);
    this.estadoArco = res.proximo;
    this.armaFP.definirTensaoArco(0);
    if (this.ultimaTensaoArcoEmitida !== 0) {
      this.ultimaTensaoArcoEmitida = 0;
      this.callbacks.onTensaoArcoChange?.(0);
    }
    if (!res.disparou) return;

    if (this.callbacks.onConsumirFlecha && !this.callbacks.onConsumirFlecha()) {
      this.callbacks.onAvisoColeta?.('Sem flechas! Fabrique mais na Mesa de Artesanato.');
      return;
    }
    if (!this.cameraFP.consumirEnergia(paramsArma.custoEnergia)) {
      this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para atirar.');
      return;
    }
    this.proxAtaquePermitidoMs = performance.now() + paramsArma.cooldownSeg * 1000;
    this.armaFP.dispararSolturaArco();
    this.callbacks.onAtaqueArma?.();
    this.cameraFP.camera.getWorldPosition(this.tmpOrigCombate);
    this.cameraFP.camera.getWorldDirection(this.tmpDirCombate);
    this.projeteis.dispararFlecha(
      this.tmpOrigCombate,
      this.tmpDirCombate,
      res.velocidade,
      res.dano,
      arma === 'arco_ferro',
    );
  }

  definirBloqueadoInput(bloqueado: boolean): void {
    this.inputBloqueadoUI = bloqueado;
    if (bloqueado) this.cancelarArcoAtivo();
    this.cameraFP.definirBloqueadoInput(bloqueado);
  }

  definirBauAberto(aberto: boolean): void {
    this.acampamento.definirBauAberto(aberto);
  }

  /** Liga/desliga a Tocha Improvisada acesa na mão esquerda. */
  definirTochaMaoEsquerda(ativa: boolean): void {
    this.tochaMaoEsquerdaAtiva = ativa;
    if (!ativa) {
      this.luzTochaMundo.intensity = 0;
      this.luzTochaMundo.visible = false;
      this.tochaFP?.atualizar(0, false, false, this.armaFP.camera.aspect);
    }
  }

  definirArmaEquipada(itemId: TipoItemId | null): void {
    if (this.armaEquipadaAtual !== itemId) {
      this.cancelarArcoAtivo();
    }
    this.armaEquipadaAtual = itemId;
    this.armaFP.definirArma(itemId);
  }

  definirEnergiaMax(max: number): void {
    this.cameraFP.definirEnergiaMax(max);
  }

  adicionarEnergia(delta: number): void {
    this.cameraFP.adicionarEnergia(delta);
  }

  definirEstadoSonoAnim(frac: number): void {
    this.cameraFP.definirEstadoSonoAnim(frac);
  }

  /** Item selecionado no modo construção (null = nenhum item equipado nos atalhos). */
  private itemModoConstrucao: TipoItemConstrucao | null = null;
  private previewEstacaoGrupo: THREE.Group | null = null;
  private previewEstacaoTipo: TipoEstacaoPosicionavel | null = null;
  private previewEstacaoAlvo: { x: number; y: number; z: number; yaw: number; valido: boolean } | null = null;

  definirModoConstrucao(ativo: boolean, tipo?: TipoItemConstrucao | null): void {
    this.construcao.definirAtivo(ativo);
    this.aplicarItemModoConstrucao(tipo ?? null);
    this.emitirEstadoConstrucao();
  }

  definirTipoConstrucao(tipo: TipoItemConstrucao | null): void {
    this.aplicarItemModoConstrucao(tipo);
    if (this.construcao.ativo && this.mapaAtual) {
      if (tipo === 'escada_madeira_amarrada') {
        this.atualizarPreviewEscadaNaTela(0, 0, true);
      } else {
        const custo = this.construcao.obterCustoAtual();
        const disp = this.callbacks.onVerificarDisponivelConstrucao
          ? this.callbacks.onVerificarDisponivelConstrucao(this.construcao.tipoAtual, custo)
          : true;
        this.construcao.definirPreviewInsuficiente(!disp);
      }
    }
    this.emitirEstadoConstrucao();
  }

  private atualizarPreviewEscadaNaTela(
    clientX: number,
    clientY: number,
    usarCentro: boolean,
  ): void {
    if (usarCentro) {
      this.ndcInteracao.set(0, 0);
    } else {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.ndcInteracao.set(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
      );
    }
    this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
    const temRecurso = this.callbacks.onVerificarDisponivelConstrucao
      ? this.callbacks.onVerificarDisponivelConstrucao('escada_madeira_amarrada', 1)
      : true;
    this.construcao.atualizarPreviewEscadaParede(
      this.raycasterInteracao.ray.origin,
      this.raycasterInteracao.ray.direction,
      [this.grupoTerreno, this.streaming.grupoTerreno],
      (sx, sz) => this.amostrarMundoCriatura(sx, sz)?.altura ?? 0,
      temRecurso,
    );
  }

  private aplicarItemModoConstrucao(tipo: TipoItemConstrucao | null): void {
    this.itemModoConstrucao = tipo;
    const ehBloco = tipo !== null && !ehEstacaoPosicionavel(tipo);
    this.construcao.definirPreviewSuspenso(!ehBloco);
    if (ehBloco) this.construcao.definirTipo(tipo as TipoBlocoConstrucao);
    this.atualizarPreviewEstacao();
    if (this.construcao.ativo && this.mapaAtual && ehBloco) {
      if (tipo === 'escada_madeira_amarrada') {
        this.atualizarPreviewEscadaNaTela(0, 0, true);
      } else {
        const custo = this.construcao.obterCustoAtual();
        const disp = this.callbacks.onVerificarDisponivelConstrucao
          ? this.callbacks.onVerificarDisponivelConstrucao(this.construcao.tipoAtual, custo)
          : true;
        this.construcao.definirPreviewInsuficiente(!disp);
      }
    }
  }

  /** Ponto mirado para posicionar uma estação: tile sob a mira, limitado a ~7 tiles do jogador. */
  private calcularAlvoEstacao(): { x: number; y: number; z: number; yaw: number; valido: boolean } | null {
    if (!this.mapaAtual) return null;
    const metade = this.mapaAtual.tamanho * 0.5;
    const [gx, gz] = this.obterTileConstrucao(0, 0, true);
    let x = gx - metade + 0.5;
    let z = gz - metade + 0.5;
    const px = this.cameraFP.posicao.x;
    const pz = this.cameraFP.posicao.z;
    const dx = x - px;
    const dz = z - pz;
    const dist = Math.hypot(dx, dz);
    const maxDist = 7;
    if (dist > maxDist) {
      x = px + (dx / dist) * maxDist;
      z = pz + (dz / dist) * maxDist;
    } else if (dist < 1.3) {
      this.cameraFP.obterFrenteHorizontal(this.frenteFPTemp);
      x = px + this.frenteFPTemp.x * 2.2;
      z = pz + this.frenteFPTemp.z * 2.2;
    }
    const am = this.amostrarMundoCriatura(x, z);
    const yaw = Math.atan2(px - x, pz - z);
    if (!am) return { x, y: 0, z, yaw, valido: false };
    return { x, y: am.altura, z, yaw, valido: !am.ehAgua };
  }

  private atualizarPreviewEstacao(): void {
    const tipo = this.itemModoConstrucao;
    const mostrar = this.construcao.ativo && tipo !== null && ehEstacaoPosicionavel(tipo) && !!this.mapaAtual;
    if (!mostrar) {
      if (this.previewEstacaoGrupo) this.previewEstacaoGrupo.visible = false;
      this.previewEstacaoAlvo = null;
      return;
    }
    if (!this.previewEstacaoGrupo || this.previewEstacaoTipo !== tipo) {
      if (this.previewEstacaoGrupo) this.scene.remove(this.previewEstacaoGrupo);
      const g = new THREE.Group();
      const dims: Record<TipoEstacaoPosicionavel, [number, number, number]> = {
        mesa_artesanato: [1.6, 1.0, 0.95],
        bancada_culinaria: [1.5, 1.0, 0.9],
        forja_cobre: [1.5, 1.5, 1.5],
        forja_ferro: [1.6, 1.6, 1.6],
        forno_tijolos: [1.3, 1.4, 1.3],
        forno_tijolos_profissional: [1.7, 1.8, 1.7],
      };
      const [w, h, d] = dims[tipo as TipoEstacaoPosicionavel];
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf4c668,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const caixa = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      caixa.position.y = h * 0.5;
      g.add(caixa);
      const borda = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
        new THREE.LineBasicMaterial({ color: 0xf4c668 }),
      );
      borda.position.y = h * 0.5;
      g.add(borda);
      // Marca a frente da estação
      const frente = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.3, 0.06, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xfff1c2 }),
      );
      frente.position.set(0, 0.04, d * 0.5 + 0.12);
      g.add(frente);
      this.scene.add(g);
      this.previewEstacaoGrupo = g;
      this.previewEstacaoTipo = tipo as TipoEstacaoPosicionavel;
    }
    const alvo = this.calcularAlvoEstacao();
    this.previewEstacaoAlvo = alvo;
    const g = this.previewEstacaoGrupo!;
    if (!alvo) {
      g.visible = false;
      return;
    }
    g.visible = true;
    g.position.set(alvo.x, alvo.y, alvo.z);
    g.rotation.y = alvo.yaw;
    const cor = alvo.valido ? 0xf4c668 : 0xef4444;
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | THREE.LineBasicMaterial | undefined;
      if (m && 'color' in m) m.color.setHex(cor);
    });
  }

  /** Posiciona uma estação exatamente no ponto indicado (mesma lógica 3D/colisor da colocação existente). */
  colocarEstacaoEm(
    tipo: TipoEstacaoPosicionavel,
    id: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): void {
    if (tipo === 'forno_tijolos') {
      this.fornos.adicionarForno(id, x, y, z, yaw);
      this.colisaoProps.registrarCilindros(`forno_${id}`, [
        { x, z, yBase: y, altura: 1.5, raio: 0.72 },
      ]);
    } else {
      this.forjas.adicionarForja(id, tipo, x, y, z, yaw);
      this.colisaoProps.registrarCilindros(`forja_${id}`, [
        { x, z, yBase: y, altura: 1.8, raio: 0.92 },
      ]);
    }
  }

  alternarModoConstrucao(): ModoConstrucao {
    const modo = this.construcao.alternarModo();
    if (this.construcao.ativo && this.mapaAtual) {
      const metade = this.mapaAtual.tamanho * 0.5;
      const [gx, gz] = this.obterTileConstrucao(0, 0, true);
      this.construcao.atualizarPreview(
        gx,
        gz,
        metade,
        (sx, sz) => this.amostrarMundoCriatura(sx, sz)?.altura ?? 0,
      );
      const custo = this.construcao.obterCustoAtual();
      const disp = this.callbacks.onVerificarDisponivelConstrucao
        ? this.callbacks.onVerificarDisponivelConstrucao(this.construcao.tipoAtual, custo)
        : true;
      this.construcao.definirPreviewInsuficiente(!disp);
    }
    this.emitirEstadoConstrucao();
    return modo;
  }

  elevarAlturaConstrucao(): number {
    const h = this.construcao.elevarAltura();
    if (this.construcao.ativo && this.mapaAtual) {
      const metade = this.mapaAtual.tamanho * 0.5;
      const [gx, gz] = this.obterTileConstrucao(0, 0, true);
      this.construcao.atualizarPreview(
        gx,
        gz,
        metade,
        (sx, sz) => this.amostrarMundoCriatura(sx, sz)?.altura ?? 0,
      );
      const custo = this.construcao.obterCustoAtual();
      const disp = this.callbacks.onVerificarDisponivelConstrucao
        ? this.callbacks.onVerificarDisponivelConstrucao(this.construcao.tipoAtual, custo)
        : true;
      this.construcao.definirPreviewInsuficiente(!disp);
    }
    this.emitirEstadoConstrucao();
    return h;
  }

  cancelarSelecaoConstrucao(): void {
    this.construcao.cancelarSelecao();
    this.emitirEstadoConstrucao();
  }

  private obterTileConstrucao(
    clientX: number,
    clientY: number,
    usarCentro: boolean,
  ): [number, number] {
    const metade = this.mapaAtual ? this.mapaAtual.tamanho * 0.5 : 0;
    const tile = this.cameraFP.obterTileNaTela(clientX, clientY, usarCentro);
    if (tile) return tile;
    this.cameraFP.obterFrenteHorizontal(this.frenteFPTemp);
    return [
      Math.floor(this.cameraFP.posicao.x + this.frenteFPTemp.x * 3.2 + metade),
      Math.floor(this.cameraFP.posicao.z + this.frenteFPTemp.z * 3.2 + metade),
    ];
  }

  /** Liga/desliga o buff da Sopa de Cogumelo Roxa. */
  definirBuffSopaRoxa(ativo: boolean): void {
    this.buffSopaRoxaAtivo = ativo;
  }

  /** Atravessar um arbusto com espinhos causa dano (com intervalo entre danos). */
  private verificarEspinhosAoAtravessar(agoraMs: number): void {
    const espinhos = this.nodosColeta.listarNodosAtivosPorTipo('arbusto_espinhos');
    if (espinhos.length === 0) return;
    const px = this.cameraFP.posicao.x;
    const py = this.cameraFP.posicao.y;
    const pz = this.cameraFP.posicao.z;
    for (const e of espinhos) {
      if (Math.abs(py - e.y) > 2.2) continue;
      const d = Math.hypot(px - e.x, pz - e.z);
      const res = avaliarPassagemArbustoEspinhos(d, Math.max(0.45, e.raio * 0.8), agoraMs, this.ultimoDanoEspinhosMs);
      if (res.dano > 0) {
        this.ultimoDanoEspinhosMs = res.ultimoDanoMs;
        this.callbacks.onDanoJogador?.(res.dano, 'Arbusto com espinhos');
        this.projeteis.emitirImpacto(px, py - 0.8, pz, 0x8a3fd0, 5);
        return;
      }
      if (d <= Math.max(0.45, e.raio * 0.8)) return;
    }
  }

  colocarForjaNaFrente(forjaId: string, tipo: TipoForja): { x: number; y: number; z: number; yaw: number } | null {
    if (!this.modoJogo || !this.mapaAtual) return null;
    this.cameraFP.obterFrenteHorizontal(this.frenteFPTemp);
    const fx = this.cameraFP.posicao.x + this.frenteFPTemp.x * 2.6;
    const fz = this.cameraFP.posicao.z + this.frenteFPTemp.z * 2.6;
    const am = this.amostrarMundoCriatura(fx, fz);
    if (!am || am.ehAgua) return null;
    const yawForja = Math.atan2(this.cameraFP.posicao.x - fx, this.cameraFP.posicao.z - fz);
    this.forjas.adicionarForja(forjaId, tipo, fx, am.altura, fz, yawForja);
    this.colisaoProps.registrarCilindros(`forja_${forjaId}`, [
      { x: fx, z: fz, yBase: am.altura, altura: 1.8, raio: 0.92 },
    ]);
    return { x: fx, y: am.altura, z: fz, yaw: yawForja };
  }

  restaurarForja(forjaId: string, tipo: TipoForja, x: number, y: number, z: number, yaw: number): void {
    this.forjas.adicionarForja(forjaId, tipo, x, y, z, yaw);
    this.colisaoProps.registrarCilindros(`forja_${forjaId}`, [
      { x, z, yBase: y, altura: 1.8, raio: 0.92 },
    ]);
  }

  exportarEstadoColeta(): {
    nodosEsgotados: string[];
    moitasRespawn: Record<string, number>;
    recursosChaoColetados: string[];
  } {
    const est = this.nodosColeta.exportarEstado();
    return {
      nodosEsgotados: est.esgotados,
      moitasRespawn: est.moitasRespawn,
      recursosChaoColetados: this.recursosChao.exportarColetados(),
    };
  }

  importarEstadoColeta(dados?: {
    nodosEsgotados?: string[];
    moitasRespawn?: Record<string, number>;
    recursosChaoColetados?: string[];
  }): void {
    if (!dados) return;
    this.nodosColeta.importarEstado(dados.nodosEsgotados, dados.moitasRespawn, this.horaTotalJogo);
    this.recursosChao.importarColetados(dados.recursosChaoColetados);
  }

    colocarFornoNaFrente(fornoId: string): boolean {
    if (!this.modoJogo || !this.mapaAtual) return false;
    this.cameraFP.obterFrenteHorizontal(this.frenteFPTemp);
    const fx = this.cameraFP.posicao.x + this.frenteFPTemp.x * 2.4;
    const fz = this.cameraFP.posicao.z + this.frenteFPTemp.z * 2.4;
    const am = this.amostrarMundoCriatura(fx, fz);
    if (!am || am.ehAgua) return false;
    const yawForno = Math.atan2(this.cameraFP.posicao.x - fx, this.cameraFP.posicao.z - fz);
    this.fornos.adicionarForno(fornoId, fx, am.altura, fz, yawForno);
    this.colisaoProps.registrarCilindros(`forno_${fornoId}`, [
      { x: fx, z: fz, yBase: am.altura, altura: 1.5, raio: 0.72 },
    ]);
    return true;
  }

  definirFornoAtivo(fornoId: string, ativo: boolean): void {
    this.fornos.definirFornoAtivo(fornoId, ativo);
  }

  private emitirEstadoConstrucao(): void {
    const comp = this.construcao.obterComprimentoAtual();
    const ancorado = this.construcao.ancora !== null;
    const modo = this.construcao.modo;
    const custo = this.construcao.obterCustoAtual();
    this.ultimoCompConstrucao = comp;
    this.ultimaAncoraConstrucao = ancorado;
    this.ultimoModoConstrucao = modo;
    this.ultimoCustoConstrucao = custo;
    this.callbacks.onEstadoConstrucao?.({
      ativo: this.construcao.ativo,
      modo,
      ancorado,
      altura: this.construcao.alturaTijolos,
      comprimento: comp,
      custo,
    });
  }

  /** Verdadeiro quando há monstro hostil vivo perto do jogador (ou perseguindo-o). */
  estaEmCombateComInimigoProximo(): boolean {
    if (!this.modoJogo || this.jogadorMorto) return false;
    return estaEmCombateComInimigoProximo(
      this.cameraFP.posicao.x,
      this.cameraFP.posicao.z,
      this.criaturas.listarHostisParaCombate(),
    );
  }

  private tratarCliqueEsquerdoEspecial(
    clientX: number,
    clientY: number,
    usarCentro: boolean,
  ): boolean {
    if (!this.modoJogo || this.jogadorMorto || !this.mapaAtual) return false;

    // 1. Modo construção: escada vertical de parede OU estrutura linear (parede/plano/rampa)
    if (this.construcao.ativo) {
      const itemSel = this.itemModoConstrucao;
      if (itemSel === null) {
        // Nenhum item equipado nos atalhos de construção: nada a posicionar.
        return true;
      }
      if (ehEstacaoPosicionavel(itemSel)) {
        this.atualizarPreviewEstacao();
        const alvo = this.previewEstacaoAlvo;
        if (!alvo || !alvo.valido) return true;
        this.callbacks.onColocarEstacaoConstrucao?.(itemSel, {
          x: alvo.x,
          y: alvo.y,
          z: alvo.z,
          yaw: alvo.yaw,
        });
        this.emitirEstadoConstrucao();
        return true;
      }
      if (this.construcao.tipoAtual === 'escada_madeira_amarrada') {
        this.atualizarPreviewEscadaNaTela(clientX, clientY, usarCentro);
        this.construcao.colocarEscadaParede(() => {
          if (!this.callbacks.onConfirmarConstrucao) return true;
          return this.callbacks.onConfirmarConstrucao('escada_madeira_amarrada', 1);
        });
        this.emitirEstadoConstrucao();
        return true;
      }
      const [gx, gz] = this.obterTileConstrucao(clientX, clientY, usarCentro);
      const metade = this.mapaAtual.tamanho * 0.5;
      const res = this.construcao.cliqueEsquerdo(
        gx,
        gz,
        metade,
        (sx, sz) => this.amostrarMundoCriatura(sx, sz)?.altura ?? 0,
        (qtdBlocos, tipo) => {
          if (!this.callbacks.onConfirmarConstrucao) return true;
          return this.callbacks.onConfirmarConstrucao(tipo, qtdBlocos);
        },
      );
      if (res.acao === 'construido' && res.chaveColisao && res.cilindros) {
        this.colisaoProps.registrarCilindros(res.chaveColisao, res.cilindros);
      }
      this.emitirEstadoConstrucao();
      return true;
    }

    // 1a. Interação com forjas de cobre/ferro posicionadas no mundo
    const alvosForja = this.forjas.obterAlvosRaycast();
    if (alvosForja.length > 0) {
      if (usarCentro) {
        this.ndcInteracao.set(0, 0);
      } else {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ndcInteracao.set(
          ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
        );
      }
      this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
      const alvoForja = this.forjas.buscarForjaAlvo(this.raycasterInteracao, 4.6);
      if (alvoForja) {
        this.callbacks.onInteragirForja?.(alvoForja.id);
        return true;
      }
    }

    // 1a2. Interação com a Loja da vila (balcão/janela aberta)
    if (this.vila.ativa && this.vila.posicaoBalcaoLoja && this.vila.alvosInteracaoLoja.length > 0) {
      const b = this.vila.posicaoBalcaoLoja;
      const dlx = this.cameraFP.posicao.x - b.x;
      const dlz = this.cameraFP.posicao.z - b.z;
      if (dlx * dlx + dlz * dlz <= 5.2 * 5.2) {
        if (usarCentro) {
          this.ndcInteracao.set(0, 0);
        } else {
          const rect = this.renderer.domElement.getBoundingClientRect();
          this.ndcInteracao.set(
            ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
          );
        }
        this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
        this.raycasterInteracao.far = 5.4;
        const hitsLoja = this.raycasterInteracao.intersectObjects(this.vila.alvosInteracaoLoja, false);
        if (hitsLoja.length > 0) {
          this.callbacks.onInteragirLojaVila?.();
          return true;
        }
      }
    }

    // 1a-missao. Interação com NPC de Missão de Evento, aldeão da outra vila ou item perdido
    {
      if (usarCentro) {
        this.ndcInteracao.set(0, 0);
      } else {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ndcInteracao.set(
          ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
        );
      }
      this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
      const npcAlvo = this.criaturas.buscarNpcMissaoAlvo(
        this.raycasterInteracao.ray.origin,
        this.raycasterInteracao.ray.direction,
        4.6,
      );
      if (npcAlvo) {
        if (npcAlvo.tipo === 'npc_missao_evento') {
          this.callbacks.onInteragirNpcMissaoEvento?.();
        } else {
          this.callbacks.onInteragirNpcOutraVila?.();
        }
        return true;
      }
      if (this.itemPerdidoAtivo && this.grupoItemPerdido.visible) {
        const ip = this.itemPerdidoAtivo;
        const distIp = Math.hypot(
          this.cameraFP.posicao.x - ip.sx,
          this.cameraFP.posicao.z - ip.sz,
        );
        if (distIp <= 4.0) {
          this.callbacks.onColetarItemPerdidoMissao?.();
          return true;
        }
      }
    }

        // 1b. Interação com fornos de tijolos simples posicionados no mundo
    const alvosForno = this.fornos.obterAlvosInteracao();
    if (alvosForno.length > 0) {
      if (usarCentro) {
        this.ndcInteracao.set(0, 0);
      } else {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ndcInteracao.set(
          ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
        );
      }
      this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
      this.raycasterInteracao.far = 4.6;
      const hitsForno = this.raycasterInteracao.intersectObjects(alvosForno, false);
      if (hitsForno.length > 0) {
        const fornoId = hitsForno[0].object.userData.fornoId as string | undefined;
        if (fornoId) {
          this.callbacks.onInteragirForno?.(fornoId);
          return true;
        }
      }
    }

    // 2. Interação com saco de dormir ou baú de teste (até ~2 tiles de distância e mirando neles)
    if (this.acampamento.ativo) {
      const saco = this.acampamento.obterPosicaoSaco();
      const bau = this.acampamento.obterPosicaoBau();
      const dsX = this.cameraFP.posicao.x - saco.x;
      const dsZ = this.cameraFP.posicao.z - saco.z;
      const dbX = this.cameraFP.posicao.x - bau.x;
      const dbZ = this.cameraFP.posicao.z - bau.z;
      const pertoSaco = dsX * dsX + dsZ * dsZ <= 2.35 * 2.35;
      const pertoBau = dbX * dbX + dbZ * dbZ <= 2.55 * 2.55;

      if (pertoSaco || pertoBau) {
        if (usarCentro) {
          this.ndcInteracao.set(0, 0);
        } else {
          const rect = this.renderer.domElement.getBoundingClientRect();
          this.ndcInteracao.set(
            ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
          );
        }
        this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
        this.raycasterInteracao.far = 4.2;
        const hits = this.raycasterInteracao.intersectObjects(
          this.acampamento.obterAlvosInteracao(),
          false,
        );
        if (hits.length > 0) {
          const tipo = hits[0].object.userData.interacao;
          if (tipo === 'bau_teste' && pertoBau) {
            this.callbacks.onInteragirBau?.();
            return true;
          }
          if (tipo === 'saco_dormir' && pertoSaco) {
            this.callbacks.onInteragirSacoDormir?.();
            return true;
          }
        }
      }
    }

    // 2a-combate. Em combate com inimigo por perto, o clique ataca em vez de coletar
    // (itens do chão, mato, árvores/rochas/arbustos e terra com pá).
    const emCombateClique =
      decidirAcaoCliquePrincipal(true, this.estaEmCombateComInimigoProximo()) === 'atacar';

    // 2b. Coleta manual de recursos simples no chão (pedregulho, graveto ou grama)
    if (usarCentro) {
      this.ndcInteracao.set(0, 0);
    } else {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.ndcInteracao.set(
        ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
        -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
      );
    }
    this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
    const raioOrig = this.raycasterInteracao.ray.origin;
    const raioDir = this.raycasterInteracao.ray.direction;

    const alvoDrop = emCombateClique ? null : this.recursosChao.buscarDropAlvo(raioOrig, raioDir, 4.2);
    if (alvoDrop) {
      const aceito = this.callbacks.onColetarDrop
        ? this.callbacks.onColetarDrop(alvoDrop.itemId, alvoDrop.quantidade)
        : true;
      if (aceito) {
        this.armaFP.dispararColetaMao();
        this.recursosChao.coletarDrop(alvoDrop.id);
        this.ultimoCheckMiraMs = 0;
      }
      return true;
    }

    // Se o jogador está segurando machado, picareta ou martelo e mirando em uma árvore/rocha/veio,
    // prioriza acertar o nodo em vez de arrancar mato ou pegar pedregulho no chão!
    const defTool = this.armaEquipadaAtual ? CATALOGO_ITENS[this.armaEquipadaAtual] : null;
    const segurandoFerramentaPesada =
      defTool?.tipoFerramenta === 'machado' ||
      defTool?.tipoFerramenta === 'picareta' ||
      defTool?.tipoFerramenta === 'martelo';
    const alvoNodo = emCombateClique ? null : this.nodosColeta.buscarNodoAlvo(raioOrig, raioDir, 4.3);

    if (!emCombateClique && (!segurandoFerramentaPesada || !alvoNodo)) {
      const alvoRec = this.recursosChao.buscarRecursoAlvo(raioOrig, raioDir, 4.2);
      if (alvoRec) {
        const aceito = this.callbacks.onColetarRecursoChao
          ? this.callbacks.onColetarRecursoChao(alvoRec.subtipo)
          : true;
        if (aceito) {
          this.armaFP.dispararColetaMao();
          this.recursosChao.coletarRecurso(alvoRec.id);
          this.ultimoCheckMiraMs = 0;
        }
        return true;
      }

      const alvoGrama = this.coberturaGrama.buscarGramaAlvo(raioOrig, raioDir, 3.8);
      if (alvoGrama) {
        const aceito = this.callbacks.onColetarGrama
          ? this.callbacks.onColetarGrama()
          : true;
        if (aceito) {
          this.armaFP.dispararColetaMao();
          this.coberturaGrama.coletarGrama(alvoGrama.id);
          this.ultimoCheckMiraMs = 0;
        }
        return true;
      }
    }

    // 2c. Coleta ativa em árvores, rochas grandes, veios de minério e arbustos (incluindo espinhos)
    if (alvoNodo) {
      const agoraMs = performance.now();
      const paramsArma = obterParametrosAtaqueArma(this.armaEquipadaAtual);
      if (agoraMs < this.proxAtaquePermitidoMs) {
        return true;
      }
      const aval = avaliarColetaNodo(alvoNodo.tipo, this.armaEquipadaAtual);
      if (aval.danoJogador > 0) {
        this.callbacks.onDanoJogador?.(aval.danoJogador, aval.causaDano ?? 'Arbusto com espinhos');
        if (aval.aviso) this.callbacks.onAvisoColeta?.(aval.aviso);
        this.projeteis.emitirImpacto(alvoNodo.x, alvoNodo.y + 0.55, alvoNodo.z, 0xd93848, 8);
        return true;
      }
      if (!aval.permitido) {
        if (aval.aviso) this.callbacks.onAvisoColeta?.(aval.aviso);
        return true;
      }
      const custoNodo = custoEnergiaComBuffSopaRoxa(
        paramsArma.custoEnergia,
        this.buffSopaRoxaAtivo,
        classificarTrabalhoNodo(alvoNodo.tipo),
      );
      if (!this.cameraFP.consumirEnergia(custoNodo)) {
        this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para agir.');
        return true;
      }
      this.proxAtaquePermitidoMs = agoraMs + paramsArma.cooldownSeg * 1000;
      const animOk = this.armaEquipadaAtual
        ? this.armaFP.dispararAtaque()
        : this.armaFP.dispararColetaMao();
      if (animOk) {
        // Durabilidade só gasta porque de fato acertou um recurso válido
        if (this.armaEquipadaAtual) this.callbacks.onAtaqueArma?.();
        const resHit = this.nodosColeta.atingirNodo(alvoNodo.id, aval.danoAoNodo, this.horaTotalJogo);
        const corPart =
          alvoNodo.tipo === 'veio_cobre'
            ? 0xe67e36
            : alvoNodo.tipo === 'veio_ouro'
              ? 0xffd54f
              : alvoNodo.tipo === 'veio_prata'
                ? 0xeef5ff
                : alvoNodo.tipo === 'veio_ferro'
                  ? 0xc2cfde
              : alvoNodo.tipo === 'veio_carvao'
                ? 0x262930
                : alvoNodo.tipo === 'arbusto_espinhos' || alvoNodo.tipo === 'arbusto' || alvoNodo.tipo === 'arbusto_frutas'
                  ? 0x52a84c
                  : 0xb88652;
        this.projeteis.emitirImpacto(
          alvoNodo.x,
          alvoNodo.y + Math.min(1.1, alvoNodo.altura * 0.45),
          alvoNodo.z,
          corPart,
          resHit.esgotou ? 14 : 7,
        );
        if (resHit.esgotou && resHit.nodo) {
          this.colisaoProps.removerCilindroProximo(resHit.nodo.x, resHit.nodo.z, 0.9);
          const drops = calcularDropsColetaNodo(resHit.nodo.tipo, this.armaEquipadaAtual, Math.random());
          const infoNodo = obterInfoNodoColeta(resHit.nodo.tipo);
          this.callbacks.onColetarDropsNodo?.(drops, infoNodo?.nome ?? 'Recurso');
        }
        this.ultimoCheckMiraMs = 0;
      }
      return true;
    }

    // 3. Coleta de terra seca com a pá de madeira apontando para um chão de terra
    if (!emCombateClique && this.armaEquipadaAtual === 'pa_madeira') {
      const tileTerra = this.obterTileTerraAlcancavel(clientX, clientY, usarCentro);
      if (tileTerra) {
        const agoraMs = performance.now();
        const paramsPa = obterParametrosAtaqueArma('pa_madeira');
        if (agoraMs < this.proxAtaquePermitidoMs) return true;
        if (!this.cameraFP.consumirEnergia(paramsPa.custoEnergia)) {
          this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para agir.');
          return true;
        }
        this.proxAtaquePermitidoMs = agoraMs + paramsPa.cooldownSeg * 1000;
        if (this.armaFP.dispararAtaque()) {
          this.callbacks.onAtaqueArma?.();
          this.callbacks.onColetarTerra?.(tileTerra[0], tileTerra[1]);
        }
        return true;
      }
    }

    // 4. Golpe / disparo com a arma equipada em primeira pessoa (ou soco desarmado se houver inimigo à frente)
    const agoraMs = performance.now();
    const paramsArma = obterParametrosAtaqueArma(this.armaEquipadaAtual);
    if (agoraMs < this.proxAtaquePermitidoMs) {
      return true;
    }

    if (this.armaEquipadaAtual) {
      const arma = this.armaEquipadaAtual;
      const defArma = CATALOGO_ITENS[arma];
      const dano = 1 + (defArma?.danoBonus ?? 0);
      const ehArco = arma === 'arco_simples' || arma === 'arco_ferro';

      if (ehArco) {
        const temFlecha = this.callbacks.onVerificarFlecha ? this.callbacks.onVerificarFlecha() : true;
        if (!temFlecha) {
          this.callbacks.onAvisoColeta?.('Sem flechas! Fabrique flechas na Mesa de Artesanato.');
          return true;
        }
        const temEnergia = this.cameraFP.obterEnergia() >= paramsArma.custoEnergia;
        if (!temEnergia) {
          this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para puxar o arco.');
          return true;
        }
        this.estadoArco = iniciarPuxadaArco(this.estadoArco, arma, temFlecha, temEnergia);
        this.armaFP.definirTensaoArco(this.estadoArco.tensao);
        if (Math.abs(this.estadoArco.tensao - this.ultimaTensaoArcoEmitida) > 0.01) {
          this.ultimaTensaoArcoEmitida = this.estadoArco.tensao;
          this.callbacks.onTensaoArcoChange?.(this.estadoArco.tensao);
        }
        return true;
      }

      if (!this.cameraFP.consumirEnergia(paramsArma.custoEnergia)) {
        this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para atacar.');
        return true;
      }
      this.proxAtaquePermitidoMs = agoraMs + paramsArma.cooldownSeg * 1000;

      if (this.armaFP.dispararAtaque()) {
        this.cameraFP.camera.getWorldPosition(this.tmpOrigCombate);
        this.cameraFP.camera.getWorldDirection(this.tmpDirCombate);

        if (false) {
        } else {
          const temAlcance = Boolean(defArma?.aplicacoes?.some((a) => a.tipo === 'alcance'));
          const alcance = temAlcance ? 3.2 : 2.3;
          const acertos = this.criaturas.atingirCriaturasNaArea(
            this.tmpOrigCombate,
            this.tmpDirCombate,
            alcance,
            Math.PI / 3,
            dano,
            6.0,
          );
          if (acertos.length > 0) {
            // Durabilidade só é descontada quando o golpe realmente acerta um alvo!
            this.callbacks.onAtaqueArma?.();
            this.processarAcertosCombate(acertos);
          }
        }
      }
      return true;
    }

    // Soco desarmado: só dispara se houver criatura no alcance (nunca anima mão de coleta no chão vazio!)
    this.cameraFP.camera.getWorldPosition(this.tmpOrigCombate);
    this.cameraFP.camera.getWorldDirection(this.tmpDirCombate);
    const acertosMao = this.criaturas.atingirCriaturasNaArea(
      this.tmpOrigCombate,
      this.tmpDirCombate,
      2.2,
      Math.PI / 3,
      1,
      4.5,
    );
    if (acertosMao.length > 0) {
      if (!this.cameraFP.consumirEnergia(paramsArma.custoEnergia)) {
        this.callbacks.onAvisoColeta?.('Sem energia! Coma ou descanse para atacar.');
        return true;
      }
      this.proxAtaquePermitidoMs = agoraMs + paramsArma.cooldownSeg * 1000;
      this.armaFP.dispararColetaMao();
      this.processarAcertosCombate(acertosMao);
      return true;
    }

    return false;
  }

  private processarAcertosCombate(acertos: ResultadoAtaque[]): void {
    for (let i = 0; i < acertos.length; i++) {
      const r = acertos[i];
      this.projeteis.emitirImpacto(r.x, r.y + 0.9, r.z, r.morreu ? 0xfef08a : 0xff6b5a, r.morreu ? 16 : 9);
      if (r.morreu) {
        const drops = obterDropsCriatura(r.tipo);
        for (let d = 0; d < drops.length; d++) {
          const drop = drops[d];
          const ang = (d / Math.max(1, drops.length)) * Math.PI * 2 + Math.random() * 0.6;
          const dist = drops.length > 1 ? 0.45 + Math.random() * 0.35 : 0;
          const dx = r.x + Math.cos(ang) * dist;
          const dz = r.z + Math.sin(ang) * dist;
          const ySolo = this.amostrarMundoCriatura(dx, dz)?.altura ?? r.y;
          this.recursosChao.adicionarDrop(drop.itemId, drop.quantidade, dx, ySolo, dz);
        }
      }
    }
    this.callbacks.onAcertoCriatura?.(acertos);
  }

  private atualizarProjeteis(dt: number): void {
    this.projeteis.atualizarParticulas(dt);
    const flechas = this.projeteis.flechas;
    if (flechas.length === 0) return;

    const gravidade = 14.0;
    const tempoMax = 6.0;
    const dirSeg = this.tmpDirCombate;

    for (let i = flechas.length - 1; i >= 0; i--) {
      const f = flechas[i];
      f.tempoVida += dt;
      if (f.tempoVida >= tempoMax) {
        this.projeteis.removerFlecha(i);
        continue;
      }

      f.posAnt.copy(f.pos);
      f.vel.y -= gravidade * dt;
      f.pos.addScaledVector(f.vel, dt);

      dirSeg.subVectors(f.pos, f.posAnt);
      const distSeg = dirSeg.length();
      let impactoParede: THREE.Vector3 | null = null;
      if (distSeg > 1e-4) {
        dirSeg.multiplyScalar(1 / distSeg);
        impactoParede = this.construcao.intersecarParedes(f.posAnt, dirSeg, distSeg);
      }

      // 1. Impacto em criatura (se não houver parede mais próxima no mesmo segmento)
      const acerto = this.criaturas.atingirCriaturaPorProjetil(f.posAnt, f.pos, 0.25, f.dano);
      if (acerto) {
        const distCriatura = Math.hypot(acerto.x - f.posAnt.x, acerto.z - f.posAnt.z);
        const distParede = impactoParede ? impactoParede.distanceTo(f.posAnt) : Infinity;
        if (distCriatura <= distParede + 0.5) {
          this.processarAcertosCombate([acerto]);
          this.projeteis.removerFlecha(i);
          continue;
        }
      }

      // 2. Impacto em parede construída
      if (impactoParede) {
        this.projeteis.emitirImpacto(impactoParede.x, impactoParede.y, impactoParede.z, 0xd6c7b2, 7);
        this.projeteis.removerFlecha(i);
        continue;
      }

      // 3. Impacto no terreno ou água
      const am = this.amostrarMundoCriatura(f.pos.x, f.pos.z);
      if (am && f.pos.y <= am.altura + 0.05) {
        this.projeteis.emitirImpacto(f.pos.x, Math.max(am.altura, f.pos.y) + 0.05, f.pos.z, 0xcab99e, 6);
        this.projeteis.removerFlecha(i);
        continue;
      }

      this.projeteis.orientarFlecha(f);
    }
  }

  private obterTileTerraAlcancavel(
    clientX: number,
    clientY: number,
    usarCentro: boolean,
  ): [number, number] | null {
    const m = this.mapaAtual;
    if (!m) return null;
    const tile = this.cameraFP.obterTileNaTela(clientX, clientY, usarCentro);
    if (!tile) return null;
    const [gx, gz] = tile;
    const metade = m.tamanho * 0.5;
    const sx = gx - metade + 0.5;
    const sz = gz - metade + 0.5;
    const dx = sx - this.cameraFP.posicao.x;
    const dz = sz - this.cameraFP.posicao.z;
    if (dx * dx + dz * dz > 5.4 * 5.4) return null;

    const info = this.montarInfoTile(gx, gz);
    if (!info || info.ehAgua) return null;
    if (!ehTileDeTerra(info.tileId)) return null;
    return [gx, gz];
  }

  private atualizarAlvoMira(agora: number): void {
    if (!this.callbacks.onAlvoMiraChange) return;
    if (agora - this.ultimoCheckMiraMs < 95) return;
    this.ultimoCheckMiraMs = agora;

    if (!this.modoJogo || this.jogadorMorto || this.inputBloqueadoUI || this.construcao.ativo || !this.mapaAtual) {
      if (this.ultimoAlvoMiraChave !== 'nenhum') {
        this.ultimoAlvoMiraChave = 'nenhum';
        this.callbacks.onAlvoMiraChange({ tipo: 'nenhum' });
      }
      return;
    }

    this.ndcInteracao.set(0, 0);
    this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);

    const alvoForjaMira = this.forjas.buscarForjaAlvo(this.raycasterInteracao, 4.6);
    if (alvoForjaMira) {
      const chave = `forja:${alvoForjaMira.id}`;
      if (this.ultimoAlvoMiraChave !== chave) {
        this.ultimoAlvoMiraChave = chave;
        this.callbacks.onAlvoMiraChange({
          tipo: 'forja',
          forjaId: alvoForjaMira.id,
          forjaTipo: alvoForjaMira.tipo,
        });
      }
      return;
    }

        const alvosForno = this.fornos.obterAlvosInteracao();
    if (alvosForno.length > 0) {
      this.raycasterInteracao.far = 4.6;
      const hitsForno = this.raycasterInteracao.intersectObjects(alvosForno, false);
      if (hitsForno.length > 0) {
        const fornoId = hitsForno[0].object.userData.fornoId as string | undefined;
        if (fornoId) {
          const chave = `forno:${fornoId}`;
          if (this.ultimoAlvoMiraChave !== chave) {
            this.ultimoAlvoMiraChave = chave;
            this.callbacks.onAlvoMiraChange({ tipo: 'forno', fornoId });
          }
          return;
        }
      }
    }

    if (this.vila.ativa && this.vila.posicaoBalcaoLoja && this.vila.alvosInteracaoLoja.length > 0) {
      const b = this.vila.posicaoBalcaoLoja;
      const dlx = this.cameraFP.posicao.x - b.x;
      const dlz = this.cameraFP.posicao.z - b.z;
      if (dlx * dlx + dlz * dlz <= 5.2 * 5.2) {
        this.ndcInteracao.set(0, 0);
        this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
        this.raycasterInteracao.far = 5.4;
        const hitsLoja = this.raycasterInteracao.intersectObjects(this.vila.alvosInteracaoLoja, false);
        if (hitsLoja.length > 0) {
          if (this.ultimoAlvoMiraChave !== 'loja_vila') {
            this.ultimoAlvoMiraChave = 'loja_vila';
            this.callbacks.onAlvoMiraChange?.({ tipo: 'loja_vila' });
          }
          return;
        }
      }
    }

    {
      this.ndcInteracao.set(0, 0);
      this.raycasterInteracao.setFromCamera(this.ndcInteracao, this.cameraFP.camera);
      const npcAlvo = this.criaturas.buscarNpcMissaoAlvo(
        this.raycasterInteracao.ray.origin,
        this.raycasterInteracao.ray.direction,
        4.6,
      );
      if (npcAlvo) {
        if (this.ultimoAlvoMiraChave !== npcAlvo.tipo) {
          this.ultimoAlvoMiraChave = npcAlvo.tipo;
          this.callbacks.onAlvoMiraChange?.({ tipo: npcAlvo.tipo });
        }
        return;
      }
      if (this.itemPerdidoAtivo && this.grupoItemPerdido.visible) {
        const ip = this.itemPerdidoAtivo;
        const distIp = Math.hypot(
          this.cameraFP.posicao.x - ip.sx,
          this.cameraFP.posicao.z - ip.sz,
        );
        if (distIp <= 4.0) {
          const chave = 'item_perdido_missao';
          if (this.ultimoAlvoMiraChave !== chave) {
            this.ultimoAlvoMiraChave = chave;
            this.callbacks.onAlvoMiraChange?.({ tipo: 'item_perdido_missao', nome: ip.nome });
          }
          return;
        }
      }
    }

    if (this.acampamento.ativo) {
      this.raycasterInteracao.far = 4.2;
      const hitsCamp = this.raycasterInteracao.intersectObjects(
        this.acampamento.obterAlvosInteracao(),
        false,
      );
      if (hitsCamp.length > 0) {
        const tipo = hitsCamp[0].object.userData.interacao;
        if (tipo === 'bau_teste') {
          const dbX = this.cameraFP.posicao.x - this.acampamento.obterPosicaoBau().x;
          const dbZ = this.cameraFP.posicao.z - this.acampamento.obterPosicaoBau().z;
          if (dbX * dbX + dbZ * dbZ <= 2.55 * 2.55) {
            if (this.ultimoAlvoMiraChave !== 'bau') {
              this.ultimoAlvoMiraChave = 'bau';
              this.callbacks.onAlvoMiraChange({ tipo: 'bau' });
            }
            return;
          }
        } else if (tipo === 'saco_dormir') {
          const dsX = this.cameraFP.posicao.x - this.acampamento.obterPosicaoSaco().x;
          const dsZ = this.cameraFP.posicao.z - this.acampamento.obterPosicaoSaco().z;
          if (dsX * dsX + dsZ * dsZ <= 2.35 * 2.35) {
            if (this.ultimoAlvoMiraChave !== 'saco_dormir') {
              this.ultimoAlvoMiraChave = 'saco_dormir';
              this.callbacks.onAlvoMiraChange({ tipo: 'saco_dormir' });
            }
            return;
          }
        }
      }
    }

    const raioOrig = this.raycasterInteracao.ray.origin;
    const raioDir = this.raycasterInteracao.ray.direction;

    // Em combate com inimigo por perto o clique ataca, então não mostra dica de coleta.
    const emCombateMira =
      decidirAcaoCliquePrincipal(true, this.estaEmCombateComInimigoProximo()) === 'atacar';
    const alvoDrop = emCombateMira ? null : this.recursosChao.buscarDropAlvo(raioOrig, raioDir, 4.2);
    if (alvoDrop) {
      const chave = `drop:${alvoDrop.id}`;
      if (this.ultimoAlvoMiraChave !== chave) {
        this.ultimoAlvoMiraChave = chave;
        this.callbacks.onAlvoMiraChange({
          tipo: 'drop',
          id: alvoDrop.id,
          itemId: alvoDrop.itemId,
          quantidade: alvoDrop.quantidade,
        });
      }
      return;
    }

    const alvoRec = emCombateMira ? null : this.recursosChao.buscarRecursoAlvo(raioOrig, raioDir, 4.2);
    if (alvoRec) {
      const chave = `recurso_chao:${alvoRec.id}`;
      if (this.ultimoAlvoMiraChave !== chave) {
        this.ultimoAlvoMiraChave = chave;
        this.callbacks.onAlvoMiraChange({
          tipo: 'recurso_chao',
          id: alvoRec.id,
          subtipo: alvoRec.subtipo,
        });
      }
      return;
    }

    const alvoGrama = emCombateMira ? null : this.coberturaGrama.buscarGramaAlvo(raioOrig, raioDir, 3.8);
    if (alvoGrama) {
      const chave = `grama:${alvoGrama.id}`;
      if (this.ultimoAlvoMiraChave !== chave) {
        this.ultimoAlvoMiraChave = chave;
        this.callbacks.onAlvoMiraChange({ tipo: 'grama', id: alvoGrama.id });
      }
      return;
    }

    const alvoNodoMira = emCombateMira ? null : this.nodosColeta.buscarNodoAlvo(raioOrig, raioDir, 3.9);
    if (alvoNodoMira) {
      const infoN = obterInfoNodoColeta(alvoNodoMira.tipo);
      if (infoN) {
        const chave = `nodo:${alvoNodoMira.id}:${alvoNodoMira.vida}`;
        if (this.ultimoAlvoMiraChave !== chave) {
          this.ultimoAlvoMiraChave = chave;
          this.callbacks.onAlvoMiraChange({
            tipo: 'nodo_coleta',
            nome: infoN.nome,
            dica: infoN.dica,
            vida: alvoNodoMira.vida,
            vidaMax: alvoNodoMira.vidaMax,
          });
        }
        return;
      }
    }

    if (!emCombateMira && this.armaEquipadaAtual === 'pa_madeira') {
      const tileTerra = this.obterTileTerraAlcancavel(0, 0, true);
      if (tileTerra) {
        const chave = `terra:${tileTerra[0]},${tileTerra[1]}`;
        if (this.ultimoAlvoMiraChave !== chave) {
          this.ultimoAlvoMiraChave = chave;
          this.callbacks.onAlvoMiraChange({ tipo: 'terra', gx: tileTerra[0], gz: tileTerra[1] });
        }
        return;
      }
    }

    if (this.ultimoAlvoMiraChave !== 'nenhum') {
      this.ultimoAlvoMiraChave = 'nenhum';
      this.callbacks.onAlvoMiraChange({ tipo: 'nenhum' });
    }
  }

  private amostrarMundoCriatura(sx: number, sz: number): InfoAmostraMundoCriatura | null {
    const m = this.mapaAtual;
    if (m) {
      const tam = m.tamanho;
      const fx = sx + tam * 0.5;
      const fz = sz + tam * 0.5;
      const lx = Math.floor(fx);
      const lz = Math.floor(fz);
      if (lx >= 0 && lz >= 0 && lx < tam && lz < tam) {
        const i = lz * tam + lx;
        const tDef = LISTA_TILES[m.tile[i]];
        const bDef = LISTA_BIOMAS[m.bioma[i]];
        const ehAgua = Boolean(tDef?.ehAgua || m.tipoAgua[i] !== 0);
        const u = Math.max(0, Math.min(1, fx - lx));
        const v = Math.max(0, Math.min(1, fz - lz));
        const altura = ehAgua
          ? m.elevacao[i]
          : avaliarAlturaSuperficieMapa(m, lx, lz, u, v);
        return {
          altura,
          ehAgua,
          biomaId: bDef?.id ?? 'planicie',
        };
      }
    }
    const wx = sx - this.offsetCenaX;
    const wz = sz - this.offsetCenaZ;
    const altura = this.streaming.obterElevacaoInterpoladaGlobal(wx, wz);
    const info = this.streaming.obterInfoTileGlobal(Math.floor(wx), Math.floor(wz));
    if (altura === null || !info) return null;
    return {
      altura,
      ehAgua: info.ehAgua,
      biomaId: info.biomaId,
    };
  }

  /**
   * Registra a zona de aplanamento no streaming E sincroniza o mapa inicial + remove malhas antigas
   * sobrepostas (evitando pilares/nascentes da janela inicial atravessando a vila ou o acampamento).
   */
  private aplicarZonaAplanamentoGlobal(zona: {
    mundoX: number;
    mundoZ: number;
    alturaAlvo: number;
    raioPlano: number;
    raioTransicao: number;
  }): void {
    // 1. Regenera TODOS os chunks afetados no streaming (lajes, elevação, altitude, água, tiles e props)
    const chunksRegenerados = this.streaming.registrarZonaAplanamento(zona);

    const m = this.mapaAtual;
    if (!m) return;

    // 2. Copia bit-a-bit os chunks regenerados para dentro do mapa inicial (fonte única da verdade:
    //    lajes, elevação, altitude, tipoAgua, tile, bioma, inclinação, clima e metaShaderRgba).
    //    Assim a física do jogador, criaturas, raycast e colisões veem exatamente o mesmo terreno
    //    plano que a malha visual renderizada.
    sincronizarChunksNoMapaInicial(m, this.origemJanelaX, this.origemJanelaZ, chunksRegenerados);
    if (this.mapaMetaTex) {
      this.mapaMetaTex.needsUpdate = true;
    }

    // 3. Remove malhas antigas (terreno e água) da janela inicial para os chunks regenerados e
    //    LIBERA esses chunks para o streaming desenhar a versão plana regenerada.
    const chavesRegeneradas = new Set<string>();
    for (let i = 0; i < chunksRegenerados.length; i++) {
      const c = chunksRegenerados[i];
      const chave = `${c.cx},${c.cz}`;
      chavesRegeneradas.add(chave);
      this.chunksTerrenoJanelaRemovidos.add(chave);
      this.chunksAguaJanelaRemovidos.add(chave);
      this.streaming.liberarChunkJanelaInicial(c.cx, c.cz);
    }

    const grupos: Array<[THREE.Group, Set<string>]> = [
      [this.grupoTerreno, this.chunksTerrenoJanelaRemovidos],
      [this.grupoAgua, this.chunksAguaJanelaRemovidos],
    ];
    for (const [grp, removidos] of grupos) {
      for (let i = grp.children.length - 1; i >= 0; i--) {
        const obj = grp.children[i];
        const centroCenaX = obj.userData.cx as number | undefined;
        const centroCenaZ = obj.userData.cz as number | undefined;
        if (centroCenaX === undefined || centroCenaZ === undefined) continue;
        const centroGlobalX = centroGlobalChunkJanela(centroCenaX, this.offsetCenaX);
        const centroGlobalZ = centroGlobalChunkJanela(centroCenaZ, this.offsetCenaZ);
        const chave = `${Math.floor(centroGlobalX / TAMANHO_CHUNK)},${Math.floor(centroGlobalZ / TAMANHO_CHUNK)}`;
        if (!chavesRegeneradas.has(chave)) continue;
        grp.remove(obj);
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
        removidos.add(chave);
      }
    }

    // 4. Remove props, colisores, nodos de coleta, grama e recursos de chão pré-aplanamento da janela
    //    inicial nos chunks liberados (agora o streaming assume 100% desses chunks já regenerados).
    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    const lotesFiltrados = filtrarLotesPropsForaChunks(
      this.lotesCenaJanela,
      this.offsetCenaX,
      this.offsetCenaZ,
      this.chunksTerrenoJanelaRemovidos,
    );
    this.colisaoProps.definirJanelaInicial(lotesFiltrados);
    this.props.carregarLotes(lotesFiltrados, usarSombras);
    this.nodosColeta.removerChunk('inicial');
    this.nodosColeta.registrarChunk('inicial', lotesFiltrados, this.props.grupo, this.horaTotalJogo);
    this.coberturaGrama.carregarMapa(m, this.chunksTerrenoJanelaRemovidos);
    this.recursosChao.carregarMapa(m, lotesFiltrados, this.chunksTerrenoJanelaRemovidos);
  }

  private readonly chunksTerrenoJanelaRemovidos = new Set<string>();
  private readonly chunksAguaJanelaRemovidos = new Set<string>();
  private lotesCenaJanela: LotePropInstancias[] = [];

  /** Retorna a posição da vila principal em coordenadas globais do mundo. */
  obterPosicaoVilaMundo(): { mundoX: number; mundoZ: number } | null {
    if (!this.vila.ativa) return null;
    return {
      mundoX: this.vila.centroX - this.offsetCenaX,
      mundoZ: this.vila.centroZ - this.offsetCenaZ,
    };
  }

  /** Retorna a posição atual do jogador em coordenadas globais do mundo. */
  obterPosicaoJogadorMundo(): { mundoX: number; mundoZ: number } {
    return {
      mundoX: this.cameraFP.posicao.x - this.offsetCenaX,
      mundoZ: this.cameraFP.posicao.z - this.offsetCenaZ,
    };
  }

  /** Converte coordenadas de cena (Three.js) em coordenadas globais do mundo. */
  cenaParaMundo(sx: number, sz: number): { mundoX: number; mundoZ: number } {
    return {
      mundoX: sx - this.offsetCenaX,
      mundoZ: sz - this.offsetCenaZ,
    };
  }

  /** Atualiza visibilidade do '!' amarelo piscando sobre o NPC de Missão de Evento. */
  definirExclamacaoMissao(ativa: boolean): void {
    this.criaturas.definirExclamacaoMissao(ativa);
  }

  /** Atualiza visibilidade do marcador sobre o destinatário da segunda vila distante. */
  definirExclamacaoOutraVila(ativa: boolean): void {
    this.criaturas.definirExclamacaoOutraVila(ativa);
  }

  /**
   * Sincroniza o estado visual/mundial da Missão de Evento ativa:
   * - Área laranja no minimapa e spawn garantido dos inimigos solicitados;
   * - Objeto 3D brilhante do Item Perdido no ponto distante;
   * - Geração real da Segunda Vila distante seguindo as mesmas regras de aplanamento e VilaHexagonal.
   */
  sincronizarAlvoMissaoEvento(
    missao: MissaoEvento | null,
    status: StatusMissaoEvento,
    outraVila?: DadosOutraVila | null,
  ): void {
    const ativa = status === 'ativa' && missao !== null;
    this.areaMissaoAtiva = ativa && missao.areaMapa ? missao.areaMapa : null;
    this.criaturas.definirExclamacaoOutraVila(
      Boolean(ativa && missao.tipo === 'mensagem_outra_vila'),
    );

    if (outraVila) {
      this.outraVilaInfo = {
        mundoX: outraVila.mundoX,
        mundoZ: outraVila.mundoZ,
        nome: outraVila.nome,
      };
      if (!this.outraVilaConstruida && this.mapaAtual) {
        this.construirOutraVilaDistante(outraVila);
      }
    }

    // Spawn pendente de goblins / lobos / monstros fortes na área laranja
    if (
      ativa &&
      missao.criaturaAlvo &&
      missao.areaMapa &&
      (missao.tipo === 'eliminar_goblins' ||
        missao.tipo === 'eliminar_lobos' ||
        missao.tipo === 'eliminar_monstros_fortes')
    ) {
      if (!this.spawnMissaoPendente || this.spawnMissaoPendente.missaoId !== missao.id) {
        this.spawnMissaoPendente = {
          missaoId: missao.id,
          tipo: missao.criaturaAlvo,
          quantidade: Math.max(1, missao.alvo - missao.progresso),
          mundoX: missao.areaMapa.mundoX,
          mundoZ: missao.areaMapa.mundoZ,
          spawnado: false,
        };
      }
    } else {
      this.spawnMissaoPendente = null;
    }

    // Item perdido 3D brilhante
    if (ativa && missao.tipo === 'item_perdido' && missao.areaMapa) {
      const sx = missao.areaMapa.mundoX + this.offsetCenaX;
      const sz = missao.areaMapa.mundoZ + this.offsetCenaZ;
      const am = this.amostrarMundoCriatura(sx, sz);
      const y = am ? am.altura : 1.5;
      this.garantirMalhaItemPerdido();
      this.itemPerdidoAtivo = {
        sx,
        y,
        sz,
        nome: missao.nomeItemPerdido ?? 'Item Perdido',
      };
      this.grupoItemPerdido.position.set(sx, y + 0.55, sz);
      this.grupoItemPerdido.visible = true;
    } else {
      this.itemPerdidoAtivo = null;
      this.grupoItemPerdido.visible = false;
    }
  }

  private garantirMalhaItemPerdido(): void {
    if (this.grupoItemPerdido.children.length > 0) return;
    // Baú/fardo reluzente + feixe vertical âmbar para fácil visualização à distância
    const matOuro = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.35,
      metalness: 0.6,
    });
    const caixa = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), matOuro);
    this.grupoItemPerdido.add(caixa);

    const anel = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.06, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 }),
    );
    anel.rotation.x = Math.PI * 0.5;
    this.grupoItemPerdido.add(anel);

    const feixe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.32, 9.0, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    feixe.position.y = 4.5;
    this.grupoItemPerdido.add(feixe);
  }

  private construirOutraVilaDistante(outraVila: DadosOutraVila): void {
    this.outraVilaConstruida = true;
    const zonaOutra = {
      mundoX: outraVila.mundoX,
      mundoZ: outraVila.mundoZ,
      alturaAlvo: outraVila.alturaBase,
      raioPlano: RAIO_PLANO_VILA,
      raioTransicao: 7.0,
    };
    this.aplicarZonaAplanamentoGlobal(zonaOutra);

    const cenaX = outraVila.mundoX + this.offsetCenaX;
    const cenaZ = outraVila.mundoZ + this.offsetCenaZ;
    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    this.outraVila.construir(
      cenaX,
      cenaZ,
      (x, z) => this.amostrarMundoCriatura(x, z)?.altura ?? outraVila.alturaBase,
      usarSombras,
      (x, z) => Boolean(this.amostrarMundoCriatura(x, z)?.ehAgua),
      outraVila.alturaBase,
    );
    this.colisaoProps.registrarCilindros('outra_vila_estruturas', this.outraVila.obterCilindrosColisao());
    this.criaturas.popularOutraVila(
      this.outraVila,
      (x, z) => this.amostrarMundoCriatura(x, z),
      usarSombras,
    );
  }

  private posicionarVilaPertoSpawn(
    spawnGx: number,
    spawnGz: number,
    campGx = spawnGx,
    campGz = spawnGz,
  ): void {
    const m = this.mapaAtual;
    if (!m) return;
    const metade = m.tamanho * 0.5;
    const spawnSX = spawnGx - metade + 0.5;
    const spawnSZ = spawnGz - metade + 0.5;

    // Escolhe terreno 100% seco e suave em todo o raio da vila + horta (27 tiles), longe do acampamento
    const localVila = escolherLocalVila(m, campGx, campGz);
    const melhorX = localVila.cenaX;
    const melhorZ = localVila.cenaZ;
    const altVila = localVila.alturaBase;

    // Aplana o terreno da vila (casas, praça, loja e horta 4×7) no streaming E no mapa inicial
    const zonaVila = {
      mundoX: melhorX - this.offsetCenaX,
      mundoZ: melhorZ - this.offsetCenaZ,
      alturaAlvo: altVila,
      // Cobre praça, poço, as 5 casas (incl. Loja) e a horta 4×7 inteira com margem generosa
      raioPlano: RAIO_PLANO_VILA,
      raioTransicao: 7.0,
    };
    this.aplicarZonaAplanamentoGlobal(zonaVila);

    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    // Todas as 5 casas (incl. Loja), o poço central e a horta 4×7 são gerados na mesma altura exata altVila
    this.vila.construir(
      melhorX,
      melhorZ,
      (x, z) => this.amostrarMundoCriatura(x, z)?.altura ?? altVila,
      usarSombras,
      (x, z) => Boolean(this.amostrarMundoCriatura(x, z)?.ehAgua),
      altVila,
    );
    this.colisaoProps.registrarCilindros('vila_estruturas', this.vila.obterCilindrosColisao());

    const amostrar = (x: number, z: number) => this.amostrarMundoCriatura(x, z);
    const resolverColisao = (x: number, z: number, footY: number, alt: number, raio: number) =>
      this.colisaoProps.resolverColisaoHorizontal(x, z, footY, alt, raio);
    // Horta 4×7 da vila: sem mato/grama nascendo dentro (margem limpa de 0.6)
    if (this.vila.celulasHorta.length > 0) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const c of this.vila.celulasHorta) {
        minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x);
        minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z);
      }
      const margemHorta = 0.6 + 0.2;
      this.coberturaGrama.registrarAreaSemGrama(minX - margemHorta, maxX + margemHorta, minZ - margemHorta, maxZ + margemHorta);
    }
    this.criaturas.popularAldeia(this.vila, amostrar, usarSombras);
    this.criaturas.prePopularArredores({
      dt: 0.016,
      tempo: this.tempoAcumulado,
      hora: this.hora,
      jogadorX: spawnSX,
      jogadorY: this.cameraFP.posicao.y,
      jogadorZ: spawnSZ,
      jogadorMorto: this.jogadorMorto,
      modoAtivo: true,
      isSoftwareGl: this.isSoftwareGl,
      usarSombras,
      vila: this.vila,
      amostrarMundo: amostrar,
      resolverColisao,
      onDanoJogador: (d, f) => this.callbacks.onDanoJogador?.(d, f),
    });
  }

  definirJogadorMorto(morto: boolean): void {
    this.jogadorMorto = morto;
    if (morto) {
      this.cameraFP.sairPointerLock();
      this.cameraFP.definirAtivo(false);
    } else if (this.modoJogo) {
      this.cameraFP.definirAtivo(true);
    }
  }

  renascerJogador(): void {
    this.jogadorMorto = false;
    if (this.ultimoSpawnTile) {
      this.cameraFP.posicionarNoTile(this.ultimoSpawnTile[0], this.ultimoSpawnTile[1]);
    }
    if (this.modoJogo) {
      this.cameraFP.definirAtivo(true);
    }
  }

  private posicionarAcampamentoNoSpawn(spawnGx: number, spawnGz: number): [number, number] {
    const m = this.mapaAtual;
    if (!m) return [spawnGx, spawnGz];
    const yaw = this.cameraFP.yaw;

    // Escolhe local 100% seco e suave em todo o raio do acampamento (13 tiles) antes de aplanar
    const localCamp = escolherLocalAcampamento(m, spawnGx, spawnGz, yaw);
    const campX = localCamp.cenaX;
    const campZ = localCamp.cenaZ;
    const altCamp = Math.max(0.5, localCamp.alturaBase);

    // Aplana o terreno do acampamento inicial (spawn + fogueira + baú) no streaming E no mapa inicial
    this.aplicarZonaAplanamentoGlobal({
      mundoX: campX - this.offsetCenaX,
      mundoZ: campZ - this.offsetCenaZ,
      alturaAlvo: altCamp,
      // Cobre fogueira, terra batida, baú, cama/saco de dormir e margem plana ao redor
      raioPlano: RAIO_PLANO_ACAMPAMENTO,
      raioTransicao: 5.0,
    });

    this.acampamento.construir(
      campX,
      campZ,
      yaw,
      () => altCamp,
    );
    const posBau = this.acampamento.obterPosicaoBau();
    this.colisaoProps.registrarCilindros('acampamento_bau', [
      { x: posBau.x, z: posBau.z, yBase: posBau.y, altura: 0.72, raio: 0.56 },
      { x: campX, z: campZ, yBase: altCamp - 0.1, altura: 0.85, raio: 0.52 },
    ]);
    return [localCamp.gx, localCamp.gz];
  }

  sincronizarPosicaoPrimeiraPessoa(gx: number, gz: number, yawOpcional?: number): void {
    this.ultimoSpawnTile = [gx, gz];
    this.jogadorMorto = false;
    this.cameraFP.posicionarNoTile(gx, gz, yawOpcional);
    let campGx = gx;
    let campGz = gz;
    let aplanou = false;
    if (this.modoJogo && !this.acampamento.ativo) {
      [campGx, campGz] = this.posicionarAcampamentoNoSpawn(gx, gz);
      aplanou = true;
    }
    if (this.modoJogo && !this.vila.ativa) {
      this.posicionarVilaPertoSpawn(gx, gz, campGx, campGz);
      aplanou = true;
    }
    // Re-sincroniza os pés do jogador após o aplanamento do acampamento/vila para a altura exata do platô
    if (aplanou) {
      this.cameraFP.posicionarNoTile(gx, gz, this.cameraFP.yaw);
    }
  }

  definirEnergiaTravadaSobrevivencia(travada: boolean): void {
    this.cameraFP.definirEnergiaTravadaSobrevivencia(travada);
  }

  solicitarPointerLock(): void {
    this.cameraFP.solicitarPointerLock();
  }

  definirModoJogo(ativo: boolean): void {
    this.modoJogo = ativo;
    this.cameraCtrl.modoJogo = ativo;
    this.cameraCtrl.ativo = !ativo;
    this.cameraFP.definirAtivo(ativo);

    const tam = this.mapaAtual?.tamanho ?? 256;
    const cameraAtiva = ativo ? this.cameraFP.camera : this.cameraCtrl.camera;
    this.posProc?.definirCamera(cameraAtiva);
    this.ceu.definirModoPrimeiraPessoa(ativo, tam);

    if (ativo) {
      this.uniformsAgua.uFogNear.value = 90.0;
      this.uniformsAgua.uFogFar.value = TAMANHO_CHUNK * Math.max(12, this.raioRenderAtual + 2);
      this.tileFixo = null;
      this.destaqueFixo.visible = false;
      if (this.ultimoSpawnTile && !this.acampamento.ativo) {
        this.posicionarAcampamentoNoSpawn(this.ultimoSpawnTile[0], this.ultimoSpawnTile[1]);
      }
    } else {
      this.uniformsAgua.uFogNear.value = 1900.0;
      this.uniformsAgua.uFogFar.value = 4200.0;
      this.cameraFP.sairPointerLock();
    }
  }

  definirZonasChuva(zonas: ZonaChuva[]): void {
    const tam = this.mapaAtual?.tamanho ?? 256;
    const metade = tam * 0.5;
    const n = Math.min(MAX_ZONAS_CHUVA, zonas.length);
    this.uniformsTerreno.uNumZonasChuva.value = n;
    for (let i = 0; i < MAX_ZONAS_CHUVA; i++) {
      if (i < n) {
        const z = zonas[i];
        this.uniformsTerreno.uZonasChuva.value[i].set(
          z.x - metade + 0.5,
          z.y - metade + 0.5,
          z.raio,
          z.intensidade,
        );
      } else {
        this.uniformsTerreno.uZonasChuva.value[i].set(0, 0, 0, 0);
      }
    }
    this.chuva.definirZonas(zonas, tam);
  }

  redimensionar(): void {
    if (this.destruido) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.cameraCtrl.redimensionar(w, h);
    this.cameraFP.redimensionar(w, h);
    this.armaFP.redimensionar(w, h);
    this.renderer.setSize(w, h);
    this.posProc?.redimensionar(w, h, this.renderer.getPixelRatio());
  }

  private iniciarLoop(): void {
    this.agendarProximoFrame();
  }

  private agendarProximoFrame(): void {
    if (this.destruido || this.contextoPerdido) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  /**
   * Em software WebGL (SwiftShader/llvmpipe), aguarda a conclusão real dos comandos GL
   * via fenceSync antes de pausar 80 ms para não travar a thread principal.
   */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destruido) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.destruido || this.contextoPerdido) return;
    if (this.renderer.getContext().isContextLost()) {
      this.contextoPerdido = true;
      this.callbacks.onContextoPerdido(true);
      return;
    }

    const agora = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (agora - this.tempoAnteriorMs) / 1000));
    this.tempoAnteriorMs = agora;

    const animar = !this.reduzMovimento;
    if (animar) {
      this.tempoAcumulado += dt;
    }

    // Ciclo automático contínuo de dia e noite (10 min de dia / 10 min de noite)
    if (this.cicloAutomatico) {
      const horaAntes = this.hora;
      this.hora = avancarHoraCiclo(this.hora, dt);
      const deltaHoras = (this.hora - horaAntes + 24) % 24;
      this.horaTotalJogo += deltaHoras;
      this.horasDecorridasMundo += deltaHoras;
      if (agora - this.ultimoSyncHoraMs > 1000) {
        this.ultimoSyncHoraMs = agora;
        this.callbacks.onHoraAuto?.(this.hora);
      }
    }

    // Atualiza câmera ativa (primeira pessoa em tempo real no jogo; isométrica na preparação)
    const emFP = this.modoJogo;
    if (emFP) {
      if (!this.jogadorMorto) {
        this.cameraFP.atualizar(dt, this.isSoftwareGl);
      }
    } else {
      this.cameraCtrl.atualizar(dt, this.isSoftwareGl);
    }
    const zoom = emFP ? 4.6 : this.cameraCtrl.zoomAtual;
    const alvoX = emFP ? this.cameraFP.posicao.x : this.cameraCtrl.alvo.x;
    const alvoZ = emFP ? this.cameraFP.posicao.z : this.cameraCtrl.alvo.z;
    const dirVisao = emFP ? this.cameraFP.dirParaCamera : this.cameraCtrl.dirParaCamera;
    const modoNormal = this.modo === ModoVisualizacao.TilesFinais;

    // Atualiza iluminação e neblina (mantém frustum de sombra nítido perto do jogador em FP)
    let sombraX = alvoX;
    let sombraZ = alvoZ;
    let raioSombra = (FRUSTUM_BASE / Math.max(0.25, zoom)) * 1.15;
    if (emFP) {
      this.cameraFP.obterFrenteHorizontal(this.frenteFPTemp);
      sombraX = alvoX + this.frenteFPTemp.x * 16;
      sombraZ = alvoZ + this.frenteFPTemp.z * 16;
      raioSombra = 42;
    }
    this.ceu.atualizarHora(this.hora, sombraX, sombraZ, raioSombra);
    const camCeu = emFP ? this.cameraFP.camera : this.cameraCtrl.camera;
    this.ceu.atualizarVisual(this.tempoAcumulado, camCeu.position, emFP && modoNormal);
    this.renderer.toneMappingExposure = this.ceu.estado.exposicao;

    // Sincroniza uniforms de água e terreno
    this.uniformsAgua.uTempo.value = this.tempoAcumulado;
    this.uniformsAgua.uAnimar.value = animar ? 1 : 0;
    this.uniformsAgua.uDirSol.value.copy(this.ceu.dirSol);
    this.uniformsAgua.uDirVisao.value.copy(dirVisao);
    this.uniformsAgua.uCorSol.value.copy(this.ceu.estado.corSol);
    this.uniformsAgua.uCorCeu.value.copy(this.ceu.estado.corCeu);
    this.uniformsAgua.uCorNeblina.value.copy(this.ceu.estado.corNeblina);
    this.uniformsAgua.uBrilhoSol.value = this.ceu.estado.brilhoAgua;

    // LOD distante no terreno (nunca ativado em primeira pessoa)
    this.uniformsTerreno.uLodDistante.value = emFP ? 0 : clamp((0.18 - zoom) / 0.08, 0, 1);

    // Atualiza vento, cristais e LOD dos props
    this.props.atualizar(
      this.tempoAcumulado,
      this.ventoX,
      this.ventoZ,
      this.ceu.estado.fatorNoite,
      zoom,
      modoNormal,
      animar,
    );

    // Atualiza streaming infinito de chunks 16×16 + horizonte macro com prioridade na frente da câmera
    const cameraParaFwd = emFP ? this.cameraFP.camera : this.cameraCtrl.camera;
    cameraParaFwd.getWorldDirection(this.fwdTempStreaming);
    this.streaming.atualizar(alvoX, alvoZ, this.fwdTempStreaming.x, this.fwdTempStreaming.z);
    // Mantém o plano do oceano infinito sempre centralizado sob a câmera (encaixe de 32 tiles evita cintilação)
    this.oceanoInfinito.position.set(Math.floor(alvoX / 32) * 32, 0, Math.floor(alvoZ / 32) * 32);

    // LOD e carregamento por proximidade dos chunks 16×16 (recalcula apenas quando câmera se desloca > 2 tiles ou muda modo)
    const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
    const dVisX = alvoX - this.ultimoVisChunkX;
    const dVisZ = alvoZ - this.ultimoVisChunkZ;
    if (emFP !== this.ultimoVisChunkEmFP || Number.isNaN(dVisX) || dVisX * dVisX + dVisZ * dVisZ > 4) {
      this.ultimoVisChunkX = alvoX;
      this.ultimoVisChunkZ = alvoZ;
      this.ultimoVisChunkEmFP = emFP;
      const raioPertoSq = (TAMANHO_CHUNK * 4.5) ** 2;
      const raioMedioSq = (TAMANHO_CHUNK * Math.max(this.raioRenderAtual + 2.5, 13.5)) ** 2;
      for (let i = 0; i < this.grupoTerreno.children.length; i++) {
        const m = this.grupoTerreno.children[i] as THREE.Mesh;
        const dx = (m.userData.cx as number) - alvoX;
        const dz = (m.userData.cz as number) - alvoZ;
        const d2 = dx * dx + dz * dz;
        if (emFP) {
          m.visible = d2 <= raioMedioSq;
          m.castShadow = usarSombras && d2 <= raioPertoSq;
        } else {
          m.visible = true;
          m.castShadow = usarSombras && d2 <= (TAMANHO_CHUNK * 9) ** 2;
        }
      }
      for (let i = 0; i < this.grupoAgua.children.length; i++) {
        const m = this.grupoAgua.children[i] as THREE.Mesh;
        if (emFP) {
          const dx = (m.userData.cx as number) - alvoX;
          const dz = (m.userData.cz as number) - alvoZ;
          m.visible = dx * dx + dz * dz <= raioMedioSq;
        } else {
          m.visible = true;
        }
      }
    }

    this.coberturaGrama.atualizar(
      this.tempoAcumulado,
      this.ventoX,
      this.ventoZ,
      modoNormal && (emFP || zoom >= 0.56),
      animar,
      alvoX,
      alvoZ,
      emFP,
    );

    this.vila.atualizarNoite(this.ceu.estado.fatorNoite, this.tempoAcumulado);
    this.acampamento.atualizar(this.tempoAcumulado, this.ceu.estado.fatorNoite, animar);
    this.fornos.atualizar(this.tempoAcumulado, animar);
    if (animar) this.forjas.atualizar(this.tempoAcumulado);
    this.nodosColeta.atualizarRespawns(this.horaTotalJogo);
    if (emFP && modoNormal) {
      this.verificarEspinhosAoAtravessar(agora);
    }
    if (emFP) {
      this.atualizarAlvoMira(agora);
    }
    if (emFP && this.construcao.ativo && this.mapaAtual) {
      if (this.itemModoConstrucao === null || ehEstacaoPosicionavel(this.itemModoConstrucao)) {
        this.atualizarPreviewEstacao();
      } else if (this.construcao.tipoAtual === 'escada_madeira_amarrada') {
        this.atualizarPreviewEscadaNaTela(0, 0, true);
      } else {
        const metade = this.mapaAtual.tamanho * 0.5;
        // Posiciona o marcador acompanhando tanto o movimento (WASD) quanto o giro da câmera sobre o terreno
        const [gx, gz] = this.obterTileConstrucao(0, 0, true);
        this.construcao.atualizarPreview(
          gx,
          gz,
          metade,
          (sx, sz) => this.amostrarMundoCriatura(sx, sz)?.altura ?? 0,
        );
        const comp = this.construcao.obterComprimentoAtual();
        const ancorado = this.construcao.ancora !== null;
        const modo = this.construcao.modo;
        const custo = this.construcao.obterCustoAtual();
        const disp =
          ancorado && this.callbacks.onVerificarDisponivelConstrucao
            ? this.callbacks.onVerificarDisponivelConstrucao(this.construcao.tipoAtual, custo)
            : true;
        this.construcao.definirPreviewInsuficiente(ancorado && !disp);
        if (
          comp !== this.ultimoCompConstrucao ||
          ancorado !== this.ultimaAncoraConstrucao ||
          modo !== this.ultimoModoConstrucao ||
          custo !== this.ultimoCustoConstrucao
        ) {
          this.emitirEstadoConstrucao();
        }
      }
    }
    if (emFP && animar) {
      this.criaturas.atualizar({
        dt,
        tempo: this.tempoAcumulado,
        hora: this.hora,
        horasNoMundo: this.horasDecorridasMundo,
        jogadorX: this.cameraFP.posicao.x,
        jogadorY: this.cameraFP.posicao.y - 1.65,
        jogadorZ: this.cameraFP.posicao.z,
        jogadorMorto: this.jogadorMorto,
        modoAtivo: true,
        isSoftwareGl: this.isSoftwareGl,
        usarSombras,
        vila: this.vila,
        acampamento: {
          ativo: this.acampamento.ativo,
          centroX: this.acampamento.centroX,
          centroZ: this.acampamento.centroZ,
        },
        amostrarMundo: (x, z) => this.amostrarMundoCriatura(x, z),
        resolverColisao: (x, z, footY, alt, raio) =>
          this.colisaoProps.resolverColisaoHorizontal(x, z, footY, alt, raio),
        onDanoJogador: (d, f) => this.callbacks.onDanoJogador?.(d, f),
        buscarGramaNaVila: (cx, cz, raio) => this.coberturaGrama.buscarTufoProximo(cx, cz, raio),
        arrancarGramaNaVila: (id) => this.coberturaGrama.coletarGrama(id),
        listarGramaNaVila: (cx, cz, raio) => this.coberturaGrama.listarTufosVivos(cx, cz, raio),
        emitirParticulasSementes: (x, y, z) => this.projeteis.emitirImpacto(x, y, z, 0xd8c36a, 8),
      });
      this.atualizarProjeteis(dt);
      this.recursosChao.atualizarDrops(this.tempoAcumulado);
    }

    // Névoa baixa do pântano, partículas e chuva localizada (desligadas na qualidade Baixa ou modos 2–8)
    const mostrarEfeitos = modoNormal && this.qualidade !== 'baixa';
    this.neblinaPantano.atualizar(
      this.tempoAcumulado,
      this.ventoX,
      this.ventoZ,
      this.ceu.estado.fatorNoite,
      mostrarEfeitos,
    );
    this.particulas.atualizar(
      this.tempoAcumulado,
      alvoX,
      alvoZ,
      this.ventoX,
      this.ventoZ,
      dirVisao,
      this.ceu.estado.fatorNoite,
      zoom,
      this.renderer.getPixelRatio(),
      mostrarEfeitos && animar,
    );
    let intensidadeChuvaFrame = 0;
    const nZonasFrame = this.uniformsTerreno.uNumZonasChuva.value;
    const zonasVecFrame = this.uniformsTerreno.uZonasChuva.value;
    for (let zi = 0; zi < nZonasFrame; zi++) {
      const z = zonasVecFrame[zi];
      if (z.z <= 0.5 || z.w <= 0.01) continue;
      const d = Math.hypot(alvoX - z.x, alvoZ - z.y);
      if (d < z.z + 8) {
        const borda = Math.min(1, (z.z + 8 - d) / (z.z * 0.28 + 8));
        intensidadeChuvaFrame = Math.max(intensidadeChuvaFrame, borda * z.w);
      }
    }
    const alvoYChuva = emFP ? this.cameraFP.posicao.y : 4.0;
    this.chuva.atualizar(
      this.tempoAcumulado,
      this.ventoX,
      this.ventoZ,
      zoom,
      this.renderer.getPixelRatio(),
      modoNormal && animar,
      alvoX,
      alvoYChuva,
      alvoZ,
      intensidadeChuvaFrame,
    );

    if (this.callbacks.onAmbienteAudio && agora - this.ultimoSyncAudioMs > 450) {
      this.ultimoSyncAudioMs = agora;
      const amostraAudio = this.amostrarMundoCriatura(alvoX, alvoZ);
      let intensidadeChuva = 0;
      const nZonas = this.uniformsTerreno.uNumZonasChuva.value;
      const zonasVec = this.uniformsTerreno.uZonasChuva.value;
      for (let zi = 0; zi < nZonas; zi++) {
        const z = zonasVec[zi];
        if (z.z <= 0.5 || z.w <= 0.01) continue;
        const d = Math.hypot(alvoX - z.x, alvoZ - z.y);
        if (d < z.z) {
          const borda = Math.min(1, (z.z - d) / (z.z * 0.25));
          intensidadeChuva = Math.max(intensidadeChuva, borda * z.w);
        }
      }
      this.callbacks.onAmbienteAudio({
        biomaId: amostraAudio?.biomaId ?? 'planicie',
        ehAgua: Boolean(amostraAudio?.ehAgua),
        intensidadeChuva,
      });
    }

    // Correção de cor sutil pelo bioma no centro da câmera
    let tintBioma: [number, number, number] = [1, 1, 1];
    if (this.mapaAtual) {
      const m = this.mapaAtual;
      const cx = clamp(Math.floor(alvoX + m.tamanho * 0.5), 0, m.tamanho - 1);
      const cz = clamp(Math.floor(alvoZ + m.tamanho * 0.5), 0, m.tamanho - 1);
      const idx = cz * m.tamanho + cx;
      if (m.tipoAgua[idx] !== 1) {
        tintBioma = LISTA_BIOMAS[m.bioma[idx]].corCorrecao;
      }
      // Spawn garantido dos inimigos da Missão de Evento ao se aproximar da área laranja
      if (emFP && this.spawnMissaoPendente && !this.spawnMissaoPendente.spawnado) {
        const sp = this.spawnMissaoPendente;
        const jMx = this.cameraFP.posicao.x - this.offsetCenaX;
        const jMz = this.cameraFP.posicao.z - this.offsetCenaZ;
        if (Math.hypot(jMx - sp.mundoX, jMz - sp.mundoZ) <= 108) {
          const usarSombras = !this.isSoftwareGl && this.qualidade !== 'baixa';
          const sx = sp.mundoX + this.offsetCenaX;
          const sz = sp.mundoZ + this.offsetCenaZ;
          this.criaturas.spawnarGrupoMissao(
            sp.tipo,
            sp.quantidade,
            sx,
            sz,
            (x, z) => this.amostrarMundoCriatura(x, z),
            usarSombras,
          );
          sp.spawnado = true;
        }
      }
      if (this.itemPerdidoAtivo && this.grupoItemPerdido.visible) {
        this.grupoItemPerdido.rotation.y = this.tempoAcumulado * 1.3;
        const amIp = this.amostrarMundoCriatura(this.itemPerdidoAtivo.sx, this.itemPerdidoAtivo.sz);
        const yBaseIp = amIp ? amIp.altura : this.itemPerdidoAtivo.y;
        this.grupoItemPerdido.position.set(
          this.itemPerdidoAtivo.sx,
          yBaseIp + 0.55 + Math.sin(this.tempoAcumulado * 3.0) * 0.14,
          this.itemPerdidoAtivo.sz,
        );
      }

      // Atualiza quadrilátero / cone de visão no minimapa (limitado a ~13 Hz ou movimento/rotação real)
      if (emFP && this.callbacks.onViewportMinimap) {
        const mx = this.cameraFP.posicao.x - this.offsetCenaX;
        const mz = this.cameraFP.posicao.z - this.offsetCenaZ;
        const yaw = this.cameraFP.yaw;
        const versaoChunks = this.streaming.obterVersaoChunks();
        const dmmX = mx - this.ultimoMinimapX;
        const dmmZ = mz - this.ultimoMinimapZ;
        if (
          agora - this.ultimoMinimapMs >= 75 ||
          versaoChunks !== this.ultimoMinimapVersao ||
          Number.isNaN(dmmX) ||
          dmmX * dmmX + dmmZ * dmmZ > 0.12 ||
          Math.abs(yaw - this.ultimoMinimapYaw) > 0.04
        ) {
          this.ultimoMinimapMs = agora;
          this.ultimoMinimapX = mx;
          this.ultimoMinimapZ = mz;
          this.ultimoMinimapVersao = versaoChunks;
          this.ultimoMinimapYaw = yaw;
          const cantosCena = this.cameraFP.obterCantosVisiveisCena();
          for (let k = 0; k < 4; k++) {
            this.cantosMundoTemp[k][0] = cantosCena[k][0] - this.offsetCenaX;
            this.cantosMundoTemp[k][1] = cantosCena[k][1] - this.offsetCenaZ;
          }
          this.callbacks.onViewportMinimap({
            mundoX: mx,
            mundoZ: mz,
            cantosMundo: this.cantosMundoTemp,
            versaoChunks,
            seedKey: `${m.parametros.seed}#${this.mapaVersao}`,
            acampamento: this.acampamento.ativo
              ? {
                  mundoX: this.acampamento.centroX - this.offsetCenaX,
                  mundoZ: this.acampamento.centroZ - this.offsetCenaZ,
                }
              : null,
            areaMissao: this.areaMissaoAtiva,
            outraVila: this.outraVilaInfo,
          });
        }
      } else if (agora - this.ultimoMinimapMs >= 75) {
        this.ultimoMinimapMs = agora;
        this.callbacks.onCantosMinimap(
          emFP ? this.cameraFP.obterCantosVisiveis() : this.cameraCtrl.obterCantosVisiveis(),
        );
      }
    }

    // Atualiza arma/mão em primeira pessoa (não renderiza quando em modo construção ou UI/morte)
    const mostrarArmaFP =
      emFP &&
      !this.jogadorMorto &&
      !this.inputBloqueadoUI &&
      !this.construcao.ativo &&
      (this.armaEquipadaAtual !== null || this.armaFP.emAnimacaoColetaMao());
    const mostrarTochaFP =
      emFP &&
      !this.jogadorMorto &&
      !this.inputBloqueadoUI &&
      !this.construcao.ativo &&
      this.tochaMaoEsquerdaAtiva;
    if (emFP && this.tochaFP) {
      const pxT = this.cameraFP.posicao.x;
      const pzT = this.cameraFP.posicao.z;
      const dxT = Number.isNaN(this.ultimaPosFPTochaX) ? 0 : pxT - this.ultimaPosFPTochaX;
      const dzT = Number.isNaN(this.ultimaPosFPTochaZ) ? 0 : pzT - this.ultimaPosFPTochaZ;
      this.ultimaPosFPTochaX = pxT;
      this.ultimaPosFPTochaZ = pzT;
      const andandoT = dxT * dxT + dzT * dzT > 0.00012;
      const tremulacao = this.tochaFP.atualizar(dt, andandoT, mostrarTochaFP, this.armaFP.camera.aspect);
      if (this.tochaMaoEsquerdaAtiva) {
        this.cameraFP.camera.getWorldPosition(this.luzTochaMundo.position);
        this.luzTochaMundo.visible = true;
        this.luzTochaMundo.intensity = 2.6 * tremulacao;
      }
    }
    if (emFP) {
      const px = this.cameraFP.posicao.x;
      const pz = this.cameraFP.posicao.z;
      const movDx = Number.isNaN(this.ultimaPosFPArmaX) ? 0 : px - this.ultimaPosFPArmaX;
      const movDz = Number.isNaN(this.ultimaPosFPArmaZ) ? 0 : pz - this.ultimaPosFPArmaZ;
      this.ultimaPosFPArmaX = px;
      this.ultimaPosFPArmaZ = pz;
      const andando = movDx * movDx + movDz * movDz > 0.00012;
      if (this.estadoArco.puxando) {
        if (!this.cameraFP.pointerLockAtivo || this.inputBloqueadoUI) {
          this.cancelarArcoAtivo();
        } else {
          this.estadoArco = atualizarPuxadaArco(this.estadoArco, dt);
          this.armaFP.definirTensaoArco(this.estadoArco.tensao);
          if (Math.abs(this.estadoArco.tensao - this.ultimaTensaoArcoEmitida) >= 0.02) {
            this.ultimaTensaoArcoEmitida = this.estadoArco.tensao;
            this.callbacks.onTensaoArcoChange?.(this.estadoArco.tensao);
          }
        }
      }
      this.armaFP.atualizar(dt, andando, mostrarArmaFP);
    }

    // Renderização (pós-processamento apenas em GPU real e qualidade Alta)
    const gl = this.renderer.getContext();
    if (this.contextoPerdido || gl.isContextLost()) {
      this.contextoPerdido = true;
      this.callbacks.onContextoPerdido(true);
      return;
    }
    const cameraAtiva = emFP ? this.cameraFP.camera : this.cameraCtrl.camera;
    const usarComposer = !this.isSoftwareGl && this.qualidade === 'alta';
    if (usarComposer) {
      const posProc = this.garantirPosProc(cameraAtiva);
      posProc.atualizarTintBioma(tintBioma, dt, this.ceu.estado.fatorNoite, modoNormal);
      posProc.render();
    } else {
      this.renderer.render(this.scene, cameraAtiva);
    }
    if ((mostrarArmaFP || mostrarTochaFP) && !this.contextoPerdido && !gl.isContextLost()) {
      const autoClearAntes = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.armaFP.cena, this.armaFP.camera);
      this.renderer.autoClear = autoClearAntes;
    }

    // Telemetria (FPS e coordenadas da câmera atualizados a cada 350 ms)
    this.framesJanela++;
    if (agora - this.inicioJanelaFps >= 350) {
      const fps = Math.round((this.framesJanela * 1000) / (agora - this.inicioJanelaFps));
      const metade = this.mapaAtual ? this.mapaAtual.tamanho * 0.5 : 128;
      this.callbacks.onTelemetria(
        fps,
        Math.round(alvoX + metade),
        Math.round(alvoZ + metade),
        zoom,
      );
      this.framesJanela = 0;
      this.inicioJanelaFps = agora;
    }

    void this.tileFixo;
    this.agendarProximoFrame();
  }

  dispose(): void {
    if (this.destruido) return;
    this.destruido = true;
    this.cameraFP.sairPointerLock();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.cameraCtrl.dispose();
    this.cameraFP.dispose();
    this.limparGrupo(this.grupoTerreno);
    this.limparGrupo(this.grupoAgua);
    this.streaming.dispose();
    this.colisaoProps.limparTudo();
    this.oceanoInfinito.geometry.dispose();
    this.props.dispose();
    this.coberturaGrama.dispose();
    this.recursosChao.dispose();
    this.vila.dispose();
    this.acampamento.dispose();
    this.construcao.dispose();
    this.fornos.dispose();
    this.forjas.dispose();
    this.tochaFP?.dispose();
    this.armaFP.dispose();
    this.criaturas.dispose();
    this.projeteis.dispose();
    this.particulas.dispose();
    this.chuva.dispose();
    this.neblinaPantano.dispose();
    this.posProc?.dispose();
    this.posProc = null;
    this.destaqueHover.geometry.dispose();
    (this.destaqueHover.material as THREE.Material).dispose();
    this.destaqueFixo.geometry.dispose();
    (this.destaqueFixo.material as THREE.Material).dispose();
    this.atlas.dispose();
    this.atlasBump.dispose();
    this.mapaDebugTex.dispose();
    this.mapaMetaTex.dispose();
    this.matTerreno.dispose();
    this.matAgua.dispose();
    this.envRT?.dispose();
    this.envRT = null;
    this.ceu.dispose();
    const gl = this.renderer.getContext();
    this.renderer.dispose();
    liberarContextoWebGL(gl);

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

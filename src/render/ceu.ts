/**
 * Sistema de céu procedural, sol/lua hexagonais em movimento, nuvens 3D low-poly facetadas,
 * iluminação 3-pontos com alto contraste de sombras, ciclo de dia e noite (0–24h)
 * e neblina atmosférica sincronizada ao horizonte.
 *
 * Paleta natural ao longo do dia:
 *   - Nascer do sol (~5h–8h): leve roxo/lavanda na luz natural, nuvens e horizonte
 *   - Dia (~9h–15h30): céu azul cobalto vibrante com sol hexagonal dourado e nuvens brancas/azuladas
 *   - Pôr do sol (~16h–19h30): laranja dourado quente na luz e horizonte com sombras frias
 *   - Noite (~20h–4h30): céu noturno azul-marinho estrelado com lua hexagonal e luar reforçado
 */

import * as THREE from 'three';
import { clamp, smoothstep } from '../gen/ruido';
import {
  HORA_INICIAL_JOGO,
  LADOS_HEXAGONO,
  type BlocoNuvemLowPoly,
  calcularFatoresCicloHora,
  calcularIntensidadesLuzHora,
  deformarVerticeNuvemLowPoly,
  gerarNuvensLowPoly,
} from './ceuLogica';
import {
  BRILHO_CORPO_LUA,
  OPACIDADE_HALO_LUA,
  OPACIDADE_MOLDURA_LUA,
  TAMANHO_TEXTURA_LUA,
  gerarPixelsTexturaLua,
} from './luaTextura';

interface EstadoLuzHora {
  corSol: THREE.Color;
  intensidadeSol: number;
  corCeu: THREE.Color;
  corSolo: THREE.Color;
  intensidadeHemi: number;
  intensidadeAmbiente: number;
  corRim: THREE.Color;
  intensidadeRim: number;
  intensidadeEnv: number;
  corFundo: THREE.Color;
  corNeblina: THREE.Color;
  exposicao: number;
  brilhoAgua: number;
  fatorNoite: number;
}

const RAIO_DOMO = 900;
const DIST_ASTRO = 820;
const ALTITUDE_NUVENS = 172;
const TAM_CAMPO_NUVENS = 1120;
const MEIO_CAMPO_NUVENS = TAM_CAMPO_NUVENS * 0.5;
const VEL_NUVENS_X = 4.2;
const VEL_NUVENS_Z = 1.4;

// Paleta de iluminação natural (sol/lua, hemisfério e solo)
const COR_SOL_NOITE = new THREE.Color('#6f95d8'); // luar prateado suave para iluminar levemente à noite
const COR_SOL_ALBA = new THREE.Color('#d79cf0'); // leve roxo/lavanda ao nascer do sol
const COR_SOL_DIA = new THREE.Color('#fff4d8');
const COR_SOL_OCASO = new THREE.Color('#ff9442'); // laranja quente ao se pôr

const COR_CEU_NOITE = new THREE.Color('#1a2f55');
const COR_CEU_ALBA = new THREE.Color('#9c7bd1');
const COR_CEU_DIA = new THREE.Color('#78beff');
const COR_CEU_OCASO = new THREE.Color('#6a69ad');

const COR_SOLO_NOITE = new THREE.Color('#0c1426');
const COR_SOLO_ALBA = new THREE.Color('#4d3b63');
const COR_SOLO_DIA = new THREE.Color('#574c3c');
const COR_SOLO_OCASO = new THREE.Color('#453340');

// Preenchimento ambiente equilibrado (evita blocos pretos em sombra sem lavar a noite)
const COR_AMB_NOITE = new THREE.Color('#2c4270');
const COR_AMB_ALBA = new THREE.Color('#a68ec8');
const COR_AMB_DIA = new THREE.Color('#dbe8fa');
const COR_AMB_OCASO = new THREE.Color('#ba98ab');

// Gradiente do domo do céu (zênite, meio, horizonte)
const COR_ZENITE_NOITE = new THREE.Color('#01030a');
const COR_ZENITE_ALBA = new THREE.Color('#3b2d7a');
const COR_ZENITE_DIA = new THREE.Color('#0a4bc2');
const COR_ZENITE_OCASO = new THREE.Color('#1c3478');

const COR_MEIO_NOITE = new THREE.Color('#040a1a');
const COR_MEIO_ALBA = new THREE.Color('#775cc4');
const COR_MEIO_DIA = new THREE.Color('#1d7cf0');
const COR_MEIO_OCASO = new THREE.Color('#7a548e');

const COR_HORIZ_NOITE = new THREE.Color('#07122a');
const COR_HORIZ_ALBA = new THREE.Color('#c88ee0');
const COR_HORIZ_DIA = new THREE.Color('#66c4ff');
const COR_HORIZ_OCASO = new THREE.Color('#ff9242');

// Halo e corpo do sol hexagonal
const COR_HALO_ALBA = new THREE.Color('#e0a6ff');
const COR_HALO_DIA = new THREE.Color('#ffe066');
const COR_HALO_OCASO = new THREE.Color('#ff7b24');

const COR_NUVEM_LUZ_NOITE = new THREE.Color('#1d2c4d');
const COR_NUVEM_LUZ_ALBA = new THREE.Color('#f0dcff');
const COR_NUVEM_LUZ_DIA = new THREE.Color('#ffffff');
const COR_NUVEM_LUZ_OCASO = new THREE.Color('#ffc491');

const COR_NUVEM_SOMBRA_NOITE = new THREE.Color('#060b17');
const COR_NUVEM_SOMBRA_ALBA = new THREE.Color('#7c62a8');
const COR_NUVEM_SOMBRA_DIA = new THREE.Color('#8cb6ed');
const COR_NUVEM_SOMBRA_OCASO = new THREE.Color('#6a5b8f');

// Neblina/fundo mais contido no modo mapa isométrico distante
const COR_FUNDO_ISO_DIA = new THREE.Color('#1a5596');
const COR_FUNDO_ISO_ALBA = new THREE.Color('#4a3970');
const COR_FUNDO_ISO_OCASO = new THREE.Color('#5a436e');
const COR_FUNDO_ISO_NOITE = new THREE.Color('#050b1a');

const VERTEX_DOMO_CEU = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_DOMO_CEU = /* glsl */ `
  uniform vec3 uCorZenite;
  uniform vec3 uCorMeio;
  uniform vec3 uCorHorizonte;
  uniform vec3 uCorGlowSol;
  uniform vec3 uDirSolVisual;
  uniform float uFatorNoite;
  uniform float uFatorCrepusculo;
  uniform float uTempo;

  varying vec3 vDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vDir);
    float y = clamp(d.y, 0.0, 1.0);

    // Gradiente de 3 faixas idêntico ao céu vibrante de azul-cobalto até ciano luminoso no horizonte
    vec3 col = mix(uCorHorizonte, uCorMeio, pow(y, 0.42));
    col = mix(col, uCorZenite, pow(y, 1.25));

    // Faixa suave exatamente no horizonte para emendar sem corte com a neblina do terreno
    float faixaHoriz = smoothstep(0.18, 0.0, abs(d.y));
    col = mix(col, uCorHorizonte, faixaHoriz * 0.52);

    // Halo atmosférico suave ao redor do sol em movimento
    float cosSol = max(dot(d, normalize(uDirSolVisual)), 0.0);
    float haloAmplo = pow(cosSol, 4.0) * 0.22;
    float haloMedio = pow(cosSol, 18.0) * 0.42;
    float visSol = smoothstep(-0.14, 0.12, uDirSolVisual.y);
    col += uCorGlowSol * (haloAmplo + haloMedio) * visSol * (1.0 - uFatorNoite * 0.85);

    // Brilho direcional no horizonte durante nascer (roxo/lilás) e pôr do sol (laranja)
    float horizSol = pow(cosSol, 2.2) * smoothstep(0.45, -0.02, y) * uFatorCrepusculo;
    col = mix(col, uCorGlowSol * 1.15, clamp(horizSol * 0.52, 0.0, 0.65));

    // Estrelas sutis cintilando à noite
    if (uFatorNoite > 0.04 && d.y > 0.03) {
      vec3 g = floor(d * 190.0);
      vec3 f = fract(d * 190.0) - 0.5;
      float h = hash31(g);
      if (h > 0.992) {
        float dist = length(f);
        float brilho = smoothstep(0.32, 0.05, dist);
        float cintila = 0.72 + 0.28 * sin(uTempo * (1.6 + h * 4.0) + h * 120.0);
        float maskHoriz = smoothstep(0.03, 0.24, d.y);
        col += vec3(0.82, 0.90, 1.0) * brilho * cintila * maskHoriz * uFatorNoite * 0.95;
      }
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const VERTEX_HALO_ASTRO = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_HALO_SOL = /* glsl */ `
  uniform vec3 uCor;
  uniform float uOpacidade;
  varying vec2 vUv;

  // Distância assinada exata para hexágono regular de topo plano (alinha com CircleGeometry(..., 6))
  float sdHexagon(vec2 p, float r) {
    const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
    p = abs(p);
    p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
    p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
  }

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float dHex = sdHexagon(p, 0.17);
    float glowRad = pow(clamp(1.0 - r, 0.0, 1.0), 2.3) * 0.45;
    float glowHex = smoothstep(0.24, -0.02, dHex) * 0.65;
    float alpha = (glowRad + glowHex) * uOpacidade;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(uCor * (1.1 + glowHex * 0.45), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const VERTEX_NUVEM_LOWPOLY = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vDir;
  varying float vDistXZ;
  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    // Inversa-transposta exata para colunas ortogonais rotacionadas com escala não uniforme
    vec3 c0 = instanceMatrix[0].xyz;
    vec3 c1 = instanceMatrix[1].xyz;
    vec3 c2 = instanceMatrix[2].xyz;
    vec3 nCorr = (c0 / max(dot(c0, c0), 1e-5)) * normal.x
               + (c1 / max(dot(c1, c1), 1e-5)) * normal.y
               + (c2 / max(dot(c2, c2), 1e-5)) * normal.z;
    vNormal = normalize(mat3(modelMatrix) * nCorr);
    vec3 rel = wp.xyz - cameraPosition;
    vDir = normalize(rel);
    vDistXZ = length(rel.xz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_NUVEM_LOWPOLY = /* glsl */ `
  uniform vec3 uDirSolVisual;
  uniform vec3 uCorLuz;
  uniform vec3 uCorSombra;
  uniform vec3 uCorHorizonte;
  uniform vec3 uCorMeio;
  uniform vec3 uCorZenite;

  varying vec3 vNormal;
  varying vec3 vDir;
  varying float vDistXZ;

  void main() {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, normalize(uDirSolVisual));
    float ladoSuave = smoothstep(-0.35, 0.72, ndl);
    float ladoDegrau = floor(clamp(ndl * 0.5 + 0.5, 0.0, 0.999) * 4.0) / 3.0;
    float ladoLuz = mix(ladoSuave, ladoDegrau, 0.32);
    float topoBoost = smoothstep(0.32, 0.92, n.y) * 0.30;
    float sombraBase = smoothstep(-0.12, -0.82, n.y) * 0.78;

    float fLuz = clamp(ladoLuz * 0.84 + topoBoost - sombraBase, 0.0, 1.0);
    vec3 col = mix(uCorSombra, uCorLuz, fLuz);

    // Dissolve nuvens distantes exatamente na cor do céu naquela direção (sem popping ou erros de transparência)
    float ySky = clamp(vDir.y, 0.0, 1.0);
    vec3 corCeu = mix(uCorHorizonte, uCorMeio, pow(ySky, 0.42));
    corCeu = mix(corCeu, uCorZenite, pow(ySky, 1.25));
    float distFade = smoothstep(320.0, 540.0, vDistXZ);
    col = mix(col, corCeu, distFade);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function criarGeometriaNuvemLowPoly(): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(0.58, 0);
  const pos = base.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [nx, ny, nz] = deformarVerticeNuvemLowPoly(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, nx, ny, nz);
  }
  const facetada = base.index ? base.toNonIndexed() : base;
  if (facetada !== base) base.dispose();
  facetada.computeVertexNormals();
  return facetada;
}



export class ControladorCeuELuz {
  readonly sol: THREE.DirectionalLight;
  readonly hemisferio: THREE.HemisphereLight;
  readonly ambiente: THREE.AmbientLight;
  readonly rim: THREE.DirectionalLight;
  readonly estado: EstadoLuzHora;
  readonly dirSol = new THREE.Vector3();
  readonly dirSolVisual = new THREE.Vector3(0.5, 0.7, 0.34).normalize();
  readonly dirLuaVisual = new THREE.Vector3(-0.5, 0.5, -0.34).normalize();
  readonly grupoCeu = new THREE.Group();

  private readonly fog: THREE.Fog;
  private readonly scene: THREE.Scene;
  private modoFP = false;

  // Elementos visuais do céu
  private readonly meshDomo: THREE.Mesh;
  private readonly matDomo: THREE.ShaderMaterial;

  private readonly grupoSol = new THREE.Group();
  private readonly meshSolNucleo: THREE.Mesh;
  private readonly matSolNucleo: THREE.MeshBasicMaterial;
  private readonly meshSolBorda: THREE.Mesh;
  private readonly matSolBorda: THREE.MeshBasicMaterial;
  private readonly meshSolHalo: THREE.Mesh;
  private readonly matSolHalo: THREE.ShaderMaterial;

  private readonly grupoLua = new THREE.Group();
  private readonly matLuaBorda: THREE.MeshBasicMaterial;
  private readonly matLua: THREE.MeshBasicMaterial;
  private readonly texturaLua: THREE.DataTexture;
  private readonly matLuaHalo: THREE.ShaderMaterial;

  private readonly blocosNuvem: BlocoNuvemLowPoly[];
  private readonly meshNuvens: THREE.InstancedMesh;
  private readonly matNuvens: THREE.ShaderMaterial;
  private readonly dummyNuvem = new THREE.Object3D();
  private ultimaHoraCalc = Number.NaN;
  private ultimoModoFPCeu = false;
  private ultimoTempoNuvens = -1;
  private ultimaNuvemCamX = Number.NaN;
  private ultimaNuvemCamZ = Number.NaN;

  // Cores reutilizáveis (zero GC por frame)
  private readonly corZenite = new THREE.Color();
  private readonly corMeio = new THREE.Color();
  private readonly corHoriz = new THREE.Color();
  private readonly corHaloSol = new THREE.Color();
  private readonly corNuvemLuz = new THREE.Color();
  private readonly corNuvemSombra = new THREE.Color();
  private readonly corFundoIso = new THREE.Color();
  private readonly corAmbiente = new THREE.Color();
  private readonly posAstroTemp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Luz chave direcional (sol/lua equilibrados com preenchimento para manter relevo legível)
    this.sol = new THREE.DirectionalLight('#fff4d8', 2.35);
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(1024, 1024);
    this.sol.shadow.camera.near = 20;
    this.sol.shadow.camera.far = 1100;
    this.sol.shadow.bias = -0.0005;
    this.sol.shadow.normalBias = 0.04;
    this.sol.shadow.radius = 1.0;
    scene.add(this.sol);
    scene.add(this.sol.target);

    // Preenchimento hemisférico (céu/solo) para modelagem suave das faces verticais dos blocos
    this.hemisferio = new THREE.HemisphereLight('#78beff', '#574c3c', 0.78);
    scene.add(this.hemisferio);

    // Preenchimento ambiente equilibrado entre dia e noite
    this.ambiente = new THREE.AmbientLight('#dbe8fa', 0.26);
    scene.add(this.ambiente);

    // Luz de recorte suave para separar silhuetas sem lavar as sombras
    this.rim = new THREE.DirectionalLight('#78beff', 0.24);
    this.rim.position.set(-140, 90, -160);
    scene.add(this.rim);

    this.fog = new THREE.Fog('#1a5596', 1900, 4200);
    scene.fog = this.fog;
    scene.background = new THREE.Color('#1a5596');

    // Domo do céu atmosférico
    this.matDomo = new THREE.ShaderMaterial({
      uniforms: {
        uCorZenite: { value: new THREE.Color('#0a4bc2') },
        uCorMeio: { value: new THREE.Color('#1d7cf0') },
        uCorHorizonte: { value: new THREE.Color('#66c4ff') },
        uCorGlowSol: { value: new THREE.Color('#ffe066') },
        uDirSolVisual: { value: new THREE.Vector3(0.5, 0.7, 0.34).normalize() },
        uFatorNoite: { value: 0 },
        uFatorCrepusculo: { value: 0 },
        uTempo: { value: 0 },
      },
      vertexShader: VERTEX_DOMO_CEU,
      fragmentShader: FRAGMENT_DOMO_CEU,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
    });
    this.meshDomo = new THREE.Mesh(new THREE.SphereGeometry(RAIO_DOMO, 32, 20), this.matDomo);
    this.meshDomo.renderOrder = -10;
    this.meshDomo.frustumCulled = false;
    this.grupoCeu.add(this.meshDomo);

    // Sol hexagonal luminoso (núcleo branco-creme + moldura dourada hexagonal + halo hexagonal suave)
    this.matSolHalo = new THREE.ShaderMaterial({
      uniforms: {
        uCor: { value: new THREE.Color('#ffe066') },
        uOpacidade: { value: 0.9 },
      },
      vertexShader: VERTEX_HALO_ASTRO,
      fragmentShader: FRAGMENT_HALO_SOL,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.meshSolHalo = new THREE.Mesh(new THREE.PlaneGeometry(292, 292), this.matSolHalo);
    this.meshSolHalo.renderOrder = -9;
    this.grupoSol.add(this.meshSolHalo);

    this.matSolBorda = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe066'),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      fog: false,
    });
    this.meshSolBorda = new THREE.Mesh(new THREE.CircleGeometry(56, LADOS_HEXAGONO), this.matSolBorda);
    this.meshSolBorda.position.z = 1;
    this.meshSolBorda.renderOrder = -8;
    this.grupoSol.add(this.meshSolBorda);

    this.matSolNucleo = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fffbe8').multiplyScalar(1.35),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      fog: false,
    });
    this.meshSolNucleo = new THREE.Mesh(new THREE.CircleGeometry(38, LADOS_HEXAGONO), this.matSolNucleo);
    this.meshSolNucleo.position.z = 2;
    this.meshSolNucleo.renderOrder = -8;
    this.grupoSol.add(this.meshSolNucleo);
    this.grupoCeu.add(this.grupoSol);

    // Lua noturna: disco redondo com textura lunar, moldura hexagonal discreta e halo suave reduzido
    this.matLuaHalo = new THREE.ShaderMaterial({
      uniforms: {
        uCor: { value: new THREE.Color('#7f9fd0') },
        uOpacidade: { value: 0 },
      },
      vertexShader: VERTEX_HALO_ASTRO,
      fragmentShader: FRAGMENT_HALO_SOL,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const meshLuaHalo = new THREE.Mesh(new THREE.PlaneGeometry(196, 196), this.matLuaHalo);
    meshLuaHalo.renderOrder = -9;
    this.grupoLua.add(meshLuaHalo);

    this.matLuaBorda = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7f96b8'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const meshLuaBorda = new THREE.Mesh(new THREE.CircleGeometry(38, LADOS_HEXAGONO), this.matLuaBorda);
    meshLuaBorda.position.z = 1;
    meshLuaBorda.renderOrder = -8;
    this.grupoLua.add(meshLuaBorda);

    // Textura lunar procedural (mares de basalto, crateras com borda clara/sombra, tons prata)
    this.texturaLua = new THREE.DataTexture(
      gerarPixelsTexturaLua(TAMANHO_TEXTURA_LUA),
      TAMANHO_TEXTURA_LUA,
      TAMANHO_TEXTURA_LUA,
      THREE.RGBAFormat,
    );
    this.texturaLua.colorSpace = THREE.SRGBColorSpace;
    this.texturaLua.magFilter = THREE.LinearFilter;
    this.texturaLua.minFilter = THREE.LinearMipmapLinearFilter;
    this.texturaLua.generateMipmaps = true;
    this.texturaLua.needsUpdate = true;

    // Corpo da lua: disco redondo texturizado com brilho contido (sem estourar em branco)
    this.matLua = new THREE.MeshBasicMaterial({
      map: this.texturaLua,
      color: new THREE.Color('#dfe4ec').multiplyScalar(BRILHO_CORPO_LUA),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const meshLuaCorpo = new THREE.Mesh(new THREE.CircleGeometry(33, 48), this.matLua);
    meshLuaCorpo.position.z = 2;
    meshLuaCorpo.renderOrder = -8;
    this.grupoLua.add(meshLuaCorpo);
    this.grupoCeu.add(this.grupoLua);

    // Nuvens 3D low-poly facetadas com múltiplos ângulos e sombreamento tonalizado
    this.blocosNuvem = gerarNuvensLowPoly(TAM_CAMPO_NUVENS, ALTITUDE_NUVENS);
    this.matNuvens = new THREE.ShaderMaterial({
      uniforms: {
        uDirSolVisual: { value: new THREE.Vector3(0.5, 0.7, 0.34).normalize() },
        uCorLuz: { value: new THREE.Color('#ffffff') },
        uCorSombra: { value: new THREE.Color('#8cb6ed') },
        uCorHorizonte: { value: new THREE.Color('#66c4ff') },
        uCorMeio: { value: new THREE.Color('#1d7cf0') },
        uCorZenite: { value: new THREE.Color('#0a4bc2') },
      },
      vertexShader: VERTEX_NUVEM_LOWPOLY,
      fragmentShader: FRAGMENT_NUVEM_LOWPOLY,
      fog: false,
    });
    this.meshNuvens = new THREE.InstancedMesh(
      criarGeometriaNuvemLowPoly(),
      this.matNuvens,
      this.blocosNuvem.length,
    );
    this.meshNuvens.frustumCulled = false;
    this.meshNuvens.castShadow = false;
    this.meshNuvens.receiveShadow = false;
    this.meshNuvens.renderOrder = -5;
    this.grupoCeu.add(this.meshNuvens);

    this.grupoCeu.visible = false;
    scene.add(this.grupoCeu);

    this.estado = {
      corSol: new THREE.Color('#fff4d8'),
      intensidadeSol: 2.35,
      corCeu: new THREE.Color('#78beff'),
      corSolo: new THREE.Color('#574c3c'),
      intensidadeHemi: 0.78,
      intensidadeAmbiente: 0.26,
      corRim: new THREE.Color('#78beff'),
      intensidadeRim: 0.24,
      intensidadeEnv: 0.26,
      corFundo: new THREE.Color('#1a5596'),
      corNeblina: new THREE.Color('#1a5596'),
      exposicao: 1.02,
      brilhoAgua: 0.98,
      fatorNoite: 0,
    };

    this.atualizarHora(HORA_INICIAL_JOGO, 0, 0, 90);
  }

  /**
   * Calibra o alcance da neblina linear para a câmera ativa e alterna visibilidade do céu 3D.
   */
  definirModoPrimeiraPessoa(ativo: boolean, tamanhoMapa: number): void {
    this.modoFP = ativo;
    this.grupoCeu.visible = ativo;
    if (ativo) {
      this.fog.near = 96;
      this.fog.far = Math.max(320, Math.min(540, tamanhoMapa * 0.72));
    } else {
      this.fog.near = 1900;
      this.fog.far = 4200;
    }
  }

  /**
   * Atualiza ângulo do sol/lua, cor natural ao longo do dia (roxo no nascer, laranja no pôr)
   * e contraste de sombras ao redor do alvo da câmera.
   */
  atualizarHora(hora: number, alvoX: number, alvoZ: number, raioSombra: number): void {
    const precisaAtualizarLuz =
      this.modoFP !== this.ultimoModoFPCeu ||
      Number.isNaN(this.ultimaHoraCalc) ||
      Math.abs(hora - this.ultimaHoraCalc) > 0.004;

    if (precisaAtualizarLuz) {
      this.ultimaHoraCalc = hora;
      this.ultimoModoFPCeu = this.modoFP;
      const fatores = calcularFatoresCicloHora(hora);
      const { cosA, sinA, ehDia, dia, alba, ocaso, crepusculo, noite } = fatores;

    // Direções visuais reais dos astros no domo do céu
    this.dirSolVisual.set(cosA * 0.94, sinA * 0.90, 0.34).normalize();
    this.dirLuaVisual.set(-cosA * 0.90, -sinA * 0.88, -0.34).normalize();

    // Luz direcional alinhada com a posição visível do sol (elevação mínima evita faixas de sombra rasantes)
    if (ehDia) {
      const elevLuz = Math.max(0.20, sinA * 0.90);
      this.dirSol.set(cosA * 0.94, elevLuz, 0.34).normalize();
    } else {
      const elevLua = Math.max(0.28, -sinA * 0.88);
      this.dirSol.set(-cosA * 0.90, elevLua, -0.34).normalize();
    }

    // Cores interpoladas sem alocações
    const e = this.estado;
    e.corSol.copy(COR_SOL_NOITE).lerp(COR_SOL_DIA, dia);
    e.corSol.lerp(COR_SOL_ALBA, alba * 0.88);
    e.corSol.lerp(COR_SOL_OCASO, ocaso * 0.94);

    e.corCeu.copy(COR_CEU_NOITE).lerp(COR_CEU_DIA, dia);
    e.corCeu.lerp(COR_CEU_ALBA, alba * 0.82);
    e.corCeu.lerp(COR_CEU_OCASO, ocaso * 0.72);

    e.corSolo.copy(COR_SOLO_NOITE).lerp(COR_SOLO_DIA, dia);
    e.corSolo.lerp(COR_SOLO_ALBA, alba * 0.65);
    e.corSolo.lerp(COR_SOLO_OCASO, ocaso * 0.65);

    this.corZenite.copy(COR_ZENITE_NOITE).lerp(COR_ZENITE_DIA, dia);
    this.corZenite.lerp(COR_ZENITE_ALBA, alba * 0.88);
    this.corZenite.lerp(COR_ZENITE_OCASO, ocaso * 0.82);

    this.corMeio.copy(COR_MEIO_NOITE).lerp(COR_MEIO_DIA, dia);
    this.corMeio.lerp(COR_MEIO_ALBA, alba * 0.85);
    this.corMeio.lerp(COR_MEIO_OCASO, ocaso * 0.82);

    this.corHoriz.copy(COR_HORIZ_NOITE).lerp(COR_HORIZ_DIA, dia);
    this.corHoriz.lerp(COR_HORIZ_ALBA, alba * 0.92);
    this.corHoriz.lerp(COR_HORIZ_OCASO, ocaso * 0.95);

    this.corHaloSol.copy(COR_HALO_DIA);
    this.corHaloSol.lerp(COR_HALO_ALBA, alba * 0.85);
    this.corHaloSol.lerp(COR_HALO_OCASO, ocaso * 0.96);

    this.corNuvemLuz.copy(COR_NUVEM_LUZ_NOITE).lerp(COR_NUVEM_LUZ_DIA, dia);
    this.corNuvemLuz.lerp(COR_NUVEM_LUZ_ALBA, alba * 0.85);
    this.corNuvemLuz.lerp(COR_NUVEM_LUZ_OCASO, ocaso * 0.90);

    this.corNuvemSombra.copy(COR_NUVEM_SOMBRA_NOITE).lerp(COR_NUVEM_SOMBRA_DIA, dia);
    this.corNuvemSombra.lerp(COR_NUVEM_SOMBRA_ALBA, alba * 0.85);
    this.corNuvemSombra.lerp(COR_NUVEM_SOMBRA_OCASO, ocaso * 0.85);

    this.corFundoIso.copy(COR_FUNDO_ISO_NOITE).lerp(COR_FUNDO_ISO_DIA, dia);
    this.corFundoIso.lerp(COR_FUNDO_ISO_ALBA, alba * 0.82);
    this.corFundoIso.lerp(COR_FUNDO_ISO_OCASO, ocaso * 0.85);

    if (this.modoFP) {
      e.corFundo.copy(this.corHoriz);
    } else {
      e.corFundo.copy(this.corFundoIso);
    }
    e.corNeblina.copy(e.corFundo);

    this.corAmbiente.copy(COR_AMB_NOITE).lerp(COR_AMB_DIA, dia);
    this.corAmbiente.lerp(COR_AMB_ALBA, alba * 0.72);
    this.corAmbiente.lerp(COR_AMB_OCASO, ocaso * 0.65);

    // Iluminação global acompanhando o ciclo de sol e lua (sombra legível à noite e contraste no dia)
    const intensidades = calcularIntensidadesLuzHora(fatores);
    e.intensidadeSol = intensidades.intensidadeSol;
    e.intensidadeHemi = intensidades.intensidadeHemi;
    e.intensidadeAmbiente = intensidades.intensidadeAmbiente;
    e.intensidadeRim = intensidades.intensidadeRim;
    e.intensidadeEnv = intensidades.intensidadeEnv;
    e.exposicao = intensidades.exposicao;
    e.brilhoAgua = intensidades.brilhoAgua;
    e.fatorNoite = intensidades.fatorNoite;

    this.sol.color.copy(e.corSol);
    this.sol.intensity = e.intensidadeSol;
    this.hemisferio.color.copy(e.corCeu);
    this.hemisferio.groundColor.copy(e.corSolo);
    this.hemisferio.intensity = e.intensidadeHemi;
    this.ambiente.color.copy(this.corAmbiente);
    this.ambiente.intensity = e.intensidadeAmbiente;
    this.rim.color.copy(e.corCeu);
    this.rim.intensity = e.intensidadeRim;
    this.rim.position.set(
      alvoX - this.dirSol.x * 160,
      Math.max(40, 120 - this.dirSol.y * 40),
      alvoZ - this.dirSol.z * 160,
    );
    this.scene.environmentIntensity = e.intensidadeEnv;

    this.fog.color.copy(e.corNeblina);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(e.corFundo);
    }

    // Sincroniza uniforms do domo do céu, sol, lua e nuvens
    this.matDomo.uniforms.uCorZenite.value.copy(this.corZenite);
    this.matDomo.uniforms.uCorMeio.value.copy(this.corMeio);
    this.matDomo.uniforms.uCorHorizonte.value.copy(this.corHoriz);
    this.matDomo.uniforms.uCorGlowSol.value.copy(this.corHaloSol);
    this.matDomo.uniforms.uDirSolVisual.value.copy(this.dirSolVisual);
    this.matDomo.uniforms.uFatorNoite.value = noite;
    this.matDomo.uniforms.uFatorCrepusculo.value = crepusculo;

    const visSol = smoothstep(-0.10, 0.04, this.dirSolVisual.y);
    this.grupoSol.visible = visSol > 0.01;
    this.matSolHalo.uniforms.uCor.value.copy(this.corHaloSol);
    this.matSolHalo.uniforms.uOpacidade.value = visSol * 0.92;
    this.matSolBorda.color.copy(this.corHaloSol);
    this.matSolBorda.opacity = visSol;
    this.matSolNucleo.color.copy(e.corSol).lerp(COR_SOL_DIA, 0.55).multiplyScalar(1.38);
    this.matSolNucleo.opacity = visSol;

    const visLua = smoothstep(-0.08, 0.14, this.dirLuaVisual.y) * smoothstep(0.15, 0.78, noite);
    this.grupoLua.visible = visLua > 0.01;
    this.matLua.opacity = visLua;
    this.matLuaBorda.opacity = visLua * OPACIDADE_MOLDURA_LUA;
    this.matLuaHalo.uniforms.uOpacidade.value = visLua * OPACIDADE_HALO_LUA;

    this.matNuvens.uniforms.uDirSolVisual.value.copy(ehDia ? this.dirSolVisual : this.dirLuaVisual);
    this.matNuvens.uniforms.uCorLuz.value.copy(this.corNuvemLuz);
    this.matNuvens.uniforms.uCorSombra.value.copy(this.corNuvemSombra);
    this.matNuvens.uniforms.uCorHorizonte.value.copy(this.corHoriz);
      this.matNuvens.uniforms.uCorMeio.value.copy(this.corMeio);
      this.matNuvens.uniforms.uCorZenite.value.copy(this.corZenite);
    }

    // Encaixa o frustum de sombra à grade de texels para sombras nítidas sem cintilação
    const r = clamp(raioSombra, 14, 320);
    const texel = (r * 2) / this.sol.shadow.mapSize.x;
    const snapX = Math.round(alvoX / texel) * texel;
    const snapZ = Math.round(alvoZ / texel) * texel;

    this.sol.target.position.set(snapX, 0, snapZ);
    this.sol.position.set(
      snapX + this.dirSol.x * 480,
      this.dirSol.y * 480,
      snapZ + this.dirSol.z * 480,
    );

    const sc = this.sol.shadow.camera;
    if (Math.abs(sc.right - r) > 0.8) {
      sc.left = -r;
      sc.right = r;
      sc.top = r;
      sc.bottom = -r;
      sc.updateProjectionMatrix();
    }
  }

  /**
   * Reposiciona o domo do céu, o sol/lua e envolve infinitamente as nuvens 3D ao redor da câmera.
   */
  atualizarVisual(tempo: number, camPos: THREE.Vector3, mostrarCeu: boolean): void {
    this.grupoCeu.visible = mostrarCeu;
    if (!mostrarCeu) return;

    this.matDomo.uniforms.uTempo.value = tempo;
    this.meshDomo.position.copy(camPos);

    this.posAstroTemp.copy(camPos).addScaledVector(this.dirSolVisual, DIST_ASTRO);
    this.grupoSol.position.copy(this.posAstroTemp);
    this.grupoSol.lookAt(camPos);

    this.posAstroTemp.copy(camPos).addScaledVector(this.dirLuaVisual, DIST_ASTRO);
    this.grupoLua.position.copy(this.posAstroTemp);
    this.grupoLua.lookAt(camPos);

    const dxCamN = camPos.x - this.ultimaNuvemCamX;
    const dzCamN = camPos.z - this.ultimaNuvemCamZ;
    if (
      this.ultimoTempoNuvens < 0 ||
      tempo - this.ultimoTempoNuvens >= 0.065 ||
      dxCamN * dxCamN + dzCamN * dzCamN > 0.36
    ) {
      this.ultimoTempoNuvens = tempo;
      this.ultimaNuvemCamX = camPos.x;
      this.ultimaNuvemCamZ = camPos.z;
      const driftX = tempo * VEL_NUVENS_X;
      const driftZ = tempo * VEL_NUVENS_Z;
      const yBaseCam = Math.max(0, camPos.y - 60) * 0.25;

      for (let i = 0; i < this.blocosNuvem.length; i++) {
        const b = this.blocosNuvem[i];
        const dx =
          ((((b.baseX + driftX - camPos.x + MEIO_CAMPO_NUVENS) % TAM_CAMPO_NUVENS) +
            TAM_CAMPO_NUVENS) %
            TAM_CAMPO_NUVENS) -
          MEIO_CAMPO_NUVENS;
        const dz =
          ((((b.baseZ + driftZ - camPos.z + MEIO_CAMPO_NUVENS) % TAM_CAMPO_NUVENS) +
            TAM_CAMPO_NUVENS) %
            TAM_CAMPO_NUVENS) -
          MEIO_CAMPO_NUVENS;
        this.dummyNuvem.position.set(camPos.x + dx, b.baseY + yBaseCam, camPos.z + dz);
        this.dummyNuvem.rotation.set(b.rotX, b.rotY, b.rotZ);
        this.dummyNuvem.scale.set(b.sx, b.sy, b.sz);
        this.dummyNuvem.updateMatrix();
        this.meshNuvens.setMatrixAt(i, this.dummyNuvem.matrix);
      }
      this.meshNuvens.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.meshDomo.geometry.dispose();
    this.matDomo.dispose();
    this.meshSolHalo.geometry.dispose();
    this.matSolHalo.dispose();
    this.meshSolBorda.geometry.dispose();
    this.matSolBorda.dispose();
    this.meshSolNucleo.geometry.dispose();
    this.matSolNucleo.dispose();
    this.grupoLua.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.matLua.dispose();
    this.matLuaBorda.dispose();
    this.matLuaHalo.dispose();
    this.texturaLua.dispose();
    this.meshNuvens.geometry.dispose();
    this.matNuvens.dispose();
    this.scene.remove(this.grupoCeu);
  }
}

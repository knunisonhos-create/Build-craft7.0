/**
 * Renderizador em primeira pessoa das armas e ferramentas anexadas pelo usuário:
 *   - adaga_ferro / adaga
 *   - espada_ferro / espada
 *   - machado_pedra
 *   - martelo_pedra / martelo_ferro
 *   - foice_ferro
 *   - lanca_madeira
 *   - lanca_militar
 *   - arco_simples
 *   - arco_ferro
 *
 * Usa cena sobreposta leve (depth clear), formas hexagonais e texturas 32×32 NearestFilter.
 */

import * as THREE from 'three';
import type { TipoItemId } from '../jogo/inventarioLogica';

type ModeloArma =
  | 'nenhum'
  | 'adaga'
  | 'espada'
  | 'machado_pedra'
  | 'pa_madeira'
  | 'pederneira_pedra'
  | 'martelo_pedra'
  | 'martelo_ferro'
  | 'foice_ferro'
  | 'lanca_madeira'
  | 'lanca_militar'
  | 'arco_simples'
  | 'arco_ferro';

const UP = new THREE.Vector3(0, 1, 0);
const ez = (x: number) => x * x * (3 - 2 * x);
const sat = (x: number) => Math.min(1, Math.max(0, x));

function keyInterp(p: number, k: Array<[number, number]>): number {
  for (let i = 1; i < k.length; i++) {
    if (p <= k[i][0]) {
      const a = k[i - 1];
      const b = k[i];
      const u = ez((p - a[0]) / Math.max(0.0001, b[0] - a[0]));
      return a[1] + (b[1] - a[1]) * u;
    }
  }
  return k[k.length - 1][1];
}

function stretch(q: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
  const d = b.clone().sub(a);
  const len = Math.max(0.0001, d.length());
  q.position.copy(a).addScaledVector(d, 0.5);
  q.scale.y = len;
  q.quaternion.setFromUnitVectors(UP, d.normalize());
}

function criarTextura32(
  fn: (x: number, y: number) => [number, number, number],
  rep = 3,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    for (let j = 0; j < 32; j++) {
      for (let i = 0; i < 32; i++) {
        const p = fn(i, j);
        const k = (j * 32 + i) * 4;
        im.data[k] = Math.max(0, Math.min(255, p[0]));
        im.data[k + 1] = Math.max(0, Math.min(255, p[1]));
        im.data[k + 2] = Math.max(0, Math.min(255, p[2]));
        im.data[k + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function resolverModelo(itemId: TipoItemId | null): ModeloArma {
  switch (itemId) {
    case 'adaga':
    case 'adaga_ferro':
      return 'adaga';
    case 'espada':
    case 'espada_cobre':
    case 'espada_ferro':
      return 'espada';
    case 'machado_pedra':
    case 'machado_cobre':
    case 'machado_ferro':
      return 'machado_pedra';
    case 'pa_madeira':
      return 'pa_madeira';
    case 'pederneira_pedra':
      return 'pederneira_pedra';
    case 'picareta_pedra':
    case 'martelo_pedra':
      return 'martelo_pedra';
    case 'picareta_cobre':
    case 'picareta_ferro':
    case 'martelo_cobre':
    case 'martelo_ferro':
      return 'martelo_ferro';
    case 'foice_pedra':
    case 'foice_cobre':
    case 'foice_ferro':
      return 'foice_ferro';
    case 'lanca_madeira':
    case 'lanca_cobre':
      return 'lanca_madeira';
    case 'lanca_militar':
      return 'lanca_militar';
    case 'arco_simples':
      return 'arco_simples';
    case 'arco_ferro':
      return 'arco_ferro';
    default:
      return 'nenhum';
  }
}

interface EstadoArco {
  limbs: Array<{ k: number; i: number; q: THREE.Mesh }>;
  cord: [THREE.Mesh, THREE.Mesh];
  arrow: THREE.Group;
  fly: THREE.Group;
}

export class ArmaPrimeiraPessoa {
  readonly cena = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private readonly view = new THREE.Group();
  private readonly hold = new THREE.Group();
  private readonly tool = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly drawGroup = new THREE.Group();
  private readonly armL: { up: THREE.Mesh; fore: THREE.Mesh; el: THREE.Mesh };
  private readonly armR: { up: THREE.Mesh; fore: THREE.Mesh; el: THREE.Mesh };
  private readonly armsGroup = new THREE.Group();
  private readonly grabGroup = new THREE.Group();
  private readonly grabHand = new THREE.Group();
  private readonly grabArm: { up: THREE.Mesh; fore: THREE.Mesh; el: THREE.Mesh };
  private readonly grabFingers: Array<{ prox: THREE.Group; dist: THREE.Group; splay: number }> = [];
  private readonly grabThumb: { base: THREE.Group; dist: THREE.Group };

  private readonly texturas: THREE.CanvasTexture[] = [];
  private readonly materiais: THREE.Material[] = [];
  private readonly geometrias: THREE.BufferGeometry[] = [];
  private readonly cylUnitGeo: THREE.CylinderGeometry;

  private readonly matIron: THREE.MeshPhongMaterial;
  private readonly matShine: THREE.MeshPhongMaterial;
  private readonly matDark: THREE.MeshPhongMaterial;
  private readonly matSteel: THREE.MeshPhongMaterial;
  private readonly matLeather: THREE.MeshPhongMaterial;
  private readonly matWood: THREE.MeshPhongMaterial;
  private readonly matWoodLight: THREE.MeshPhongMaterial;
  private readonly matBurnt: THREE.MeshPhongMaterial;
  private readonly matRock: THREE.MeshPhongMaterial;
  private readonly matEdge: THREE.MeshPhongMaterial;
  private readonly matGrass: THREE.MeshPhongMaterial;
  private readonly matPlume: THREE.MeshPhongMaterial;
  private readonly matWhite: THREE.MeshPhongMaterial;
  private readonly matSkin: THREE.MeshPhongMaterial;
  private readonly matSleeve: THREE.MeshPhongMaterial;

  private readonly modelos: Record<Exclude<ModeloArma, 'nenhum'>, THREE.Group>;
  private readonly arcos: { arco_simples: EstadoArco; arco_ferro: EstadoArco };
  private readonly aimSpear = new THREE.Quaternion().setFromUnitVectors(
    UP,
    new THREE.Vector3(-0.16, 0.25, -1).normalize(),
  );
  private readonly uprightSpear = new THREE.Quaternion().setFromUnitVectors(
    UP,
    new THREE.Vector3(-0.08, 1, -0.45).normalize(),
  );

  private modeloAtual: ModeloArma = 'nenhum';
  private tempo = 0;
  private hitStart = -9;
  private tensaoArcoManual = 0;
  private arcoSolturaStart = -9;
  private grabStart = -9;
  private readonly grabDur = 0.64;
  private low = 0;
  private halfW = 1;

  constructor(largura: number, altura: number) {
    this.camera = new THREE.PerspectiveCamera(60, Math.max(0.1, largura / Math.max(1, altura)), 0.05, 20);
    this.halfW = 0.577 * this.camera.aspect;

    this.cena.add(new THREE.HemisphereLight(0xffffff, 0x445533, 0.9));
    const sun = new THREE.DirectionalLight(0xfff0d0, 0.8);
    sun.position.set(-1, 2, 2);
    this.cena.add(sun);
    const rim = new THREE.DirectionalLight(0x88aaff, 0.35);
    rim.position.set(2, 1, -2);
    this.cena.add(rim);

    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = (a: number) => (rnd() - 0.5) * 2 * a;

    const mkMat = (
      fn: (x: number, y: number) => [number, number, number],
      rep = 2,
      side: THREE.Side = THREE.FrontSide,
    ) => {
      const tex = criarTextura32(fn, rep);
      this.texturas.push(tex);
      const m = new THREE.MeshPhongMaterial({
        map: tex,
        flatShading: true,
        shininess: 0,
        specular: 0x000000,
        side,
      });
      this.materiais.push(m);
      return m;
    };

    this.matIron = mkMat(() => { const v = n(14); return [150 + v, 154 + v, 162 + v]; }, 2);
    this.matShine = mkMat(() => { const v = n(10); return [200 + v, 204 + v, 212 + v]; }, 2);
    this.matDark = mkMat(() => { const v = n(12); return [88 + v, 90 + v, 98 + v]; }, 2);
    this.matSteel = mkMat((x, y) => {
      const v = n(10) + (y % 7 === 0 ? -8 : 0);
      if ((x === 3 || x === 28) && y % 10 === 5) return [70, 72, 80];
      if (rnd() < 0.03) return [205, 210, 220];
      return [150 + v, 156 + v, 166 + v];
    }, 2);
    this.matLeather = mkMat((x, y) => {
      const v = n(10) + ((x + y * 2) % 8 < 3 ? -22 : 0);
      return [104 + v, 66 + v * 0.8, 40 + v * 0.5];
    }, 3);
    this.matWood = mkMat((x, y) => {
      const v = n(9) + Math.sin(x * 1.3 + Math.sin(y * 0.4) * 1.5) * 14;
      return [128 + v, 84 + v * 0.8, 48 + v * 0.5];
    }, 3);
    this.matWoodLight = mkMat((x) => {
      const v = n(10) + Math.sin(x * 1.6) * 9;
      return [196 + v, 156 + v * 0.9, 104 + v * 0.6];
    }, 2);
    this.matBurnt = mkMat(() => { const v = n(12); return [62 + v, 42 + v * 0.7, 28 + v * 0.5]; }, 2);
    this.matRock = mkMat((x, y) => {
      let v = n(20) + Math.sin(x * 0.6 + y * 0.35) * 12;
      if (rnd() < 0.06) v -= 35;
      return [122 + v, 122 + v, 124 + v];
    }, 2);
    this.matEdge = mkMat(() => { const v = n(18); return [168 + v, 170 + v, 176 + v]; }, 2);
    this.matGrass = mkMat((x, y) => {
      const v = n(12) + ((x + y * 2) % 6 < 2 ? -34 : 0);
      return [166 + v, 164 + v, 70 + v * 0.5];
    }, 4);
    this.matPlume = mkMat(() => { const v = n(14); return [180 + v, 40 + v * 0.5, 36 + v * 0.5]; }, 2);
    this.matWhite = mkMat((_, y) => {
      const v = n(8) + (y % 4 ? 0 : -30);
      return [222 + v, 218 + v, 208 + v];
    }, 2);
    this.matSkin = mkMat(() => { const v = n(9); return [214 + v, 160 + v, 122 + v * 0.9]; }, 3);
    this.matSleeve = mkMat((x, y) => {
      const v = n(8) + ((x + y) % 2 ? 5 : -5);
      return [128 + v, 90 + v * 0.8, 58 + v * 0.6];
    }, 2);

    this.cylUnitGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
    this.geometrias.push(this.cylUnitGeo);

    this.cena.add(this.view);
    this.view.add(this.hold);
    this.hold.add(this.tool);
    this.hold.add(this.hand);
    this.hold.add(this.drawGroup);
    this.cena.add(this.armsGroup);

    this.construirMao(this.hand, 1);
    const fist = new THREE.Group();
    fist.scale.setScalar(0.75);
    fist.position.set(0.035, 0, 0.02);
    this.construirMao(fist, 1);
    this.drawGroup.add(fist);
    this.drawGroup.visible = false;

    const mkArm = () => {
      const link = (ra: number, rb: number, m: THREE.Material) => {
        const g = new THREE.CylinderGeometry(rb, ra, 1, 6);
        this.geometrias.push(g);
        const q = new THREE.Mesh(g, m);
        this.armsGroup.add(q);
        return q;
      };
      return {
        up: link(0.08, 0.058, this.matSleeve),
        fore: link(0.064, 0.044, this.matSkin),
        el: link(0.07, 0.07, this.matSleeve),
      };
    };
    this.armL = mkArm();
    this.armR = mkArm();

    // Mão direita articulada para coleta manual (abrir mão -> fechar dedos -> retornar)
    this.cena.add(this.grabGroup);
    this.grabGroup.add(this.grabHand);
    const grabArmParent = this.grabGroup;
    const mkGrabLink = (ra: number, rb: number, m: THREE.Material) => {
      const g = new THREE.CylinderGeometry(rb, ra, 1, 6);
      this.geometrias.push(g);
      const q = new THREE.Mesh(g, m);
      grabArmParent.add(q);
      return q;
    };
    this.grabArm = {
      up: mkGrabLink(0.08, 0.058, this.matSleeve),
      fore: mkGrabLink(0.064, 0.044, this.matSkin),
      el: mkGrabLink(0.07, 0.07, this.matSleeve),
    };
    this.grabThumb = this.construirMaoColeta(this.grabHand);
    this.grabGroup.visible = false;

    const adaga = this.criarAdaga();
    const espada = this.criarEspada();
    const machado = this.criarMachadoPedra();
    const paMadeira = this.criarPaMadeira();
    const pederneira = this.criarPederneiraPedra();
    const marteloPedra = this.criarMartelo(false);
    const marteloFerro = this.criarMartelo(true);
    const foice = this.criarFoiceFerro();
    const lancaMadeira = this.criarLancaMadeira();
    const lancaMilitar = this.criarLancaMilitar();
    const arcoSimplesRes = this.criarArco(false);
    const arcoFerroRes = this.criarArco(true);

    this.modelos = {
      adaga,
      espada,
      machado_pedra: machado,
      pa_madeira: paMadeira,
      pederneira_pedra: pederneira,
      martelo_pedra: marteloPedra,
      martelo_ferro: marteloFerro,
      foice_ferro: foice,
      lanca_madeira: lancaMadeira,
      lanca_militar: lancaMilitar,
      arco_simples: arcoSimplesRes.grupo,
      arco_ferro: arcoFerroRes.grupo,
    };
    this.arcos = {
      arco_simples: arcoSimplesRes.estado,
      arco_ferro: arcoFerroRes.estado,
    };

    for (const key of Object.keys(this.modelos) as Array<Exclude<ModeloArma, 'nenhum'>>) {
      const g = this.modelos[key];
      g.visible = false;
      this.tool.add(g);
    }
    this.arcos.arco_simples.fly.visible = false;
    this.arcos.arco_ferro.fly.visible = false;
    this.cena.add(this.arcos.arco_simples.fly, this.arcos.arco_ferro.fly);

    this.view.visible = false;
    this.armsGroup.visible = false;
  }

  private bar(
    p: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    ra: number,
    rb: number,
    m: THREE.Material,
  ): THREE.Mesh {
    const d = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(rb, ra, Math.max(0.001, d.length()), 6);
    this.geometrias.push(g);
    const q = new THREE.Mesh(g, m);
    q.position.copy(a).addScaledVector(d, 0.5);
    q.quaternion.setFromUnitVectors(UP, d.normalize());
    p.add(q);
    return q;
  }

  private barStretch(
    p: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    ra: number,
    rb: number,
    m: THREE.Material,
  ): THREE.Mesh {
    const g = new THREE.CylinderGeometry(rb, ra, 1, 6);
    this.geometrias.push(g);
    const q = new THREE.Mesh(g, m);
    stretch(q, a, b);
    p.add(q);
    return q;
  }

  private construirMao(parent: THREE.Object3D, s: number): void {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(parent, V(s * 0.035, -0.06, 0.02), V(s * 0.035, 0.06, 0.02), 0.047, 0.047, this.matSkin);
    for (let k = 0; k < 4; k++) {
      const y = -0.045 + k * 0.03;
      this.bar(parent, V(s * 0.045, y, -0.005), V(s * 0.005, y, -0.048), 0.017, 0.016, this.matSkin);
      this.bar(parent, V(s * 0.005, y, -0.048), V(-s * 0.038, y, -0.018), 0.016, 0.014, this.matSkin);
    }
    this.bar(parent, V(s * 0.02, 0.05, 0.045), V(-s * 0.036, 0.062, 0.01), 0.022, 0.017, this.matSkin);
  }

  /** Mão direita articulada com palma horizontal e 5 dedos dobráveis para animação de coleta. */
  private construirMaoColeta(parent: THREE.Object3D): { base: THREE.Group; dist: THREE.Group } {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Palma achatada estendida para -Z (longe da câmera)
    const palma = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.038, 0.125), this.matSkin);
    this.geometrias.push(palma.geometry);
    palma.position.set(0, 0, -0.015);
    parent.add(palma);

    // Pulso conectando ao antebraço
    this.bar(parent, V(0, 0, 0.035), V(0, 0, 0.085), 0.045, 0.042, this.matSkin);

    // 4 dedos articulados (indicador à esquerda -> mindinho à direita)
    const xs = [-0.044, -0.015, 0.015, 0.044];
    const lens1 = [0.052, 0.058, 0.054, 0.044];
    const lens2 = [0.042, 0.046, 0.043, 0.034];
    const splays = [-0.16, -0.05, 0.06, 0.18];

    for (let i = 0; i < 4; i++) {
      const prox = new THREE.Group();
      prox.position.set(xs[i], 0.002, -0.074);
      parent.add(prox);
      this.bar(prox, V(0, 0, 0), V(0, 0, -lens1[i]), 0.014, 0.013, this.matSkin);

      const dist = new THREE.Group();
      dist.position.set(0, 0, -lens1[i]);
      prox.add(dist);
      this.bar(dist, V(0, 0, 0), V(0, 0, -lens2[i]), 0.013, 0.011, this.matSkin);

      this.grabFingers.push({ prox, dist, splay: splays[i] });
    }

    // Polegar articulado na lateral esquerda (mão direita)
    const thumbBase = new THREE.Group();
    thumbBase.position.set(-0.058, -0.002, 0.002);
    parent.add(thumbBase);
    this.bar(thumbBase, V(0, 0, 0), V(-0.032, 0, -0.038), 0.018, 0.015, this.matSkin);

    const thumbDist = new THREE.Group();
    thumbDist.position.set(-0.032, 0, -0.038);
    thumbBase.add(thumbDist);
    this.bar(thumbDist, V(0, 0, 0), V(-0.014, 0, -0.036), 0.015, 0.012, this.matSkin);

    return { base: thumbBase, dist: thumbDist };
  }

  private criarAdaga(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.125, 0), V(0, -0.075, 0), 0.03, 0.036, this.matDark);
    this.bar(g, V(0, -0.08, 0), V(0, 0.075, 0), 0.026, 0.026, this.matLeather);
    this.bar(g, V(0, 0.085, -0.085), V(0, 0.085, 0.085), 0.017, 0.017, this.matDark);
    this.bar(g, V(0, 0.07, 0), V(0, 0.105, 0), 0.036, 0.03, this.matDark);
    this.bar(g, V(0, 0.1, 0), V(0, 0.34, 0), 0.048, 0.042, this.matIron).scale.x = 0.26;
    this.bar(g, V(0, 0.34, 0), V(0, 0.45, 0), 0.042, 0, this.matIron).scale.x = 0.26;
    this.bar(g, V(0, 0.1, 0), V(0, 0.34, 0), 0.012, 0.01, this.matShine).scale.x = 1.25;
    return g;
  }

  private criarEspada(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.175, 0), V(0, -0.115, 0), 0.032, 0.042, this.matDark);
    this.bar(g, V(0, -0.12, 0), V(0, 0.085, 0), 0.027, 0.027, this.matLeather);
    this.bar(g, V(0, 0.095, 0), V(0, 0.095, 0.14), 0.022, 0.016, this.matDark);
    this.bar(g, V(0, 0.095, 0), V(0, 0.095, -0.14), 0.022, 0.016, this.matDark);
    this.bar(g, V(0, 0.075, 0), V(0, 0.125, 0), 0.045, 0.038, this.matDark);
    this.bar(g, V(0, 0.12, 0), V(0, 0.66, 0), 0.052, 0.043, this.matIron).scale.x = 0.24;
    this.bar(g, V(0, 0.66, 0), V(0, 0.8, 0), 0.043, 0, this.matIron).scale.x = 0.24;
    this.bar(g, V(0, 0.12, 0), V(0, 0.62, 0), 0.013, 0.01, this.matShine).scale.x = 1.2;
    return g;
  }

  private criarMachadoPedra(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.17, 0), V(0.012, 0.14, 0), 0.03, 0.026, this.matWood);
    this.bar(g, V(0.012, 0.14, 0), V(0, 0.39, 0), 0.026, 0.032, this.matWood);
    this.bar(g, V(0, 0.39, 0), V(0, 0.56, 0), 0.032, 0.024, this.matWood);

    const head = new THREE.Group();
    head.position.set(0, 0.45, 0);
    g.add(head);
    this.bar(head, V(0, 0, 0.1), V(0, 0, 0.04), 0.04, 0.065, this.matRock).scale.x = 0.65;
    this.bar(head, V(0, 0, 0.04), V(0, -0.005, -0.1), 0.065, 0.085, this.matRock).scale.x = 0.55;
    this.bar(head, V(0, -0.005, -0.1), V(0, -0.015, -0.17), 0.085, 0.115, this.matRock).scale.x = 0.38;
    this.bar(head, V(0, -0.015, -0.17), V(0, -0.022, -0.215), 0.115, 0.05, this.matEdge).scale.x = 0.14;

    for (let i = 0; i < 4; i++) {
      for (const [y, r] of [[0.325, 0.038], [0.51, 0.034]]) {
        const h = y + i * 0.018;
        this.bar(g, V(0, h, 0), V(0, h + 0.015, 0), r + (i % 2) * 0.003, r + (i % 2) * 0.003, this.matGrass);
      }
    }
    for (const s of [-1, 1]) {
      for (const o of [-0.018, 0.018]) {
        this.bar(head, V(s * 0.05, -0.075, 0.035 + o), V(s * 0.05, 0.075, -0.035 + o), 0.009, 0.009, this.matGrass);
        this.bar(head, V(s * 0.05, -0.075, -0.035 + o), V(s * 0.05, 0.075, 0.035 + o), 0.009, 0.009, this.matGrass);
      }
    }
    for (const y of [-0.078, 0.078]) {
      for (const z of [-0.03, 0, 0.03]) {
        this.bar(head, V(-0.052, y, z), V(0.052, y, z), 0.009, 0.009, this.matGrass);
      }
    }
    for (let i = 0; i < 5; i++) {
      const y = -0.14 + i * 0.02;
      this.bar(g, V(0, y, 0), V(0, y + 0.016, 0), 0.035, 0.035, this.matGrass);
    }
    return g;
  }

  private criarPaMadeira(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Cabo longo de madeira com empunhadura em T no topo/base
    this.bar(g, V(0, -0.22, 0), V(0, 0.42, 0), 0.028, 0.024, this.matWood);
    this.bar(g, V(0, -0.22, -0.075), V(0, -0.22, 0.075), 0.022, 0.022, this.matWoodLight);
    // Amarração de fibra de grama perto do encaixe da pá
    for (let i = 0; i < 4; i++) {
      const y = 0.28 + i * 0.022;
      this.bar(g, V(0, y, 0), V(0, y + 0.018, 0), 0.032, 0.032, this.matGrass);
    }
    // Empunhadura inferior
    for (let i = 0; i < 3; i++) {
      const y = -0.1 + i * 0.022;
      this.bar(g, V(0, y, 0), V(0, y + 0.018, 0), 0.031, 0.031, this.matGrass);
    }
    // Pescoço e lâmina chata de madeira esculpida levemente inclinada
    const pa = new THREE.Group();
    pa.position.set(0, 0.4, 0.005);
    pa.rotation.x = 0.16;
    g.add(pa);
    const neck = this.bar(pa, V(0, -0.02, 0), V(0, 0.08, 0), 0.036, 0.046, this.matWoodLight);
    neck.scale.x = 0.42;
    const base = this.bar(pa, V(0, 0.07, 0), V(0, 0.28, 0), 0.115, 0.105, this.matWoodLight);
    base.scale.x = 0.22;
    const ponta = this.bar(pa, V(0, 0.28, 0), V(0, 0.37, 0), 0.105, 0.038, this.matWood);
    ponta.scale.x = 0.18;
    // Nervura central de reforço
    this.bar(pa, V(0.018, 0.05, 0), V(0.014, 0.25, 0), 0.014, 0.01, this.matWood);
    return g;
  }

  private criarPederneiraPedra(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Núcleo de pedra escura lascada (sílex)
    this.bar(g, V(0, -0.04, 0.02), V(0, 0.09, 0), 0.056, 0.044, this.matDark).scale.x = 0.65;
    this.bar(g, V(0, 0.08, 0), V(0, 0.15, -0.02), 0.044, 0.02, this.matRock).scale.x = 0.6;
    // Faixa de fibra na base
    this.bar(g, V(0, -0.045, 0.02), V(0, -0.01, 0.02), 0.05, 0.05, this.matGrass);
    // Pequeno batedor metálico/pedra clara ao lado
    this.bar(g, V(0.05, 0.04, -0.06), V(-0.02, 0.14, -0.09), 0.016, 0.022, this.matShine);
    return g;
  }

  private criarMartelo(pesado: boolean): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const matHead = pesado ? this.matIron : this.matRock;
    const matCap = pesado ? this.matShine : this.matDark;

    this.bar(g, V(0, -0.17, 0), V(0, 0.56, 0), 0.028, pesado ? 0.032 : 0.026, this.matWood);
    this.bar(g, V(0, -0.14, 0), V(0, 0.06, 0), 0.033, 0.033, pesado ? this.matLeather : this.matGrass);

    const w = pesado ? 0.16 : 0.125;
    const r = pesado ? 0.088 : 0.072;
    this.bar(g, V(0, 0.46, -w), V(0, 0.46, w), r, r, matHead);
    this.bar(g, V(0, 0.46, -w - 0.025), V(0, 0.46, -w), r * 0.92, r * 0.98, matCap);
    this.bar(g, V(0, 0.46, w), V(0, 0.46, w + 0.025), r * 0.98, r * 0.92, matCap);
    if (pesado) {
      this.bar(g, V(0, 0.4, 0), V(0, 0.52, 0), 0.048, 0.048, this.matDark);
    } else {
      this.bar(g, V(0, 0.37, 0), V(0, 0.42, 0), 0.038, 0.038, this.matGrass);
    }
    return g;
  }

  private criarFoiceFerro(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.17, 0), V(0, 0.27, 0), 0.028, 0.028, this.matWood);
    this.bar(g, V(0, -0.1, 0), V(0, 0.09, 0), 0.031, 0.031, this.matLeather);
    this.bar(g, V(0, -0.19, 0), V(0, -0.16, 0), 0.038, 0.038, this.matDark);
    this.bar(g, V(0, 0.22, 0), V(0, 0.3, 0), 0.037, 0.032, this.matDark);

    const P = [
      V(0, 0.28, 0),
      V(0.07, 0.37, 0),
      V(0.06, 0.48, 0),
      V(-0.03, 0.55, 0),
      V(-0.15, 0.54, 0),
      V(-0.26, 0.44, 0),
    ];
    const R = [0.022, 0.045, 0.048, 0.042, 0.03, 0];
    const flat = 0.2;
    const rings = P.map((c, i) => {
      const t = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize();
      const s = new THREE.Vector3(-t.y, t.x, 0);
      const r = R[i];
      return [0, 1, 2, 3, 4, 5].map((k) => {
        const a = (k * Math.PI) / 3;
        return c.clone().addScaledVector(s, Math.cos(a) * r).add(new THREE.Vector3(0, 0, Math.sin(a) * r * flat));
      });
    });
    const pos: number[] = [];
    const uv: number[] = [];
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, u: number[]) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      uv.push(...u);
    };
    for (let i = 0; i < P.length - 1; i++) {
      for (let k = 0; k < 6; k++) {
        const a = rings[i][k];
        const b = rings[i][(k + 1) % 6];
        const c = rings[i + 1][(k + 1) % 6];
        const d = rings[i + 1][k];
        const u = k / 6;
        const v = (k + 1) / 6;
        tri(a, b, c, [u, 0, v, 0, v, 1]);
        tri(a, c, d, [u, 0, v, 1, u, 1]);
      }
    }
    for (let k = 1; k < 5; k++) {
      tri(rings[0][0], rings[0][k + 1], rings[0][k], [0, 0, 1, 1, 1, 0]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    this.geometrias.push(geo);
    const matDouble = this.matIron.clone();
    matDouble.side = THREE.DoubleSide;
    this.materiais.push(matDouble);
    g.add(new THREE.Mesh(geo, matDouble));
    return g;
  }

  private criarLancaMadeira(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.55, 0), V(0.008, -0.1, 0), 0.022, 0.028, this.matWood);
    this.bar(g, V(0.008, -0.1, 0), V(-0.006, 0.42, 0), 0.028, 0.026, this.matWood);
    this.bar(g, V(-0.006, 0.42, 0), V(0, 0.92, 0), 0.026, 0.023, this.matWood);
    for (const [x, y] of [[0.024, 0.2], [-0.026, 0.62]]) {
      this.bar(g, V(x * 0.6, y, 0), V(x * 1.4, y + 0.025, 0.006), 0.012, 0.006, this.matBurnt);
    }
    this.bar(g, V(0, 0.92, 0), V(0, 0.98, 0), 0.023, 0.027, this.matBurnt);
    this.bar(g, V(0, 0.98, 0), V(0, 1.09, 0), 0.027, 0.016, this.matWoodLight);
    this.bar(g, V(0, 1.09, 0), V(0, 1.2, 0), 0.016, 0, this.matBurnt);
    return g;
  }

  private criarLancaMilitar(): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, -0.6, 0), V(0, -0.54, 0), 0.03, 0.03, this.matSteel);
    this.bar(g, V(0, -0.54, 0), V(0, 0.94, 0), 0.024, 0.022, this.matWood);
    this.bar(g, V(0, 0.87, 0), V(0, 0.91, 0), 0.034, 0.034, this.matPlume);
    this.bar(g, V(0, 0.94, 0), V(0, 1.01, 0), 0.043, 0.043, this.matSteel);
    this.bar(g, V(0, 1.01, 0), V(0, 1.28, 0), 0.061, 0, this.matSteel);
    return g;
  }

  private criarFlecha(comFerro: boolean): THREE.Group {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(g, V(0, 0, 0), V(0, 0, -0.56), 0.009, 0.009, this.matWood);
    if (comFerro) {
      this.bar(g, V(0, 0, -0.55), V(0, 0, -0.64), 0.024, 0, this.matIron);
    } else {
      this.bar(g, V(0, 0, -0.56), V(0, 0, -0.62), 0.009, 0, this.matWood);
    }
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      const x = Math.cos(a) * 0.018;
      const y = Math.sin(a) * 0.018;
      this.bar(g, V(x, y, -0.03), V(x * 0.5, y * 0.5, -0.14), 0.012, 0.004, this.matWhite).scale.z = 0.3;
    }
    return g;
  }

  private criarArco(reforcado: boolean): { grupo: THREE.Group; estado: EstadoArco } {
    const g = new THREE.Group();
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    this.bar(
      g,
      V(0, -0.15, 0),
      V(0, reforcado ? 0.05 : 0.07, 0),
      reforcado ? 0.027 : 0.025,
      reforcado ? 0.027 : 0.025,
      reforcado ? this.matLeather : this.matWood,
    );
    const limbs: Array<{ k: number; i: number; q: THREE.Mesh }> = [];
    for (const k of [1, -1]) {
      [
        [0.025, 0.021],
        [0.021, 0.016],
        [0.016, 0.009],
      ].forEach((r, i) => {
        limbs.push({
          k,
          i,
          q: this.barStretch(g, V(0, 0, 0), V(0, 1, 0), r[0], r[1], this.matWood),
        });
      });
    }
    const cord: [THREE.Mesh, THREE.Mesh] = [
      this.barStretch(g, V(0, 0.4, 0.11), V(0, 0, 0.11), 0.003, 0.003, this.matWhite),
      this.barStretch(g, V(0, -0.4, 0.11), V(0, 0, 0.11), 0.003, 0.003, this.matWhite),
    ];
    const arrow = this.criarFlecha(reforcado);
    arrow.position.x = 0.03;
    g.add(arrow);
    const fly = this.criarFlecha(reforcado);
    return { grupo: g, estado: { limbs, cord, arrow, fly } };
  }

  private limbPoint(k: number, i: number, f: number): THREE.Vector3 {
    const ys = [0.07, 0.2, 0.32, 0.4];
    const yBend = [0, 0, 0.012, 0.03];
    const zs = [0, -0.012, 0.035, 0.11];
    const zBend = [0, 0.008, 0.035, 0.08];
    return new THREE.Vector3(0, (ys[i] - yBend[i] * f) * k, zs[i] + zBend[i] * f);
  }

  redimensionar(largura: number, altura: number): void {
    const aspect = Math.max(0.1, largura / Math.max(1, altura));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.halfW = 0.577 * aspect;
  }

  definirArma(itemId: TipoItemId | null): void {
    const novo = resolverModelo(itemId);
    if (novo === this.modeloAtual) return;
    this.modeloAtual = novo;
    for (const key of Object.keys(this.modelos) as Array<Exclude<ModeloArma, 'nenhum'>>) {
      this.modelos[key].visible = key === novo;
    }
    this.arcos.arco_simples.fly.visible = false;
    this.arcos.arco_ferro.fly.visible = false;
    this.hitStart = -9;
    this.tensaoArcoManual = 0;
    this.arcoSolturaStart = -9;
  }

  /** Define a tensão atual da puxada manual do arco (0..1) enquanto o jogador segura o botão. */
  definirTensaoArco(tensao: number): void {
    this.tensaoArcoManual = sat(tensao);
  }

  /** Anima a soltura rápida da corda e flecha quando o jogador larga o botão. */
  dispararSolturaArco(): void {
    this.tensaoArcoManual = 0;
    this.arcoSolturaStart = this.tempo;
  }

  dispararAtaque(): boolean {
    if (this.modeloAtual === 'nenhum') return false;
    const dur = this.modeloAtual === 'arco_simples' || this.modeloAtual === 'arco_ferro' ? 1.05 : 0.72;
    if (this.tempo - this.hitStart < dur * 0.55) return false;
    this.hitStart = this.tempo;
    return true;
  }

  /** Inicia a animação de coleta manual: mão aberta para frente, fecha os dedos e retorna. */
  dispararColetaMao(): boolean {
    if (this.tempo - this.grabStart < this.grabDur * 0.7) return false;
    this.grabStart = this.tempo;
    return true;
  }

  emAnimacaoColetaMao(): boolean {
    const p = (this.tempo - this.grabStart) / this.grabDur;
    return p >= 0 && p < 1;
  }

  atualizar(dt: number, andando: boolean, visivel: boolean): void {
    this.tempo += dt;
    const t = this.tempo;

    // 1. Prioriza a animação de coleta com a mão vazia (funciona armado ou desarmado)
    const pGrab = (t - this.grabStart) / this.grabDur;
    const emGrab = visivel && pGrab >= 0 && pGrab < 1;
    if (emGrab) {
      this.view.visible = false;
      this.armsGroup.visible = false;
      this.arcos.arco_simples.fly.visible = false;
      this.arcos.arco_ferro.fly.visible = false;
      this.grabGroup.visible = true;

      // Posição da mão: sai de baixo/direita, estende para frente/centro, puxa fechada e retorna
      const x = keyInterp(pGrab, [
        [0.0, Math.min(0.42, this.halfW * 0.52)],
        [0.28, 0.06],
        [0.54, 0.03],
        [1.0, Math.min(0.42, this.halfW * 0.52)],
      ]);
      const y = keyInterp(pGrab, [
        [0.0, -0.58],
        [0.28, -0.18],
        [0.54, -0.14],
        [0.72, -0.26],
        [1.0, -0.58],
      ]);
      const z = keyInterp(pGrab, [
        [0.0, -0.46],
        [0.3, -0.96],
        [0.56, -0.9],
        [1.0, -0.42],
      ]);
      this.grabHand.position.set(x, y, z);

      // Palma voltada para cima/frente em postura natural de apanhar (dedos nunca virados para baixo)
      const rotX = keyInterp(pGrab, [
        [0.0, 0.18],
        [0.28, 0.08],
        [0.56, 0.26],
        [1.0, 0.16],
      ]);
      const rotY = keyInterp(pGrab, [
        [0.0, 0.18],
        [0.28, 0.08],
        [0.56, -0.12],
        [1.0, 0.15],
      ]);
      const rotZ = keyInterp(pGrab, [
        [0.0, -0.28],
        [0.28, -0.22],
        [0.56, -0.42],
        [1.0, -0.25],
      ]);
      this.grabHand.rotation.set(rotX, rotY, rotZ);

      // Dedos apontam para frente/cima ao abrir e fecham para cima em direção à palma ao segurar
      const curl = keyInterp(pGrab, [
        [0.0, -0.06],
        [0.24, -0.14],
        [0.44, 1.18],
        [0.64, 1.24],
        [0.88, 0.55],
        [1.0, 0.12],
      ]);
      const curlDist = keyInterp(pGrab, [
        [0.0, -0.04],
        [0.24, -0.08],
        [0.44, 1.05],
        [0.64, 1.12],
        [0.88, 0.48],
        [1.0, 0.10],
      ]);
      const abertura = keyInterp(pGrab, [
        [0.0, 0.85],
        [0.28, 1.15],
        [0.46, 0.08],
        [1.0, 0.45],
      ]);
      for (let i = 0; i < this.grabFingers.length; i++) {
        const f = this.grabFingers[i];
        f.prox.rotation.x = curl;
        f.prox.rotation.y = f.splay * abertura;
        f.dist.rotation.x = curlDist;
      }

      // Polegar fecha atravessando a palma
      const thumbCurl = keyInterp(pGrab, [
        [0.0, -0.08],
        [0.24, -0.14],
        [0.44, 0.72],
        [0.64, 0.78],
        [1.0, 0.12],
      ]);
      const thumbYaw = keyInterp(pGrab, [
        [0.0, 0.22],
        [0.26, 0.35],
        [0.46, -0.62],
        [0.64, -0.64],
        [1.0, -0.1],
      ]);
      this.grabThumb.base.rotation.set(thumbCurl, thumbYaw, thumbCurl * 0.45);
      this.grabThumb.dist.rotation.set(thumbCurl * 0.7, thumbYaw * 0.5, 0);

      // Antebraço acompanhando a mão de coleta
      this.grabGroup.updateMatrixWorld(true);
      const wrist = this.grabHand.localToWorld(new THREE.Vector3(0, 0, 0.08));
      const shoulder = new THREE.Vector3(this.halfW * 0.68, -0.56, 0.24);
      const elbow = shoulder.clone().lerp(wrist, 0.48).add(new THREE.Vector3(0.08, -0.09, 0.02));
      stretch(this.grabArm.up, shoulder, elbow);
      stretch(this.grabArm.fore, elbow, wrist);
      this.grabArm.el.position.copy(elbow);
      this.grabArm.el.scale.y = 0.08;
      this.grabArm.el.quaternion.copy(this.grabArm.fore.quaternion);
      return;
    }

    this.grabGroup.visible = false;

    const ativo = visivel && this.modeloAtual !== 'nenhum';
    this.view.visible = ativo;
    this.armsGroup.visible = ativo;
    if (!ativo) {
      this.arcos.arco_simples.fly.visible = false;
      this.arcos.arco_ferro.fly.visible = false;
      return;
    }

    const m = this.modeloAtual as Exclude<ModeloArma, 'nenhum'>;
    const ehArco = m === 'arco_simples' || m === 'arco_ferro';
    this.low += ((andando ? 1 : 0) - this.low) * Math.min(1, dt * 8);

    this.hold.position.set(0, 0, 0);
    this.hold.rotation.set(0, 0, 0);
    this.tool.position.set(0, 0, 0);
    this.tool.rotation.set(0, 0, 0);
    this.hand.position.set(0, -0.02, 0);
    this.hand.rotation.set(-0.3, 0, 0.22);
    this.drawGroup.visible = ehArco;
    this.arcos.arco_simples.fly.visible = false;
    this.arcos.arco_ferro.fly.visible = false;

    if (ehArco) {
      const arco = this.arcos[m];
      const pSoltura = (t - this.arcoSolturaStart) / 0.28;
      const emSoltura = pSoltura >= 0 && pSoltura < 1;
      const puxandoManual = this.tensaoArcoManual > 0.001;
      const a = puxandoManual
        ? Math.min(1, 0.35 + this.tensaoArcoManual * 0.65)
        : emSoltura
          ? 1 - ez(pSoltura)
          : 0;
      const shot = emSoltura && pSoltura < 0.72;
      const pull = puxandoManual ? 0.26 * ez(this.tensaoArcoManual) : 0;

      arco.arrow.visible = !shot;
      arco.arrow.position.z = 0.11 + pull;
      arco.fly.visible = false;
      this.drawGroup.position.set(0.03, 0, 0.11 + pull + (shot ? 0.07 : 0));
      this.hand.position.set(0, -0.08, 0);

      const nock = new THREE.Vector3(0, 0, 0.11 + pull);
      const f = pull / 0.26;
      for (const l of arco.limbs) {
        stretch(l.q, this.limbPoint(l.k, l.i, f), this.limbPoint(l.k, l.i + 1, f));
      }
      stretch(arco.cord[0], this.limbPoint(1, 3, f), nock);
      stretch(arco.cord[1], this.limbPoint(-1, 3, f), nock);

      const idle = new THREE.Vector3(Math.min(0.3, this.halfW * 0.3), -0.3 - this.low * 0.14, -0.95);
      this.view.position.copy(idle).lerp(new THREE.Vector3(Math.min(0.24, this.halfW * 0.36), -0.14, -0.9), a);
      const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.35, -0.6));
      const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.2, -0.2));
      this.hold.quaternion.copy(qa).slerp(qb, a);
      this.hold.position.y = Math.sin(t * 1.8) * 0.008 * (1 - a);
      if (andando) {
        const w = t * 7;
        this.hold.position.x = Math.sin(w) * 0.025;
        this.hold.position.y = -Math.abs(Math.cos(w)) * 0.035;
      }

      this.view.updateMatrixWorld(true);
      this.posicionarBracoArco(this.armL, this.hand, new THREE.Vector3(-0.045, -0.02, 0.045), new THREE.Vector3(0.14, 0.13, -0.42), new THREE.Vector3(-this.halfW * 0.5, -0.65, 0.2));
      this.posicionarBracoArco(this.armR, this.drawGroup, new THREE.Vector3(0.085, -0.02, 0.06), new THREE.Vector3(-0.22, 0.08, -0.34), new THREE.Vector3(this.halfW * 0.8, -0.55, 0.3));
      return;
    }

    // Armas corpo a corpo (mão direita)
    this.view.position.set(Math.min(0.4, this.halfW * 0.52), -0.39 - this.low * 0.18, -0.88);
    this.hold.position.y = Math.sin(t * 1.8) * 0.008;
    this.hold.rotation.z = Math.sin(t * 0.9) * 0.015;
    if (andando) {
      const a = t * 7;
      this.hold.position.x = Math.sin(a) * 0.025;
      this.hold.position.y = -Math.abs(Math.cos(a)) * 0.035;
      this.hold.rotation.z = Math.sin(a) * 0.04;
    }

    if (m === 'adaga') {
      this.tool.rotation.set(-0.65, 1.05, 0.3);
      const p = (t - this.hitStart) / 0.65;
      if (p >= 0 && p < 1) {
        this.hold.rotation.x = keyInterp(p, [[0, 0], [0.25, 0.25], [0.45, -0.75], [0.62, -0.7], [1, 0]]);
        this.hold.position.x += keyInterp(p, [[0, 0], [0.25, 0.05], [0.45, -0.22], [0.62, -0.2], [1, 0]]);
        this.hold.position.y += keyInterp(p, [[0, 0], [0.25, 0.02], [0.45, 0.1], [0.62, 0.09], [1, 0]]);
        this.hold.position.z += keyInterp(p, [[0, 0], [0.25, 0.1], [0.45, -0.35], [0.62, -0.32], [1, 0]]);
      }
    } else if (m === 'espada') {
      this.tool.rotation.set(-0.6, 1.05, 0.28);
      const p = (t - this.hitStart) / 0.85;
      if (p >= 0 && p < 1) {
        const w = 0.88 * this.halfW;
        const rest = this.view.position.clone().add(this.hold.position);
        const base = this.hold.quaternion.clone();
        const up = new THREE.Vector3(w * 0.7, 0.02, -0.82);
        const end = new THREE.Vector3(0, -1.1, -0.9);
        const d0 = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(-0.6, 1.05, 0.28));
        const tip = (x: number, y: number, z: number) =>
          new THREE.Quaternion().setFromUnitVectors(d0, new THREE.Vector3(x, y, z).normalize()).multiply(base);
        const qUp = tip(0.15, 0.98, -0.05);
        const qCut = tip(-0.55, 0.15, -0.82);
        let pos: THREE.Vector3;
        let q: THREE.Quaternion;
        if (p < 0.22) { const u = ez(p / 0.22); pos = rest.clone().lerp(up, u); q = base.clone().slerp(qUp, u); }
        else if (p < 0.28) { pos = up; q = qUp; }
        else if (p < 0.46) { const u = ez((p - 0.28) / 0.18); pos = up.clone().lerp(end, u); q = qUp.clone().slerp(qCut, u); }
        else if (p < 0.6) { pos = end; q = qCut; }
        else { const u = ez((p - 0.6) / 0.4); pos = end.clone().lerp(rest, u); q = qCut.clone().slerp(base, u); }
        this.hold.position.copy(pos).sub(this.view.position);
        this.hold.quaternion.copy(q);
      }
    } else if (m === 'machado_pedra' || m === 'martelo_pedra' || m === 'martelo_ferro') {
      this.tool.rotation.set(-0.3, 0.95, 0.22);
      const p = (t - this.hitStart) / 0.78;
      if (p >= 0 && p < 1) {
        this.hold.rotation.x = keyInterp(p, [[0, 0], [0.3, 0.55], [0.48, -1.15], [0.62, -1.05], [1, 0]]);
        this.hold.rotation.z += keyInterp(p, [[0, 0], [0.3, -0.2], [0.48, 0.35], [0.62, 0.3], [1, 0]]);
        this.hold.position.x += keyInterp(p, [[0, 0], [0.3, 0.06], [0.48, -0.22], [0.62, -0.2], [1, 0]]);
        this.hold.position.y += keyInterp(p, [[0, 0], [0.3, 0.1], [0.48, -0.02], [0.62, -0.04], [1, 0]]);
      }
    } else if (m === 'pa_madeira') {
      this.tool.rotation.set(-0.38, 0.45, 0.16);
      const p = (t - this.hitStart) / 0.72;
      if (p >= 0 && p < 1) {
        // Movimento de cavar: recua para cima, finca para frente/baixo e levanta uma pá de terra
        this.hold.rotation.x = keyInterp(p, [[0, 0], [0.22, 0.32], [0.45, -0.92], [0.68, -0.35], [1, 0]]);
        this.hold.position.y += keyInterp(p, [[0, 0], [0.22, 0.1], [0.45, -0.18], [0.68, 0.08], [1, 0]]);
        this.hold.position.z += keyInterp(p, [[0, 0], [0.22, 0.06], [0.45, -0.28], [0.68, -0.06], [1, 0]]);
      }
    } else if (m === 'pederneira_pedra') {
      this.tool.rotation.set(-0.22, 0.55, 0.15);
      const p = (t - this.hitStart) / 0.5;
      if (p >= 0 && p < 1) {
        this.hold.rotation.x = keyInterp(p, [[0, 0], [0.28, 0.35], [0.55, -0.5], [1, 0]]);
        this.hold.position.z += keyInterp(p, [[0, 0], [0.28, 0.05], [0.55, -0.18], [1, 0]]);
      }
    } else if (m === 'foice_ferro') {
      this.tool.rotation.set(-0.25, 0.2, 0.1);
      const p = (t - this.hitStart) / 0.85;
      if (p >= 0 && p < 1) {
        const w = 0.88 * this.halfW;
        const rest = this.view.position.clone().add(this.hold.position);
        const up = new THREE.Vector3(w * 0.9, -0.4, -0.85);
        const end = new THREE.Vector3(-w * 0.8, -0.4, -0.85);
        let pos: THREE.Vector3;
        let frac: number;
        if (p < 0.3) { frac = ez(p / 0.3); pos = rest.clone().lerp(up, frac); }
        else if (p < 0.38) { frac = 1; pos = up; }
        else if (p < 0.5) { frac = 1; pos = up.clone().lerp(end, ez((p - 0.38) / 0.12)); }
        else if (p < 0.64) { frac = 1; pos = end; }
        else { const u = ez((p - 0.64) / 0.36); frac = 1 - u; pos = end.clone().lerp(rest, u); }
        this.hold.position.copy(pos).sub(this.view.position);
        this.hold.rotation.x -= frac * 0.65;
        this.hold.rotation.z += frac * 0.72;
      }
    } else if (m === 'lanca_madeira' || m === 'lanca_militar') {
      this.tool.quaternion.copy(this.aimSpear);
      this.hand.quaternion.copy(this.aimSpear);
      const p = (t - this.hitStart) / 0.72;
      if (p >= 0 && p < 1) {
        this.hold.position.z += keyInterp(p, [[0, 0], [0.3, 0.16], [0.45, -0.5], [0.62, -0.45], [1, 0]]);
        this.hold.position.x += keyInterp(p, [[0, 0], [0.3, 0.05], [0.45, -0.16], [0.62, -0.14], [1, 0]]);
        this.hold.position.y += keyInterp(p, [[0, 0], [0.3, -0.01], [0.45, 0.07], [0.62, 0.06], [1, 0]]);
      }
      const up = this.low * (p >= 0 && p < 1 ? 1 - keyInterp(p, [[0, 0], [0.2, 1], [0.7, 1], [1, 0]]) : 1);
      this.tool.quaternion.slerp(this.uprightSpear, up);
      this.hand.quaternion.slerp(this.uprightSpear, up);
    }

    // Braço direito acompanhando a mão
    this.armL.up.visible = false;
    this.armL.fore.visible = false;
    this.armL.el.visible = false;
    this.armR.up.visible = true;
    this.armR.fore.visible = true;
    this.armR.el.visible = true;
    this.view.updateMatrixWorld(true);
    const wrist = this.hand.localToWorld(new THREE.Vector3(0.045, -0.015, 0.045));
    const shoulder = new THREE.Vector3(this.halfW * 0.7, -0.5, 0.25);
    const elbow = shoulder.clone().lerp(wrist, 0.5).add(new THREE.Vector3(0.07, -0.07, 0));
    stretch(this.armR.up, shoulder, elbow);
    stretch(this.armR.fore, elbow, wrist);
    this.armR.el.position.copy(elbow);
    this.armR.el.scale.y = 0.08;
    this.armR.el.quaternion.copy(this.armR.fore.quaternion);
  }

  private posicionarBracoArco(
    a: { up: THREE.Mesh; fore: THREE.Mesh; el: THREE.Mesh },
    from: THREE.Object3D,
    off: THREE.Vector3,
    foreDir: THREE.Vector3,
    shoulder: THREE.Vector3,
  ): void {
    a.up.visible = true;
    a.fore.visible = true;
    a.el.visible = true;
    const wrist = from.localToWorld(off.clone());
    const elbow = wrist.clone().sub(foreDir.clone().applyQuaternion(this.hold.quaternion));
    stretch(a.up, shoulder, elbow);
    stretch(a.fore, elbow, wrist);
    a.el.position.copy(elbow);
    a.el.scale.y = 0.08;
    a.el.quaternion.copy(a.fore.quaternion);
  }

  dispose(): void {
    for (const t of this.texturas) t.dispose();
    for (const m of this.materiais) m.dispose();
    for (const g of this.geometrias) g.dispose();
  }
}

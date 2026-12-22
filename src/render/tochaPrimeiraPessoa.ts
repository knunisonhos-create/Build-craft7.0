/**
 * Tocha Improvisada na MÃO ESQUERDA em primeira pessoa.
 *
 * Porte fiel do modelo 3D de referência enviado pelo usuário:
 * - texturas procedurais 32×32 com ruído (NearestFilter, SRGBColorSpace)
 * - formas hexagonais: cabo de madeira, trapo enrolado + cabeça carbonizada + 6 lascas carbonizadas
 * - fogo em 3 camadas de línguas hexagonais (fOut / fMid / fIn) e 9 brasas hexagonais subindo
 * - PointLight tremulando, mão esquerda espelhada + braço com manga
 * - balanço de parado/andar e posição no lado esquerdo da tela
 *
 * Renderizada na mesma cena sobreposta da arma (mão direita), de forma independente dela.
 */

import * as THREE from 'three';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class TochaPrimeiraPessoa {
  private readonly cena: THREE.Scene;
  private readonly view = new THREE.Group();
  private readonly hold = new THREE.Group();
  private readonly tool = new THREE.Group();
  private readonly hand = new THREE.Group();
  private readonly flame = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly upper: THREE.Mesh;
  private readonly fore: THREE.Mesh;
  private readonly elbowM: THREE.Mesh;
  private readonly luzTocha: THREE.PointLight;
  private readonly tongues: Array<{ g: THREE.Group; h: number; k: number }> = [];
  private readonly embers: THREE.Mesh[] = [];
  private readonly aim = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(-0.2, 1, -0.42).normalize());

  private readonly texturas: THREE.Texture[] = [];
  private readonly materiais: THREE.Material[] = [];
  private readonly geometrias: THREE.BufferGeometry[] = [];

  private tempo = 0;
  private low = 0;
  private ativa = false;

  constructor(cena: THREE.Scene) {
    this.cena = cena;

    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const n = (a: number) => (rnd() - 0.5) * 2 * a;

    const tex = (fn: (x: number, y: number) => number[], rep?: number) => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const x = c.getContext('2d')!;
      const im = x.createImageData(32, 32);
      for (let j = 0; j < 32; j++) {
        for (let i = 0; i < 32; i++) {
          const p = fn(i, j);
          const k = (j * 32 + i) * 4;
          im.data[k] = p[0];
          im.data[k + 1] = p[1];
          im.data[k + 2] = p[2];
          im.data[k + 3] = 255;
        }
      }
      x.putImageData(im, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rep || 6, 1);
      t.colorSpace = THREE.SRGBColorSpace;
      this.texturas.push(t);
      return t;
    };
    const M = (fn: (x: number, y: number) => number[], rep?: number) => {
      const m = new THREE.MeshPhongMaterial({ map: tex(fn, rep), flatShading: true, shininess: 0, specular: 0x000000 });
      this.materiais.push(m);
      return m;
    };
    const wood = M((x, y) => {
      const v = n(9) + Math.sin(x * 1.3 + Math.sin(y * 0.4) * 1.5) * 12;
      return [112 + v, 76 + v * 0.8, 44 + v * 0.5];
    });
    const wrap = M((x, y) => {
      const v = n(10) + ((x + y * 2) % 7 < 2 ? -22 : 0);
      return [176 + v, 150 + v, 104 + v * 0.7];
    }, 3);
    const char = M(() => {
      const v = n(12);
      if (rnd() < 0.08) return [190, 70, 24];
      return [34 + v, 26 + v * 0.8, 22 + v * 0.6];
    }, 3);
    const fire = (r: number, g: number, b: number, o: number) => {
      const m = new THREE.MeshBasicMaterial({
        map: tex((x, y) => {
          const v = n(22) + (y % 6 < 2 ? -22 : 0);
          return [Math.min(255, r + v), Math.min(255, g + v), b + v * 0.3];
        }, 3),
        transparent: true,
        opacity: o,
        depthWrite: false,
      });
      this.materiais.push(m);
      return m;
    };
    const fOut = fire(236, 92, 24, 0.4);
    const fMid = fire(250, 168, 40, 0.5);
    const fIn = fire(255, 238, 150, 0.62);
    const skin = M(() => {
      const v = n(9);
      return [214 + v, 160 + v, 122 + v * 0.9];
    }, 3);
    const sleeve = M((x, y) => {
      const v = n(8) + ((x + y) % 2 ? 5 : -5);
      return [128 + v, 90 + v * 0.8, 58 + v * 0.6];
    });

    const geo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometrias.push(g);
      return g;
    };
    const bar = (
      p: THREE.Object3D,
      a: THREE.Vector3,
      b: THREE.Vector3,
      ra: number,
      rb: number,
      m: THREE.Material,
    ) => {
      const d = b.clone().sub(a);
      const q = new THREE.Mesh(geo(new THREE.CylinderGeometry(rb, ra, d.length(), 6)), m);
      q.position.copy(a).addScaledVector(d, 0.5);
      q.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
      p.add(q);
      return q;
    };

    this.view.name = 'tocha_view';
    this.view.add(this.hold);
    this.hold.add(this.tool);
    this.hold.add(this.hand);
    this.hand.position.set(0, -0.02, 0);

    // cabo de madeira, trapo enrolado e cabeça carbonizada
    bar(this.tool, V(0, -0.3, 0), V(0.006, 0.12, 0), 0.027, 0.031, wood);
    bar(this.tool, V(0.006, 0.12, 0), V(0, 0.4, 0), 0.031, 0.036, wood);
    for (let i = 0; i < 5; i++) {
      const y = 0.3 + i * 0.04;
      bar(this.tool, V(0, y, 0), V(0, y + 0.03, 0), 0.046 + i * 0.004, 0.046 + i * 0.004, i % 2 ? wrap : char);
    }
    bar(this.tool, V(0, 0.5, 0), V(0, 0.54, 0), 0.06, 0.052, char);
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      bar(
        this.tool,
        V(Math.sin(a) * 0.04, 0.48, Math.cos(a) * 0.04),
        V(Math.sin(a) * 0.062, 0.56, Math.cos(a) * 0.062),
        0.014,
        0.009,
        char,
      );
    }
    // fogo em três camadas de línguas hexagonais
    this.flame.position.set(0, 0.54, 0);
    this.tool.add(this.flame);
    const defs: Array<[THREE.Material, number, number, number, number, number]> = [
      [fOut, 0.075, 0.36, 0, 0, 0],
      [fOut, 0.05, 0.24, 0.04, 0.02, 1],
      [fOut, 0.05, 0.22, -0.04, -0.02, 2],
      [fMid, 0.055, 0.28, 0, 0, 3],
      [fMid, 0.035, 0.17, -0.03, 0.025, 4],
      [fIn, 0.034, 0.18, 0, 0, 5],
    ];
    for (const [m, w, h, x, z, k] of defs) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      this.flame.add(g);
      bar(g, V(0, -0.01, 0), V(0, h * 0.62, 0), w, w * 0.85, m);
      bar(g, V(0, h * 0.62, 0), V(0, h, 0), w * 0.85, 0, m);
      this.tongues.push({ g, h, k });
    }
    this.luzTocha = new THREE.PointLight(0xff9a40, 1.1, 3.2);
    this.luzTocha.position.set(0, 0.2, 0.1);
    this.flame.add(this.luzTocha);
    for (let i = 0; i < 9; i++) {
      const e = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 6)), fMid);
      this.flame.add(e);
      this.embers.push(e);
    }
    // mão fechada
    bar(this.hand, V(0.035, -0.06, 0.02), V(0.035, 0.06, 0.02), 0.047, 0.047, skin);
    for (let k = 0; k < 4; k++) {
      const y = -0.045 + k * 0.03;
      bar(this.hand, V(0.045, y, -0.005), V(0.005, y, -0.048), 0.017, 0.016, skin);
      bar(this.hand, V(0.005, y, -0.048), V(-0.038, y, -0.018), 0.016, 0.014, skin);
    }
    bar(this.hand, V(0.02, 0.05, 0.045), V(-0.036, 0.062, 0.01), 0.022, 0.017, skin);

    // braço: o ombro fica atrás da câmera, à direita e abaixo (espelhado para a esquerda), e acompanha a mão
    const link = (ra: number, rb: number, m: THREE.Material) => {
      const q = new THREE.Mesh(geo(new THREE.CylinderGeometry(rb, ra, 1, 6)), m);
      this.arm.add(q);
      return q;
    };
    this.upper = link(0.08, 0.058, sleeve);
    this.fore = link(0.064, 0.044, skin);
    this.elbowM = link(0.07, 0.07, sleeve);

    this.view.visible = false;
    this.arm.visible = false;
    this.cena.add(this.view);
    this.cena.add(this.arm);
  }

  private stretch(q: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
    const d = b.clone().sub(a);
    q.position.copy(a).addScaledVector(d, 0.5);
    q.scale.y = d.length();
    q.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  }

  private placeArm(halfW: number): void {
    this.arm.visible = this.view.visible;
    if (!this.arm.visible) return;
    this.view.updateMatrixWorld(true);
    const wrist = this.hand.localToWorld(V(0.045, -0.015, 0.045));
    const shoulder = V(-halfW * 0.7, -0.5, 0.25);
    const elbow = shoulder.clone().lerp(wrist, 0.5).add(V(-0.07, -0.07, 0));
    this.stretch(this.upper, shoulder, elbow);
    this.stretch(this.fore, elbow, wrist);
    this.elbowM.position.copy(elbow);
    this.elbowM.scale.y = 0.08;
    this.elbowM.quaternion.copy(this.fore.quaternion);
  }

  private burn(t: number): number {
    this.tongues.forEach(({ g, k }) => {
      const f = 1 + Math.sin(t * (9 + k * 2.3) + k * 1.7) * 0.16 + Math.sin(t * 23 + k * 5) * 0.07;
      g.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f));
      g.rotation.set(Math.sin(t * 5.1 + k) * 0.1, 0, Math.sin(t * 4.3 + k * 2) * 0.12);
    });
    this.embers.forEach((e, i) => {
      const q = (t * 0.7 + i * 0.37) % 1;
      e.position.set(Math.sin(t * 3 + i * 2) * 0.06 * q, 0.12 + q * 0.55, Math.cos(t * 2.6 + i) * 0.05 * q);
      e.scale.setScalar(Math.max(0.01, 1 - q));
      e.visible = q < 0.95;
    });
    const intensidade = 1.05 + Math.sin(t * 13) * 0.18 + Math.sin(t * 31) * 0.1;
    this.luzTocha.intensity = intensidade;
    return intensidade;
  }

  /**
   * Atualiza a tocha. Retorna o fator de tremulação da chama (≈1) para a luz do mundo.
   */
  atualizar(dt: number, andando: boolean, visivel: boolean, aspecto: number): number {
    this.tempo += dt;
    const t = this.tempo;
    this.ativa = visivel;
    this.view.visible = visivel;
    if (!visivel) {
      this.arm.visible = false;
      return 1;
    }
    const halfW = 0.577 * aspecto;
    this.hold.position.set(0, 0, 0);
    this.hold.rotation.set(0, 0, 0);
    this.tool.position.set(0, 0, 0);
    this.hand.visible = true;
    this.tool.quaternion.copy(this.aim);
    this.hand.quaternion.copy(this.aim);
    this.view.scale.x = -1; // espelha a mão: esquerda
    this.low += ((andando ? 1 : 0) - this.low) * 0.1;
    this.view.position.set(-Math.min(0.4, halfW * 0.52), -0.39 - this.low * 0.2, -0.88);
    this.hold.position.y = Math.sin(t * 1.8) * 0.008;
    this.hold.rotation.z = Math.sin(t * 0.9) * 0.01;
    if (andando) {
      const a = t * 7;
      this.hold.position.x = Math.sin(a) * 0.025;
      this.hold.position.y = -Math.abs(Math.cos(a)) * 0.035;
      this.hold.rotation.z = Math.sin(a) * 0.05;
    }
    const intensidade = this.burn(t);
    this.placeArm(halfW);
    return intensidade / 1.05;
  }

  estaVisivel(): boolean {
    return this.ativa;
  }

  dispose(): void {
    this.cena.remove(this.view);
    this.cena.remove(this.arm);
    for (const g of this.geometrias) g.dispose();
    for (const m of this.materiais) m.dispose();
    for (const t of this.texturas) t.dispose();
  }
}

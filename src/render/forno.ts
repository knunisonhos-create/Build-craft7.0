/**
 * Gerenciador 3D de fornos de tijolos simples posicionados no mundo.
 *
 * Cada forno é uma cúpula hexagonal de pedra com boca frontal, chaminé,
 * brasa/chama animada e fumaça quando está fabricando tijolos de argila.
 */

import * as THREE from 'three';

export interface InstanciaForno3D {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  ativo: boolean;
  grupo: THREE.Group;
  alvos: THREE.Object3D[];
  chama: THREE.Mesh;
  fumacas: THREE.Mesh[];
  geometrias: THREE.BufferGeometry[];
}

function criarTexturaPedraForno(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    let seed = 4219;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const row = Math.floor(y / 8);
        const off = (row % 2) * 8;
        const linha = y % 8 === 0 || (x + off) % 16 === 0;
        const base = linha ? [78, 76, 72] : [132, 128, 122];
        const v = rnd() * (linha ? 6 : 16);
        const k = (y * 32 + x) * 4;
        im.data[k] = Math.max(0, Math.min(255, base[0] + v));
        im.data[k + 1] = Math.max(0, Math.min(255, base[1] + v));
        im.data[k + 2] = Math.max(0, Math.min(255, base[2] + v));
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
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class GerenciadorFornos {
  readonly grupo = new THREE.Group();
  private readonly fornos = new Map<string, InstanciaForno3D>();
  private readonly texPedra: THREE.CanvasTexture;
  private readonly matPedra: THREE.MeshStandardMaterial;
  private readonly matEscuro: THREE.MeshStandardMaterial;
  private readonly matFogo: THREE.MeshBasicMaterial;
  private readonly matBrasa: THREE.MeshBasicMaterial;
  private readonly matFumaca: THREE.MeshBasicMaterial;
  private readonly matHitbox: THREE.MeshBasicMaterial;

  constructor() {
    this.texPedra = criarTexturaPedraForno();
    this.matPedra = new THREE.MeshStandardMaterial({
      map: this.texPedra,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.55,
      flatShading: true,
    });
    this.matEscuro = new THREE.MeshStandardMaterial({
      color: 0x261a14,
      roughness: 0.98,
      metalness: 0.0,
      envMapIntensity: 0.45,
      flatShading: true,
    });
    this.matFogo = new THREE.MeshBasicMaterial({ color: 0xff8a24 });
    this.matBrasa = new THREE.MeshBasicMaterial({ color: 0x7a2b16 });
    this.matFumaca = new THREE.MeshBasicMaterial({
      color: 0xa0a0a0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.matHitbox = new THREE.MeshBasicMaterial({ visible: false });
  }

  adicionarForno(
    id: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): InstanciaForno3D {
    const existente = this.fornos.get(id);
    if (existente) return existente;

    const grupo = new THREE.Group();
    grupo.position.set(x, y, z);
    grupo.rotation.y = yaw;
    const geos: THREE.BufferGeometry[] = [];
    const alvos: THREE.Object3D[] = [];

    const marcar = (obj: THREE.Object3D) => {
      obj.userData.interacao = 'forno_tijolos';
      obj.userData.fornoId = id;
      alvos.push(obj);
    };

    const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number) => {
      geos.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = false;
      m.receiveShadow = true;
      grupo.add(m);
      return m;
    };

    // Hitbox invisível para clique fácil
    const hitbox = addMesh(new THREE.BoxGeometry(1.38, 1.48, 1.38), this.matHitbox, 0, 0.72, 0);
    marcar(hitbox);

    // Base hexagonal de pedra
    marcar(addMesh(new THREE.CylinderGeometry(0.68, 0.74, 0.24, 6), this.matPedra, 0, 0.12, 0));
    // Corpo principal do forno
    marcar(addMesh(new THREE.CylinderGeometry(0.56, 0.66, 0.68, 6), this.matPedra, 0, 0.56, 0));
    // Cúpula superior arredondada em degraus hexagonais
    marcar(addMesh(new THREE.CylinderGeometry(0.32, 0.56, 0.34, 6), this.matPedra, 0, 1.07, 0));
    // Chaminé central
    marcar(addMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 6), this.matPedra, 0, 1.38, -0.04));

    // Moldura e boca da fornalha na frente (+Z)
    marcar(addMesh(new THREE.BoxGeometry(0.56, 0.48, 0.22), this.matPedra, 0, 0.42, 0.54));
    marcar(addMesh(new THREE.BoxGeometry(0.38, 0.34, 0.14), this.matEscuro, 0, 0.36, 0.62));

    // Chama / brasa dentro da boca do forno
    const geoChama = new THREE.ConeGeometry(0.14, 0.28, 5);
    geos.push(geoChama);
    const chama = new THREE.Mesh(geoChama, this.matBrasa);
    chama.position.set(0, 0.32, 0.6);
    chama.visible = false;
    grupo.add(chama);

    // 4 puffs de fumaça subindo pela chaminé quando ativo
    const geoSmoke = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    geos.push(geoSmoke);
    const fumacas: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(geoSmoke, this.matFumaca);
      s.position.set(0, 1.65, -0.04);
      s.visible = false;
      grupo.add(s);
      fumacas.push(s);
    }

    this.grupo.add(grupo);
    const inst: InstanciaForno3D = {
      id,
      x,
      y,
      z,
      yaw,
      ativo: false,
      grupo,
      alvos,
      chama,
      fumacas,
      geometrias: geos,
    };
    this.fornos.set(id, inst);
    return inst;
  }

  definirFornoAtivo(id: string, ativo: boolean): void {
    const inst = this.fornos.get(id);
    if (!inst) return;
    inst.ativo = ativo;
    inst.chama.material = ativo ? this.matFogo : this.matBrasa;
    inst.chama.visible = ativo;
    if (!ativo) {
      for (let i = 0; i < inst.fumacas.length; i++) {
        inst.fumacas[i].visible = false;
      }
    }
  }

  obterAlvosInteracao(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const inst of this.fornos.values()) {
      for (let i = 0; i < inst.alvos.length; i++) {
        out.push(inst.alvos[i]);
      }
    }
    return out;
  }

  obterForno(id: string): InstanciaForno3D | undefined {
    return this.fornos.get(id);
  }

  listarFornos(): InstanciaForno3D[] {
    return Array.from(this.fornos.values());
  }

  atualizar(tempo: number, animar: boolean): void {
    for (const inst of this.fornos.values()) {
      if (!inst.ativo) continue;
      inst.chama.visible = true;
      if (animar) {
        const s = 0.88 + 0.25 * Math.sin(tempo * 11 + inst.x);
        inst.chama.scale.set(0.95 + 0.1 * Math.cos(tempo * 8), s, 1);
        for (let i = 0; i < inst.fumacas.length; i++) {
          const u = (tempo * 0.45 + i / inst.fumacas.length) % 1;
          const f = inst.fumacas[i];
          f.visible = true;
          f.position.set(
            Math.sin(tempo * 1.4 + i) * 0.12 * u,
            1.62 + u * 1.4,
            -0.04 + Math.cos(tempo * 1.1 + i) * 0.12 * u,
          );
          f.scale.setScalar(0.55 + u * 1.5);
          f.rotation.y = tempo + i;
        }
      }
    }
  }

  limpar(): void {
    for (const inst of this.fornos.values()) {
      this.grupo.remove(inst.grupo);
      for (let i = 0; i < inst.geometrias.length; i++) {
        inst.geometrias[i].dispose();
      }
    }
    this.fornos.clear();
  }

  dispose(): void {
    this.limpar();
    this.texPedra.dispose();
    this.matPedra.dispose();
    this.matEscuro.dispose();
    this.matFogo.dispose();
    this.matBrasa.dispose();
    this.matFumaca.dispose();
    this.matHitbox.dispose();
  }
}

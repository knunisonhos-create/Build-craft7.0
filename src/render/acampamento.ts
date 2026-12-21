/**
 * Acampamento medieval inicial (fogueira de pedras + saco de dormir),
 * portado fielmente do HTML anexado pelo usuário.
 *
 * Mantém uma única PointLight permanente no grupo para que NUM_POINT_LIGHTS
 * nunca mude em tempo de execução (evita recompilação de shaders).
 */

import * as THREE from 'three';

function criarRng(semente: number): () => number {
  let s = semente;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function criarTexturaPixel(
  gerar: (x: number, y: number) => [number, number, number],
  rep = 1,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    for (let j = 0; j < 32; j++) {
      for (let i = 0; i < 32; i++) {
        const p = gerar(i, j);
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
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function criarBarra(
  pai: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  ra: number,
  rb: number,
  mat: THREE.Material,
  geos: THREE.BufferGeometry[],
): THREE.Mesh {
  const d = b.clone().sub(a);
  const len = Math.max(0.001, d.length());
  const geo = new THREE.CylinderGeometry(rb, ra, len, 6);
  geos.push(geo);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = false;
  m.receiveShadow = false;
  pai.add(m);
  return m;
}

function criarCaixa(
  pai: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  geos: THREE.BufferGeometry[],
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geos.push(geo);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = false;
  pai.add(m);
  return m;
}

export class AcampamentoInicial {
  readonly grupo = new THREE.Group();
  private readonly grupoConstruido = new THREE.Group();
  private readonly luzFogueira = new THREE.PointLight(0xff9438, 0, 26, 1.2);

  private readonly texDirt: THREE.CanvasTexture;
  private readonly texStone: THREE.CanvasTexture;
  private readonly texBark: THREE.CanvasTexture;
  private readonly texCanvas: THREE.CanvasTexture;
  private readonly texWool: THREE.CanvasTexture;
  private readonly texLeather: THREE.CanvasTexture;
  private readonly texChestWood: THREE.CanvasTexture;
  private readonly texIron: THREE.CanvasTexture;

  private readonly matDirt: THREE.MeshStandardMaterial;
  private readonly matStone: THREE.MeshStandardMaterial;
  private readonly matBark: THREE.MeshStandardMaterial;
  private readonly matCanvas: THREE.MeshStandardMaterial;
  private readonly matWool: THREE.MeshStandardMaterial;
  private readonly matLeather: THREE.MeshStandardMaterial;
  private readonly matChestWood: THREE.MeshStandardMaterial;
  private readonly matIron: THREE.MeshStandardMaterial;
  private readonly matBrass: THREE.MeshStandardMaterial;
  private readonly matFire1: THREE.MeshBasicMaterial;
  private readonly matFire2: THREE.MeshBasicMaterial;
  private readonly matSmoke: THREE.MeshBasicMaterial;

  private readonly geometrias: THREE.BufferGeometry[] = [];
  private readonly chamas: THREE.Group[] = [];
  private readonly fumacas: THREE.Mesh[] = [];
  private readonly alvosInteracao: THREE.Object3D[] = [];
  private readonly matHitbox = new THREE.MeshBasicMaterial({
    visible: false,
  });
  private tampaBau: THREE.Group | null = null;
  private bauAberto = false;
  private anguloTampa = 0;

  centroX = 0;
  centroZ = 0;
  sacoX = 0;
  sacoY = 0;
  sacoZ = 0;
  bauX = 0;
  bauY = 0;
  bauZ = 0;
  ativo = false;

  constructor() {
    this.grupo.add(this.grupoConstruido);
    this.luzFogueira.intensity = 0;
    this.luzFogueira.castShadow = false;
    this.grupo.add(this.luzFogueira);

    const rng = criarRng(11);
    const noise = (amp: number) => (rng() - 0.5) * 2 * amp;
    const toneTex = (r: number, g: number, b: number, amp: number, rep: number) =>
      criarTexturaPixel(() => {
        let v = noise(amp);
        if (rng() < 0.05) v -= 22;
        if (rng() < 0.03) v += 16;
        return [r + v, g + v, b + v * 0.7];
      }, rep);

    this.texDirt = toneTex(104, 78, 52, 12, 3);
    this.texStone = toneTex(122, 120, 112, 16, 1);
    this.texBark = toneTex(86, 58, 36, 12, 1);
    this.texCanvas = toneTex(206, 192, 152, 9, 2);
    this.texWool = toneTex(150, 40, 36, 12, 1);
    this.texLeather = toneTex(104, 68, 40, 13, 1);
    this.texChestWood = criarTexturaPixel((x, y) => {
      const plank = y % 8 === 0 ? -28 : 0;
      const v = noise(10) + plank;
      return [126 + v, 84 + v * 0.8, 46 + v * 0.6];
    }, 1);
    this.texIron = toneTex(96, 100, 108, 12, 1);

    const mkStd = (
      map: THREE.CanvasTexture,
      side: THREE.Side = THREE.FrontSide,
      roughness = 0.92,
      metalness = 0.0,
    ) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness,
        metalness,
        envMapIntensity: 0.55,
        flatShading: true,
        side,
      });

    this.matDirt = mkStd(this.texDirt, THREE.FrontSide, 0.98, 0.0);
    this.matDirt.polygonOffset = true;
    this.matDirt.polygonOffsetFactor = -1;
    this.matDirt.polygonOffsetUnits = -1;
    this.matStone = mkStd(this.texStone, THREE.FrontSide, 0.94, 0.0);
    this.matBark = mkStd(this.texBark, THREE.FrontSide, 0.95, 0.0);
    this.matCanvas = mkStd(this.texCanvas, THREE.DoubleSide, 0.9, 0.0);
    this.matWool = mkStd(this.texWool, THREE.FrontSide, 0.96, 0.0);
    this.matLeather = mkStd(this.texLeather, THREE.FrontSide, 0.84, 0.0);
    this.matChestWood = mkStd(this.texChestWood, THREE.FrontSide, 0.88, 0.0);
    this.matIron = mkStd(this.texIron, THREE.FrontSide, 0.42, 0.45);
    this.matBrass = new THREE.MeshStandardMaterial({
      color: 0xe2b24c,
      roughness: 0.36,
      metalness: 0.55,
      envMapIntensity: 0.65,
      flatShading: true,
    });

    this.matFire1 = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
    this.matFire2 = new THREE.MeshBasicMaterial({ color: 0xffd34a });
    this.matSmoke = new THREE.MeshBasicMaterial({
      color: 0x888888,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
  }

  limpar(): void {
    while (this.grupoConstruido.children.length > 0) {
      this.grupoConstruido.remove(this.grupoConstruido.children[0]);
    }
    for (let i = 0; i < this.geometrias.length; i++) {
      this.geometrias[i].dispose();
    }
    this.geometrias.length = 0;
    this.chamas.length = 0;
    this.fumacas.length = 0;
    this.alvosInteracao.length = 0;
    this.tampaBau = null;
    this.bauAberto = false;
    this.anguloTampa = 0;
    this.luzFogueira.intensity = 0;
    this.ativo = false;
  }

  obterAlvosInteracao(): THREE.Object3D[] {
    return this.alvosInteracao;
  }

  obterPosicaoSaco(): { x: number; y: number; z: number } {
    return { x: this.sacoX, y: this.sacoY, z: this.sacoZ };
  }

  obterPosicaoBau(): { x: number; y: number; z: number } {
    return { x: this.bauX, y: this.bauY, z: this.bauZ };
  }

  definirBauAberto(aberto: boolean): void {
    this.bauAberto = aberto;
  }

  construir(
    centroX: number,
    centroZ: number,
    yawOrientacao: number,
    amostrarAltura: (x: number, z: number) => number,
  ): void {
    this.limpar();

    const rng = criarRng(17);
    const yFogueira = amostrarAltura(centroX, centroZ);

    this.centroX = centroX;
    this.centroZ = centroZ;

    // Grupo da fogueira centrado no solo
    const grupoFogueira = new THREE.Group();
    grupoFogueira.position.set(centroX, yFogueira, centroZ);
    grupoFogueira.rotation.y = yawOrientacao;
    this.grupoConstruido.add(grupoFogueira);

    // Pequeno círculo de terra batida sob a fogueira
    criarBarra(
      grupoFogueira,
      new THREE.Vector3(0, 0.005, 0),
      new THREE.Vector3(0, 0.032, 0),
      1.25,
      1.25,
      this.matDirt,
      this.geometrias,
    );

    // Anel de 9 pedras
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const x = Math.cos(a) * 0.44;
      const z = Math.sin(a) * 0.44;
      criarBarra(
        grupoFogueira,
        new THREE.Vector3(x, 0, z),
        new THREE.Vector3(x, 0.1 + rng() * 0.06, z),
        0.11,
        0.08,
        this.matStone,
        this.geometrias,
      );
    }

    // 4 toras cruzadas
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      criarBarra(
        grupoFogueira,
        new THREE.Vector3(Math.cos(a) * 0.3, 0.09, Math.sin(a) * 0.3),
        new THREE.Vector3(-Math.cos(a) * 0.1, 0.2, -Math.sin(a) * 0.1),
        0.06,
        0.05,
        this.matBark,
        this.geometrias,
      );
    }

    // 4 chamas animadas
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group();
      f.position.set(Math.cos(i * 1.6) * 0.08, 0.12, Math.sin(i * 1.6) * 0.08);
      grupoFogueira.add(f);
      criarBarra(
        f,
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.5 - i * 0.05, 0),
        0.13,
        0,
        i % 2 ? this.matFire2 : this.matFire1,
        this.geometrias,
      );
      this.chamas.push(f);
    }

    // 5 cubos de fumaça subindo
    const geoSmoke = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this.geometrias.push(geoSmoke);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(geoSmoke, this.matSmoke);
      s.position.set(0, 0.7, 0);
      s.castShadow = false;
      s.receiveShadow = false;
      grupoFogueira.add(s);
      this.fumacas.push(s);
    }

    // Posiciona a luz quente permanente sobre a fogueira
    this.luzFogueira.position.set(centroX, yFogueira + 0.95, centroZ);
    this.luzFogueira.intensity = 10;

    // Saco de dormir ao lado da fogueira (offset local (1.5, 0, 0.8) rotacionado conforme orientação)
    const cosY = Math.cos(yawOrientacao);
    const sinY = Math.sin(yawOrientacao);
    const localBedX = 1.5;
    const localBedZ = 0.8;
    const bedWX = centroX + localBedX * cosY + localBedZ * sinY;
    const bedWZ = centroZ - localBedX * sinY + localBedZ * cosY;
    const ySaco = amostrarAltura(bedWX, bedWZ);
    this.sacoX = bedWX;
    this.sacoY = ySaco;
    this.sacoZ = bedWZ;

    const bed = new THREE.Group();
    bed.position.set(bedWX, ySaco + 0.015, bedWZ);
    bed.rotation.y = yawOrientacao - 0.6;
    this.grupoConstruido.add(bed);

    // Hitbox invisível para facilitar o clique no saco de dormir
    const geoHit = new THREE.BoxGeometry(1.15, 0.55, 2.05);
    this.geometrias.push(geoHit);
    const hitbox = new THREE.Mesh(geoHit, this.matHitbox);
    hitbox.position.set(0, 0.25, 0);
    hitbox.userData.interacao = 'saco_dormir';
    bed.add(hitbox);
    this.alvosInteracao.push(hitbox);

    // Base de couro, cobertor de lã vermelha e travesseiro de lona
    const base = criarCaixa(bed, 0.85, 0.05, 1.75, 0, 0.03, 0, this.matLeather, this.geometrias);
    const cobertor = criarCaixa(bed, 0.72, 0.1, 1.2, 0, 0.1, 0.18, this.matWool, this.geometrias);
    const travesseiro = criarCaixa(bed, 0.5, 0.1, 0.3, 0, 0.1, -0.62, this.matCanvas, this.geometrias);
    base.userData.interacao = 'saco_dormir';
    cobertor.userData.interacao = 'saco_dormir';
    travesseiro.userData.interacao = 'saco_dormir';
    this.alvosInteracao.push(base, cobertor, travesseiro);
    criarBarra(
      bed,
      new THREE.Vector3(-0.36, 0.12, 0.82),
      new THREE.Vector3(0.36, 0.12, 0.82),
      0.12,
      0.12,
      this.matWool,
      this.geometrias,
    );
    for (const x of [-0.15, 0.15]) {
      criarBarra(
        bed,
        new THREE.Vector3(x, 0.12, 0.78),
        new THREE.Vector3(x, 0.12, 0.86),
        0.13,
        0.13,
        this.matLeather,
        this.geometrias,
      );
    }

    // Baú medieval de madeira no chão ao lado esquerdo da fogueira (para testes de equipamentos)
    const localChestX = -1.42;
    const localChestZ = 0.78;
    const chestWX = centroX + localChestX * cosY + localChestZ * sinY;
    const chestWZ = centroZ - localChestX * sinY + localChestZ * cosY;
    const yBau = amostrarAltura(chestWX, chestWZ);
    this.bauX = chestWX;
    this.bauY = yBau;
    this.bauZ = chestWZ;

    const bau = new THREE.Group();
    bau.position.set(chestWX, yBau, chestWZ);
    bau.rotation.y = yawOrientacao + 0.45;
    this.grupoConstruido.add(bau);

    const marcarBau = (obj: THREE.Object3D) => {
      obj.userData.interacao = 'bau_teste';
      this.alvosInteracao.push(obj);
    };

    // Hitbox generosa para clique fácil no baú
    const geoHitBau = new THREE.BoxGeometry(1.18, 0.88, 0.86);
    this.geometrias.push(geoHitBau);
    const hitboxBau = new THREE.Mesh(geoHitBau, this.matHitbox);
    hitboxBau.position.set(0, 0.44, 0);
    bau.add(hitboxBau);
    marcarBau(hitboxBau);

    // Corpo do baú + faixas de ferro + fecho dourado
    const corpoBau = criarCaixa(bau, 0.96, 0.46, 0.6, 0, 0.23, 0, this.matChestWood, this.geometrias);
    marcarBau(corpoBau);
    const bordaBase = criarCaixa(bau, 1.0, 0.06, 0.64, 0, 0.03, 0, this.matIron, this.geometrias);
    marcarBau(bordaBase);
    for (const bx of [-0.36, 0.36]) {
      const cinta = criarCaixa(bau, 0.07, 0.48, 0.64, bx, 0.24, 0, this.matIron, this.geometrias);
      marcarBau(cinta);
    }
    const fechoBase = criarCaixa(bau, 0.14, 0.12, 0.05, 0, 0.4, 0.32, this.matBrass, this.geometrias);
    marcarBau(fechoBase);

    // Tampa articulada na borda traseira (z = -0.3)
    const tampa = new THREE.Group();
    tampa.position.set(0, 0.46, -0.3);
    bau.add(tampa);
    const tampaMadeira = criarCaixa(tampa, 0.98, 0.18, 0.62, 0, 0.09, 0.3, this.matChestWood, this.geometrias);
    marcarBau(tampaMadeira);
    const tampaCima = criarCaixa(tampa, 0.94, 0.07, 0.42, 0, 0.2, 0.3, this.matChestWood, this.geometrias);
    marcarBau(tampaCima);
    for (const bx of [-0.36, 0.36]) {
      const cintaT = criarCaixa(tampa, 0.07, 0.22, 0.65, bx, 0.1, 0.3, this.matIron, this.geometrias);
      marcarBau(cintaT);
      const cintaT2 = criarCaixa(tampa, 0.07, 0.08, 0.44, bx, 0.21, 0.3, this.matIron, this.geometrias);
      marcarBau(cintaT2);
    }
    const fechoTampa = criarCaixa(tampa, 0.1, 0.09, 0.05, 0, 0.03, 0.62, this.matBrass, this.geometrias);
    marcarBau(fechoTampa);
    this.tampaBau = tampa;

    this.ativo = true;
  }

  atualizar(tempo: number, fatorNoite: number, animar: boolean): void {
    if (!this.ativo) return;

    const baseLuz = 5.0 + fatorNoite * 22.0;
    if (animar) {
      for (let i = 0; i < this.chamas.length; i++) {
        const f = this.chamas[i];
        f.scale.set(
          1 + 0.15 * Math.sin(tempo * 7 + i * 2),
          0.8 + 0.35 * Math.sin(tempo * 9 + i * 1.7),
          1 + 0.15 * Math.cos(tempo * 8 + i),
        );
        f.rotation.y = tempo * 2 + i;
      }

      const oscilacao = 1 + 0.11 * Math.sin(tempo * 11) + 0.06 * Math.sin(tempo * 17);
      this.luzFogueira.intensity = baseLuz * oscilacao;

      for (let i = 0; i < this.fumacas.length; i++) {
        const u = (tempo * 0.35 + i / this.fumacas.length) % 1;
        const s = this.fumacas[i];
        s.position.set(
          Math.sin(tempo + i) * 0.1 * u * 3,
          0.7 + u * 1.8,
          Math.cos(tempo * 0.8 + i) * 0.1 * u * 3,
        );
        s.scale.setScalar(0.6 + u * 1.6);
        s.rotation.y = tempo + i;
      }
    } else {
      this.luzFogueira.intensity = baseLuz;
    }

    if (this.tampaBau) {
      const alvo = this.bauAberto ? -1.15 : 0;
      this.anguloTampa += (alvo - this.anguloTampa) * 0.16;
      this.tampaBau.rotation.x = this.anguloTampa;
    }
  }

  dispose(): void {
    this.limpar();
    this.texDirt.dispose();
    this.texStone.dispose();
    this.texBark.dispose();
    this.texCanvas.dispose();
    this.texWool.dispose();
    this.texLeather.dispose();
    this.texChestWood.dispose();
    this.texIron.dispose();
    this.matDirt.dispose();
    this.matStone.dispose();
    this.matBark.dispose();
    this.matCanvas.dispose();
    this.matWool.dispose();
    this.matLeather.dispose();
    this.matChestWood.dispose();
    this.matIron.dispose();
    this.matBrass.dispose();
    this.matFire1.dispose();
    this.matFire2.dispose();
    this.matSmoke.dispose();
    this.matHitbox.dispose();
  }
}

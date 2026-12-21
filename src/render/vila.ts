/**
 * Aldeia hexagonal procedural posicionada próxima ao spawn do jogador.
 * Inclui casas com telhados, poço central, cercas e lampiões que brilham à noite.
 *
 * Mantém uma única PointLight permanente no grupo para que NUM_POINT_LIGHTS
 * nunca mude em tempo de execução (evita recompilação de shaders no meio do jogo).
 */

import * as THREE from 'three';
import type { CilindroColisao3D } from './colisaoProps';

function criarTexturaCasa(corBase: [number, number, number], variacao: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    let s = 13 + corBase[0] * 7 + corBase[1] * 3;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let j = 0; j < 32; j++) {
      for (let i = 0; i < 32; i++) {
        const k = (j * 32 + i) * 4;
        const plank = j % 8 === 0 ? -18 : 0;
        const v = rnd() * variacao + plank;
        im.data[k] = Math.max(0, Math.min(255, corBase[0] + v));
        im.data[k + 1] = Math.max(0, Math.min(255, corBase[1] + v));
        im.data[k + 2] = Math.max(0, Math.min(255, corBase[2] + v));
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

export class VilaHexagonal {
  readonly grupo = new THREE.Group();
  private readonly grupoConstrucoes = new THREE.Group();
  private readonly luzNoite = new THREE.PointLight(0xffb55a, 0, 28, 1.25);
  private readonly texMadeira: THREE.CanvasTexture;
  private readonly texParede: THREE.CanvasTexture;
  private readonly texTelha: THREE.CanvasTexture;
  private readonly texPedra: THREE.CanvasTexture;
  private readonly matMadeira: THREE.MeshStandardMaterial;
  private readonly matParede: THREE.MeshStandardMaterial;
  private readonly matTelha: THREE.MeshStandardMaterial;
  private readonly matPedra: THREE.MeshStandardMaterial;
  private readonly matPorta: THREE.MeshStandardMaterial;
  private readonly matJanela: THREE.MeshBasicMaterial;
  private readonly matChama: THREE.MeshBasicMaterial;
  private readonly matAguaPoco: THREE.MeshBasicMaterial;
  private readonly geometrias: THREE.BufferGeometry[] = [];
  centroX = 0;
  centroZ = 0;
  raio = 12;
  ativa = false;
  pontosPatrulha: Array<{ x: number; z: number }> = [];
  pontosPatrulhaExternos: Array<{ x: number; z: number }> = [];
  private cilindrosColisao: CilindroColisao3D[] = [];

  constructor() {
    this.grupo.add(this.grupoConstrucoes);
    this.luzNoite.intensity = 0;
    this.grupo.add(this.luzNoite);

    this.texMadeira = criarTexturaCasa([138, 96, 62], 12);
    this.texParede = criarTexturaCasa([214, 198, 166], 10);
    this.texTelha = criarTexturaCasa([154, 68, 52], 14);
    this.texPedra = criarTexturaCasa([132, 134, 138], 16);

    this.matMadeira = new THREE.MeshStandardMaterial({ map: this.texMadeira, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matParede = new THREE.MeshStandardMaterial({ map: this.texParede, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matTelha = new THREE.MeshStandardMaterial({ map: this.texTelha, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matPedra = new THREE.MeshStandardMaterial({ map: this.texPedra, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matPorta = new THREE.MeshStandardMaterial({ color: 0x5c3820, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matJanela = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    this.matChama = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    this.matAguaPoco = new THREE.MeshBasicMaterial({ color: 0x3b86b8 });
  }

  limpar(): void {
    while (this.grupoConstrucoes.children.length > 0) {
      this.grupoConstrucoes.remove(this.grupoConstrucoes.children[0]);
    }
    for (const g of this.geometrias) g.dispose();
    this.geometrias.length = 0;
    this.luzNoite.intensity = 0;
    this.pontosPatrulha = [];
    this.pontosPatrulhaExternos = [];
    this.cilindrosColisao = [];
    this.ativa = false;
  }

  obterCilindrosColisao(): CilindroColisao3D[] {
    return this.cilindrosColisao;
  }

  construir(
    centroX: number,
    centroZ: number,
    avaliarAltura: (sx: number, sz: number) => number,
    usarSombras: boolean,
  ): void {
    this.limpar();
    this.centroX = centroX;
    this.centroZ = centroZ;
    this.ativa = true;

    // 1. Poço / praça hexagonal central
    const yCentro = avaliarAltura(centroX, centroZ);
    this.luzNoite.position.set(centroX, yCentro + 4.2, centroZ);

    const poco = new THREE.Group();
    poco.position.set(centroX, yCentro, centroZ);

    const geoPiso = new THREE.CylinderGeometry(3.2, 3.4, 0.25, 6);
    const meshPiso = new THREE.Mesh(geoPiso, this.matPedra);
    meshPiso.position.y = -0.02;
    meshPiso.receiveShadow = true;
    poco.add(meshPiso);

    const geoBasePoco = new THREE.CylinderGeometry(0.95, 1.05, 0.85, 6);
    const basePoco = new THREE.Mesh(geoBasePoco, this.matPedra);
    basePoco.position.y = 0.42;
    basePoco.castShadow = usarSombras;
    basePoco.receiveShadow = true;
    poco.add(basePoco);

    const geoAguaPoco = new THREE.CylinderGeometry(0.75, 0.75, 0.08, 6);
    const aguaPoco = new THREE.Mesh(geoAguaPoco, this.matAguaPoco);
    aguaPoco.position.y = 0.78;
    poco.add(aguaPoco);

    const geoPoste = new THREE.CylinderGeometry(0.08, 0.09, 2.2, 6);
    for (const s of [-1, 1]) {
      const poste = new THREE.Mesh(geoPoste, this.matMadeira);
      poste.position.set(s * 0.82, 1.1, 0);
      poste.castShadow = usarSombras;
      poco.add(poste);
    }

    const geoTelhPoco = new THREE.CylinderGeometry(0.25, 1.35, 0.8, 6);
    const telhPoco = new THREE.Mesh(geoTelhPoco, this.matTelha);
    telhPoco.position.y = 2.45;
    telhPoco.castShadow = usarSombras;
    poco.add(telhPoco);

    this.geometrias.push(geoPiso, geoBasePoco, geoAguaPoco, geoPoste, geoTelhPoco);
    this.grupoConstrucoes.add(poco);
    this.cilindrosColisao.push({
      x: centroX,
      z: centroZ,
      yBase: yCentro - 0.5,
      raio: 1.15,
      altura: 3.1,
    });

    // 2. 5 casas hexagonais dispostas em anel olhando para a praça
    const geoParede = new THREE.CylinderGeometry(2.15, 2.25, 2.6, 6);
    const geoBaseCasa = new THREE.CylinderGeometry(2.35, 2.55, 2.4, 6);
    const geoTelhado = new THREE.CylinderGeometry(0.18, 2.85, 1.9, 6);
    const geoPorta = new THREE.BoxGeometry(0.85, 1.45, 0.16);
    const geoJanela = new THREE.BoxGeometry(0.52, 0.52, 0.12);
    const geoChamine = new THREE.CylinderGeometry(0.26, 0.3, 1.25, 6);
    this.geometrias.push(geoParede, geoBaseCasa, geoTelhado, geoPorta, geoJanela, geoChamine);

    const numCasas = 5;
    const raioAnel = 8.4;
    for (let i = 0; i < numCasas; i++) {
      const ang = (i / numCasas) * Math.PI * 2 + 0.35;
      const cx = centroX + Math.cos(ang) * raioAnel;
      const cz = centroZ + Math.sin(ang) * raioAnel;
      const cy = avaliarAltura(cx, cz);

      const casa = new THREE.Group();
      casa.position.set(cx, cy, cz);
      casa.rotation.y = Math.atan2(centroX - cx, centroZ - cz);

      // Gira o prisma hexagonal em 30° (PI/6) para que uma parede plana fique voltada para +Z (praça),
      // evitando que a porta caia em uma quina do hexágono.
      const rotFacePlana = Math.PI / 6;

      const base = new THREE.Mesh(geoBaseCasa, this.matPedra);
      base.position.y = -1.15;
      base.rotation.y = rotFacePlana;
      base.receiveShadow = true;
      casa.add(base);

      const parede = new THREE.Mesh(geoParede, this.matParede);
      parede.position.y = 1.3;
      parede.rotation.y = rotFacePlana;
      parede.castShadow = usarSombras;
      parede.receiveShadow = true;
      casa.add(parede);

      const telhado = new THREE.Mesh(geoTelhado, this.matTelha);
      telhado.position.y = 3.45;
      telhado.rotation.y = rotFacePlana;
      telhado.castShadow = usarSombras;
      casa.add(telhado);

      const chamine = new THREE.Mesh(geoChamine, this.matPedra);
      chamine.position.set(0.95, 3.6, -0.5);
      chamine.castShadow = usarSombras;
      casa.add(chamine);

      // Porta centralizada na parede plana frontal (+Z, apótema ≈ 2.20 * cos(30°) ≈ 1.905)
      const porta = new THREE.Mesh(geoPorta, this.matPorta);
      porta.position.set(0, 0.72, 1.92);
      casa.add(porta);

      // Janelas centralizadas nas duas paredes planas adjacentes (±60°)
      for (const side of [-1, 1]) {
        const angJan = side * (Math.PI / 3);
        const jan = new THREE.Mesh(geoJanela, this.matJanela);
        jan.position.set(Math.sin(angJan) * 1.92, 1.55, Math.cos(angJan) * 1.92);
        jan.rotation.y = angJan;
        casa.add(jan);
      }

      this.grupoConstrucoes.add(casa);
      this.cilindrosColisao.push({
        x: cx,
        z: cz,
        yBase: cy - 1.2,
        raio: 2.38,
        altura: 5.5,
      });

      this.pontosPatrulha.push({
        x: centroX + Math.cos(ang) * 4.6,
        z: centroZ + Math.sin(ang) * 4.6,
      });
    }

    // 3. 4 lampiões / tochas ao redor da praça
    const geoHaste = new THREE.CylinderGeometry(0.08, 0.12, 2.7, 6);
    const geoLanterna = new THREE.CylinderGeometry(0.18, 0.16, 0.34, 6);
    const geoTampa = new THREE.CylinderGeometry(0.05, 0.28, 0.22, 6);
    this.geometrias.push(geoHaste, geoLanterna, geoTampa);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.78;
      const lx = centroX + Math.cos(ang) * 4.8;
      const lz = centroZ + Math.sin(ang) * 4.8;
      const ly = avaliarAltura(lx, lz);

      const poste = new THREE.Group();
      poste.position.set(lx, ly, lz);

      const haste = new THREE.Mesh(geoHaste, this.matMadeira);
      haste.position.y = 1.2;
      haste.castShadow = usarSombras;
      poste.add(haste);

      const chama = new THREE.Mesh(geoLanterna, this.matChama);
      chama.position.y = 2.62;
      poste.add(chama);

      const tampa = new THREE.Mesh(geoTampa, this.matPedra);
      tampa.position.y = 2.9;
      poste.add(tampa);

      this.grupoConstrucoes.add(poste);
      this.cilindrosColisao.push({
        x: lx,
        z: lz,
        yBase: ly - 0.4,
        raio: 0.24,
        altura: 3.4,
      });
    }

    // 3b. Postos externos de vigia dos guardas (fora da cerca de raio 12.2)
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.pontosPatrulhaExternos.push({
        x: centroX + Math.cos(ang) * 14.4,
        z: centroZ + Math.sin(ang) * 14.4,
      });
    }

    // 4. Pequenas estacas de cerca nos acessos da vila
    const geoEstaca = new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6);
    this.geometrias.push(geoEstaca);
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) continue;
      const ang = (i / 16) * Math.PI * 2;
      const fx = centroX + Math.cos(ang) * 12.2;
      const fz = centroZ + Math.sin(ang) * 12.2;
      const fy = avaliarAltura(fx, fz);
      const estaca = new THREE.Mesh(geoEstaca, this.matMadeira);
      estaca.position.set(fx, fy + 0.42, fz);
      estaca.castShadow = usarSombras;
      this.grupoConstrucoes.add(estaca);
      this.cilindrosColisao.push({
        x: fx,
        z: fz,
        yBase: fy - 0.3,
        raio: 0.18,
        altura: 1.5,
      });
    }
  }

  atualizarNoite(fatorNoite: number, t: number): void {
    if (!this.ativa) return;
    const flicker = 0.92 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 13.1) * 0.03;
    this.luzNoite.intensity = fatorNoite * 28 * flicker;
    this.matJanela.color.setHex(fatorNoite > 0.25 ? 0xffd27a : 0x5c4f3b);
    this.matChama.color.setHex(fatorNoite > 0.25 ? 0xffb347 : 0x7c5c32);
  }

  dispose(): void {
    this.limpar();
    this.texMadeira.dispose();
    this.texParede.dispose();
    this.texTelha.dispose();
    this.texPedra.dispose();
    this.matMadeira.dispose();
    this.matParede.dispose();
    this.matTelha.dispose();
    this.matPedra.dispose();
    this.matPorta.dispose();
    this.matJanela.dispose();
    this.matChama.dispose();
    this.matAguaPoco.dispose();
  }
}

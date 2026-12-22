/**
 * Aldeia Nível 1 procedural (5 casas + praça + Loja oca com placa "Loja" e balcão + horta 4×7).
 *
 * Mantém uma única PointLight permanente no grupo para que NUM_POINT_LIGHTS
 * nunca mude em tempo de execução (evita recompilação de shaders no meio do jogo).
 */

import * as THREE from 'three';
import type { CilindroColisao3D } from './colisaoProps';
import {
  CASAS_VILA_NIVEL_1,
  HORTA_COLUNAS,
  HORTA_LINHAS,
  NIVEL_VILA_INICIAL,
  escolherOrientacaoPortaLivre,
  gerarCelulasHorta4x7,
  ANGULO_HORTA_VILA,
  DIST_HORTA_CENTRO_VILA,
  type CelulaHorta,
} from '../jogo/iaVilaLogica';

export interface InfoCasaVila {
  indice: number;
  ehLoja: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Ponto livre logo em frente à porta (onde o morador entra/sai). */
  portaX: number;
  portaZ: number;
  /** Ponto interno (onde o vendedor fica atrás do balcão ou onde o morador dorme). */
  interiorX: number;
  interiorZ: number;
}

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

function criarTexturaPlacaLoja(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c361a';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#d4a246';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = '#fff1c1';
    ctx.font = 'bold 54px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Loja', 128, 52);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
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
  private readonly texTerraArada: THREE.CanvasTexture;
  private readonly texPlacaLoja: THREE.CanvasTexture;
  private readonly matMadeira: THREE.MeshStandardMaterial;
  private readonly matParede: THREE.MeshStandardMaterial;
  private readonly matTelha: THREE.MeshStandardMaterial;
  private readonly matPedra: THREE.MeshStandardMaterial;
  private readonly matTerraArada: THREE.MeshStandardMaterial;
  private readonly matPlacaLoja: THREE.MeshStandardMaterial;
  private readonly matPorta: THREE.MeshStandardMaterial;
  private readonly matJanela: THREE.MeshBasicMaterial;
  private readonly matChama: THREE.MeshBasicMaterial;
  private readonly matAguaPoco: THREE.MeshBasicMaterial;
  private readonly geometrias: THREE.BufferGeometry[] = [];

  nivel = NIVEL_VILA_INICIAL;
  centroX = 0;
  centroZ = 0;
  alturaBase = 0;
  raio = 13.5;
  ativa = false;
  casas: InfoCasaVila[] = [];
  celulasHorta: CelulaHorta[] = [];
  hortaCentroX = 0;
  hortaCentroZ = 0;
  posicaoBalcaoLoja: { x: number; y: number; z: number } | null = null;
  alvosInteracaoLoja: THREE.Object3D[] = [];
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
    this.texTerraArada = criarTexturaCasa([92, 62, 38], 14);
    this.texPlacaLoja = criarTexturaPlacaLoja();

    this.matMadeira = new THREE.MeshStandardMaterial({ map: this.texMadeira, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matParede = new THREE.MeshStandardMaterial({ map: this.texParede, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matTelha = new THREE.MeshStandardMaterial({ map: this.texTelha, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matPedra = new THREE.MeshStandardMaterial({ map: this.texPedra, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.55, flatShading: true });
    this.matTerraArada = new THREE.MeshStandardMaterial({ map: this.texTerraArada, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.35, flatShading: true });
    this.matPlacaLoja = new THREE.MeshStandardMaterial({ map: this.texPlacaLoja, roughness: 0.78, metalness: 0.05 });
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
    this.casas = [];
    this.celulasHorta = [];
    this.posicaoBalcaoLoja = null;
    this.alvosInteracaoLoja = [];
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
    avaliarBloqueio?: (sx: number, sz: number) => boolean,
    alturaBaseFixa?: number,
  ): void {
    this.limpar();
    this.nivel = NIVEL_VILA_INICIAL;
    this.centroX = centroX;
    this.centroZ = centroZ;
    this.ativa = true;

    const amostrarPorta = (x: number, z: number) => ({
      altura: avaliarAltura(x, z),
      bloqueado: avaliarBloqueio ? avaliarBloqueio(x, z) : false,
    });

    // 1. Poço / praça hexagonal central — TODAS as casas, Loja, poço e horta usam exatamente esta alturaBase
    const yCentro = alturaBaseFixa !== undefined ? alturaBaseFixa : avaliarAltura(centroX, centroZ);
    this.alturaBase = yCentro;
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

    // 2. 5 casas da Vila Nível 1 (casa 0 = Loja oca com grande janela, balcão e placa "Loja"; casas 1..4 = moradias)
    const geoParede = new THREE.CylinderGeometry(2.15, 2.25, 2.6, 6);
    const geoBaseCasa = new THREE.CylinderGeometry(2.35, 2.55, 2.4, 6);
    const geoTelhado = new THREE.CylinderGeometry(0.18, 2.85, 1.9, 6);
    const geoPorta = new THREE.BoxGeometry(0.85, 1.45, 0.16);
    const geoJanela = new THREE.BoxGeometry(0.52, 0.52, 0.12);
    const geoChamine = new THREE.CylinderGeometry(0.26, 0.3, 1.25, 6);
    this.geometrias.push(geoParede, geoBaseCasa, geoTelhado, geoPorta, geoJanela, geoChamine);

    const numCasas = CASAS_VILA_NIVEL_1;
    const raioAnel = 8.4;
    for (let i = 0; i < numCasas; i++) {
      const ang = (i / numCasas) * Math.PI * 2 + 0.35;
      const cx = centroX + Math.cos(ang) * raioAnel;
      const cz = centroZ + Math.sin(ang) * raioAnel;
      const cy = yCentro;
      const angPraca = Math.atan2(centroX - cx, centroZ - cz);
      // Garante que a porta da casa (e a frente da Loja) sempre fiquem voltadas para área livre
      const yawCasa = escolherOrientacaoPortaLivre(cx, cz, cy, angPraca, amostrarPorta, 2.6);
      const fx = Math.sin(yawCasa);
      const fz = Math.cos(yawCasa);
      const ehLoja = i === 0;

      if (ehLoja) {
        this.construirLoja(cx, cy, cz, yawCasa, usarSombras);
      } else {
        const casa = new THREE.Group();
        casa.position.set(cx, cy, cz);
        casa.rotation.y = yawCasa;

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

        // Porta centralizada na parede plana frontal (+Z)
        const porta = new THREE.Mesh(geoPorta, this.matPorta);
        porta.position.set(0, 0.72, 1.92);
        casa.add(porta);

        // Janelas nas paredes adjacentes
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
      }

      this.casas.push({
        indice: i,
        ehLoja,
        x: cx,
        y: cy,
        z: cz,
        yaw: yawCasa,
        portaX: cx + fx * 2.55,
        portaZ: cz + fz * 2.55,
        interiorX: ehLoja ? cx + fx * 0.15 : cx,
        interiorZ: ehLoja ? cz + fz * 0.15 : cz,
      });

      this.pontosPatrulha.push({
        x: centroX + Math.cos(ang) * 4.6,
        z: centroZ + Math.sin(ang) * 4.6,
      });
    }

    // 3. Horta retangular 4×7 em terra arada ao lado da vila (para os 2 agricultores)
    const angHorta = ANGULO_HORTA_VILA; // entre a casa 0 (Loja) e a casa 1
    this.hortaCentroX = centroX + Math.cos(angHorta) * DIST_HORTA_CENTRO_VILA;
    this.hortaCentroZ = centroZ + Math.sin(angHorta) * DIST_HORTA_CENTRO_VILA;
    this.construirHorta4x7(this.hortaCentroX, this.hortaCentroZ, yCentro, usarSombras);

    // 4. 4 lampiões / tochas ao redor da praça
    const geoHaste = new THREE.CylinderGeometry(0.08, 0.12, 2.7, 6);
    const geoLanterna = new THREE.CylinderGeometry(0.18, 0.16, 0.34, 6);
    const geoTampa = new THREE.CylinderGeometry(0.05, 0.28, 0.22, 6);
    this.geometrias.push(geoHaste, geoLanterna, geoTampa);

    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.78;
      const lx = centroX + Math.cos(ang) * 4.8;
      const lz = centroZ + Math.sin(ang) * 4.8;
      const ly = yCentro;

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

    // 4b. Postos externos de vigia do guarda noturno
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.pontosPatrulhaExternos.push({
        x: centroX + Math.cos(ang) * 14.4,
        z: centroZ + Math.sin(ang) * 14.4,
      });
    }

    // 5. Pequenas estacas de cerca nos acessos da vila (deixando a área da horta aberta)
    const geoEstaca = new THREE.CylinderGeometry(0.09, 0.11, 1.15, 6);
    this.geometrias.push(geoEstaca);
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) continue;
      const ang = (i / 16) * Math.PI * 2;
      const fx = centroX + Math.cos(ang) * 12.2;
      const fz = centroZ + Math.sin(ang) * 12.2;
      if (Math.hypot(fx - this.hortaCentroX, fz - this.hortaCentroZ) < 4.8) continue;
      const fy = yCentro;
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

  /**
   * Constrói a Loja da vila: casinha OCA por dentro com grande janela aberta na frente,
   * balcão de madeira para atendimento e placa "Loja" acima da janela.
   */
  private construirLoja(
    cx: number,
    cy: number,
    cz: number,
    yaw: number,
    usarSombras: boolean,
  ): void {
    const loja = new THREE.Group();
    loja.position.set(cx, cy, cz);
    loja.rotation.y = yaw;

    // Piso e fundação
    const geoFundacao = new THREE.BoxGeometry(4.2, 2.2, 3.8);
    const fundacao = new THREE.Mesh(geoFundacao, this.matPedra);
    fundacao.position.y = -1.05;
    fundacao.receiveShadow = true;
    loja.add(fundacao);

    const geoPiso = new THREE.BoxGeometry(3.8, 0.14, 3.4);
    const piso = new THREE.Mesh(geoPiso, this.matMadeira);
    piso.position.y = 0.06;
    piso.receiveShadow = true;
    loja.add(piso);

    // Paredes laterais e fundo (interior totalmente oco e visível de fora!)
    const geoParedeFundo = new THREE.BoxGeometry(3.9, 2.65, 0.24);
    const paredeFundo = new THREE.Mesh(geoParedeFundo, this.matParede);
    paredeFundo.position.set(0, 1.35, -1.68);
    paredeFundo.castShadow = usarSombras;
    paredeFundo.receiveShadow = true;
    loja.add(paredeFundo);

    const geoParedeLat = new THREE.BoxGeometry(0.24, 2.65, 3.5);
    for (const s of [-1, 1]) {
      const pLat = new THREE.Mesh(geoParedeLat, this.matParede);
      pLat.position.set(s * 1.84, 1.35, 0);
      pLat.castShadow = usarSombras;
      pLat.receiveShadow = true;
      loja.add(pLat);
    }

    // Frente da Loja com GRANDE JANELA ABERTA + pilastras laterais + viga superior
    const geoPilastra = new THREE.BoxGeometry(0.45, 2.65, 0.28);
    for (const s of [-1, 1]) {
      const pil = new THREE.Mesh(geoPilastra, this.matParede);
      pil.position.set(s * 1.62, 1.35, 1.66);
      pil.castShadow = usarSombras;
      loja.add(pil);
    }
    const geoVigaFrente = new THREE.BoxGeometry(3.7, 0.45, 0.30);
    const vigaFrente = new THREE.Mesh(geoVigaFrente, this.matMadeira);
    vigaFrente.position.set(0, 2.48, 1.66);
    vigaFrente.castShadow = usarSombras;
    loja.add(vigaFrente);

    // Parede baixa sob o balcão + tampo do balcão de madeira
    const geoMureta = new THREE.BoxGeometry(2.85, 0.96, 0.30);
    const mureta = new THREE.Mesh(geoMureta, this.matParede);
    mureta.position.set(0, 0.50, 1.66);
    mureta.castShadow = usarSombras;
    mureta.receiveShadow = true;
    mureta.userData.interacao = 'loja_vila';
    loja.add(mureta);

    const geoBalcao = new THREE.BoxGeometry(3.1, 0.16, 0.72);
    const balcao = new THREE.Mesh(geoBalcao, this.matMadeira);
    balcao.position.set(0, 1.02, 1.68);
    balcao.castShadow = usarSombras;
    balcao.receiveShadow = true;
    balcao.userData.interacao = 'loja_vila';
    loja.add(balcao);

    // Hitbox invisível ampla na abertura da janela para facilitar clicar/apertar E na Loja
    const geoHitLoja = new THREE.BoxGeometry(3.1, 2.2, 1.2);
    const matHit = new THREE.MeshBasicMaterial({ visible: false });
    const hitLoja = new THREE.Mesh(geoHitLoja, matHit);
    hitLoja.position.set(0, 1.25, 1.75);
    hitLoja.userData.interacao = 'loja_vila';
    loja.add(hitLoja);
    this.alvosInteracaoLoja.push(balcao, mureta, hitLoja);

    // Placa acima da janela escrito "Loja"
    const geoPlaca = new THREE.BoxGeometry(1.9, 0.68, 0.12);
    const placa = new THREE.Mesh(geoPlaca, [
      this.matMadeira,
      this.matMadeira,
      this.matMadeira,
      this.matMadeira,
      this.matPlacaLoja,
      this.matMadeira,
    ]);
    placa.position.set(0, 2.98, 1.82);
    placa.castShadow = usarSombras;
    placa.userData.interacao = 'loja_vila';
    loja.add(placa);
    this.alvosInteracaoLoja.push(placa);

    // Prateleira interna ao fundo com caixas decorativas
    const geoPrat = new THREE.BoxGeometry(2.8, 0.1, 0.42);
    const prat = new THREE.Mesh(geoPrat, this.matMadeira);
    prat.position.set(0, 1.35, -1.35);
    loja.add(prat);

    // Telhado inclinado da Loja
    const geoTelhadoLoja = new THREE.ConeGeometry(3.15, 1.85, 4);
    const telhadoLoja = new THREE.Mesh(geoTelhadoLoja, this.matTelha);
    telhadoLoja.position.set(0, 3.6, 0);
    telhadoLoja.rotation.y = Math.PI / 4;
    telhadoLoja.castShadow = usarSombras;
    loja.add(telhadoLoja);

    this.geometrias.push(
      geoFundacao,
      geoPiso,
      geoParedeFundo,
      geoParedeLat,
      geoPilastra,
      geoVigaFrente,
      geoMureta,
      geoBalcao,
      geoHitLoja,
      geoPlaca,
      geoPrat,
      geoTelhadoLoja,
    );
    this.grupoConstrucoes.add(loja);

    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    this.posicaoBalcaoLoja = {
      x: cx + fx * 1.95,
      y: cy + 1.1,
      z: cz + fz * 1.95,
    };

    this.cilindrosColisao.push({
      x: cx,
      z: cz,
      yBase: cy - 1.2,
      raio: 2.2,
      altura: 5.2,
    });
  }

  /** Constrói a horta retangular 4×7 em terra arada para os 2 agricultores trabalharem. */
  private construirHorta4x7(
    hx: number,
    hz: number,
    yBase: number,
    usarSombras: boolean,
  ): void {
    this.celulasHorta = gerarCelulasHorta4x7(hx, hz, 1.0);

    const geoBaseHorta = new THREE.BoxGeometry(HORTA_COLUNAS + 0.35, 0.12, HORTA_LINHAS + 0.35);
    const baseHorta = new THREE.Mesh(geoBaseHorta, this.matTerraArada);
    baseHorta.position.set(hx, yBase + 0.04, hz);
    baseHorta.receiveShadow = true;
    this.grupoConstrucoes.add(baseHorta);

    // Sulcos arados ao longo das 4 colunas
    const geoSulco = new THREE.BoxGeometry(0.62, 0.08, HORTA_LINHAS - 0.15);
    const offX = (HORTA_COLUNAS - 1) * 0.5;
    for (let col = 0; col < HORTA_COLUNAS; col++) {
      const sulco = new THREE.Mesh(geoSulco, this.matTerraArada);
      sulco.position.set(hx + col - offX, yBase + 0.11, hz);
      sulco.receiveShadow = true;
      this.grupoConstrucoes.add(sulco);
    }

    // 4 estacas baixas nos cantos da horta
    const geoCanto = new THREE.CylinderGeometry(0.06, 0.07, 0.72, 6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const est = new THREE.Mesh(geoCanto, this.matMadeira);
        est.position.set(hx + sx * (HORTA_COLUNAS * 0.5 + 0.25), yBase + 0.36, hz + sz * (HORTA_LINHAS * 0.5 + 0.25));
        est.castShadow = usarSombras;
        this.grupoConstrucoes.add(est);
      }
    }

    this.geometrias.push(geoBaseHorta, geoSulco, geoCanto);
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
    this.texTerraArada.dispose();
    this.texPlacaLoja.dispose();
    this.matMadeira.dispose();
    this.matParede.dispose();
    this.matTelha.dispose();
    this.matPedra.dispose();
    this.matTerraArada.dispose();
    this.matPlacaLoja.dispose();
    this.matPorta.dispose();
    this.matJanela.dispose();
    this.matChama.dispose();
    this.matAguaPoco.dispose();
  }
}

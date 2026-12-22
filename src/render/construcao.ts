/**
 * Sistema de construção em linha reta 3D com 3 modos (tecla V):
 *   - parede: linha reta até 10 blocos acompanhando o terreno, altura 1..8 (tecla T).
 *   - plano: linha reta nivelada até 5 tiles + coluna de sustentação até o chão onde houver vão.
 *   - escada: linha reta subindo um degrau por tile (até 12 tiles) + coluna de sustentação a cada 4 tiles.
 *
 * - Ao pressionar o botão esquerdo: ancora o bloco inicial no nível do terreno.
 * - Ao mover (WASD) OU virar a câmera: o marcador acompanha o nível do terreno.
 * - Segundo clique esquerdo: confirma se houver recursos suficientes para todos os blocos (incluindo colunas).
 */

import * as THREE from 'three';
import type { TipoBlocoConstrucao } from '../jogo/inventarioLogica';
import type { CilindroColisao3D } from './colisaoProps';

export type ModoConstrucao = 'parede' | 'plano' | 'escada';

export const ALTURA_TIJOLO = 0.42;
export const ALTURA_ESCADA_VERTICAL = 1.0;
export const MAX_ALTURA_TIJOLOS = 8;
export const MAX_COMPRIMENTO_PAREDE = 10;
export const MAX_COMPRIMENTO_PLANO = 5;
export const MAX_COMPRIMENTO_ESCADA = 12;
export const INTERVALO_COLUNA_ESCADA = 4;

const MAX_COLUNA_ALTURA = 24;
const MAX_PREVIEW_INSTANCIAS = 420;
const ORDEM_MODOS: ModoConstrucao[] = ['parede', 'plano', 'escada'];
const DIST_MAX_ESCADA_PAREDE = 8.0;
const Y_DEGRAUS_ESCADA = [0.14, 0.38, 0.62, 0.86] as const;

type TipoBlocoParede = Exclude<TipoBlocoConstrucao, 'escada_madeira_amarrada'>;

export interface EscadaParede {
  id: number;
  x: number;
  yBase: number;
  yTopo: number;
  z: number;
  normalX: number;
  normalZ: number;
}

export interface PoseEscadaParede {
  x: number;
  yBase: number;
  yTopo: number;
  z: number;
  normalX: number;
  normalZ: number;
}

interface BlocoInstancia {
  sx: number;
  sz: number;
  y: number;
}

function criarTexturaBloco(
  corBase: [number, number, number],
  corArgamassa: [number, number, number],
  padrao: 'tijolo' | 'pedra' | 'madeira',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    const im = ctx.createImageData(32, 32);
    let seed = corBase[0] * 31 + corBase[1] * 17;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        let ehLinha = false;
        if (padrao === 'tijolo') {
          const row = Math.floor(y / 8);
          const off = (row % 2) * 8;
          ehLinha = y % 8 === 0 || (x + off) % 16 === 0;
        } else if (padrao === 'pedra') {
          const row = Math.floor(y / 10);
          const off = (row % 2) * 10;
          ehLinha = y % 10 === 0 || (x + off) % 16 === 0;
        } else {
          ehLinha = y % 8 === 0;
        }
        const src = ehLinha ? corArgamassa : corBase;
        const v = rnd() * (ehLinha ? 5 : 14);
        const k = (y * 32 + x) * 4;
        im.data[k] = Math.max(0, Math.min(255, src[0] + v));
        im.data[k + 1] = Math.max(0, Math.min(255, src[1] + v));
        im.data[k + 2] = Math.max(0, Math.min(255, src[2] + v));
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

export class SistemaConstrucao {
  readonly grupo = new THREE.Group();
  private readonly grupoParedes = new THREE.Group();
  private readonly grupoEscadas = new THREE.Group();
  private readonly grupoPreview = new THREE.Group();

  private readonly geoTijolo = new THREE.BoxGeometry(1.0, ALTURA_TIJOLO, 1.0);
  private readonly geoPreview = new THREE.BoxGeometry(0.98, ALTURA_TIJOLO - 0.02, 0.98);
  private readonly matPreview: THREE.MeshBasicMaterial;
  private readonly matCursor: THREE.MeshBasicMaterial;
  private readonly meshPreview: THREE.InstancedMesh;
  private readonly meshCursor: THREE.Mesh;
  private readonly dummy = new THREE.Object3D();

  // Geometrias e materiais compartilhados da escada de madeira amarrada
  private readonly geoEscadaMontante = new THREE.BoxGeometry(0.08, ALTURA_ESCADA_VERTICAL, 0.08);
  private readonly geoEscadaDegrau = new THREE.BoxGeometry(0.68, 0.065, 0.058);
  private readonly geoEscadaAmarracao = new THREE.BoxGeometry(0.115, 0.105, 0.11);
  private readonly geoEscadaHit = new THREE.BoxGeometry(0.86, ALTURA_ESCADA_VERTICAL, 0.18);
  private readonly matEscadaMadeira: THREE.MeshStandardMaterial;
  private readonly matEscadaCorda: THREE.MeshStandardMaterial;
  private readonly matEscadaHit: THREE.MeshBasicMaterial;
  private readonly matPreviewEscada: THREE.MeshBasicMaterial;
  private readonly previewEscadaGrupo: THREE.Group;

  private readonly texturas: Record<TipoBlocoParede, THREE.CanvasTexture>;
  private readonly materiais: Record<TipoBlocoParede, THREE.MeshStandardMaterial>;
  private readonly meshesParedes: THREE.InstancedMesh[] = [];
  private readonly escadasParede: EscadaParede[] = [];
  private readonly gruposEscadasPorId = new Map<number, THREE.Group>();
  private readonly meshesHitEscadas: THREE.Mesh[] = [];
  private readonly raycasterProjetil = new THREE.Raycaster();
  private readonly raycasterEscada = new THREE.Raycaster();
  private readonly tmpNormalMat = new THREE.Matrix3();
  private readonly tmpNormal = new THREE.Vector3();
  private proximoIdParede = 1;
  private proximoIdEscada = 1;
  private posePreviewEscada: PoseEscadaParede | null = null;

  ativo = false;
  previewSuspenso = false;
  modo: ModoConstrucao = 'parede';
  alturaTijolos = 1;
  tipoAtual: TipoBlocoConstrucao = 'tijolo_argila';
  ancora: { gx: number; gz: number; y: number } | null = null;
  alvoAtual: { gx: number; gz: number } | null = null;

  private blocosPreview: BlocoInstancia[] = [];
  private colisoresPreview: CilindroColisao3D[] = [];
  private comprimentoAtual = 0;

  constructor() {
    this.grupo.add(this.grupoParedes);
    this.grupo.add(this.grupoEscadas);
    this.grupo.add(this.grupoPreview);

    this.texturas = {
      tijolo_argila: criarTexturaBloco([198, 108, 66], [136, 92, 68], 'tijolo'),
      tijolo_barro: criarTexturaBloco([174, 88, 60], [122, 112, 98], 'tijolo'),
      bloco_pedra: criarTexturaBloco([138, 142, 148], [90, 94, 100], 'pedra'),
      tabua_madeira: criarTexturaBloco([162, 112, 66], [96, 62, 34], 'madeira'),
    };
    const mkMat = (map: THREE.CanvasTexture) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.55,
        flatShading: true,
      });

    this.materiais = {
      tijolo_argila: mkMat(this.texturas.tijolo_argila),
      tijolo_barro: mkMat(this.texturas.tijolo_barro),
      bloco_pedra: mkMat(this.texturas.bloco_pedra),
      tabua_madeira: mkMat(this.texturas.tabua_madeira),
    };

    this.matEscadaMadeira = new THREE.MeshStandardMaterial({
      map: this.texturas.tabua_madeira,
      color: 0xc89a64,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.55,
      flatShading: true,
    });
    this.matEscadaCorda = new THREE.MeshStandardMaterial({
      color: 0xc7a85c,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.4,
      flatShading: true,
    });
    this.matEscadaHit = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
    });
    this.matPreviewEscada = new THREE.MeshBasicMaterial({
      color: 0xf4c668,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.previewEscadaGrupo = this.construirModeloEscada(
      this.matPreviewEscada,
      this.matPreviewEscada,
      false,
    );
    this.previewEscadaGrupo.visible = false;
    this.grupoPreview.add(this.previewEscadaGrupo);

    this.matPreview = new THREE.MeshBasicMaterial({
      color: 0xf4c668,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.matCursor = new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });

    this.meshPreview = new THREE.InstancedMesh(
      this.geoPreview,
      this.matPreview,
      MAX_PREVIEW_INSTANCIAS,
    );
    this.meshPreview.visible = false;
    this.meshPreview.frustumCulled = false;
    this.grupoPreview.add(this.meshPreview);

    this.meshCursor = new THREE.Mesh(this.geoPreview, this.matCursor);
    this.meshCursor.visible = false;
    this.grupoPreview.add(this.meshCursor);
  }

  private construirModeloEscada(
    matMadeira: THREE.Material,
    matCorda: THREE.Material,
    incluirHit: boolean,
    escadaId?: number,
  ): THREE.Group {
    const g = new THREE.Group();
    const meiaLarg = 0.32;
    const meiaAlt = ALTURA_ESCADA_VERTICAL * 0.5;

    // Dois montantes verticais rente à face da parede (z ∈ [0, 0.09])
    const montEsq = new THREE.Mesh(this.geoEscadaMontante, matMadeira);
    montEsq.position.set(-meiaLarg, meiaAlt, 0.045);
    montEsq.receiveShadow = incluirHit;
    g.add(montEsq);

    const montDir = new THREE.Mesh(this.geoEscadaMontante, matMadeira);
    montDir.position.set(meiaLarg, meiaAlt, 0.045);
    montDir.receiveShadow = incluirHit;
    g.add(montDir);

    // 4 degraus horizontais com amarrações de fibra nas junções
    for (let i = 0; i < Y_DEGRAUS_ESCADA.length; i++) {
      const yDeg = Y_DEGRAUS_ESCADA[i];
      const deg = new THREE.Mesh(this.geoEscadaDegrau, matMadeira);
      deg.position.set(0, yDeg, 0.072);
      deg.receiveShadow = incluirHit;
      g.add(deg);

      const cordaEsq = new THREE.Mesh(this.geoEscadaAmarracao, matCorda);
      cordaEsq.position.set(-meiaLarg, yDeg, 0.062);
      g.add(cordaEsq);

      const cordaDir = new THREE.Mesh(this.geoEscadaAmarracao, matCorda);
      cordaDir.position.set(meiaLarg, yDeg, 0.062);
      g.add(cordaDir);
    }

    if (incluirHit && escadaId !== undefined) {
      const hit = new THREE.Mesh(this.geoEscadaHit, this.matEscadaHit);
      hit.position.set(0, meiaAlt, 0.06);
      hit.userData = { escadaId };
      g.add(hit);
      this.meshesHitEscadas.push(hit);
    }

    return g;
  }

  limpar(): void {
    for (let i = 0; i < this.meshesParedes.length; i++) {
      const m = this.meshesParedes[i];
      this.grupoParedes.remove(m);
      m.dispose();
    }
    this.meshesParedes.length = 0;
    for (const g of this.gruposEscadasPorId.values()) {
      this.grupoEscadas.remove(g);
    }
    this.gruposEscadasPorId.clear();
    this.escadasParede.length = 0;
    this.meshesHitEscadas.length = 0;
    this.cancelarSelecao();
  }

  cancelarSelecao(): void {
    this.ancora = null;
    this.alvoAtual = null;
    this.blocosPreview = [];
    this.colisoresPreview = [];
    this.comprimentoAtual = 0;
    this.posePreviewEscada = null;
    this.meshPreview.visible = false;
    this.previewEscadaGrupo.visible = false;
    this.matPreview.color.setHex(0xf4c668);
    this.matPreviewEscada.color.setHex(0xf4c668);
  }

  definirAtivo(ativo: boolean): void {
    this.ativo = ativo;
    if (!ativo) {
      this.cancelarSelecao();
      this.meshCursor.visible = false;
      this.previewEscadaGrupo.visible = false;
    }
  }

  /**
   * Suspende/retoma a pré-visualização e os cliques de blocos (usado quando o modo construção
   * está sem item equipado ou com uma estação/bancada selecionada, que tem prévia própria).
   */
  definirPreviewSuspenso(suspenso: boolean): void {
    this.previewSuspenso = suspenso;
    if (suspenso) {
      this.cancelarSelecao();
      this.meshCursor.visible = false;
      this.previewEscadaGrupo.visible = false;
    }
  }

  get estaPreviewSuspenso(): boolean {
    return this.previewSuspenso;
  }

  definirTipo(tipo: TipoBlocoConstrucao): void {
    if (this.tipoAtual !== tipo) {
      this.cancelarSelecao();
      this.meshCursor.visible = false;
    }
    this.tipoAtual = tipo;
  }

  definirModo(modo: ModoConstrucao): void {
    this.modo = modo;
  }

  alternarModo(): ModoConstrucao {
    const idx = ORDEM_MODOS.indexOf(this.modo);
    this.modo = ORDEM_MODOS[(idx + 1) % ORDEM_MODOS.length];
    return this.modo;
  }

  elevarAltura(): number {
    this.alturaTijolos = (this.alturaTijolos % MAX_ALTURA_TIJOLOS) + 1;
    return this.alturaTijolos;
  }

  /** Altera a cor do preview para indicar se há recursos suficientes para confirmar. */
  definirPreviewInsuficiente(insuficiente: boolean): void {
    const cor = insuficiente ? 0xef4444 : 0xf4c668;
    this.matPreview.color.setHex(cor);
    this.matPreviewEscada.color.setHex(cor);
  }

  /** Retorna o comprimento atual da linha selecionada em tiles (0 quando não ancorado). */
  obterComprimentoAtual(): number {
    return this.comprimentoAtual;
  }

  /** Retorna a quantidade exata de blocos/recursos necessários para a pré-visualização atual. */
  obterCustoAtual(): number {
    return this.blocosPreview.length;
  }

  private empilharColunaAteSolo(
    blocos: BlocoInstancia[],
    sx: number,
    sz: number,
    yTopoBase: number,
    ySolo: number,
  ): number {
    let inseridos = 0;
    let yCol = yTopoBase - ALTURA_TIJOLO;
    while (yCol + ALTURA_TIJOLO > ySolo + 0.04 && inseridos < MAX_COLUNA_ALTURA) {
      blocos.push({ sx, sz, y: yCol });
      yCol -= ALTURA_TIJOLO;
      inseridos++;
    }
    return inseridos;
  }

  /**
   * Atualiza a pré-visualização:
   * - Sem âncora: destaca apenas o tile do chão sob a mira acompanhando o nível do terreno.
   * - Com âncora: calcula uma única linha reta (eixo X ou Z) conforme o modo ativo:
   *     • parede: até 10 tiles seguindo o terreno, altura `alturaTijolos` (1..8).
   *     • plano: até 5 tiles nivelados na altura da âncora + coluna de sustentação até o chão.
   *     • escada: até 12 tiles subindo 1 degrau por tile + coluna de sustentação a cada 4 tiles.
   */
  atualizarPreview(
    cursorGx: number,
    cursorGz: number,
    metadeMapa: number,
    amostrarAltura: (sx: number, sz: number) => number,
  ): void {
    if (!this.ativo || this.previewSuspenso || this.tipoAtual === 'escada_madeira_amarrada') {
      this.meshPreview.visible = false;
      this.meshCursor.visible = false;
      return;
    }

    if (!this.ancora) {
      this.meshPreview.visible = false;
      this.blocosPreview = [];
      this.colisoresPreview = [];
      this.comprimentoAtual = 0;
      if (cursorGx < -99999) {
        this.meshCursor.visible = false;
        return;
      }
      const sx = cursorGx - metadeMapa + 0.5;
      const sz = cursorGz - metadeMapa + 0.5;
      const yBase = amostrarAltura(sx, sz);
      if (this.modo === 'plano') {
        const yDeck = yBase + (this.alturaTijolos - 1) * ALTURA_TIJOLO;
        this.meshCursor.scale.set(1, 1, 1);
        this.meshCursor.position.set(sx, yDeck + ALTURA_TIJOLO * 0.5, sz);
      } else if (this.modo === 'escada') {
        this.meshCursor.scale.set(1, 1, 1);
        this.meshCursor.position.set(sx, yBase + ALTURA_TIJOLO * 0.5, sz);
      } else {
        this.meshCursor.scale.set(1, this.alturaTijolos, 1);
        this.meshCursor.position.set(sx, yBase + (this.alturaTijolos * ALTURA_TIJOLO) * 0.5, sz);
      }
      this.meshCursor.visible = true;
      return;
    }

    this.meshCursor.visible = false;
    this.alvoAtual = { gx: cursorGx, gz: cursorGz };

    const ax = this.ancora.gx;
    const az = this.ancora.gz;
    const rawDx = cursorGx - ax;
    const rawDz = cursorGz - az;

    const maxComp =
      this.modo === 'plano'
        ? MAX_COMPRIMENTO_PLANO
        : this.modo === 'escada'
          ? MAX_COMPRIMENTO_ESCADA
          : MAX_COMPRIMENTO_PAREDE;

    // Bloqueia em UMA única linha reta (eixo X ou eixo Z com maior deslocamento)
    let stepX = 0;
    let stepZ = 0;
    let comp = 1;
    if (Math.abs(rawDx) >= Math.abs(rawDz)) {
      stepX = rawDx === 0 ? 0 : Math.sign(rawDx);
      comp = Math.min(maxComp, Math.abs(rawDx) + 1);
    } else {
      stepZ = rawDz === 0 ? 0 : Math.sign(rawDz);
      comp = Math.min(maxComp, Math.abs(rawDz) + 1);
    }

    const blocos: BlocoInstancia[] = [];
    const colisores: CilindroColisao3D[] = [];

    if (this.modo === 'parede') {
      const alturaTotal = this.alturaTijolos * ALTURA_TIJOLO;
      for (let i = 0; i < comp; i++) {
        const gx = ax + stepX * i;
        const gz = az + stepZ * i;
        const sx = gx - metadeMapa + 0.5;
        const sz = gz - metadeMapa + 0.5;
        const yBase = amostrarAltura(sx, sz);
        for (let h = 0; h < this.alturaTijolos; h++) {
          blocos.push({ sx, sz, y: yBase + h * ALTURA_TIJOLO });
        }
        colisores.push({
          x: sx,
          z: sz,
          yBase,
          raio: 0.48,
          altura: alturaTotal,
        });
      }
    } else if (this.modo === 'plano') {
      // Deck reto nivelado na altura da âncora (+ deslocamento de altura opcional via tecla T)
      const yDeck = this.ancora.y + (this.alturaTijolos - 1) * ALTURA_TIJOLO;
      for (let i = 0; i < comp; i++) {
        const gx = ax + stepX * i;
        const gz = az + stepZ * i;
        const sx = gx - metadeMapa + 0.5;
        const sz = gz - metadeMapa + 0.5;
        const ySolo = amostrarAltura(sx, sz);

        blocos.push({ sx, sz, y: yDeck });

        // Coluna de sustentação do mesmo material até o chão onde houver desnível abaixo do deck
        const qtdCol =
          yDeck > ySolo + 0.08
            ? this.empilharColunaAteSolo(blocos, sx, sz, yDeck, ySolo)
            : 0;

        colisores.push({
          x: sx,
          z: sz,
          yBase: yDeck,
          raio: 0.5,
          altura: ALTURA_TIJOLO,
          subivel: true,
        });
        if (qtdCol > 0) {
          colisores.push({
            x: sx,
            z: sz,
            yBase: ySolo,
            raio: 0.48,
            altura: Math.max(0.05, yDeck - ySolo),
          });
        }
      }
    } else {
      // Escada: cada tile sobe 1 degrau acima do anterior; coluna até o chão a cada 4 tiles
      for (let i = 0; i < comp; i++) {
        const gx = ax + stepX * i;
        const gz = az + stepZ * i;
        const sx = gx - metadeMapa + 0.5;
        const sz = gz - metadeMapa + 0.5;
        const ySolo = amostrarAltura(sx, sz);
        const yDegrau = this.ancora.y + i * ALTURA_TIJOLO;

        blocos.push({ sx, sz, y: yDegrau });

        const precisaColuna = (i + 1) % INTERVALO_COLUNA_ESCADA === 0;
        const qtdCol =
          precisaColuna && yDegrau > ySolo + 0.08
            ? this.empilharColunaAteSolo(blocos, sx, sz, yDegrau, ySolo)
            : 0;

        colisores.push({
          x: sx,
          z: sz,
          yBase: yDegrau,
          raio: 0.5,
          altura: ALTURA_TIJOLO,
          subivel: true,
        });
        if (qtdCol > 0) {
          colisores.push({
            x: sx,
            z: sz,
            yBase: ySolo,
            raio: 0.48,
            altura: Math.max(0.05, yDegrau - ySolo),
          });
        }
      }
    }

    this.blocosPreview = blocos;
    this.colisoresPreview = colisores;
    this.comprimentoAtual = comp;

    const qtdRender = Math.min(blocos.length, MAX_PREVIEW_INSTANCIAS);
    for (let i = 0; i < qtdRender; i++) {
      const b = blocos[i];
      this.dummy.position.set(b.sx, b.y + ALTURA_TIJOLO * 0.5, b.sz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.meshPreview.setMatrixAt(i, this.dummy.matrix);
    }
    this.meshPreview.count = qtdRender;
    this.meshPreview.instanceMatrix.needsUpdate = true;
    this.meshPreview.visible = qtdRender > 0;
  }

  /**
   * Trata o clique esquerdo no modo construção:
   * - 1º clique: ancora o bloco inicial no nível do terreno.
   * - 2º clique: constrói a estrutura inteira (incluindo colunas) se houver recurso disponível.
   */
  cliqueEsquerdo(
    gx: number,
    gz: number,
    metadeMapa: number,
    amostrarAltura: (sx: number, sz: number) => number,
    podeConfirmar?: (qtdBlocos: number, tipo: TipoBlocoConstrucao) => boolean,
  ): {
    acao: 'ancorado' | 'construido' | 'bloqueado' | 'ignorado';
    chaveColisao?: string;
    cilindros?: CilindroColisao3D[];
    quantidadeBlocos?: number;
    tipo?: TipoBlocoConstrucao;
  } {
    if (this.previewSuspenso) return { acao: 'ignorado' };
    if (!this.ancora) {
      const sx = gx - metadeMapa + 0.5;
      const sz = gz - metadeMapa + 0.5;
      const yAncora = amostrarAltura(sx, sz);
      this.ancora = { gx, gz, y: yAncora };
      this.alvoAtual = { gx, gz };
      this.atualizarPreview(gx, gz, metadeMapa, amostrarAltura);
      return { acao: 'ancorado' };
    }

    this.atualizarPreview(gx, gz, metadeMapa, amostrarAltura);

    const blocos = this.blocosPreview;
    const totalInst = blocos.length;
    if (totalInst <= 0) {
      this.cancelarSelecao();
      return { acao: 'ancorado' };
    }
    if (podeConfirmar && !podeConfirmar(totalInst, this.tipoAtual)) {
      // Mantém a seleção visível para o jogador ajustar o tamanho ou cancelar com Esc / botão direito
      return { acao: 'bloqueado', quantidadeBlocos: totalInst, tipo: this.tipoAtual };
    }

    if (this.tipoAtual === 'escada_madeira_amarrada') {
      return { acao: 'bloqueado', quantidadeBlocos: 1, tipo: this.tipoAtual };
    }
    const mat = this.materiais[this.tipoAtual];
    const im = new THREE.InstancedMesh(this.geoTijolo, mat, totalInst);
    im.castShadow = false;
    im.receiveShadow = true;

    for (let i = 0; i < totalInst; i++) {
      const b = blocos[i];
      this.dummy.position.set(b.sx, b.y + ALTURA_TIJOLO * 0.5, b.sz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      im.setMatrixAt(i, this.dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    this.grupoParedes.add(im);
    this.meshesParedes.push(im);

    const cilindros = this.colisoresPreview.slice();
    const chaveColisao = `__parede_${this.proximoIdParede++}`;
    this.cancelarSelecao();
    return {
      acao: 'construido',
      chaveColisao,
      cilindros,
      quantidadeBlocos: totalInst,
      tipo: this.tipoAtual,
    };
  }

  private obterTopoColunaEscada(
    x: number,
    z: number,
    nx: number,
    nz: number,
    yRef: number,
  ): number {
    let topo = yRef;
    let expandiu = true;
    while (expandiu) {
      expandiu = false;
      for (let i = 0; i < this.escadasParede.length; i++) {
        const e = this.escadasParede[i];
        if (Math.hypot(e.x - x, e.z - z) > 0.35) continue;
        if (e.normalX * nx + e.normalZ * nz < 0.9) continue;
        if (e.yBase <= topo + 0.15 && e.yTopo > topo + 0.01) {
          topo = e.yTopo;
          expandiu = true;
        }
      }
    }
    return topo;
  }

  /**
   * Atualiza o ghost/prévia da escada de madeira amarrada usando raycast contra
   * escadas existentes, paredes construídas e faces verticais do terreno.
   */
  atualizarPreviewEscadaParede(
    origem: THREE.Vector3,
    direcaoNormalizada: THREE.Vector3,
    gruposTerreno: readonly THREE.Object3D[],
    amostrarAltura: (sx: number, sz: number) => number,
    temRecurso: boolean,
  ): PoseEscadaParede | null {
    this.meshPreview.visible = false;
    this.meshCursor.visible = false;

    if (!this.ativo || this.previewSuspenso || this.tipoAtual !== 'escada_madeira_amarrada') {
      this.previewEscadaGrupo.visible = false;
      this.posePreviewEscada = null;
      return null;
    }

    this.raycasterEscada.set(origem, direcaoNormalizada);
    this.raycasterEscada.near = 0.2;
    this.raycasterEscada.far = DIST_MAX_ESCADA_PAREDE;

    let melhorDist = Infinity;
    let melhorPose: PoseEscadaParede | null = null;

    // 1. Escadas já colocadas (permite empilhar diretamente acima da coluna)
    if (this.meshesHitEscadas.length > 0) {
      const hitsEsc = this.raycasterEscada.intersectObjects(this.meshesHitEscadas, false);
      if (hitsEsc.length > 0) {
        const h = hitsEsc[0];
        const idHit = (h.object.userData as { escadaId?: number }).escadaId;
        const esc = this.escadasParede.find((item) => item.id === idHit);
        if (esc) {
          melhorDist = h.distance;
          const yBase = this.obterTopoColunaEscada(
            esc.x,
            esc.z,
            esc.normalX,
            esc.normalZ,
            esc.yTopo,
          );
          melhorPose = {
            x: esc.x,
            yBase,
            yTopo: yBase + ALTURA_ESCADA_VERTICAL,
            z: esc.z,
            normalX: esc.normalX,
            normalZ: esc.normalZ,
          };
        }
      }
    }

    const testarHitSuperficie = (hits: THREE.Intersection[]) => {
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (h.distance >= melhorDist) break;
        if (!h.face) continue;

        this.tmpNormalMat.getNormalMatrix(h.object.matrixWorld);
        this.tmpNormal.copy(h.face.normal).applyMatrix3(this.tmpNormalMat).normalize();

        // Exige face aproximadamente vertical
        if (Math.abs(this.tmpNormal.y) >= 0.45) continue;

        let nx = 0;
        let nz = 0;
        if (Math.abs(this.tmpNormal.x) >= Math.abs(this.tmpNormal.z)) {
          nx = Math.sign(this.tmpNormal.x);
        } else {
          nz = Math.sign(this.tmpNormal.z);
        }
        if (nx === 0 && nz === 0) continue;

        // Mantém a escada rente à parede e alinhada ao centro do bloco na tangente
        let px = h.point.x + nx * 0.01;
        let pz = h.point.z + nz * 0.01;
        if (nx !== 0) {
          pz = Math.floor(h.point.z) + 0.5;
        } else {
          px = Math.floor(h.point.x) + 0.5;
        }

        // Se já houver escada nessa face, empilha logo acima quando mirar no topo/acima
        let escadaColuna: EscadaParede | null = null;
        for (let k = 0; k < this.escadasParede.length; k++) {
          const e = this.escadasParede[k];
          if (Math.hypot(e.x - px, e.z - pz) < 0.45 && e.normalX * nx + e.normalZ * nz > 0.9) {
            if (!escadaColuna || e.yTopo > escadaColuna.yTopo) escadaColuna = e;
          }
        }

        const ySolo = amostrarAltura(px + nx * 0.32, pz + nz * 0.32);
        let yBase: number;
        if (escadaColuna && h.point.y >= escadaColuna.yBase - 0.1) {
          yBase = this.obterTopoColunaEscada(
            escadaColuna.x,
            escadaColuna.z,
            escadaColuna.normalX,
            escadaColuna.normalZ,
            escadaColuna.yTopo,
          );
          px = escadaColuna.x;
          pz = escadaColuna.z;
          nx = escadaColuna.normalX;
          nz = escadaColuna.normalZ;
        } else if (h.point.y - ySolo <= ALTURA_ESCADA_VERTICAL * 1.15) {
          yBase = ySolo;
        } else {
          yBase =
            ySolo +
            Math.floor((h.point.y - ySolo) / ALTURA_ESCADA_VERTICAL) * ALTURA_ESCADA_VERTICAL;
        }

        melhorDist = h.distance;
        melhorPose = {
          x: px,
          yBase,
          yTopo: yBase + ALTURA_ESCADA_VERTICAL,
          z: pz,
          normalX: nx,
          normalZ: nz,
        };
        break;
      }
    };

    // 2. Paredes construídas
    if (this.meshesParedes.length > 0) {
      testarHitSuperficie(this.raycasterEscada.intersectObjects(this.meshesParedes, false));
    }

    // 3. Faces verticais do terreno
    if (gruposTerreno.length > 0) {
      testarHitSuperficie(this.raycasterEscada.intersectObjects([...gruposTerreno], true));
    }

    this.posePreviewEscada = melhorPose;
    if (!melhorPose) {
      this.previewEscadaGrupo.visible = false;
      this.matPreviewEscada.color.setHex(0xef4444);
      return null;
    }

    this.matPreviewEscada.color.setHex(temRecurso ? 0xf4c668 : 0xef4444);
    this.previewEscadaGrupo.position.set(melhorPose.x, melhorPose.yBase, melhorPose.z);
    this.previewEscadaGrupo.rotation.set(0, Math.atan2(melhorPose.normalX, melhorPose.normalZ), 0);
    this.previewEscadaGrupo.visible = true;
    return melhorPose;
  }

  /** Fixa 1 segmento de escada de madeira amarrada na prévia atual, se válida e houver recurso. */
  colocarEscadaParede(
    podeConfirmar?: () => boolean,
  ): { acao: 'construido' | 'bloqueado' | 'invalido'; escada?: EscadaParede } {
    const pose = this.posePreviewEscada;
    if (this.previewSuspenso || !pose) return { acao: 'invalido' };

    // Evita duplicar exatamente no mesmo espaço
    for (let i = 0; i < this.escadasParede.length; i++) {
      const e = this.escadasParede[i];
      if (
        Math.hypot(e.x - pose.x, e.z - pose.z) < 0.2 &&
        Math.abs(e.yBase - pose.yBase) < 0.2 &&
        e.normalX * pose.normalX + e.normalZ * pose.normalZ > 0.9
      ) {
        return { acao: 'invalido' };
      }
    }

    if (podeConfirmar && !podeConfirmar()) {
      return { acao: 'bloqueado' };
    }

    const escada = this.adicionarEscadaParedeInterna(pose);
    return { acao: 'construido', escada };
  }

  private adicionarEscadaParedeInterna(pose: PoseEscadaParede, idForcado?: number): EscadaParede {
    const id = idForcado ?? this.proximoIdEscada++;
    if (id >= this.proximoIdEscada) this.proximoIdEscada = id + 1;
    const escada: EscadaParede = {
      id,
      x: pose.x,
      yBase: pose.yBase,
      yTopo: pose.yTopo,
      z: pose.z,
      normalX: pose.normalX,
      normalZ: pose.normalZ,
    };
    this.escadasParede.push(escada);
    const grupo = this.construirModeloEscada(
      this.matEscadaMadeira,
      this.matEscadaCorda,
      true,
      id,
    );
    grupo.position.set(escada.x, escada.yBase, escada.z);
    grupo.rotation.set(0, Math.atan2(escada.normalX, escada.normalZ), 0);
    this.grupoEscadas.add(grupo);
    this.gruposEscadasPorId.set(id, grupo);
    return escada;
  }

  /** Remove uma escada pelo id (compatível com demolição futura). */
  removerEscadaParede(id: number): boolean {
    const idx = this.escadasParede.findIndex((e) => e.id === id);
    if (idx < 0) return false;
    this.escadasParede.splice(idx, 1);
    const g = this.gruposEscadasPorId.get(id);
    if (g) {
      this.grupoEscadas.remove(g);
      this.gruposEscadasPorId.delete(id);
    }
    const hitIdx = this.meshesHitEscadas.findIndex(
      (m) => (m.userData as { escadaId?: number }).escadaId === id,
    );
    if (hitIdx >= 0) this.meshesHitEscadas.splice(hitIdx, 1);
    return true;
  }

  obterEscadasParede(): readonly EscadaParede[] {
    return this.escadasParede;
  }

  carregarEscadasParede(lista: readonly EscadaParede[]): void {
    for (const g of this.gruposEscadasPorId.values()) {
      this.grupoEscadas.remove(g);
    }
    this.gruposEscadasPorId.clear();
    this.escadasParede.length = 0;
    this.meshesHitEscadas.length = 0;
    for (let i = 0; i < lista.length; i++) {
      this.adicionarEscadaParedeInterna(lista[i], lista[i].id);
    }
  }

  /**
   * Consulta se o jogador está encostado e olhando na direção de uma escada vertical,
   * retornando os limites [yBase, yTopo] de toda a coluna empilhada conectada.
   */
  consultarEscadaParaSubida(
    x: number,
    footY: number,
    z: number,
    dirFrenteX: number,
    dirFrenteZ: number,
  ): PoseEscadaParede | null {
    if (this.escadasParede.length === 0) return null;

    let melhor: EscadaParede | null = null;
    let menorDist = 0.78;

    for (let i = 0; i < this.escadasParede.length; i++) {
      const e = this.escadasParede[i];
      if (footY < e.yBase - 0.3 || footY > e.yTopo + 0.2) continue;
      const dist = Math.hypot(x - e.x, z - e.z);
      if (dist >= menorDist) continue;
      // Verifica se o jogador está virado em direção à parede/escada (normal aponta para fora)
      const dotFrente = dirFrenteX * -e.normalX + dirFrenteZ * -e.normalZ;
      if (dotFrente < 0.25) continue;
      menorDist = dist;
      melhor = e;
    }

    if (!melhor) return null;

    // Expande verticalmente para cobrir toda a coluna empilhada conectada
    let yBaseMin = melhor.yBase;
    let yTopoMax = melhor.yTopo;
    let expandiu = true;
    while (expandiu) {
      expandiu = false;
      for (let i = 0; i < this.escadasParede.length; i++) {
        const o = this.escadasParede[i];
        if (Math.hypot(o.x - melhor.x, o.z - melhor.z) > 0.32) continue;
        if (o.normalX * melhor.normalX + o.normalZ * melhor.normalZ < 0.9) continue;
        if (o.yTopo >= yBaseMin - 0.15 && o.yBase < yBaseMin - 0.01) {
          yBaseMin = o.yBase;
          expandiu = true;
        }
        if (o.yBase <= yTopoMax + 0.15 && o.yTopo > yTopoMax + 0.01) {
          yTopoMax = o.yTopo;
          expandiu = true;
        }
      }
    }

    return {
      x: melhor.x,
      yBase: yBaseMin,
      yTopo: yTopoMax,
      z: melhor.z,
      normalX: melhor.normalX,
      normalZ: melhor.normalZ,
    };
  }

  /** Testa colisão de um segmento (ex.: flecha) contra todas as paredes construídas. */
  intersecarParedes(
    origem: THREE.Vector3,
    direcaoNormalizada: THREE.Vector3,
    distMax: number,
  ): THREE.Vector3 | null {
    if (this.meshesParedes.length === 0 || distMax <= 0) return null;
    this.raycasterProjetil.set(origem, direcaoNormalizada);
    this.raycasterProjetil.near = 0;
    this.raycasterProjetil.far = distMax;
    const hits = this.raycasterProjetil.intersectObjects(this.meshesParedes, false);
    if (hits.length === 0) return null;
    return hits[0].point;
  }

  dispose(): void {
    this.limpar();
    this.geoTijolo.dispose();
    this.geoPreview.dispose();
    this.geoEscadaMontante.dispose();
    this.geoEscadaDegrau.dispose();
    this.geoEscadaAmarracao.dispose();
    this.geoEscadaHit.dispose();
    this.matEscadaMadeira.dispose();
    this.matEscadaCorda.dispose();
    this.matEscadaHit.dispose();
    this.matPreviewEscada.dispose();
    this.matPreview.dispose();
    this.matCursor.dispose();
    this.meshPreview.dispose();
    (Object.keys(this.texturas) as TipoBlocoParede[]).forEach((k) => {
      this.texturas[k].dispose();
      this.materiais[k].dispose();
    });
  }
}

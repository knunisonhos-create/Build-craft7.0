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
export const MAX_ALTURA_TIJOLOS = 8;
export const MAX_COMPRIMENTO_PAREDE = 10;
export const MAX_COMPRIMENTO_PLANO = 5;
export const MAX_COMPRIMENTO_ESCADA = 12;
export const INTERVALO_COLUNA_ESCADA = 4;

const MAX_COLUNA_ALTURA = 24;
const MAX_PREVIEW_INSTANCIAS = 420;
const ORDEM_MODOS: ModoConstrucao[] = ['parede', 'plano', 'escada'];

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
  private readonly grupoPreview = new THREE.Group();

  private readonly geoTijolo = new THREE.BoxGeometry(1.0, ALTURA_TIJOLO, 1.0);
  private readonly geoPreview = new THREE.BoxGeometry(0.98, ALTURA_TIJOLO - 0.02, 0.98);
  private readonly matPreview: THREE.MeshBasicMaterial;
  private readonly matCursor: THREE.MeshBasicMaterial;
  private readonly meshPreview: THREE.InstancedMesh;
  private readonly meshCursor: THREE.Mesh;
  private readonly dummy = new THREE.Object3D();

  private readonly texturas: Record<TipoBlocoConstrucao, THREE.CanvasTexture>;
  private readonly materiais: Record<TipoBlocoConstrucao, THREE.MeshPhongMaterial>;
  private readonly meshesParedes: THREE.InstancedMesh[] = [];
  private proximoIdParede = 1;

  ativo = false;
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
    this.grupo.add(this.grupoPreview);

    this.texturas = {
      tijolo_argila: criarTexturaBloco([198, 108, 66], [136, 92, 68], 'tijolo'),
      tijolo_barro: criarTexturaBloco([174, 88, 60], [122, 112, 98], 'tijolo'),
      bloco_pedra: criarTexturaBloco([138, 142, 148], [90, 94, 100], 'pedra'),
      tabua_madeira: criarTexturaBloco([162, 112, 66], [96, 62, 34], 'madeira'),
    };
    const mkMat = (map: THREE.CanvasTexture) =>
      new THREE.MeshPhongMaterial({
        map,
        flatShading: true,
        shininess: 0,
        specular: 0x000000,
      });

    this.materiais = {
      tijolo_argila: mkMat(this.texturas.tijolo_argila),
      tijolo_barro: mkMat(this.texturas.tijolo_barro),
      bloco_pedra: mkMat(this.texturas.bloco_pedra),
      tabua_madeira: mkMat(this.texturas.tabua_madeira),
    };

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

  limpar(): void {
    for (let i = 0; i < this.meshesParedes.length; i++) {
      const m = this.meshesParedes[i];
      this.grupoParedes.remove(m);
      m.dispose();
    }
    this.meshesParedes.length = 0;
    this.cancelarSelecao();
  }

  cancelarSelecao(): void {
    this.ancora = null;
    this.alvoAtual = null;
    this.blocosPreview = [];
    this.colisoresPreview = [];
    this.comprimentoAtual = 0;
    this.meshPreview.visible = false;
    this.matPreview.color.setHex(0xf4c668);
  }

  definirAtivo(ativo: boolean): void {
    this.ativo = ativo;
    if (!ativo) {
      this.cancelarSelecao();
      this.meshCursor.visible = false;
    }
  }

  definirTipo(tipo: TipoBlocoConstrucao): void {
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
    this.matPreview.color.setHex(insuficiente ? 0xef4444 : 0xf4c668);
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
    if (!this.ativo) {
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
    acao: 'ancorado' | 'construido' | 'bloqueado';
    chaveColisao?: string;
    cilindros?: CilindroColisao3D[];
    quantidadeBlocos?: number;
    tipo?: TipoBlocoConstrucao;
  } {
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

  dispose(): void {
    this.limpar();
    this.geoTijolo.dispose();
    this.geoPreview.dispose();
    this.matPreview.dispose();
    this.matCursor.dispose();
    this.meshPreview.dispose();
    (Object.keys(this.texturas) as TipoBlocoConstrucao[]).forEach((k) => {
      this.texturas[k].dispose();
      this.materiais[k].dispose();
    });
  }
}

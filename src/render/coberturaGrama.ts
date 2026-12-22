import type { LotePropInstancias, TipoProp } from '../tipos';
/**
 * Cobertura vegetal otimizada com sprites pixel-art animados estilo Minecraft.
 *
 * - Substitui a antiga malha piramidal pesada por apenas 2 planos cruzados (4 triângulos/tufo)
 * - Usa um atlas pixel-art 4×4 (16 variantes de 10×10 px = 40×40 px totais)
 * - Espalha grande variedade de gramas, flores, samambaias, juncos, tufos secos e geada
 *   de acordo com o bioma, tanto na janela inicial quanto nos chunks em streaming
 */

import * as THREE from 'three';
import { LISTA_TILES } from '../dados/tiles';
import {
  avaliarAlturaNaSuperficie,
  calcularGeometriaTopTile,
  calcularGeometriaTopTileHalo,
  criarGeometriaTopTileVazia,
  extrairDadosRelevoMapa,
} from '../gen/relevoSuperficie';
import { AGUA_NENHUMA } from '../gen/rios';
import { clamp, hash2D, hashSeed } from '../gen/ruido';
import {
  ALTURA_AGUA_MAR,
  ALTURA_LAJE,
  TAMANHO_CHUNK,
  type DadosChunkPuro,
  type ResultadoGeracaoWorker,
} from '../tipos';
import {
  ATLAS_GRAMA_COLS,
  SPRITE_GRAMA,
  criarAtlasGramaSprites,
  criarGeometriaSpriteCruzado,
  criarMaterialSpriteVegetacao,
  type UniformsVentoSprite,
} from './spritesVegetacao';

/** Mantido para compatibilidade com módulos que consultam altura visual da vegetação rasteira. */
export function alturaCoberturaGramaTile(
  mapa: ResultadoGeracaoWorker,
  x: number,
  y: number,
): number {
  if (x < 0 || y < 0 || x >= mapa.tamanho || y >= mapa.tamanho) return 0;
  const i = y * mapa.tamanho + x;
  if (mapa.tipoAgua[i] !== AGUA_NENHUMA) return 0;
  const def = LISTA_TILES[mapa.tile[i]];
  if (def.detalhe === 'grama_alta' || def.detalhe === 'juncos') return 0.36;
  if (def.detalhe === 'grama' || def.detalhe === 'flores' || def.detalhe === 'samambaias') return 0.24;
  return 0;
}

interface EscolhaSprite {
  idxAtlas: number;
  escala: number;
  corHex: string;
}

/**
 * Seleciona sprite pixel-art, escala e cor compatíveis com o bioma e tipo de tile.
 * Retorna `null` para superfícies onde não nasce vegetação (água, rocha pura, gelo, lava, caverna).
 */
function escolherSpriteBioma(
  bIdx: number,
  detalhe: string,
  tileId: string,
  h1: number,
  h2: number,
  corTile: string,
): EscolhaSprite | null {
  if (
    detalhe === 'agua' ||
    detalhe === 'espuma' ||
    detalhe === 'recife' ||
    detalhe === 'gelo' ||
    detalhe === 'caverna' ||
    detalhe === 'ruina' ||
    detalhe === 'trilha' ||
    tileId === 'pico_rochoso' ||
    tileId === 'bloco_de_rocha'
  ) {
    return null;
  }

  // Semeia com grande densidade em biomas verdes, e ralo/adequado em deserto/montanha/neve
  switch (bIdx) {
    case 0: // Floresta temperada
      if (detalhe === 'lama' || detalhe === 'pedras') return null;
      if (h1 < 0.28) return { idxAtlas: SPRITE_GRAMA.CURTA, escala: 0.72, corHex: '#63994a' };
      if (h1 < 0.50) return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 0.85, corHex: '#52873e' };
      if (h1 < 0.66) return { idxAtlas: SPRITE_GRAMA.SAMAMBAIA, escala: 0.86, corHex: '#4b8242' };
      if (h1 < 0.78) return { idxAtlas: SPRITE_GRAMA.TREVO, escala: 0.70, corHex: '#6ca34f' };
      if (h1 < 0.86) return { idxAtlas: SPRITE_GRAMA.MUSGO_TUFO, escala: 0.65, corHex: '#568545' };
      if (h1 < 0.91) return { idxAtlas: SPRITE_GRAMA.FLOR_BRANCA, escala: 0.72, corHex: '#7cb05e' };
      if (h1 < 0.96) return { idxAtlas: SPRITE_GRAMA.FLOR_AMARELA, escala: 0.70, corHex: '#78a855' };
      return { idxAtlas: SPRITE_GRAMA.FLOR_VERMELHA, escala: 0.72, corHex: '#6fa152' };

    case 1: // Floresta tropical
      if (detalhe === 'lama' || detalhe === 'pedras') return null;
      if (h1 < 0.28) return { idxAtlas: SPRITE_GRAMA.SAMAMBAIA, escala: 0.98, corHex: '#3f8f46' };
      if (h1 < 0.56) return { idxAtlas: SPRITE_GRAMA.DENSA, escala: 0.96, corHex: '#469c4c' };
      if (h1 < 0.76) return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 1.02, corHex: '#3b8742' };
      if (h1 < 0.84) return { idxAtlas: SPRITE_GRAMA.TREVO, escala: 0.78, corHex: '#52a352' };
      if (h1 < 0.90) return { idxAtlas: SPRITE_GRAMA.FLOR_VERMELHA, escala: 0.84, corHex: '#4a9648' };
      if (h1 < 0.95) return { idxAtlas: SPRITE_GRAMA.FLOR_AZUL, escala: 0.82, corHex: '#4a9648' };
      return { idxAtlas: SPRITE_GRAMA.FLOR_AMARELA, escala: 0.80, corHex: '#509e4a' };

    case 2: // Savana
      if (detalhe === 'rocha_veios' || detalhe === 'rachaduras') {
        if (h2 > 0.22) return null;
        return { idxAtlas: SPRITE_GRAMA.ARBUSTO_SECO, escala: 0.65, corHex: '#b39a5d' };
      }
      if (h1 < 0.45) return { idxAtlas: SPRITE_GRAMA.CAPIM_DOURADO, escala: 0.94, corHex: '#d4b45d' };
      if (h1 < 0.74) return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 0.86, corHex: '#bda351' };
      if (h1 < 0.88) return { idxAtlas: SPRITE_GRAMA.ARBUSTO_SECO, escala: 0.72, corHex: '#b89f5c' };
      return { idxAtlas: SPRITE_GRAMA.FLOR_AMARELA, escala: 0.72, corHex: '#c4ab58' };

    case 3: // Deserto
      if (h2 > 0.24 && detalhe !== 'grama' && detalhe !== 'grama_alta') return null;
      if (h1 < 0.52) return { idxAtlas: SPRITE_GRAMA.SECO_PEDRINHA, escala: 0.68, corHex: '#c8b282' };
      if (h1 < 0.88) return { idxAtlas: SPRITE_GRAMA.ARBUSTO_SECO, escala: 0.72, corHex: '#ba9d64' };
      return { idxAtlas: SPRITE_GRAMA.CAPIM_DUNA, escala: 0.70, corHex: '#a89a5c' };

    case 4: // Planície / prado
      if (detalhe === 'pedras') return null;
      if (h1 < 0.30) return { idxAtlas: SPRITE_GRAMA.CURTA, escala: 0.74, corHex: '#7eb553' };
      if (h1 < 0.54) return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 0.86, corHex: '#6ea847' };
      if (h1 < 0.68) return { idxAtlas: SPRITE_GRAMA.DENSA, escala: 0.80, corHex: '#78b04d' };
      if (h1 < 0.76) return { idxAtlas: SPRITE_GRAMA.TREVO, escala: 0.72, corHex: '#7eb856' };
      if (h1 < 0.82) return { idxAtlas: SPRITE_GRAMA.FLOR_AMARELA, escala: 0.74, corHex: '#80b356' };
      if (h1 < 0.88) return { idxAtlas: SPRITE_GRAMA.FLOR_BRANCA, escala: 0.74, corHex: '#80b356' };
      if (h1 < 0.94) return { idxAtlas: SPRITE_GRAMA.FLOR_AZUL, escala: 0.72, corHex: '#79ad52' };
      return { idxAtlas: SPRITE_GRAMA.FLOR_VERMELHA, escala: 0.74, corHex: '#79ad52' };

    case 5: // Pântano
      if (h1 < 0.38) return { idxAtlas: SPRITE_GRAMA.TABOA_PANTANO, escala: 0.95, corHex: '#6a8248' };
      if (h1 < 0.68) return { idxAtlas: SPRITE_GRAMA.DENSA, escala: 0.86, corHex: '#597542' };
      if (h1 < 0.86) return { idxAtlas: SPRITE_GRAMA.MUSGO_TUFO, escala: 0.74, corHex: '#5a7848' };
      return { idxAtlas: SPRITE_GRAMA.SAMAMBAIA, escala: 0.82, corHex: '#516e3d' };

    case 6: // Taiga / frio
      if (detalhe === 'neve') {
        if (h2 > 0.22) return null;
        return { idxAtlas: SPRITE_GRAMA.GRAMA_GEADA, escala: 0.68, corHex: '#d5e6ed' };
      }
      if (h1 < 0.42) return { idxAtlas: SPRITE_GRAMA.CURTA, escala: 0.70, corHex: '#5c805e' };
      if (h1 < 0.72) return { idxAtlas: SPRITE_GRAMA.SAMAMBAIA, escala: 0.78, corHex: '#4f7356' };
      if (h1 < 0.88) return { idxAtlas: SPRITE_GRAMA.GRAMA_GEADA, escala: 0.72, corHex: '#c2dae3' };
      return { idxAtlas: SPRITE_GRAMA.MUSGO_TUFO, escala: 0.66, corHex: '#5a7d63' };

    case 7: // Montanha roxa / altitude
      if (detalhe === 'neve') {
        if (h2 > 0.16) return null;
        return { idxAtlas: SPRITE_GRAMA.GRAMA_GEADA, escala: 0.62, corHex: '#d8e6f0' };
      }
      if (detalhe === 'rocha_veios' || detalhe === 'cascalho') {
        if (h2 > 0.16) return null;
        return { idxAtlas: SPRITE_GRAMA.MUSGO_TUFO, escala: 0.60, corHex: '#6b756b' };
      }
      if (h1 < 0.42) return { idxAtlas: SPRITE_GRAMA.CURTA, escala: 0.66, corHex: '#6c8768' };
      if (h1 < 0.74) return { idxAtlas: SPRITE_GRAMA.FLOR_AZUL, escala: 0.68, corHex: '#8778a8' };
      return { idxAtlas: SPRITE_GRAMA.MUSGO_TUFO, escala: 0.65, corHex: '#647d64' };

    case 8: // Costa / dunas
      if (detalhe === 'areia_conchas') return null;
      if (detalhe === 'duna_ondas' || tileId === 'areia_seca' || tileId === 'areia_clara') {
        if (h2 > 0.22) return null;
        return { idxAtlas: SPRITE_GRAMA.CAPIM_DUNA, escala: 0.76, corHex: '#9eb56a' };
      }
      if (h1 < 0.56) return { idxAtlas: SPRITE_GRAMA.CAPIM_DUNA, escala: 0.84, corHex: '#93ad5f' };
      if (h1 < 0.84) return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 0.80, corHex: '#84a157' };
      return { idxAtlas: SPRITE_GRAMA.FLOR_BRANCA, escala: 0.68, corHex: '#91ad62' };

    default:
      if (h1 < 0.7) return { idxAtlas: SPRITE_GRAMA.CURTA, escala: 0.72, corHex: corTile };
      return { idxAtlas: SPRITE_GRAMA.ALTA, escala: 0.82, corHex: corTile };
  }
}

/** Probabilidade de spawn por tile (0..1) baseada no bioma e detalhe. */
function densidadeGramaTile(bIdx: number, detalhe: string): number {
  if (bIdx === 3) return detalhe === 'grama' || detalhe === 'grama_alta' ? 0.65 : 0.20;
  if (bIdx === 7) return detalhe === 'neve' || detalhe === 'rocha_veios' ? 0.14 : 0.45;
  if (bIdx === 8) return detalhe === 'duna_ondas' ? 0.18 : 0.58;
  if (bIdx === 6 && detalhe === 'neve') return 0.20;
  if (detalhe === 'grama_alta' || detalhe === 'juncos') return 0.96;
  if (detalhe === 'grama' || detalhe === 'flores' || detalhe === 'flores_tropicais' || detalhe === 'samambaias' || detalhe === 'trevo') {
    return 0.88;
  }
  return 0.52;
}

const _dummy = new THREE.Object3D();
const _cor = new THREE.Color();

interface TufoGramaColetavel {
  id: number;
  mesh: THREE.InstancedMesh;
  instanceIdx: number;
  chaveColeta: string;
  x: number;
  y: number;
  z: number;
  alturaCentro: number;
  raio: number;
  coletado: boolean;
}

const PROPS_BLOQUEIAM_GRAMA = new Set<TipoProp>([
  'pedra',
  'pedra_grande',
  'rocha_grande',
  'mesa_rocha',
  'veio_minerio',
  'veio_carvao',
  'veio_cobre',
  'veio_ferro',
  'veio_prata',
  'veio_ouro',
]);

export class CoberturaGrama {
  readonly grupo = new THREE.Group();
  private readonly uniforms: UniformsVentoSprite;
  private readonly atlas: THREE.CanvasTexture;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly geoBase: THREE.BufferGeometry;
  private meshes: THREE.InstancedMesh[] = [];
  private tufos = new Map<number, TufoGramaColetavel>();
  /** Áreas (coordenadas de cena) onde o mato não pode nascer, ex.: horta 4×7 da vila. */
  private areasSemGrama: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  private tufosPorChunk = new Map<string, number[]>();
  private coletadosChunk = new Set<string>();
  private nextId = 1;
  private ultimoVisX = Number.NaN;
  private ultimoVisZ = Number.NaN;
  private ultimoVisFP = false;

  constructor() {
    this.uniforms = {
      uTempo: { value: 0 },
      uVentoDir: { value: new THREE.Vector2(0.78, 0.62) },
      uVentoAtivo: { value: 1 },
    };
    this.atlas = criarAtlasGramaSprites();
    this.material = criarMaterialSpriteVegetacao(
      this.atlas,
      this.uniforms,
      'grama-sprite-atlas-v1',
      true,
    );
    const passoUv = 1 / ATLAS_GRAMA_COLS;
    this.geoBase = criarGeometriaSpriteCruzado(0.72, 0.58, 0, 0, passoUv, passoUv);
  }


  private estaEmAreaSemGrama(x: number, z: number): boolean {
    for (let i = 0; i < this.areasSemGrama.length; i++) {
      const a = this.areasSemGrama[i];
      if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) return true;
    }
    return false;
  }

  /**
   * Registra uma área retangular (coordenadas de cena) onde o mato não nasce mais
   * e remove os tufos já existentes dentro dela (ex.: horta 4×7 da vila).
   */
  registrarAreaSemGrama(minX: number, maxX: number, minZ: number, maxZ: number): number {
    this.areasSemGrama.push({ minX, maxX, minZ, maxZ });
    let removidos = 0;
    for (const t of this.tufos.values()) {
      if (t.coletado) continue;
      if (t.x >= minX && t.x <= maxX && t.z >= minZ && t.z <= maxZ) {
        this.coletarGrama(t.id);
        removidos++;
      }
    }
    return removidos;
  }

  contarTufosVivosNaArea(minX: number, maxX: number, minZ: number, maxZ: number): number {
    let n = 0;
    for (const t of this.tufos.values()) {
      if (!t.coletado && t.x >= minX && t.x <= maxX && t.z >= minZ && t.z <= maxZ) n++;
    }
    return n;
  }

  limpar(): void {
    for (const m of this.meshes) {
      this.grupo.remove(m);
      m.geometry.dispose();
      m.dispose();
    }
    this.meshes = [];
    this.tufos.clear();
    this.tufosPorChunk.clear();
    this.coletadosChunk.clear();
    this.nextId = 1;
  }

  removerChunk(chave: string): void {
    const ids = this.tufosPorChunk.get(chave);
    if (!ids) return;
    for (let i = 0; i < ids.length; i++) {
      this.tufos.delete(ids[i]);
    }
    this.tufosPorChunk.delete(chave);
  }

  private montarInstanced(
    itens: Array<{ x: number; y: number; z: number; esc: number; rot: number; uOff: number; vOff: number; cor: string }>,
    cxCentro: number,
    czCentro: number,
    minY: number,
    maxY: number,
  ): THREE.InstancedMesh | null {
    const qtd = itens.length;
    if (qtd === 0) return null;

    const geo = this.geoBase.clone();
    const offsets = new Float32Array(qtd * 2);
    for (let i = 0; i < qtd; i++) {
      offsets[i * 2] = itens[i].uOff;
      offsets[i * 2 + 1] = itens[i].vOff;
    }
    geo.setAttribute('aAtlasOffset', new THREE.InstancedBufferAttribute(offsets, 2));

    const im = new THREE.InstancedMesh(geo, this.material, qtd);
    for (let i = 0; i < qtd; i++) {
      const it = itens[i];
      _dummy.position.set(it.x, it.y, it.z);
      _dummy.rotation.set(0, it.rot, 0);
      _dummy.scale.setScalar(it.esc);
      _dummy.updateMatrix();
      im.setMatrixAt(i, _dummy.matrix);
      _cor.set(it.cor);
      im.setColorAt(i, _cor);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.boundingBox = new THREE.Box3(
      new THREE.Vector3(cxCentro - TAMANHO_CHUNK * 0.55, minY - 0.1, czCentro - TAMANHO_CHUNK * 0.55),
      new THREE.Vector3(cxCentro + TAMANHO_CHUNK * 0.55, maxY + 0.9, czCentro + TAMANHO_CHUNK * 0.55),
    );
    im.boundingSphere = im.boundingBox.getBoundingSphere(new THREE.Sphere());
    im.castShadow = false;
    im.receiveShadow = false;
    im.frustumCulled = true;
    im.userData = { chunkX: cxCentro, chunkZ: czCentro };
    return im;
  }

  carregarMapa(mapa: ResultadoGeracaoWorker, chunksIgnorados?: ReadonlySet<string>): void {
    this.limpar();

    const tam = mapa.tamanho;
    const metade = tam * 0.5;
    const numChunks = Math.ceil(tam / TAMANHO_CHUNK);
    const cxOrig = Math.round((mapa.origemX ?? 0) / TAMANHO_CHUNK);
    const czOrig = Math.round((mapa.origemZ ?? 0) / TAMANHO_CHUNK);
    const seedNum = hashSeed(mapa.parametros.seed) ^ 0x51a7c3d1;
    const dadosRelevo = extrairDadosRelevoMapa(mapa);
    const geoP = criarGeometriaTopTileVazia();
    const passoUv = 1 / ATLAS_GRAMA_COLS;

    for (let cz = 0; cz < numChunks; cz++) {
      for (let cx = 0; cx < numChunks; cx++) {
        if (chunksIgnorados && chunksIgnorados.has(`${cxOrig + cx},${czOrig + cz}`)) continue;
        const startX = cx * TAMANHO_CHUNK;
        const startZ = cz * TAMANHO_CHUNK;
        const endX = Math.min(tam, startX + TAMANHO_CHUNK);
        const endZ = Math.min(tam, startZ + TAMANHO_CHUNK);

        const itens: Array<{
          x: number;
          y: number;
          z: number;
          esc: number;
          rot: number;
          uOff: number;
          vOff: number;
          cor: string;
        }> = [];
        let minY = 999;
        let maxY = -999;

        for (let tz = startZ; tz < endZ; tz++) {
          for (let tx = startX; tx < endX; tx++) {
            const idx = tz * tam + tx;
            if (mapa.tipoAgua[idx] !== AGUA_NENHUMA) continue;
            const def = LISTA_TILES[mapa.tile[idx]];
            if (def.ehAgua) continue;

            const bIdx = mapa.bioma[idx];
            const dens = densidadeGramaTile(bIdx, def.detalhe);
            const qtdMax = dens >= 0.85 ? 2 : 1;

            calcularGeometriaTopTile(dadosRelevo, tx, tz, geoP, ALTURA_LAJE);
            const span = Math.max(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE) - Math.min(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE);
            // Evita grama flutuando em rampas de 45° ou encostas inclinadas (>= 2 lajes)
            if (span > ALTURA_LAJE * 0.85) continue;

            for (let q = 0; q < qtdMax; q++) {
              const hr = hash2D(tx * 5 + q * 13, tz * 7 + q * 17, seedNum ^ 0x1a2b3c4d);
              if (hr > dens) continue;

              const h1 = hash2D(tx * 3 + q * 19, tz * 11 + q * 23, seedNum ^ 0x5f4e3d2c);
              const h2 = hash2D(tx * 13 + q * 7, tz * 5 + q * 29, seedNum ^ 0x778899aa);
              const escolha = escolherSpriteBioma(bIdx, def.detalhe, def.id, h1, h2, def.cor);
              if (!escolha) continue;

              const lx = clamp(0.18 + hash2D(tx + q * 31, tz + 3, seedNum ^ 101) * 0.64, 0.1, 0.9);
              const lz = clamp(0.18 + hash2D(tx + 7, tz + q * 37, seedNum ^ 211) * 0.64, 0.1, 0.9);
              if (this.estaEmAreaSemGrama(tx - metade + lx, tz - metade + lz)) continue;
              const y = Math.max(ALTURA_AGUA_MAR, avaliarAlturaNaSuperficie(geoP, lx, lz)) - (0.04 + span * 0.32);
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;

              const colAtlas = escolha.idxAtlas % ATLAS_GRAMA_COLS;
              const linAtlas = Math.floor(escolha.idxAtlas / ATLAS_GRAMA_COLS);
              // CanvasTexture flipY = true: linha 0 está no topo (v = 1 - passo)
              const uOff = colAtlas * passoUv;
              const vOff = (ATLAS_GRAMA_COLS - 1 - linAtlas) * passoUv;

              itens.push({
                x: tx - metade + lx,
                y,
                z: tz - metade + lz,
                esc: escolha.escala * (0.86 + h2 * 0.34),
                rot: hash2D(tx + q * 41, tz + q * 43, seedNum ^ 307) * Math.PI,
                uOff,
                vOff,
                cor: escolha.corHex,
              });
            }
          }
        }

        const im = this.montarInstanced(
          itens,
          (startX + endX) * 0.5 - metade,
          (startZ + endZ) * 0.5 - metade,
          minY === 999 ? 0 : minY,
          maxY === -999 ? 1 : maxY,
        );
        if (im) {
          this.grupo.add(im);
          this.meshes.push(im);
          for (let i = 0; i < itens.length; i++) {
            const it = itens[i];
            const id = this.nextId++;
            this.tufos.set(id, {
              id,
              mesh: im,
              instanceIdx: i,
              chaveColeta: `j:${cx},${cz}:${i}`,
              x: it.x,
              y: it.y,
              z: it.z,
              alturaCentro: 0.25 * it.esc,
              raio: Math.max(0.32, 0.34 * it.esc),
              coletado: false,
            });
          }
        }
      }
    }
  }

  /** Localiza o tufo de grama mais próximo da linha de mira em primeira pessoa. */
  buscarGramaAlvo(
    origem: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 3.8,
  ): { id: number; dist: number } | null {
    if (this.tufos.size === 0) return null;
    const lenDir = dir.length();
    if (lenDir < 1e-5) return null;
    const dxN = dir.x / lenDir;
    const dyN = dir.y / lenDir;
    const dzN = dir.z / lenDir;

    let melhorId = -1;
    let melhorDist = Infinity;
    let melhorScore = Infinity;

    for (const t of this.tufos.values()) {
      if (t.coletado || !t.mesh.visible) continue;

      const rx = t.x - origem.x;
      const rz = t.z - origem.z;
      if (Math.abs(rx) > maxDist + 0.5 || Math.abs(rz) > maxDist + 0.5) continue;
      const ry = t.y + t.alturaCentro - origem.y;

      const proj = rx * dxN + ry * dyN + rz * dzN;
      if (proj < 0.2 || proj > maxDist) continue;

      const distSq = rx * rx + ry * ry + rz * rz;
      const perpSq = distSq - proj * proj;
      const raio = t.raio;
      if (perpSq > raio * raio) continue;

      const score = proj * 0.16 + Math.sqrt(Math.max(0, perpSq));
      if (score < melhorScore) {
        melhorScore = score;
        melhorId = t.id;
        melhorDist = proj;
      }
    }

    if (melhorId < 0) return null;
    return { id: melhorId, dist: melhorDist };
  }

  /** Encontra o tufo de grama ainda vivo mais próximo dentro de um raio horizontal (usado pelos capinadores da vila). */
  buscarTufoProximo(cx: number, cz: number, raio: number): { id: number; x: number; z: number } | null {
    if (this.tufos.size === 0) return null;
    const rSq = raio * raio;
    let melhor: { id: number; x: number; z: number } | null = null;
    let melhorDSq = rSq;
    for (const t of this.tufos.values()) {
      if (t.coletado || !t.mesh.visible) continue;
      const dx = t.x - cx;
      const dz = t.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq <= melhorDSq) {
        melhorDSq = dSq;
        melhor = { id: t.id, x: t.x, z: t.z };
      }
    }
    return melhor;
  }

  /** Lista todos os tufos ainda vivos dentro de um raio horizontal (capinadores da vila escolhem entre eles). */
  listarTufosVivos(cx: number, cz: number, raio: number): Array<{ id: number; x: number; z: number }> {
    const lista: Array<{ id: number; x: number; z: number }> = [];
    if (this.tufos.size === 0) return lista;
    const rSq = raio * raio;
    for (const t of this.tufos.values()) {
      if (t.coletado) continue;
      const dx = t.x - cx;
      const dz = t.z - cz;
      if (dx * dx + dz * dz <= rSq) lista.push({ id: t.id, x: t.x, z: t.z });
    }
    return lista;
  }

  /** Remove visualmente um tufo de grama coletado do tile. */
  coletarGrama(id: number): boolean {
    const t = this.tufos.get(id);
    if (!t || t.coletado) return false;
    t.coletado = true;
    if (!t.chaveColeta.startsWith('j:')) {
      this.coletadosChunk.add(t.chaveColeta);
    }
    _dummy.position.set(0, -999, 0);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    t.mesh.setMatrixAt(t.instanceIdx, _dummy.matrix);
    t.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  /**
   * Gera sprites pixel-art de grama/flores para um chunk infinito em streaming (1 único draw call)
   * e registra os tufos em coordenadas de cena para que possam ser arrancados fora da janela inicial.
   */
  criarMeshChunkStreaming(
    chave: string,
    dados: DadosChunkPuro,
    seedNum: number,
    offsetX = 0,
    offsetZ = 0,
    nivelMar = 0.2,
    tamanhoPlanicies = 0.35,
    lotesProps?: LotePropInstancias[],
  ): THREE.InstancedMesh | null {
    this.removerChunk(chave);

    const { cx, cz, tile, bioma, tipoAgua } = dados;
    const origX = cx * TAMANHO_CHUNK;
    const origZ = cz * TAMANHO_CHUNK;
    const passoUv = 1 / ATLAS_GRAMA_COLS;
    const haloRef = {
      dimHalo1: dados.dimHalo1,
      haloLajes: dados.haloLajes,
      haloAguaLajes: dados.haloAguaLajes,
      haloElevacao: dados.haloElevacao,
      haloAltitude: dados.haloAltitude,
      haloTipoAgua: dados.haloTipoAgua,
      haloTile: dados.haloTile,
      nivelMar,
      tamanhoPlanicies,
    };
    const geoP = criarGeometriaTopTileVazia();
    const itens: Array<{
      x: number;
      y: number;
      z: number;
      esc: number;
      rot: number;
      uOff: number;
      vOff: number;
      cor: string;
      key: string;
    }> = [];
    const ocupadoRocha = new Uint8Array(TAMANHO_CHUNK * TAMANHO_CHUNK);
    if (lotesProps) {
      for (let l = 0; l < lotesProps.length; l++) {
        const lote = lotesProps[l];
        if (!PROPS_BLOQUEIAM_GRAMA.has(lote.tipo)) continue;
        for (let k = 0; k < lote.dados.length; k += 9) {
          const lxP = Math.floor(lote.dados[k] - origX);
          const lzP = Math.floor(lote.dados[k + 2] - origZ);
          if (lxP >= 0 && lzP >= 0 && lxP < TAMANHO_CHUNK && lzP < TAMANHO_CHUNK) {
            ocupadoRocha[lzP * TAMANHO_CHUNK + lxP] = 1;
          }
        }
      }
    }

    let minY = 999;
    let maxY = -999;

    for (let lz = 0; lz < TAMANHO_CHUNK; lz++) {
      const gz = origZ + lz;
      for (let lx = 0; lx < TAMANHO_CHUNK; lx++) {
        const gx = origX + lx;
        const i = lz * TAMANHO_CHUNK + lx;
        if (tipoAgua[i] !== AGUA_NENHUMA) continue;
        if (ocupadoRocha[i] === 1) continue;
        const def = LISTA_TILES[tile[i]];
        if (def.ehAgua) continue;

        calcularGeometriaTopTileHalo(haloRef, lx, lz, geoP, ALTURA_LAJE);
        const span = Math.max(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE) - Math.min(geoP.yNW, geoP.ySW, geoP.ySE, geoP.yNE);
        if (span > ALTURA_LAJE * 0.85) continue;

        const bIdx = bioma[i];
        const dens = densidadeGramaTile(bIdx, def.detalhe);
        const qtdMax = dens >= 0.85 ? 2 : 1;

        for (let q = 0; q < qtdMax; q++) {
          const hr = hash2D(gx * 5 + q * 13, gz * 7 + q * 17, seedNum ^ 0x1a2b3c4d);
          if (hr > dens) continue;
          const h1 = hash2D(gx * 3 + q * 19, gz * 11 + q * 23, seedNum ^ 0x5f4e3d2c);
          const h2 = hash2D(gx * 13 + q * 7, gz * 5 + q * 29, seedNum ^ 0x778899aa);
          const escolha = escolherSpriteBioma(bIdx, def.detalhe, def.id, h1, h2, def.cor);
          if (!escolha) continue;

          const key = `g:${gx},${gz}:${q}`;
          if (this.coletadosChunk.has(key)) continue;

          const ox = clamp(0.18 + hash2D(gx + q * 31, gz + 3, seedNum ^ 101) * 0.64, 0.1, 0.9);
          const oz = clamp(0.18 + hash2D(gx + 7, gz + q * 37, seedNum ^ 211) * 0.64, 0.1, 0.9);
          if (this.estaEmAreaSemGrama(gx + ox + offsetX, gz + oz + offsetZ)) continue;
          const y = Math.max(ALTURA_AGUA_MAR, avaliarAlturaNaSuperficie(geoP, ox, oz)) - (0.04 + span * 0.32);
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;

          const colAtlas = escolha.idxAtlas % ATLAS_GRAMA_COLS;
          const linAtlas = Math.floor(escolha.idxAtlas / ATLAS_GRAMA_COLS);
          itens.push({
            x: gx + ox,
            y,
            z: gz + oz,
            esc: escolha.escala * (0.86 + h2 * 0.34),
            rot: hash2D(gx + q * 41, gz + q * 43, seedNum ^ 307) * Math.PI,
            uOff: colAtlas * passoUv,
            vOff: (ATLAS_GRAMA_COLS - 1 - linAtlas) * passoUv,
            cor: escolha.corHex,
            key,
          });
        }
      }
    }

    const im = this.montarInstanced(
      itens,
      origX + TAMANHO_CHUNK * 0.5,
      origZ + TAMANHO_CHUNK * 0.5,
      minY === 999 ? 0 : minY,
      maxY === -999 ? 1 : maxY,
    );
    if (im) {
      const idsChunk: number[] = [];
      for (let i = 0; i < itens.length; i++) {
        const it = itens[i];
        const id = this.nextId++;
        idsChunk.push(id);
        this.tufos.set(id, {
          id,
          mesh: im,
          instanceIdx: i,
          chaveColeta: it.key,
          x: it.x + offsetX,
          y: it.y,
          z: it.z + offsetZ,
          alturaCentro: 0.25 * it.esc,
          raio: Math.max(0.32, 0.34 * it.esc),
          coletado: false,
        });
      }
      this.tufosPorChunk.set(chave, idsChunk);
    }
    return im;
  }

  atualizar(
    tempo: number,
    ventoX: number,
    ventoZ: number,
    visivel: boolean,
    animar: boolean,
    alvoX = 0,
    alvoZ = 0,
    emPrimeiraPessoa = false,
  ): void {
    this.grupo.visible = visivel;
    if (!visivel) return;
    this.uniforms.uTempo.value = tempo;
    this.uniforms.uVentoDir.value.set(ventoX, ventoZ);
    this.uniforms.uVentoAtivo.value = animar ? 1 : 0;

    const dxVis = alvoX - this.ultimoVisX;
    const dzVis = alvoZ - this.ultimoVisZ;
    if (
      emPrimeiraPessoa !== this.ultimoVisFP ||
      Number.isNaN(dxVis) ||
      dxVis * dxVis + dzVis * dzVis > 4
    ) {
      this.ultimoVisX = alvoX;
      this.ultimoVisZ = alvoZ;
      this.ultimoVisFP = emPrimeiraPessoa;
      const maxDistSq = (TAMANHO_CHUNK * 6.5) ** 2;
      for (let i = 0; i < this.meshes.length; i++) {
        const m = this.meshes[i];
        if (!emPrimeiraPessoa) {
          m.visible = true;
          continue;
        }
        const dx = (m.userData.chunkX as number) - alvoX;
        const dz = (m.userData.chunkZ as number) - alvoZ;
        m.visible = dx * dx + dz * dz <= maxDistSq;
      }
    }
  }

  dispose(): void {
    this.limpar();
    this.geoBase.dispose();
    this.material.dispose();
    this.atlas.dispose();
  }
}

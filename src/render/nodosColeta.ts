/**
 * Gerenciador de nodos coletáveis no mundo (árvores, grandes rochas, veios de carvão/cobre/ferro,
 * moitas e arbustos com espinhos) sobre os InstancedMeshes gerados por chunk.
 *
 * Regras estritas:
 * - Rochas, veios de minério e árvores NUNCA reaparecem após coletados/esgotados.
 * - APENAS moitas/arbustos (incluindo arbusto_espinhos) reaparecem após HORAS_RESPAWN_MOITA horas do jogo.
 * - Persistência via conjuntos serializáveis (esgotados + moitasRespawn) no save do mundo.
 */

import * as THREE from 'three';
import type { LotePropInstancias, TipoProp } from '../tipos';
import {
  HORAS_RESPAWN_MOITA,
  nodoReaparece,
  obterInfoNodoColeta,
} from '../jogo/recursosForjasLogica';

export interface NodoColetaAtivo {
  id: string;
  chaveChunk: string;
  tipo: TipoProp;
  x: number;
  y: number;
  z: number;
  raio: number;
  altura: number;
  vida: number;
  vidaMax: number;
  esgotado: boolean;
  indiceInstancia: number;
  meshes: THREE.InstancedMesh[];
  matrizesOriginais: THREE.Matrix4[];
}

const _matZero = new THREE.Matrix4().makeScale(0, 0, 0);

function criarIdNodo(tipo: TipoProp, x: number, z: number): string {
  return `${tipo}:${Math.round(x * 10)}_${Math.round(z * 10)}`;
}

function dimensoesHitboxNodo(tipo: TipoProp, escala: number): { raio: number; altura: number } {
  if (tipo === 'cogumelo') {
    return { raio: 0.55 * escala, altura: 0.6 * escala };
  }
  if (tipo === 'arbusto' || tipo === 'arbusto_frutas' || tipo === 'arbusto_espinhos') {
    return { raio: 0.72 * escala, altura: 0.95 * escala };
  }
  if (
    tipo === 'pedra_grande' ||
    tipo === 'rocha_grande' ||
    tipo === 'mesa_rocha' ||
    tipo === 'veio_carvao' ||
    tipo === 'veio_cobre' ||
    tipo === 'veio_ferro' ||
    tipo === 'veio_prata' ||
    tipo === 'veio_ouro' ||
    tipo === 'veio_minerio'
  ) {
    return { raio: 0.78 * escala, altura: 1.05 * escala };
  }
  // Árvores
  return { raio: 0.68, altura: 3.8 };
}

export class GerenciadorNodosColeta {
  private readonly porId = new Map<string, NodoColetaAtivo>();
  private readonly porChunk = new Map<string, NodoColetaAtivo[]>();
  /** IDs de nodos permanentemente esgotados (árvores, rochas, minérios). */
  private readonly esgotadosPermanentes = new Set<string>();
  /** IDs de moitas aguardando respawn -> horaTotal em que reaparecem. */
  private readonly moitasRespawn = new Map<string, number>();

  private ocultarNodo(nodo: NodoColetaAtivo): void {
    nodo.esgotado = true;
    for (let i = 0; i < nodo.meshes.length; i++) {
      const m = nodo.meshes[i];
      m.setMatrixAt(nodo.indiceInstancia, _matZero);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  private restaurarNodo(nodo: NodoColetaAtivo): void {
    nodo.esgotado = false;
    nodo.vida = nodo.vidaMax;
    for (let i = 0; i < nodo.meshes.length; i++) {
      const m = nodo.meshes[i];
      m.setMatrixAt(nodo.indiceInstancia, nodo.matrizesOriginais[i]);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  registrarChunk(
    chaveChunk: string,
    lotes: LotePropInstancias[],
    grupoProps: THREE.Object3D,
    horaTotalAtual: number,
    offsetX = 0,
    offsetZ = 0,
  ): void {
    this.removerChunk(chaveChunk);

    const meshesPorTipo = new Map<TipoProp, THREE.InstancedMesh[]>();
    grupoProps.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh && obj.userData?.propTipo) {
        const t = obj.userData.propTipo as TipoProp;
        let arr = meshesPorTipo.get(t);
        if (!arr) {
          arr = [];
          meshesPorTipo.set(t, arr);
        }
        arr.push(obj);
      }
    });

    const listaChunk: NodoColetaAtivo[] = [];
    for (const lote of lotes) {
      const info = obterInfoNodoColeta(lote.tipo);
      if (!info) continue;
      const meshes = meshesPorTipo.get(lote.tipo);
      if (!meshes || meshes.length === 0) continue;

      const dados = lote.dados;
      for (let i = 0; i < lote.quantidade; i++) {
        const o = i * 9;
        const gx = dados[o];
        const y = dados[o + 1];
        const gz = dados[o + 2];
        const x = gx + offsetX;
        const z = gz + offsetZ;
        const esc = dados[o + 3];
        const id = criarIdNodo(lote.tipo, gx, gz);
        const dim = dimensoesHitboxNodo(lote.tipo, esc);

        const matrizesOriginais = meshes.map((m) => {
          const mat = new THREE.Matrix4();
          m.getMatrixAt(i, mat);
          return mat;
        });

        const nodo: NodoColetaAtivo = {
          id,
          chaveChunk,
          tipo: lote.tipo,
          x,
          y,
          z,
          raio: dim.raio,
          altura: dim.altura,
          vida: info.vidaMaxima,
          vidaMax: info.vidaMaxima,
          esgotado: false,
          indiceInstancia: i,
          meshes,
          matrizesOriginais,
        };

        const respawnHora = this.moitasRespawn.get(id);
        if (this.esgotadosPermanentes.has(id)) {
          this.ocultarNodo(nodo);
        } else if (respawnHora !== undefined) {
          if (horaTotalAtual >= respawnHora) {
            this.moitasRespawn.delete(id);
          } else {
            this.ocultarNodo(nodo);
          }
        }

        this.porId.set(id, nodo);
        listaChunk.push(nodo);
      }
    }

    if (listaChunk.length > 0) {
      this.porChunk.set(chaveChunk, listaChunk);
    }
  }

  removerChunk(chaveChunk: string): void {
    const lista = this.porChunk.get(chaveChunk);
    if (!lista) return;
    for (let i = 0; i < lista.length; i++) {
      this.porId.delete(lista[i].id);
    }
    this.porChunk.delete(chaveChunk);
  }

  buscarNodoAlvo(
    origem: THREE.Vector3,
    direcao: THREE.Vector3,
    alcance = 3.9,
  ): NodoColetaAtivo | null {
    let melhor: NodoColetaAtivo | null = null;
    let melhorDist = alcance;

    for (const nodo of this.porId.values()) {
      if (nodo.esgotado) continue;
      const cx = nodo.x;
      const cy = nodo.y + Math.min(1.2, nodo.altura * 0.5);
      const cz = nodo.z;

      const vx = cx - origem.x;
      const vy = cy - origem.y;
      const vz = cz - origem.z;
      const proj = vx * direcao.x + vy * direcao.y + vz * direcao.z;
      if (proj < 0.25 || proj > melhorDist) continue;

      const px = origem.x + direcao.x * proj - cx;
      const py = origem.y + direcao.y * proj - cy;
      const pz = origem.z + direcao.z * proj - cz;

      const distHoriz = Math.hypot(px, pz);
      if (distHoriz <= nodo.raio + 0.38 && Math.abs(py) <= nodo.altura * 0.72 + 0.45) {
        melhorDist = proj;
        melhor = nodo;
      }
    }
    return melhor;
  }

  /** Aplica dano ao nodo; retorna true se foi completamente coletado/derrubado. */
  atingirNodo(
    id: string,
    dano: number,
    horaTotalAtual: number,
  ): { esgotou: boolean; nodo: NodoColetaAtivo | null } {
    const nodo = this.porId.get(id);
    if (!nodo || nodo.esgotado) return { esgotou: false, nodo: null };

    nodo.vida = Math.max(0, nodo.vida - Math.max(1, dano));
    if (nodo.vida <= 0) {
      this.ocultarNodo(nodo);
      if (nodoReaparece(nodo.tipo)) {
        this.moitasRespawn.set(nodo.id, horaTotalAtual + HORAS_RESPAWN_MOITA);
      } else {
        this.esgotadosPermanentes.add(nodo.id);
      }
      return { esgotou: true, nodo };
    }
    return { esgotou: false, nodo };
  }

  /** Nodos ativos (não esgotados) de um tipo — usado para dano de espinhos ao atravessar. */
  listarNodosAtivosPorTipo(tipo: TipoProp): Array<{ x: number; y: number; z: number; raio: number }> {
    const out: Array<{ x: number; y: number; z: number; raio: number }> = [];
    for (const nodo of this.porId.values()) {
      if (nodo.esgotado || nodo.tipo !== tipo) continue;
      out.push({ x: nodo.x, y: nodo.y, z: nodo.z, raio: nodo.raio });
    }
    return out;
  }

  /** Verifica se alguma moita atingiu o tempo de reaparecimento. */
  atualizarRespawns(horaTotalAtual: number): void {
    if (this.moitasRespawn.size === 0) return;
    for (const [id, horaRespawn] of this.moitasRespawn.entries()) {
      if (horaTotalAtual >= horaRespawn) {
        this.moitasRespawn.delete(id);
        const nodo = this.porId.get(id);
        if (nodo && nodo.esgotado) {
          this.restaurarNodo(nodo);
        }
      }
    }
  }

  exportarEstado(): { esgotados: string[]; moitasRespawn: Record<string, number> } {
    const moitasObj: Record<string, number> = {};
    for (const [k, v] of this.moitasRespawn.entries()) {
      moitasObj[k] = v;
    }
    return {
      esgotados: Array.from(this.esgotadosPermanentes),
      moitasRespawn: moitasObj,
    };
  }

  importarEstado(
    esgotados?: string[],
    moitasRespawn?: Record<string, number>,
    horaTotalAtual = 0,
  ): void {
    this.esgotadosPermanentes.clear();
    this.moitasRespawn.clear();
    if (Array.isArray(esgotados)) {
      for (const id of esgotados) {
        this.esgotadosPermanentes.add(id);
        const nodo = this.porId.get(id);
        if (nodo) this.ocultarNodo(nodo);
      }
    }
    if (moitasRespawn && typeof moitasRespawn === 'object') {
      for (const [id, h] of Object.entries(moitasRespawn)) {
        if (typeof h === 'number' && h > horaTotalAtual) {
          this.moitasRespawn.set(id, h);
          const nodo = this.porId.get(id);
          if (nodo) this.ocultarNodo(nodo);
        }
      }
    }
  }

  limpar(): void {
    this.porId.clear();
    this.porChunk.clear();
    this.esgotadosPermanentes.clear();
    this.moitasRespawn.clear();
  }
}

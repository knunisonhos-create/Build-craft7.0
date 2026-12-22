/**
 * Minimapa interativo em Canvas 2D (canto inferior direito).
 * Mostra o mapa por cores de bioma (ou modo atual) com o quadrilátero exato
 * da área visível na câmera isométrica. Clicar ou arrastar move a câmera.
 *
 * O desenho do retângulo da câmera é feito diretamente via ref imperativa
 * para evitar re-renders React a 60 FPS.
 */

import { Crosshair, Minus, Plus, RotateCcw, RotateCw, Route } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { clamp } from '../gen/ruido';
import type { ViewportMinimap } from '../render/engine';
import { TAMANHO_CHUNK } from '../tipos';
import type { CoordTile, ZonaChuva } from '../jogo/mundoAtivo';
import { TAMANHO_CELULA_NEVOA, type MarcadorMapa } from '../jogo/sobrevivenciaLogica';

export type ResolverChunkMinimap = (
  cx: number,
  cz: number,
  outRgba: Uint8ClampedArray,
) => { ok: boolean; provisorio: boolean };

export interface HandleMinimapa {
  atualizarCantos: (cantos: Array<[number, number]>) => void;
  atualizarViewportMundo: (vp: ViewportMinimap) => void;
  exportarPng: (seed: string) => void;
}

export interface MarcadoresMinimapa {
  modoJogo: boolean;
  spawn: CoordTile | null;
  jogador: CoordTile | null;
  trajetoria?: CoordTile[];
  zonasChuva?: ZonaChuva[];
}

interface PropsMinimapa {
  rgba: Uint8ClampedArray | null;
  tamanhoMapa: number;
  resolverChunk?: ResolverChunkMinimap;
  onIrParaTile: (gx: number, gz: number) => void;
  onCentralizar: () => void;
  onZoom: (fator: number) => void;
  onGirar: (deltaRad: number) => void;
  marcadores?: MarcadoresMinimapa;
  mostrarTrajetoria?: boolean;
  onAlternarTrajetoria?: () => void;
  onAbrirMapaExpandido?: () => void;
  celulasExploradas?: Set<string>;
  marcadoresCustom?: MarcadorMapa[];
}

interface EntradaCacheChunk {
  canvas: HTMLCanvasElement;
  provisorio: boolean;
  versao: number;
}

const LADO_PX = 168;
const TILES_VISIVEIS_DINAMICO = 96;
const MAX_CACHE_CHUNKS = 320;

export const Minimapa = forwardRef<HandleMinimapa, PropsMinimapa>(function Minimapa(
  {
    rgba,
    tamanhoMapa,
    resolverChunk,
    onIrParaTile,
    onCentralizar,
    onZoom,
    onGirar,
    marcadores,
    mostrarTrajetoria = false,
    onAlternarTrajetoria,
    onAbrirMapaExpandido,
    celulasExploradas,
    marcadoresCustom,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const cantosRef = useRef<Array<[number, number]> | null>(null);
  const viewportRef = useRef<ViewportMinimap | null>(null);
  const seedCacheRef = useRef<string>('');
  const cacheChunksRef = useRef<Map<string, EntradaCacheChunk>>(new Map());
  const bufChunkTempRef = useRef<Uint8ClampedArray>(new Uint8ClampedArray(TAMANHO_CHUNK * TAMANHO_CHUNK * 4));
  const resolverChunkRef = useRef<ResolverChunkMinimap | undefined>(resolverChunk);
  resolverChunkRef.current = resolverChunk;
  const marcadoresRef = useRef<MarcadoresMinimapa | undefined>(marcadores);
  marcadoresRef.current = marcadores;
  const mostrarTrajRef = useRef(mostrarTrajetoria);
  mostrarTrajRef.current = mostrarTrajetoria;
  const arrastandoRef = useRef(false);
  const celulasExploradasRef = useRef(celulasExploradas);
  const marcadoresCustomRef = useRef(marcadoresCustom);
  celulasExploradasRef.current = celulasExploradas;
  marcadoresCustomRef.current = marcadoresCustom;

  const obterChunkCanvas = (
    cx: number,
    cz: number,
    versaoChunks: number,
    resolver: ResolverChunkMinimap,
  ): HTMLCanvasElement | null => {
    const cache = cacheChunksRef.current;
    const chave = `${cx},${cz}`;
    const existente = cache.get(chave);
    if (existente && (!existente.provisorio || existente.versao === versaoChunks)) {
      // Move para o fim para política LRU simples
      cache.delete(chave);
      cache.set(chave, existente);
      return existente.canvas;
    }

    const buf = bufChunkTempRef.current;
    const res = resolver(cx, cz, buf);
    if (!res.ok) {
      return existente ? existente.canvas : null;
    }

    const canvasChunk = existente ? existente.canvas : document.createElement('canvas');
    if (!existente) {
      canvasChunk.width = TAMANHO_CHUNK;
      canvasChunk.height = TAMANHO_CHUNK;
    }
    const cctx = canvasChunk.getContext('2d');
    if (!cctx) return null;
    const img = cctx.createImageData(TAMANHO_CHUNK, TAMANHO_CHUNK);
    img.data.set(buf);
    cctx.putImageData(img, 0, 0);

    const entrada: EntradaCacheChunk = {
      canvas: canvasChunk,
      provisorio: res.provisorio,
      versao: versaoChunks,
    };
    cache.delete(chave);
    cache.set(chave, entrada);

    while (cache.size > MAX_CACHE_CHUNKS) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }

    return canvasChunk;
  };

  const redesenhar = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0e2842';
    ctx.fillRect(0, 0, LADO_PX, LADO_PX);

    const marc = marcadoresRef.current;
    const vp = viewportRef.current;
    const resolver = resolverChunkRef.current;

    // Modo dinâmico contínuo em primeira pessoa: acompanha todos os chunks gerados sem sair do mapa
    if (marc?.modoJogo && vp && resolver) {
      if (seedCacheRef.current !== vp.seedKey) {
        seedCacheRef.current = vp.seedKey;
        cacheChunksRef.current.clear();
      }

      const tilesVisiveis = TILES_VISIVEIS_DINAMICO;
      const esc = LADO_PX / tilesVisiveis;
      const meio = tilesVisiveis * 0.5;
      const minX = vp.mundoX - meio;
      const maxX = vp.mundoX + meio;
      const minZ = vp.mundoZ - meio;
      const maxZ = vp.mundoZ + meio;

      const cx0 = Math.floor(minX / TAMANHO_CHUNK);
      const cx1 = Math.floor(maxX / TAMANHO_CHUNK);
      const cz0 = Math.floor(minZ / TAMANHO_CHUNK);
      const cz1 = Math.floor(maxZ / TAMANHO_CHUNK);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, LADO_PX, LADO_PX);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;

      const ladoChunkPx = TAMANHO_CHUNK * esc;
      for (let cz = cz0; cz <= cz1; cz++) {
        const dy = LADO_PX * 0.5 + (cz * TAMANHO_CHUNK - vp.mundoZ) * esc;
        for (let cx = cx0; cx <= cx1; cx++) {
          const chunkCanvas = obterChunkCanvas(cx, cz, vp.versaoChunks, resolver);
          if (!chunkCanvas) continue;
          const dx = LADO_PX * 0.5 + (cx * TAMANHO_CHUNK - vp.mundoX) * esc;
          ctx.drawImage(chunkCanvas, dx, dy, ladoChunkPx + 0.5, ladoChunkPx + 0.5);
        }
      }

      // Cone de visão do jogador em coordenadas globais de mundo
      const cw = vp.cantosMundo;
      if (cw && cw.length === 4) {
        const toPxX = (wx: number) => LADO_PX * 0.5 + (wx - vp.mundoX) * esc;
        const toPxY = (wz: number) => LADO_PX * 0.5 + (wz - vp.mundoZ) * esc;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(toPxX(cw[0][0]), toPxY(cw[0][1]));
        ctx.lineTo(toPxX(cw[1][0]), toPxY(cw[1][1]));
        ctx.lineTo(toPxX(cw[2][0]), toPxY(cw[2][1]));
        ctx.lineTo(toPxX(cw[3][0]), toPxY(cw[3][1]));
        ctx.closePath();
        ctx.fillStyle = 'rgba(231, 185, 99, 0.22)';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#f4cf7d';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(toPxX(cw[0][0]), toPxY(cw[0][1]));
        ctx.lineTo(toPxX(cw[1][0]), toPxY(cw[1][1]));
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#fff3cf';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // Marcador fixo do jogador no centro
      const cpx = LADO_PX * 0.5;
      ctx.fillStyle = '#0c1218';
      ctx.beginPath();
      ctx.arc(cpx, cpx, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cpx, cpx, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Névoa de guerra: escurece áreas ainda não exploradas no minimapa
      const celulasExp = celulasExploradasRef.current;
      if (celulasExp && celulasExp.size > 0) {
        const tamCelPx = TAMANHO_CELULA_NEVOA * esc;
        const wxMin = vp.mundoX - (LADO_PX * 0.5) / esc;
        const wxMax = vp.mundoX + (LADO_PX * 0.5) / esc;
        const wzMin = vp.mundoZ - (LADO_PX * 0.5) / esc;
        const wzMax = vp.mundoZ + (LADO_PX * 0.5) / esc;
        const cx0 = Math.floor(wxMin / TAMANHO_CELULA_NEVOA);
        const cx1 = Math.floor(wxMax / TAMANHO_CELULA_NEVOA);
        const cz0 = Math.floor(wzMin / TAMANHO_CELULA_NEVOA);
        const cz1 = Math.floor(wzMax / TAMANHO_CELULA_NEVOA);
        ctx.fillStyle = 'rgba(6, 10, 16, 0.94)';
        for (let cz = cz0; cz <= cz1; cz++) {
          for (let cx = cx0; cx <= cx1; cx++) {
            if (celulasExp.has(cx + ',' + cz)) continue;
            const sx = LADO_PX * 0.5 + (cx * TAMANHO_CELULA_NEVOA - vp.mundoX) * esc;
            const sy = LADO_PX * 0.5 + (cz * TAMANHO_CELULA_NEVOA - vp.mundoZ) * esc;
            ctx.fillRect(sx - 0.5, sy - 0.5, tamCelPx + 1.2, tamCelPx + 1.2);
          }
        }
      }

      // Marcadores personalizados do jogador
      const mCustom = marcadoresCustomRef.current;
      if (mCustom && mCustom.length > 0) {
        for (let mi = 0; mi < mCustom.length; mi++) {
          const mc = mCustom[mi];
          const mx = LADO_PX * 0.5 + (mc.mundoX - vp.mundoX) * esc;
          const my = LADO_PX * 0.5 + (mc.mundoZ - vp.mundoZ) * esc;
          if (mx < -6 || mx > LADO_PX + 6 || my < -6 || my > LADO_PX + 6) continue;
          ctx.beginPath();
          ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
          ctx.fillStyle = mc.cor;
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#091018';
          ctx.stroke();
        }
      }

      // Área/marcador da Missão de Evento ativa (área laranja de combate, item perdido ou outra vila)
      if (vp.areaMissao) {
        const am = vp.areaMissao;
        const rawX = LADO_PX * 0.5 + (am.mundoX - vp.mundoX) * esc;
        const rawY = LADO_PX * 0.5 + (am.mundoZ - vp.mundoZ) * esc;
        const raioPx = Math.max(8, am.raio * esc);

        if (am.tipoVisual === 'area_laranja') {
          ctx.save();
          ctx.beginPath();
          ctx.arc(rawX, rawY, raioPx, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
          ctx.fill();
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#fb923c';
          ctx.stroke();
          ctx.restore();
        }

        // Indicador preso na borda caso o alvo da missão esteja fora do zoom atual do minimapa
        const padM = 11;
        const foraM = rawX < padM || rawX > LADO_PX - padM || rawY < padM || rawY > LADO_PX - padM;
        let mx = rawX;
        let my = rawY;
        if (foraM) {
          const dx = rawX - cpx;
          const dy = rawY - cpx;
          const lim = cpx - padM;
          const s = Math.min(
            Math.abs(dx) > 1e-4 ? lim / Math.abs(dx) : Infinity,
            Math.abs(dy) > 1e-4 ? lim / Math.abs(dy) : Infinity,
          );
          mx = cpx + dx * s;
          my = cpx + dy * s;
        }
        const corMarcador =
          am.tipoVisual === 'outra_vila'
            ? '#38bdf8'
            : am.tipoVisual === 'item_perdido'
              ? '#facc15'
              : '#f97316';
        ctx.beginPath();
        ctx.arc(mx, my, foraM ? 5.2 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = corMarcador;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#091018';
        ctx.stroke();
      } else if (vp.outraVila) {
        const ov = vp.outraVila;
        const ox = LADO_PX * 0.5 + (ov.mundoX - vp.mundoX) * esc;
        const oy = LADO_PX * 0.5 + (ov.mundoZ - vp.mundoZ) * esc;
        if (ox >= -6 && ox <= LADO_PX + 6 && oy >= -6 && oy <= LADO_PX + 6) {
          ctx.beginPath();
          ctx.arc(ox, oy, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = '#091018';
          ctx.stroke();
        }
      }

            // Marcador do acampamento inicial (fogueira + saco de dormir)
      if (vp.acampamento) {
        const rawX = LADO_PX * 0.5 + (vp.acampamento.mundoX - vp.mundoX) * esc;
        const rawY = LADO_PX * 0.5 + (vp.acampamento.mundoZ - vp.mundoZ) * esc;
        const pad = 10;
        const fora =
          rawX < pad || rawX > LADO_PX - pad || rawY < pad || rawY > LADO_PX - pad;
        let mx = rawX;
        let my = rawY;
        if (fora) {
          const dx = rawX - cpx;
          const dy = rawY - cpx;
          const lim = cpx - pad;
          const s = Math.min(
            Math.abs(dx) > 1e-4 ? lim / Math.abs(dx) : Infinity,
            Math.abs(dy) > 1e-4 ? lim / Math.abs(dy) : Infinity,
          );
          mx = cpx + dx * s;
          my = cpx + dy * s;
        }

        // Badge escuro para contraste nítido
        ctx.fillStyle = 'rgba(12, 18, 24, 0.92)';
        ctx.beginPath();
        ctx.arc(mx, my, fora ? 6.6 : 6.0, 0, Math.PI * 2);
        ctx.fill();

        // Anel âmbar sutil quando está na borda (fora do zoom atual)
        if (fora) {
          ctx.strokeStyle = '#ff9a3c';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(mx, my, 6.6, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Ícone de chama (laranja externa + amarela interna)
        ctx.fillStyle = '#ff5f1f';
        ctx.beginPath();
        ctx.moveTo(mx, my - 4.4);
        ctx.quadraticCurveTo(mx + 3.8, my + 0.4, mx + 2.8, my + 2.8);
        ctx.quadraticCurveTo(mx, my + 4.4, mx - 2.8, my + 2.8);
        ctx.quadraticCurveTo(mx - 3.8, my + 0.4, mx, my - 4.4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.moveTo(mx, my - 1.4);
        ctx.quadraticCurveTo(mx + 1.8, my + 1.1, mx + 1.2, my + 2.5);
        ctx.quadraticCurveTo(mx, my + 3.3, mx - 1.2, my + 2.5);
        ctx.quadraticCurveTo(mx - 1.8, my + 1.1, mx, my - 1.4);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(10, 16, 22, 0.72)';
      ctx.fillRect(5, 5, 16, 16);
      ctx.fillStyle = '#e7b963';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', 13, 13.5);
      return;
    }

    const cantos = cantosRef.current;

    // Quando em modo jogo, mantém o jogador FIXO no centro e move o mapa por baixo
    const modoCentrado = Boolean(
      marc?.modoJogo && tamanhoMapa > 0 && ((cantos && cantos.length === 4) || marc.jogador),
    );
    const tilesVisiveis = modoCentrado ? Math.min(tamanhoMapa, TILES_VISIVEIS_DINAMICO) : tamanhoMapa;
    const esc = tamanhoMapa > 0 ? LADO_PX / tilesVisiveis : 1;
    const mapPx = tamanhoMapa * esc;

    let centroNormX = 0.5;
    let centroNormY = 0.5;
    if (modoCentrado) {
      if (cantos && cantos.length === 4) {
        centroNormX = (cantos[2][0] + cantos[3][0]) * 0.5;
        centroNormY = (cantos[2][1] + cantos[3][1]) * 0.5;
      } else if (marc?.jogador) {
        centroNormX = (marc.jogador.x + 0.5) / tamanhoMapa;
        centroNormY = (marc.jogador.y + 0.5) / tamanhoMapa;
      }
    }

    const offsetX = modoCentrado ? LADO_PX * 0.5 - centroNormX * mapPx : 0;
    const offsetY = modoCentrado ? LADO_PX * 0.5 - centroNormY * mapPx : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, LADO_PX, LADO_PX);
    ctx.clip();
    if (modoCentrado) {
      ctx.translate(offsetX, offsetY);
    }

    if (offscreenRef.current) {
      ctx.imageSmoothingEnabled = tilesVisiveis > LADO_PX;
      ctx.drawImage(offscreenRef.current, 0, 0, mapPx, mapPx);
    }

    // Quadrilátero da área visível da câmera
    if (cantos && cantos.length === 4) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cantos[0][0] * mapPx, cantos[0][1] * mapPx);
      ctx.lineTo(cantos[1][0] * mapPx, cantos[1][1] * mapPx);
      ctx.lineTo(cantos[2][0] * mapPx, cantos[2][1] * mapPx);
      ctx.lineTo(cantos[3][0] * mapPx, cantos[3][1] * mapPx);
      ctx.closePath();
      ctx.fillStyle = 'rgba(231, 185, 99, 0.22)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#f4cf7d';
      ctx.stroke();

      // Destaca a borda frontal (topo da tela) para indicar a direção da câmera ao girar
      ctx.beginPath();
      ctx.moveTo(cantos[0][0] * mapPx, cantos[0][1] * mapPx);
      ctx.lineTo(cantos[1][0] * mapPx, cantos[1][1] * mapPx);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#fff3cf';
      ctx.stroke();
      ctx.restore();
    }

    // Marcador discreto apenas do jogador quando não estiver no modo centrado
    if (marc && tamanhoMapa > 0 && marc.modoJogo && !modoCentrado && marc.jogador) {
      const jx = (marc.jogador.x + 0.5) * esc;
      const jy = (marc.jogador.y + 0.5) * esc;
      ctx.fillStyle = '#0c1218';
      ctx.beginPath();
      ctx.arc(jx, jy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(jx, jy, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // No modo centrado, o personagem fica SEMPRE fixo no centro do minimapa
    if (modoCentrado) {
      const cx = LADO_PX * 0.5;
      const cy = LADO_PX * 0.5;
      ctx.fillStyle = '#0c1218';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Marcador discreto do norte visual isométrico (canto x=0, y=0)
    ctx.fillStyle = 'rgba(10, 16, 22, 0.72)';
    ctx.fillRect(5, 5, 16, 16);
    ctx.fillStyle = '#e7b963';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 13, 13.5);
  };

  useEffect(() => {
    if (!rgba || tamanhoMapa <= 0) return;
    const off = document.createElement('canvas');
    off.width = tamanhoMapa;
    off.height = tamanhoMapa;
    const octx = off.getContext('2d');
    if (!octx) return;
    const img = octx.createImageData(tamanhoMapa, tamanhoMapa);
    img.data.set(rgba);
    octx.putImageData(img, 0, 0);
    offscreenRef.current = off;
    cacheChunksRef.current.clear();
    redesenhar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rgba, tamanhoMapa]);

  useEffect(() => {
    redesenhar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marcadores, mostrarTrajetoria]);

  useImperativeHandle(ref, () => ({
    atualizarCantos(cantos) {
      cantosRef.current = cantos;
      redesenhar();
    },
    atualizarViewportMundo(vp) {
      viewportRef.current = vp;
      redesenhar();
    },
    exportarPng(seed) {
      const src = viewportRef.current ? canvasRef.current : offscreenRef.current;
      if (!src) return;
      const exp = document.createElement('canvas');
      exp.width = 512;
      exp.height = 512;
      const ectx = exp.getContext('2d');
      if (!ectx) return;
      ectx.imageSmoothingEnabled = tamanhoMapa > 512;
      ectx.drawImage(src, 0, 0, 512, 512);
      const url = exp.toDataURL('image/png');
      const a = document.createElement('a');
      const slug = (seed || 'ilha').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.href = url;
      a.download = `arquipelago-${slug}-minimapa.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
  }));

  const moverPorEvento = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const v = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const marc = marcadoresRef.current;
    const cantos = cantosRef.current;
    if (marc?.modoJogo && tamanhoMapa > 0 && ((cantos && cantos.length === 4) || marc.jogador)) {
      const tilesVisiveis = Math.min(tamanhoMapa, 96);
      const centroNormX = cantos && cantos.length === 4
        ? (cantos[2][0] + cantos[3][0]) * 0.5
        : ((marc.jogador?.x ?? 0) + 0.5) / tamanhoMapa;
      const centroNormY = cantos && cantos.length === 4
        ? (cantos[2][1] + cantos[3][1]) * 0.5
        : ((marc.jogador?.y ?? 0) + 0.5) / tamanhoMapa;
      const gx = centroNormX * tamanhoMapa + (u - 0.5) * tilesVisiveis;
      const gz = centroNormY * tamanhoMapa + (v - 0.5) * tilesVisiveis;
      onIrParaTile(gx, gz);
      return;
    }
    onIrParaTile(u * tamanhoMapa, v * tamanhoMapa);
  };

  return (
    <div className="pointer-events-auto fixed right-4 bottom-16 z-20 hidden flex-col overflow-hidden rounded-lg border border-slate-200/14 bg-[#0e161e]/96 shadow-xl sm:bottom-4 sm:flex">
      <canvas
        ref={canvasRef}
        width={LADO_PX}
        height={LADO_PX}
        aria-label="Minimapa interativo da ilha"
        className="block cursor-crosshair"
        title={marcadores?.modoJogo && onAbrirMapaExpandido ? 'Clique para abrir o Mapa Expandido (M)' : 'Minimapa interativo'}
        onPointerDown={(e) => {
          if (marcadores?.modoJogo && onAbrirMapaExpandido) {
            e.stopPropagation();
            onAbrirMapaExpandido();
            return;
          }
          arrastandoRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          moverPorEvento(e);
        }}
        onPointerMove={(e) => {
          if (arrastandoRef.current) moverPorEvento(e);
        }}
        onPointerUp={(e) => {
          arrastandoRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
      />
      <div
        className={`grid items-center border-t border-slate-200/10 bg-[#0b1219] px-1 py-1 ${
          marcadores?.modoJogo && onAlternarTrajetoria ? 'grid-cols-6' : 'grid-cols-5'
        }`}
      >
        <button
          type="button"
          onClick={() => onZoom(1 / 1.35)}
          aria-label="Afastar zoom"
          title="Afastar zoom (-)"
          className="flex items-center justify-center rounded p-1.5 text-slate-300 hover:bg-[#1b2937] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e7b963]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onGirar(-Math.PI / 4)}
          aria-label="Girar câmera à esquerda"
          title="Girar câmera (Q ou botão direito)"
          className="flex items-center justify-center rounded p-1.5 text-slate-300 hover:bg-[#1b2937] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e7b963]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onCentralizar}
          aria-label="Centralizar no jogador"
          title="Centralizar no jogador com zoom (Espaço / Home)"
          className="flex items-center justify-center rounded p-1.5 text-slate-300 hover:bg-[#1b2937] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e7b963]"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onGirar(Math.PI / 4)}
          aria-label="Girar câmera à direita"
          title={marcadores?.modoJogo ? 'Girar câmera (R ou botão direito)' : 'Girar câmera (E ou botão direito)'}
          className="flex items-center justify-center rounded p-1.5 text-slate-300 hover:bg-[#1b2937] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e7b963]"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoom(1.35)}
          aria-label="Aproximar zoom"
          title="Aproximar zoom (+)"
          className="flex items-center justify-center rounded p-1.5 text-slate-300 hover:bg-[#1b2937] hover:text-white focus-visible:outline-2 focus-visible:outline-[#e7b963]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        {marcadores?.modoJogo && onAlternarTrajetoria && (
          <button
            type="button"
            onClick={onAlternarTrajetoria}
            aria-label={mostrarTrajetoria ? 'Ocultar trajetória do jogador' : 'Exibir trajetória do jogador'}
            aria-pressed={mostrarTrajetoria}
            title={mostrarTrajetoria ? 'Ocultar trajetória verde nos tiles' : 'Exibir trajetória verde nos tiles'}
            className={`flex items-center justify-center rounded p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#e7b963] ${
              mostrarTrajetoria
                ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                : 'text-slate-300 hover:bg-[#1b2937] hover:text-white'
            }`}
          >
            <Route className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
});

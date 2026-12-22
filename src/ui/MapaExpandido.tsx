import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, MapPin, Minus, Plus, Trash2, X } from 'lucide-react';
import {
  TAMANHO_CELULA_NEVOA,
  type CategoriaMarcadorMapa,
  type MarcadorMapa,
} from '../jogo/sobrevivenciaLogica';
import { TAMANHO_CHUNK } from '../tipos';
import { chunksVisiveisMapa } from './mapaTerrenoLogica';
import {
  PASSO_ZOOM_MAPA_BOTAO,
  PASSO_ZOOM_MAPA_RODA,
  ZOOM_MAPA_PCT_MAX,
  ZOOM_MAPA_PCT_MIN,
  ZOOM_MAPA_PCT_PADRAO,
  passoZoomMapa,
  pxPorTileMapa,
  rotuloZoomMapa,
} from './mapaZoomLogica';
import type { ResolverChunkMinimap } from './Minimapa';
import type { AreaMapaMissao } from '../jogo/missoesEventoLogica';

export interface MapaExpandidoProps {
  aberto: boolean;
  onFechar: () => void;
  rgba: Uint8ClampedArray | null;
  tamanhoMapa: number;
  jogadorMundoX: number;
  jogadorMundoZ: number;
  jogadorYaw: number;
  acampamento?: { mundoX: number; mundoZ: number } | null;
  vila?: { mundoX: number; mundoZ: number } | null;
  areaMissao?: AreaMapaMissao | null;
  outraVila?: { mundoX: number; mundoZ: number; nome: string } | null;
  celulasExploradas: Set<string>;
  /** Mesmo resolvedor de chunks do minimapa: devolve o terreno real (tiles) de cada chunk 16×16. */
  resolverChunk?: ResolverChunkMinimap;
  marcadores: MarcadorMapa[];
  onAdicionarMarcador: (m: Omit<MarcadorMapa, 'id'>) => void;
  onRemoverMarcador: (id: string) => void;
}

const CATEGORIAS: ReadonlyArray<{ id: CategoriaMarcadorMapa; label: string; cor: string }> = [
  { id: 'base', label: 'Base', cor: '#f59e0b' },
  { id: 'minerio', label: 'Minério', cor: '#38bdf8' },
  { id: 'vila', label: 'Vila', cor: '#22c55e' },
  { id: 'perigo', label: 'Perigo', cor: '#ef4444' },
  { id: 'custom', label: 'Ponto', cor: '#e879f9' },
];

export function MapaExpandido({
  aberto,
  onFechar,
  rgba,
  tamanhoMapa,
  jogadorMundoX,
  jogadorMundoZ,
  jogadorYaw,
  acampamento,
  vila,
  areaMissao,
  outraVila,
  celulasExploradas,
  resolverChunk,
  marcadores,
  onAdicionarMarcador,
  onRemoverMarcador,
}: MapaExpandidoProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const areaMapaRef = useRef<HTMLDivElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const cacheChunksRef = useRef<Map<string, { canvas: HTMLCanvasElement; provisorio: boolean; quadro: number }>>(new Map());
  const quadroRef = useRef(0);
  const bufChunkRef = useRef<Uint8ClampedArray>(new Uint8ClampedArray(TAMANHO_CHUNK * TAMANHO_CHUNK * 4));

  /** Zoom exibido em porcentagem, sempre entre 0% (mais afastado) e 40% (mais aproximado). */
  const [zoomPct, setZoomPct] = useState(ZOOM_MAPA_PCT_PADRAO);
  const [centroX, setCentroX] = useState(jogadorMundoX);
  const [centroZ, setCentroZ] = useState(jogadorMundoZ);
  const [modoMarcar, setModoMarcar] = useState(false);
  const [categoriaNova, setCategoriaNova] = useState<CategoriaMarcadorMapa>('base');
  const [nomeNovo, setNomeNovo] = useState('');

  const arrastandoRef = useRef(false);
  const moveuRef = useRef(false);
  const ultMouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (aberto) {
      setCentroX(jogadorMundoX);
      setCentroZ(jogadorMundoZ);
    }
  }, [aberto, jogadorMundoX, jogadorMundoZ]);

  useEffect(() => {
    if (!rgba || tamanhoMapa <= 0) {
      offscreenRef.current = null;
      return;
    }
    const off = document.createElement('canvas');
    off.width = tamanhoMapa;
    off.height = tamanhoMapa;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(tamanhoMapa, tamanhoMapa);
      img.data.set(rgba);
      octx.putImageData(img, 0, 0);
    }
    offscreenRef.current = off;
  }, [rgba, tamanhoMapa]);

  const obterChunkCanvasMapa = (cx: number, cz: number, quadro: number): HTMLCanvasElement | null => {
    if (!resolverChunk) return null;
    const cache = cacheChunksRef.current;
    const chave = `${cx},${cz}`;
    const existente = cache.get(chave);
    // Chunks provisórios (prévia macro) são reamostrados no máximo uma vez por quadro novo
    if (existente && (!existente.provisorio || existente.quadro === quadro || quadro - existente.quadro < 8)) {
      return existente.canvas;
    }
    const buf = bufChunkRef.current;
    const res = resolverChunk(cx, cz, buf);
    if (!res.ok) return existente ? existente.canvas : null;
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
    cache.set(chave, { canvas: canvasChunk, provisorio: res.provisorio, quadro });
    while (cache.size > 600) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return canvasChunk;
  };

  const desenhar = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#070c12';
    ctx.fillRect(0, 0, w, h);

    const pxPorTile = pxPorTileMapa(zoomPct);
    const metadeMapa = tamanhoMapa * 0.5;
    const mundoParaTelaX = (mx: number) => w * 0.5 + (mx - centroX) * pxPorTile;
    const mundoParaTelaY = (mz: number) => h * 0.5 + (mz - centroZ) * pxPorTile;

    // 1. Terreno real por chunks (mesmas cores e coordenadas globais do minimapa),
    //    recortado pela névoa de guerra: só células exploradas aparecem.
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const tamCelPx = TAMANHO_CELULA_NEVOA * pxPorTile;
    quadroRef.current++;
    const quadro = quadroRef.current;

    if (resolverChunk) {
      // Só chunks com alguma célula explorada podem aparecer; em afastamentos grandes
      // (perto de 0%) a área visível cobre o mundo inteiro, então iterar os chunks
      // explorados é muito mais barato do que varrer todos os chunks visíveis.
      const porChunk = TAMANHO_CHUNK / TAMANHO_CELULA_NEVOA;
      const exploradosPorChunk = new Set<string>();
      for (const chave of celulasExploradas) {
        const sep = chave.indexOf(',');
        if (sep < 0) continue;
        const kx = Number(chave.slice(0, sep));
        const kz = Number(chave.slice(sep + 1));
        if (!Number.isFinite(kx) || !Number.isFinite(kz)) continue;
        exploradosPorChunk.add(String(Math.floor(kx / porChunk)) + ',' + String(Math.floor(kz / porChunk)));
      }
      const visiveis = chunksVisiveisMapa(centroX, centroZ, w, h, pxPorTile);
      const chunks =
        visiveis.length <= exploradosPorChunk.size
          ? visiveis.filter(({ cx, cz }) => exploradosPorChunk.has(String(cx) + ',' + String(cz)))
          : Array.from(exploradosPorChunk, (chave) => {
              const sep = chave.indexOf(',');
              return { cx: Number(chave.slice(0, sep)), cz: Number(chave.slice(sep + 1)) };
            });
      const ladoChunkPx = TAMANHO_CHUNK * pxPorTile;
      for (const { cx, cz } of chunks) {
        const chunkCanvas = obterChunkCanvasMapa(cx, cz, quadro);
        if (!chunkCanvas) continue;

        // Recorta o chunk pelas células exploradas com um único caminho de
        // recorte (um 'destination-in' por célula apagaria as células anteriores).
        ctx.save();
        ctx.beginPath();
        for (let z = 0; z < porChunk; z++) {
          for (let x = 0; x < porChunk; x++) {
            const kx = cx * porChunk + x;
            const kz = cz * porChunk + z;
            if (!celulasExploradas.has(`${kx},${kz}`)) continue;
            ctx.rect(
              mundoParaTelaX(kx * TAMANHO_CELULA_NEVOA) - 0.3,
              mundoParaTelaY(kz * TAMANHO_CELULA_NEVOA) - 0.3,
              tamCelPx + 0.6,
              tamCelPx + 0.6,
            );
          }
        }
        ctx.clip();
        ctx.drawImage(chunkCanvas, mundoParaTelaX(cx * TAMANHO_CHUNK), mundoParaTelaY(cz * TAMANHO_CHUNK), ladoChunkPx + 0.6, ladoChunkPx + 0.6);
        ctx.restore();
      }
    } else {
      for (const chave of celulasExploradas) {
        const sep = chave.indexOf(',');
        if (sep < 0) continue;
        const cx = Number(chave.slice(0, sep));
        const cz = Number(chave.slice(sep + 1));
        const sx = mundoParaTelaX(cx * TAMANHO_CELULA_NEVOA);
        const sy = mundoParaTelaY(cz * TAMANHO_CELULA_NEVOA);
        if (sx + tamCelPx < -2 || sx > w + 2 || sy + tamCelPx < -2 || sy > h + 2) continue;
        ctx.fillStyle = '#253932';
        ctx.fillRect(sx, sy, tamCelPx + 0.6, tamCelPx + 0.6);
      }
    }
    ctx.restore();

    // Grade sutil
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    // Em afastamentos grandes a grade de 32 blocos ficaria menor que 1 px: aumenta o passo.
    let passoGrade = 32;
    while (passoGrade * pxPorTile < 6) passoGrade *= 2;
    const gxIni = Math.floor((centroX - w / (2 * pxPorTile)) / passoGrade) * passoGrade;
    const gxFim = centroX + w / (2 * pxPorTile);
    for (let gx = gxIni; gx <= gxFim; gx += passoGrade) {
      const sx = mundoParaTelaX(gx);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
    const gzIni = Math.floor((centroZ - h / (2 * pxPorTile)) / passoGrade) * passoGrade;
    const gzFim = centroZ + h / (2 * pxPorTile);
    for (let gz = gzIni; gz <= gzFim; gz += passoGrade) {
      const sy = mundoParaTelaY(gz);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    const desenharPino = (mx: number, mz: number, cor: string, label: string) => {
      const sx = mundoParaTelaX(mx);
      const sy = mundoParaTelaY(mz);
      if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) return;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = cor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#090e14';
      ctx.stroke();

      ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(7,12,18,0.85)';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillRect(sx - tw * 0.5, sy - 24, tw, 15);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(label, sx, sy - 13);
    };

    // Área/marcador da Missão de Evento (sempre visível mesmo sob névoa, pois o aldeão marcou no mapa)
    if (areaMissao) {
      const mx = mundoParaTelaX(areaMissao.mundoX);
      const my = mundoParaTelaY(areaMissao.mundoZ);
      const rPx = Math.max(12, areaMissao.raio * pxPorTile);
      if (areaMissao.tipoVisual === 'area_laranja') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, rPx, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(249, 115, 22, 0.24)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = '#fb923c';
        ctx.stroke();
        ctx.restore();
        desenharPino(areaMissao.mundoX, areaMissao.mundoZ, '#f97316', areaMissao.rotulo);
      } else if (areaMissao.tipoVisual === 'item_perdido') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(10, areaMissao.raio * pxPorTile * 0.7), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
        ctx.restore();
        desenharPino(areaMissao.mundoX, areaMissao.mundoZ, '#facc15', areaMissao.rotulo);
      } else if (areaMissao.tipoVisual === 'outra_vila') {
        desenharPino(areaMissao.mundoX, areaMissao.mundoZ, '#38bdf8', areaMissao.rotulo + ' (Outra Vila)');
      }
    } else if (outraVila) {
      desenharPino(outraVila.mundoX, outraVila.mundoZ, '#38bdf8', outraVila.nome);
    }

        if (acampamento) {
      desenharPino(acampamento.mundoX, acampamento.mundoZ, '#f97316', 'Acampamento');
    }
    if (vila) {
      const cv = `${Math.floor(vila.mundoX / TAMANHO_CELULA_NEVOA)},${Math.floor(vila.mundoZ / TAMANHO_CELULA_NEVOA)}`;
      if (celulasExploradas.has(cv)) {
        desenharPino(vila.mundoX, vila.mundoZ, '#22c55e', 'Vila');
      }
    }

    for (const m of marcadores) {
      desenharPino(m.mundoX, m.mundoZ, m.cor, m.nome);
    }

    const jx = mundoParaTelaX(jogadorMundoX);
    const jy = mundoParaTelaY(jogadorMundoZ);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(-jogadorYaw);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0b1219';
    ctx.stroke();
    ctx.restore();
  }, [
    acampamento,
    celulasExploradas,
    centroX,
    centroZ,
    jogadorMundoX,
    jogadorMundoZ,
    jogadorYaw,
    marcadores,
    tamanhoMapa,
    vila,
    zoomPct,
    resolverChunk,
  ]);

  useEffect(() => {
    if (aberto) desenhar();
  }, [aberto, desenhar]);

  // Tela cheia: o canvas interno acompanha o tamanho real da área do mapa (nítido em qualquer resolução).
  useEffect(() => {
    if (!aberto) return;
    const area = areaMapaRef.current;
    const canvas = canvasRef.current;
    if (!area || !canvas) return;
    const ajustar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(area.clientWidth * dpr));
      const h = Math.max(1, Math.round(area.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      desenhar();
    };
    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(area);
    return () => observador.disconnect();
  }, [aberto, desenhar]);

  if (!aberto) return null;

  const telaParaMundo = (clientX: number, clientY: number): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    const pxPorTile = pxPorTileMapa(zoomPct);
    const mx = centroX + (px - canvas.width * 0.5) / pxPorTile;
    const mz = centroZ + (py - canvas.height * 0.5) / pxPorTile;
    return [mx, mz];
  };

  const criarMarcadorEm = (mx: number, mz: number) => {
    const cat = CATEGORIAS.find((c) => c.id === categoriaNova) ?? CATEGORIAS[0];
    const nome = nomeNovo.trim() || cat.label;
    onAdicionarMarcador({
      nome,
      categoria: cat.id,
      cor: cat.cor,
      mundoX: Math.round(mx),
      mundoZ: Math.round(mz),
    });
    setNomeNovo('');
    setModoMarcar(false);
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex overflow-hidden bg-[#0c141d]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0c141d]">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/10 bg-[#091018] px-3 py-1.5">
          <div className="flex items-center gap-2.5">
            <Compass className="h-5 w-5 text-amber-300" />
            <div>
              <h2 className="text-sm font-bold text-amber-100">Mapa do Mundo (Área Explorada)</h2>
              <p className="hidden text-[11px] text-slate-400 md:block">
                Arraste para mover • Roda do mouse para zoom • Botão direito ou Marcar Ponto para criar marcador
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomPct((p) => passoZoomMapa(p, -1, PASSO_ZOOM_MAPA_BOTAO))}
              disabled={zoomPct <= ZOOM_MAPA_PCT_MIN}
              className="rounded-lg border border-slate-200/15 bg-slate-800/80 p-1.5 text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              title="Afastar zoom"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[46px] text-center text-xs font-semibold text-slate-300">
              {rotuloZoomMapa(zoomPct)}
            </span>
            <button
              type="button"
              onClick={() => setZoomPct((p) => passoZoomMapa(p, 1, PASSO_ZOOM_MAPA_BOTAO))}
              disabled={zoomPct >= ZOOM_MAPA_PCT_MAX}
              className="rounded-lg border border-slate-200/15 bg-slate-800/80 p-1.5 text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              title="Aproximar zoom"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCentroX(jogadorMundoX);
                setCentroZ(jogadorMundoZ);
              }}
              className="rounded-lg border border-amber-300/30 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              Centralizar
            </button>
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar mapa"
              className="rounded-lg border border-slate-200/15 bg-slate-800/80 p-1.5 text-slate-300 hover:bg-red-500/25 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div ref={areaMapaRef} className="relative min-h-0 flex-1 overflow-hidden bg-[#070c12]">
            <canvas
              ref={canvasRef}
              width={780}
              height={560}
              className={modoMarcar ? 'h-full w-full cursor-crosshair' : 'h-full w-full cursor-grab active:cursor-grabbing'}
              onContextMenu={(e) => {
                e.preventDefault();
                const pos = telaParaMundo(e.clientX, e.clientY);
                if (pos) criarMarcadorEm(pos[0], pos[1]);
              }}
              onWheel={(e) => {
                e.preventDefault();
                const direcao = e.deltaY < 0 ? 1 : -1;
                setZoomPct((p) => passoZoomMapa(p, direcao, PASSO_ZOOM_MAPA_RODA));
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                arrastandoRef.current = true;
                moveuRef.current = false;
                ultMouseRef.current = { x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!arrastandoRef.current) return;
                const dx = e.clientX - ultMouseRef.current.x;
                const dy = e.clientY - ultMouseRef.current.y;
                if (Math.hypot(dx, dy) > 3) moveuRef.current = true;
                ultMouseRef.current = { x: e.clientX, y: e.clientY };
                const canvas = canvasRef.current;
                if (!canvas) return;
                const rect = canvas.getBoundingClientRect();
                const escalaX = canvas.width / Math.max(1, rect.width);
                const escalaY = canvas.height / Math.max(1, rect.height);
                const pxPorTile = pxPorTileMapa(zoomPct);
                setCentroX((cx) => cx - (dx * escalaX) / pxPorTile);
                setCentroZ((cz) => cz - (dy * escalaY) / pxPorTile);
              }}
              onPointerUp={(e) => {
                const eraClique = arrastandoRef.current && !moveuRef.current;
                arrastandoRef.current = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                if (eraClique && modoMarcar) {
                  const pos = telaParaMundo(e.clientX, e.clientY);
                  if (pos) criarMarcadorEm(pos[0], pos[1]);
                }
              }}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-slate-200/10 bg-[#091018]/90 px-3 py-1.5 text-[11px] text-slate-300">
              Posição: X {Math.round(jogadorMundoX)}, Z {Math.round(jogadorMundoZ)} • Área explorada: {celulasExploradas.size} zonas
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 border-t border-slate-200/10 bg-[#0a121b] p-3 md:w-64 md:border-t-0 md:border-l">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-amber-200/90">
                Pontos de Interesse
              </span>
              <button
                type="button"
                onClick={() => setModoMarcar((v) => !v)}
                className={
                  modoMarcar
                    ? 'inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 transition'
                    : 'inline-flex items-center gap-1 rounded-lg border border-amber-300/30 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25'
                }
              >
                <MapPin className="h-3.5 w-3.5" />
                {modoMarcar ? 'Clique no mapa' : 'Marcar Ponto'}
              </button>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200/10 bg-[#0e1824] p-2.5">
              <input
                type="text"
                value={nomeNovo}
                onChange={(e) => setNomeNovo(e.target.value)}
                placeholder="Nome do marcador..."
                maxLength={24}
                className="w-full rounded border border-slate-200/15 bg-[#091018] px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-300/50 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {CATEGORIAS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoriaNova(cat.id)}
                    className={
                      categoriaNova === cat.id
                        ? 'rounded px-2 py-0.5 text-[11px] font-medium text-slate-950 ring-2 ring-white/70 transition'
                        : 'rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-700'
                    }
                    style={categoriaNova === cat.id ? { backgroundColor: cat.cor } : undefined}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
              {marcadores.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Nenhum marcador salvo. Clique com o botão direito no mapa ou use Marcar Ponto.
                </p>
              ) : (
                marcadores.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200/10 bg-[#0f1a26] px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCentroX(m.mundoX);
                        setCentroZ(m.mundoZ);
                      }}
                      className="flex flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: m.cor }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-100">{m.nome}</div>
                        <div className="text-[10px] text-slate-400">
                          X {m.mundoX}, Z {m.mundoZ}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoverMarcador(m.id)}
                      aria-label="Remover marcador"
                      className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

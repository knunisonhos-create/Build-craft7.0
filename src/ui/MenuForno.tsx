import { useState } from 'react';
import { Flame, Minus, Plus, X } from 'lucide-react';
import {
  CATALOGO_ITENS,
  RECEITA_TIJOLO_ARGILA,
  contarItemNaMochila,
  jogadorPossuiItem,
  maxFabricavelReceita,
  type EstadoInventario,
} from '../jogo/inventarioLogica';
import { IconeItem } from './IconeItem';

export interface EstadoFornoDados {
  id: string;
  filaRestante: number;
  progressoMs: number;
  prontos: number;
}

interface MenuFornoProps {
  forno: EstadoFornoDados;
  inventario: EstadoInventario;
  onFechar: () => void;
  onIniciarFabricacao: (fornoId: string, quantidade: number) => void;
  onColetarProntos: (fornoId: string) => void;
}

export function MenuForno({
  forno,
  inventario,
  onFechar,
  onIniciarFabricacao,
  onColetarProntos,
}: MenuFornoProps) {
  const [qtd, setQtd] = useState(1);

  const receita = RECEITA_TIJOLO_ARGILA;
  const tempoMs = (receita.tempoSegundos ?? 3) * 1000;
  const temPederneira = jogadorPossuiItem(inventario, 'pederneira_pedra');
  const qtdTerra = contarItemNaMochila(inventario, 'terra_seca');
  const qtdMadeira = contarItemNaMochila(inventario, 'madeira');
  const maxQtd = maxFabricavelReceita(inventario, receita);
  const qtdEfetiva = maxQtd > 0 ? Math.min(Math.max(1, qtd), maxQtd) : 1;
  const progressoFrac = Math.max(0, Math.min(1, forno.progressoMs / tempoMs));
  const segRestantes = Math.max(0, ((tempoMs - forno.progressoMs) / 1000)).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 px-4"
      onContextMenu={(e) => {
        e.preventDefault();
        onFechar();
      }}
    >
      <div className="w-full max-w-[460px] rounded-xl border border-amber-300/30 bg-[#0e161e]/96 p-5 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-300/35 bg-[#1b242e]">
              <IconeItem itemId="forno_tijolos" className="h-10 w-10" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4c668]">
                Forno de tijolos simples
              </h2>
              <p className="text-[11px] text-slate-400">
                Tempo de fabricação: <span className="font-semibold text-slate-200">3 segundos</span> por tijolo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar forno"
            className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:border-[#f4c668]/50 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Receita: Tijolo de argila */}
        <div className="rounded-lg border border-white/10 bg-[#121c26]/90 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#f4c668]/40 bg-[#1f2934]">
                <IconeItem itemId="tijolo_argila" className="h-8 w-8" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-100">
                  {CATALOGO_ITENS.tijolo_argila.nome}
                </div>
                <div className="text-[11px] text-slate-400">
                  Pode ser posicionado no modo construção
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200">
              <Flame className="h-3 w-3" />
              3s/un.
            </span>
          </div>

          <div className="mt-3.5 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between rounded border border-white/10 bg-[#0b1219]/90 px-3 py-2">
              <div className="flex items-center gap-2">
                <IconeItem itemId="terra_seca" className="h-5 w-5" />
                <span>
                  Terra seca (
                  {(
                    (receita.ingredientes.find((i) => i.itemId === 'terra_seca')?.quantidade ?? 4) *
                    CATALOGO_ITENS.terra_seca.peso
                  )
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  kg/un.)
                </span>
              </div>
              <span
                className={`font-semibold ${
                  qtdTerra >=
                  (receita.ingredientes.find((i) => i.itemId === 'terra_seca')?.quantidade ?? 4) *
                    qtdEfetiva
                    ? 'text-emerald-300'
                    : 'text-red-300'
                }`}
              >
                {(qtdTerra * CATALOGO_ITENS.terra_seca.peso).toFixed(1).replace('.', ',')} kg (
                {qtdTerra}/
                {(receita.ingredientes.find((i) => i.itemId === 'terra_seca')?.quantidade ?? 4) *
                  qtdEfetiva}{' '}
                un.)
              </span>
            </div>

            <div className="flex items-center justify-between rounded border border-white/10 bg-[#0b1219]/90 px-3 py-2">
              <div className="flex items-center gap-2">
                <IconeItem itemId="madeira" className="h-5 w-5" />
                <span>
                  Madeira (
                  {(
                    (receita.ingredientes.find((i) => i.itemId === 'madeira')?.quantidade ?? 3) *
                    CATALOGO_ITENS.madeira.peso
                  )
                    .toFixed(1)
                    .replace('.', ',')}{' '}
                  kg/un.)
                </span>
              </div>
              <span
                className={`font-semibold ${
                  qtdMadeira >=
                  (receita.ingredientes.find((i) => i.itemId === 'madeira')?.quantidade ?? 3) *
                    qtdEfetiva
                    ? 'text-emerald-300'
                    : 'text-red-300'
                }`}
              >
                {(qtdMadeira * CATALOGO_ITENS.madeira.peso).toFixed(1).replace('.', ',')} kg (
                {qtdMadeira}/
                {(receita.ingredientes.find((i) => i.itemId === 'madeira')?.quantidade ?? 3) *
                  qtdEfetiva}{' '}
                un.)
              </span>
            </div>

            <div className="flex items-center justify-between rounded border border-white/10 bg-[#0b1219]/90 px-3 py-2">
              <div className="flex items-center gap-2">
                <IconeItem itemId="pederneira_pedra" className="h-5 w-5" />
                <span>Equipamento: Pederneira</span>
              </div>
              <span
                className={`font-semibold ${
                  temPederneira ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {temPederneira ? 'Disponível' : 'Faltando'}
              </span>
            </div>
          </div>

          {/* Seleção de quantidade e botão fabricar */}
          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b1219] p-1">
              <button
                type="button"
                onClick={() => setQtd((v) => Math.max(1, v - 1))}
                className="rounded p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
                aria-label="Diminuir quantidade"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[2.2rem] text-center text-xs font-bold text-[#f4c668]">
                {qtdEfetiva}
              </span>
              <button
                type="button"
                onClick={() => setQtd((v) => Math.min(Math.max(1, maxQtd), v + 1))}
                className="rounded p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
                aria-label="Aumentar quantidade"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {maxQtd > 1 && (
                <button
                  type="button"
                  onClick={() => setQtd(maxQtd)}
                  className="ml-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-white/20"
                >
                  Máx
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={maxQtd <= 0}
              onClick={() => onIniciarFabricacao(forno.id, qtdEfetiva)}
              className={`flex-1 rounded-lg border px-4 py-2 text-xs font-semibold transition ${
                maxQtd > 0
                  ? 'border-amber-300/60 bg-amber-500/25 text-amber-100 hover:bg-amber-500/35'
                  : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
              }`}
            >
              {maxQtd > 0
                ? `Fabricar ${qtdEfetiva} tijolo${qtdEfetiva > 1 ? 's' : ''} (${qtdEfetiva * 3}s)`
                : !temPederneira
                  ? 'Requer pederneira'
                  : 'Recursos insuficientes'}
            </button>
          </div>
        </div>

        {/* Fila de queima + barra de progresso + saída pronta */}
        <div className="mt-3 rounded-lg border border-white/10 bg-[#0b1219]/92 p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-200">
              {forno.filaRestante > 0
                ? `Queimando... (${forno.filaRestante} na fila)`
                : 'Forno ocioso'}
            </span>
            {forno.filaRestante > 0 && (
              <span className="font-mono text-amber-300">{segRestantes}s</span>
            )}
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-black/60">
            <div
              className="h-full bg-gradient-to-r from-orange-600 to-amber-400 transition-[width] duration-100"
              style={{ width: `${forno.filaRestante > 0 ? progressoFrac * 100 : 0}%` }}
            />
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <IconeItem itemId="tijolo_argila" className="h-9 w-9" />
              <span>
                Prontos:{' '}
                <strong className="text-[#f4c668]">{forno.prontos}</strong>
              </span>
            </div>
            <button
              type="button"
              disabled={forno.prontos <= 0}
              onClick={() => onColetarProntos(forno.id)}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
                forno.prontos > 0
                  ? 'border-emerald-300/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
              }`}
            >
              Coletar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

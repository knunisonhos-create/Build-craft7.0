import { useState } from 'react';
import { X } from 'lucide-react';
import {
  CATALOGO_ITENS,
  LABEL_APLICACAO,
  type EstadoInventario,
  type SlotInventario,
} from '../jogo/inventarioLogica';
import { IconeItem } from './IconeItem';

interface MenuBauProps {
  bau: Array<SlotInventario | null>;
  inventario: EstadoInventario;
  onFechar: () => void;
  onPegar: (bauIdx: number) => void;
  onPegarTodos: () => void;
  onGuardar: (mochilaIdx: number) => void;
}

function BarraDurabilidade({ atual, max }: { atual: number; max: number }) {
  const frac = Math.max(0, Math.min(1, atual / Math.max(1, max)));
  const cor = frac > 0.5 ? 'bg-emerald-400' : frac > 0.25 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-black/70">
      <div className={`h-full ${cor}`} style={{ width: `${frac * 100}%` }} />
    </div>
  );
}

export function MenuBau({
  bau,
  inventario,
  onFechar,
  onPegar,
  onPegarTodos,
  onGuardar,
}: MenuBauProps) {
  const [origemSel, setOrigemSel] = useState<'bau' | 'mochila'>('bau');
  const [slotSel, setSlotSel] = useState<number>(0);

  const slotAtivo =
    origemSel === 'bau' ? (bau[slotSel] ?? null) : (inventario.mochila[slotSel] ?? null);
  const defAtiva = slotAtivo ? CATALOGO_ITENS[slotAtivo.itemId] : null;
  const durAtual = slotAtivo?.durabilidade ?? defAtiva?.durabilidadeMax ?? null;
  const durMax = defAtiva?.durabilidadeMax ?? null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 px-4"
      onContextMenu={(e) => {
        e.preventDefault();
        onFechar();
      }}
    >
      <div className="w-full max-w-4xl rounded-xl border border-amber-300/25 bg-[#0e161e]/96 p-5 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4c668]">
              Baú de equipamentos
            </h2>
            <p className="text-[11px] text-slate-400">
              Clique para inspecionar · Duplo clique transfere ·{' '}
              <span className="font-semibold text-slate-200">Esc</span> ou{' '}
              <span className="font-semibold text-slate-200">Botão direito</span> fecha
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPegarTodos}
              className="rounded-lg border border-[#f4c668]/45 bg-[#f4c668]/15 px-3 py-1.5 text-xs font-semibold text-[#f4c668] transition hover:bg-[#f4c668]/25"
            >
              Pegar todos
            </button>
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar baú"
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:border-[#f4c668]/50 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Esquerda: Baú (12 slots, 4×3) */}
          <div className="rounded-lg border border-white/10 bg-[#121c26]/90 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wide text-[#f4c668]">Baú</span>
              <span className="text-slate-400">
                {bau.filter(Boolean).length}/{bau.length}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {bau.map((slot, idx) => {
                const def = slot ? CATALOGO_ITENS[slot.itemId] : null;
                const sel = origemSel === 'bau' && slotSel === idx;
                const dAtual = slot?.durabilidade ?? def?.durabilidadeMax;
                const dMax = def?.durabilidadeMax;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setOrigemSel('bau');
                      setSlotSel(idx);
                    }}
                    onDoubleClick={() => {
                      if (slot) onPegar(idx);
                    }}
                    title={def?.nome ?? 'Slot vazio'}
                    className={`relative flex aspect-square flex-col items-center justify-center rounded-lg border p-1 transition ${
                      sel
                        ? 'border-[#f4c668] bg-[#223142]'
                        : def
                          ? 'border-white/20 bg-[#0d161f] hover:border-white/40'
                          : 'border-white/10 bg-[#091017]/80'
                    }`}
                  >
                    {slot && def && (
                      <>
                        <IconeItem itemId={def.id} className="h-11 w-11" />
                        <span className="absolute bottom-2 right-1 text-[8px] font-medium text-slate-400">
                          {def.peso.toFixed(1)}kg
                        </span>
                        {dAtual !== undefined && dMax !== undefined && (
                          <div className="absolute inset-x-1.5 bottom-1">
                            <BarraDurabilidade atual={dAtual} max={dMax} />
                          </div>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direita: Mochila (10 slots, 5×2) */}
          <div className="rounded-lg border border-white/10 bg-[#121c26]/90 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wide text-slate-200">
                Sua mochila
              </span>
              <span className="text-slate-400">
                {inventario.mochila.filter(Boolean).length}/{inventario.mochila.length}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {inventario.mochila.map((slot, idx) => {
                const def = slot ? CATALOGO_ITENS[slot.itemId] : null;
                const sel = origemSel === 'mochila' && slotSel === idx;
                const dAtual = slot?.durabilidade ?? def?.durabilidadeMax;
                const dMax = def?.durabilidadeMax;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setOrigemSel('mochila');
                      setSlotSel(idx);
                    }}
                    onDoubleClick={() => {
                      if (slot) onGuardar(idx);
                    }}
                    title={def?.nome ?? 'Slot vazio'}
                    className={`relative flex aspect-square flex-col items-center justify-center rounded-lg border p-1 transition ${
                      sel
                        ? 'border-[#f4c668] bg-[#223142]'
                        : def
                          ? 'border-white/20 bg-[#0d161f] hover:border-white/40'
                          : 'border-white/10 bg-[#091017]/80'
                    }`}
                  >
                    {slot && def && (
                      <>
                        <IconeItem itemId={def.id} className="h-10 w-10" />
                        {slot.quantidade > 1 && (
                          <span className="absolute right-1 top-0.5 text-[9px] font-bold text-[#f4c668]">
                            {slot.quantidade}
                          </span>
                        )}
                        {dAtual !== undefined && dMax !== undefined && (
                          <div className="absolute inset-x-1 bottom-1">
                            <BarraDurabilidade atual={dAtual} max={dMax} />
                          </div>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Painel de inspeção do item selecionado: Durabilidade, Peso, Material e Aplicações */}
        <div className="mt-4 rounded-lg border border-white/10 bg-[#0b1219]/92 p-3.5">
          {slotAtivo && defAtiva ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#16222e]">
                  <IconeItem itemId={defAtiva.id} className="h-9 w-9" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {defAtiva.nome}
                    </span>
                    {defAtiva.material && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {defAtiva.material}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
                    <span>
                      Peso:{' '}
                      <strong className="text-slate-100">
                        {(defAtiva.peso * slotAtivo.quantidade).toFixed(1)} kg
                      </strong>
                    </span>
                    {durAtual !== null && durMax !== null && (
                      <span>
                        Durabilidade:{' '}
                        <strong className="text-emerald-300">
                          {durAtual}/{durMax}
                        </strong>
                      </span>
                    )}
                  </div>
                  {defAtiva.aplicacoes && defAtiva.aplicacoes.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {defAtiva.aplicacoes.map((ap) => (
                        <span
                          key={ap.tipo}
                          className="rounded border border-[#f4c668]/35 bg-[#f4c668]/10 px-2 py-0.5 text-[10px] font-medium text-[#f4c668]"
                        >
                          {LABEL_APLICACAO[ap.tipo]}: nv. {ap.nivel}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {origemSel === 'bau' ? (
                  <button
                    type="button"
                    onClick={() => onPegar(slotSel)}
                    className="rounded-lg border border-[#f4c668]/55 bg-[#f4c668]/20 px-4 py-2 text-xs font-semibold text-[#f4c668] transition hover:bg-[#f4c668]/30"
                  >
                    Pegar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onGuardar(slotSel)}
                    className="rounded-lg border border-sky-300/45 bg-sky-500/20 px-4 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/30"
                  >
                    Guardar no baú
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="py-2 text-center text-xs text-slate-500">
              Selecione um item para ver durabilidade, peso e aplicações.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  CATALOGO_ITENS,
  calcularCapacidadeMochila,
  jogadorPossuiItem,
  type EstadoInventario,
} from '../jogo/inventarioLogica';
import {
  OFERTAS_LOJA_VILA,
  calcularValorVendaItem,
  contarMoedas,
} from '../jogo/iaVilaLogica';
import { IconeItem } from './IconeItem';

interface MenuLojaVilaProps {
  inventario: EstadoInventario;
  onComprar: (ofertaId: string) => { sucesso: boolean; mensagem: string };
  onVender: (slotIdx: number, quantidade: number) => { sucesso: boolean; mensagem: string };
  onFechar: () => void;
}

export const MenuLojaVila: React.FC<MenuLojaVilaProps> = ({
  inventario,
  onComprar,
  onVender,
  onFechar,
}) => {
  const [aba, setAba] = useState<'comprar' | 'vender'>('comprar');
  const [feedback, setFeedback] = useState<string>('');
  const moedas = contarMoedas(inventario);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyE') {
        e.preventDefault();
        onFechar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onFechar]);

  const itensVendaveis = inventario.mochila
    .map((slot, idx) => ({ slot, idx }))
    .filter((x): x is { slot: NonNullable<EstadoInventario['mochila'][number]>; idx: number } =>
      Boolean(x.slot && x.slot.itemId !== 'moeda'),
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-amber-500/40 bg-stone-900/95 text-stone-100 shadow-2xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-stone-700/80 bg-stone-950/70 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-wide text-amber-300">
              Loja da Vila · Nível 1
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-950/60 px-3 py-1 text-sm font-semibold text-amber-200">
              <IconeItem itemId="moeda" className="h-4 w-4" />
              {moedas} {moedas === 1 ? 'moeda' : 'moedas'}
            </span>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-semibold text-stone-200 hover:bg-stone-700"
          >
            Fechar (ESC)
          </button>
        </div>

        {/* Abas */}
        <div className="flex gap-2 border-b border-stone-800 bg-stone-900 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setAba('comprar')}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              aba === 'comprar'
                ? 'bg-amber-600 text-stone-950 shadow'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            Comprar
          </button>
          <button
            type="button"
            onClick={() => setAba('vender')}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              aba === 'vender'
                ? 'bg-emerald-600 text-stone-950 shadow'
                : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
            }`}
          >
            Vender itens ({itensVendaveis.length})
          </button>
        </div>

        {feedback && (
          <div className="border-b border-stone-800 bg-amber-950/40 px-5 py-2 text-xs font-medium text-amber-200">
            {feedback}
          </div>
        )}

        {/* Corpo */}
        <div className="max-h-[60vh] overflow-y-auto p-4 space-y-2">
          {aba === 'comprar' ? (
            OFERTAS_LOJA_VILA.map((oferta) => {
              const def = CATALOGO_ITENS[oferta.itemId];
              const podePagar = moedas >= oferta.precoMoedas;
              // Bolsa de 15 slots: não soma +15; só vale a pena se a mochila ainda tiver menos de 15 slots
              const bolsaJaLiberada =
                oferta.itemId === 'bolsa_mercador_15' &&
                (calcularCapacidadeMochila(inventario).slotsMax >= 15 ||
                  jogadorPossuiItem(inventario, 'bolsa_mercador_15'));
              return (
                <div
                  key={oferta.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-700/70 bg-stone-800/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-600 bg-stone-900">
                      <IconeItem itemId={oferta.itemId} className="h-8 w-8" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-100 truncate">
                        {oferta.quantidade > 1 ? `${oferta.quantidade}× ` : ''}
                        {def.nome}
                      </div>
                      <div className="text-xs text-stone-400 truncate">{def.descricao}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!podePagar || bolsaJaLiberada}
                    title={bolsaJaLiberada ? 'Você já tem até 15 slots liberados' : undefined}
                    onClick={() => {
                      const res = onComprar(oferta.id);
                      setFeedback(res.mensagem);
                    }}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      bolsaJaLiberada
                        ? 'cursor-not-allowed bg-emerald-900/70 text-emerald-200'
                        : podePagar
                        ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                        : 'cursor-not-allowed bg-stone-700 text-stone-400'
                    }`}
                  >
                    {bolsaJaLiberada ? (
                      'Já liberada (até 15 slots)'
                    ) : (
                      <>
                        <IconeItem itemId="moeda" className="h-4 w-4" />
                        {oferta.precoMoedas}
                      </>
                    )}
                  </button>
                </div>
              );
            })
          ) : itensVendaveis.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-400">
              Você não tem itens para vender na mochila. Colete recursos ou minérios para trocar por moedas!
            </div>
          ) : (
            itensVendaveis.map(({ slot, idx }) => {
              const def = CATALOGO_ITENS[slot.itemId];
              const valorUnit = calcularValorVendaItem(slot.itemId);
              const total = valorUnit * slot.quantidade;
              return (
                <div
                  key={`${idx}-${slot.itemId}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-700/70 bg-stone-800/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-600 bg-stone-900">
                      <IconeItem itemId={slot.itemId} className="h-8 w-8" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-100 truncate">
                        {def.nome} <span className="text-stone-400">×{slot.quantidade}</span>
                      </div>
                      <div className="text-xs text-emerald-300">
                        {valorUnit} {valorUnit === 1 ? 'moeda' : 'moedas'} por unidade
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = onVender(idx, 1);
                        setFeedback(res.mensagem);
                      }}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-emerald-500"
                    >
                      Vender 1 (+{valorUnit})
                    </button>
                    {slot.quantidade > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = onVender(idx, slot.quantidade);
                          setFeedback(res.mensagem);
                        }}
                        className="rounded-lg border border-emerald-500/60 bg-emerald-950/70 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-900"
                      >
                        Tudo (+{total})
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

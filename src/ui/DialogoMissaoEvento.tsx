import { CheckCircle2, Coins, MapPin, ScrollText, Sparkles, X } from 'lucide-react';
import {
  missaoProntaParaEntrega,
  type EstadoMissoesEvento,
} from '../jogo/missoesEventoLogica';
import { contarItemNaMochila, type EstadoInventario } from '../jogo/inventarioLogica';

export interface DialogoMissaoEventoProps {
  aberto: boolean;
  estado: EstadoMissoesEvento;
  inventario: EstadoInventario;
  onFechar: () => void;
  onAceitar: () => void;
  onResgatar: () => void;
  onAbrirMapa?: () => void;
}

export function DialogoMissaoEvento({
  aberto,
  estado,
  inventario,
  onFechar,
  onAceitar,
  onResgatar,
  onAbrirMapa,
}: DialogoMissaoEventoProps) {
  if (!aberto) return null;

  const missao = estado.missao;
  const pronta = missaoProntaParaEntrega(estado, inventario);

  const progressoAtual = (() => {
    if (!missao) return 0;
    if (missao.tipo === 'trazer_carne' && missao.itemAlvo) {
      return Math.min(missao.alvo, contarItemNaMochila(inventario, missao.itemAlvo));
    }
    return Math.min(missao.alvo, missao.progresso);
  })();

  const dicaMapa = missao?.areaMapa
    ? missao.areaMapa.tipoVisual === 'area_laranja'
      ? 'Área laranja marcada no minimapa e no mapa (M)'
      : missao.areaMapa.tipoVisual === 'outra_vila'
        ? 'Outra vila marcada no minimapa e no mapa (M)'
        : 'Local distante marcado no minimapa e no mapa (M)'
    : null;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-amber-300/30 bg-[#0d1620] p-5 text-slate-100 shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <ScrollText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-amber-100">
                  {missao ? missao.titulo : 'Aldeão da Vila'}
                </h2>
                {missao && (
                  <span
                    className={
                      missao.nivel === 2
                        ? 'rounded-full border border-orange-400/40 bg-orange-500/20 px-2 py-0.5 text-[11px] font-bold text-orange-200'
                        : 'rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200'
                    }
                  >
                    Evento Nível {missao.nivel}
                  </span>
                )}
                <span className="rounded-full border border-slate-500/30 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                  Dia {estado.diaAtual}
                </span>
              </div>
              <p className="text-xs text-slate-400">Morador da Praça · Missão de Evento</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-slate-200/15 bg-slate-800/80 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
            title="Fechar (ESC)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo (sem rolagem, tudo visível de uma vez) */}
        {estado.status === 'concluida_dia' || !missao ? (
          <div className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-950/30 p-4">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
              <span className="text-sm font-semibold">Tarefa de hoje concluída!</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-200">
              “Muito obrigado pela ajuda hoje! A vila ficou bem mais tranquila. Volte falar comigo
              amanhã que sempre aparece algum serviço novo por aqui.”
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onFechar}
                className="rounded-xl border border-slate-300/20 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
              >
                Até amanhã!
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* História do NPC */}
            <div className="rounded-xl border border-amber-200/15 bg-[#121e2b] p-4">
              <p className="text-sm leading-relaxed text-amber-50/95">“{missao.historia}”</p>
            </div>

            {/* Objetivo + Recompensa lado a lado (sem rolagem) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2 rounded-xl border border-slate-200/10 bg-[#0a1119] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Pedido
                  </span>
                  <span
                    className={
                      pronta
                        ? 'text-xs font-bold text-emerald-300'
                        : 'text-xs font-semibold text-amber-300'
                    }
                  >
                    {pronta
                      ? 'Pronto para entregar!'
                      : missao.alvo > 1
                        ? progressoAtual +
                          '/' +
                          missao.alvo +
                          (missao.tipo === 'vender_loja' || missao.tipo === 'trazer_carne'
                            ? ' un.'
                            : '')
                        : estado.status === 'disponivel'
                          ? 'Aguardando aceite'
                          : 'Em andamento'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-100">{missao.pedidoResumo}</p>
                {dicaMapa && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-orange-300">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{dicaMapa}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-center rounded-xl border border-amber-400/25 bg-amber-950/25 p-3.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-300/80">
                  Recompensa
                </span>
                <div className="mt-1 flex items-center gap-2 text-lg font-extrabold text-amber-300">
                  <Coins className="h-5 w-5" />
                  <span>{missao.recompensaMoedas} un.</span>
                </div>
                <span className="text-[11px] text-amber-100/75">Moedas da Vila</span>
              </div>
            </div>

            {/* Botões */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div>
                {dicaMapa && onAbrirMapa && estado.status !== 'disponivel' && (
                  <button
                    type="button"
                    onClick={() => {
                      onFechar();
                      onAbrirMapa();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-orange-400/35 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-200 hover:bg-orange-500/25"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Ver no Mapa (M)
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {estado.status === 'disponivel' ? (
                  <>
                    <button
                      type="button"
                      onClick={onFechar}
                      className="rounded-xl border border-slate-200/15 bg-slate-800/80 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      Agora não
                    </button>
                    <button
                      type="button"
                      onClick={onAceitar}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-400"
                    >
                      <Sparkles className="h-4 w-4" />
                      Aceitar Missão
                    </button>
                  </>
                ) : pronta ? (
                  <button
                    type="button"
                    onClick={onResgatar}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/45 bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 shadow-lg hover:bg-emerald-400"
                  >
                    <Coins className="h-4 w-4" />
                    Entregar e Receber {missao.recompensaMoedas} Moedas
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFechar}
                    className="rounded-xl border border-slate-200/15 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    Entendido, vou concluir
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

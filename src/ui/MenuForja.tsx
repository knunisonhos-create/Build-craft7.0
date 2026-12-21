import { useState } from 'react';
import { Flame, Hammer, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  CATALOGO_ITENS,
  contarItemNaMochila,
  type EstadoInventario,
} from '../jogo/inventarioLogica';
import {
  obterMarteloDoJogador,
  obterReceitasForja,
  podeFabricarNaForja,
  type ReceitaForja,
  type TipoForja,
} from '../jogo/recursosForjasLogica';
import { IconeItem } from './IconeItem';

export interface EstadoForjaDados {
  id: string;
  tipo: TipoForja;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface MenuForjaProps {
  forja: EstadoForjaDados;
  inventario: EstadoInventario;
  onForjar: (receita: ReceitaForja) => { ok: boolean; erro?: string };
  onFechar: () => void;
}

export function MenuForja({ forja, inventario, onForjar, onFechar }: MenuForjaProps) {
  const ehCulinaria = forja.tipo === 'bancada_culinaria';
  const ehFornoProf = forja.tipo === 'forno_tijolos_profissional';
  const ehMesa = forja.tipo === 'mesa_artesanato' || ehCulinaria || ehFornoProf;
  const [aba, setAba] = useState<'fundicao' | 'forja'>(ehMesa ? 'forja' : 'fundicao');
  const [mensagem, setMensagem] = useState<{ texto: string; erro: boolean } | null>(null);

  const ehFerro = forja.tipo === 'forja_ferro';
  const receitas = ehMesa
    ? obterReceitasForja(forja.tipo)
    : obterReceitasForja(forja.tipo).filter((r) => r.categoriaForja === aba);
  const martelo = obterMarteloDoJogador(inventario);
  const defMartelo = martelo ? CATALOGO_ITENS[martelo] : null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4"
      onContextMenu={(e) => {
        e.preventDefault();
        onFechar();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-orange-300/25 bg-[#0e161e]/96 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-orange-400/35 bg-orange-500/15">
              <IconeItem itemId={forja.tipo} className="h-10 w-10" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4c668]">
                {ehFornoProf
                  ? 'Forno de Tijolos Profissional'
                  : ehCulinaria
                  ? 'Bancada Culinária'
                  : ehMesa
                  ? 'Mesa de Artesanato'
                  : ehFerro
                    ? 'Forja de Ferro (Alta Temperatura)'
                    : 'Forja de Cobre (Média Temperatura)'}
              </h2>
              <p className="text-xs text-slate-400">
                {ehFornoProf
                  ? 'Queima tijolos de argila com mais eficiência que o forno simples e produz carvão vegetal a partir de madeira.'
                  : ehCulinaria
                  ? 'Prepare sopas e receitas: Sopa de Cogumelo Roxa = tigela de madeira + cogumelo + amora roxa.'
                  : ehMesa
                  ? 'Fabrique bolsas e mochilas maiores (expandem espaços e carga), flechas, arcos e equipamentos de couro.'
                  : ehFerro
                    ? 'Funde minério de ferro, prata e ouro com carvão e forja equipamentos de ferro (Tier 3).'
                    : 'Funde minério de cobre e prata e forja ferramentas de cobre (Tier 2).'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
            aria-label="Fechar forja"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!ehMesa && (
          <>
        {/* Status do martelo obrigatório para forjar itens */}
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
            defMartelo
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-400/40 bg-rose-500/12 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {defMartelo ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            )}
            <span>
              {defMartelo ? (
                <>
                  <strong>Martelo disponível:</strong> {defMartelo.nome} — pronto para forjar armas e ferramentas.
                </>
              ) : (
                <>
                  <strong>Martelo ausente:</strong> fundição de barras funciona normalmente, mas forjar ferramentas/armas exige um martelo na mochila ou equipado.
                </>
              )}
            </span>
          </div>
          {defMartelo && <IconeItem itemId={defMartelo.id} className="h-8 w-8 shrink-0" />}
        </div>

        {/* Abas Fundição vs Forjar */}
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setAba('fundicao');
              setMensagem(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition ${
              aba === 'fundicao'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Fundir Barras
          </button>
          <button
            type="button"
            onClick={() => {
              setAba('forja');
              setMensagem(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition ${
              aba === 'forja'
                ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Hammer className="h-3.5 w-3.5" />
            Forjar Equipamentos (requer martelo)
          </button>
        </div>

          </>
        )}

        {mensagem && (
          <div
            className={`mb-3 rounded-lg border px-3 py-2 text-xs ${
              mensagem.erro
                ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {mensagem.texto}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {receitas.map((rec) => {
            const defRes = CATALOGO_ITENS[rec.resultadoId];
            const check = podeFabricarNaForja(inventario, rec);
            return (
              <div
                key={rec.id}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/12 bg-[#121c26]/95 p-3"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#0b1219]">
                    <IconeItem itemId={rec.resultadoId} className="h-11 w-11" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {defRes.nome}
                      </span>
                      {rec.resultadoQtd > 1 && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          ×{rec.resultadoQtd} un.
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{rec.nota}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {rec.ingredientes.map((ing) => {
                        const tem = contarItemNaMochila(inventario, ing.itemId);
                        const okIng = tem >= ing.quantidade;
                        return (
                          <span
                            key={ing.itemId}
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              okIng
                                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                                : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                            }`}
                          >
                            <IconeItem itemId={ing.itemId} className="h-4 w-4" />
                            {ing.quantidade} un. {CATALOGO_ITENS[ing.itemId].nome} ({tem}/{ing.quantidade})
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!check.ok}
                  onClick={() => {
                    const r = onForjar(rec);
                    setMensagem({
                      texto: r.ok ? `${ehFornoProf ? 'Produzido' : 'Forjado'}: ${rec.resultadoQtd} un. ${defRes.nome}!` : (r.erro ?? 'Não foi possível forjar.'),
                      erro: !r.ok,
                    });
                  }}
                  className={`w-full rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    check.ok
                      ? 'border-[#f4c668]/55 bg-[#f4c668]/20 text-[#f4c668] hover:bg-[#f4c668]/30'
                      : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                  }`}
                >
                  {check.ok ? (ehFornoProf ? 'Queimar' : ehCulinaria ? 'Cozinhar' : ehMesa ? 'Fabricar' : aba === 'fundicao' ? 'Fundir agora' : 'Forjar com martelo') : check.motivo}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import {
  CATALOGO_ITENS,
  contarItemNaMochila,
  type EstadoInventario,
  ehEstacaoPosicionavel,
  type IndiceConstrucao,
  type TipoItemConstrucao,
} from '../jogo/inventarioLogica';
import type { ModoConstrucao } from '../render/construcao';
import { IconeItem } from './IconeItem';

const LABEL_MODO_CONSTRUCAO: Record<ModoConstrucao, string> = {
  parede: 'Parede',
  plano: 'Plano',
  escada: 'Escada',
};

interface BarraAcoesProps {
  inventario: EstadoInventario;
  modoConstrucao: boolean;
  infoConstrucao: {
    ativo: boolean;
    modo: ModoConstrucao;
    ancorado: boolean;
    altura: number;
    comprimento: number;
    custo: number;
  };
  onAlternarArma: () => void;
  onSelecionarConsumivel: (idx: 0 | 1 | 2 | 3) => void;
  onSelecionarConstrucao: (idx: IndiceConstrucao, tipo: TipoItemConstrucao) => void;
}

export function BarraAcoes({
  inventario,
  modoConstrucao,
  infoConstrucao,
  onAlternarArma,
  onSelecionarConsumivel,
  onSelecionarConstrucao,
}: BarraAcoesProps) {
  const barraLimpa = inventario.construcaoBarra.map((id) =>
    id && contarItemNaMochila(inventario, id) > 0 ? id : null,
  );
  const algumEquipado = barraLimpa.some((id) => id !== null);
  const tipoConstrucaoAtivo = barraLimpa[inventario.construcaoAtivaIdx] ?? null;
  const nomeConstrucao = tipoConstrucaoAtivo ? CATALOGO_ITENS[tipoConstrucaoAtivo].nome : '';
  const ehEscadaParede = tipoConstrucaoAtivo === 'escada_madeira_amarrada';
  const ehEstacao = ehEstacaoPosicionavel(tipoConstrucaoAtivo);
  const labelModo = ehEscadaParede ? 'Escada vertical' : LABEL_MODO_CONSTRUCAO[infoConstrucao.modo];
  const qtdDisponivel = tipoConstrucaoAtivo ? contarItemNaMochila(inventario, tipoConstrucaoAtivo) : null;
  const faltaRecurso =
    qtdDisponivel !== null &&
    (ehEscadaParede || ehEstacao
      ? qtdDisponivel < 1
      : infoConstrucao.ancorado && infoConstrucao.custo > qtdDisponivel);

  const textoDim =
    infoConstrucao.modo === 'plano'
      ? `${Math.max(1, infoConstrucao.comprimento)}/5 tiles`
      : infoConstrucao.modo === 'escada'
        ? `${Math.max(1, infoConstrucao.comprimento)} degraus`
        : `${infoConstrucao.altura}×${Math.max(1, infoConstrucao.comprimento)}`;

  return (
    <div className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
      {modoConstrucao && (
        <div
          data-aviso-modo-construcao={algumEquipado ? 'item' : 'vazio'}
          className={`pointer-events-none max-w-[92vw] rounded-md border bg-[#0e161e]/92 px-3 py-1 text-center text-[11px] font-medium shadow-lg ${
            faltaRecurso
              ? 'border-red-400/60 text-red-200'
              : 'border-[#f4c668]/45 text-[#f4c668]'
          }`}
        >
          {!algumEquipado || !tipoConstrucaoAtivo ? (
            <>
              Modo construção · nenhum item equipado{' '}
              <span className="text-slate-300">
                (Equipe um tijolo, bancada ou item de construção no inventário para posicionar aqui. · C sair)
              </span>
            </>
          ) : ehEstacao ? (
            <>
              Posicionar · {nomeConstrucao}
              <span className={faltaRecurso ? ' font-bold text-red-300' : ' text-emerald-200'}>
                {' '}
                · Qtd: {qtdDisponivel ?? 0}
              </span>{' '}
              <span className="text-slate-300">
                (1–5 escolher · 3 trocar · Mire no local · Clique posicionar · C sair)
              </span>
            </>
          ) : ehEscadaParede ? (
            <>
              {labelModo} · {nomeConstrucao}
              <span className={faltaRecurso ? ' font-bold text-red-300' : ' text-emerald-200'}>
                {' '}
                · Qtd: {qtdDisponivel ?? 0}
              </span>{' '}
              <span className="text-slate-300">
                (1–5 escolher · 3 trocar · Mire na parede · Clique fixar/empilhar · C sair)
              </span>
            </>
          ) : (
            <>
              {labelModo} · {nomeConstrucao} · {textoDim}
              <span className={faltaRecurso ? ' font-bold text-red-300' : ' text-emerald-200'}>
                {' '}
                · Qtd: {qtdDisponivel ?? 0}
                {infoConstrucao.ancorado && infoConstrucao.custo > 0 ? ` · Custo: ${infoConstrucao.custo}` : ''}
              </span>{' '}
              <span className="text-slate-300">
                (V modo · T altura · 1–5 escolher · 3 trocar ·{' '}
                {infoConstrucao.ancorado ? 'Mover/olhar · Clique confirmar' : 'Clique ancorar'} · C
                sair)
              </span>
            </>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 rounded-xl border border-slate-200/15 bg-[#0e161e]/88 px-2.5 py-2 shadow-2xl">
        {/* Grupo 1: Equipamento A e B (tecla 1) */}
        <div className="flex items-center gap-1.5" aria-label="Equipamento A e B">
          {([0, 1] as const).map((idx) => {
            const itemId = inventario.armasAB[idx];
            const ativo = !modoConstrucao && inventario.armaAtivaIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={onAlternarArma}
                title={`Arma ${idx === 0 ? 'A' : 'B'} (Tecla 1)`}
                className={`relative flex h-12 w-12 items-center justify-center rounded-lg border transition ${
                  ativo
                    ? 'border-[#f4c668] bg-[#223142] shadow-[0_0_10px_rgba(244,198,104,0.28)]'
                    : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30'
                }`}
              >
                {itemId ? (
                  <>
                    <IconeItem itemId={itemId} className="h-7 w-7" />
                    {CATALOGO_ITENS[itemId].durabilidadeMax && (
                      <div className="absolute inset-x-1 bottom-0.5 h-1 overflow-hidden rounded-full bg-black/75">
                        <div
                          className="h-full bg-emerald-400"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(
                                100,
                                ((inventario.armasABDur[idx] ??
                                  CATALOGO_ITENS[itemId].durabilidadeMax!) /
                                  CATALOGO_ITENS[itemId].durabilidadeMax!) *
                                  100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-xs font-bold text-slate-500">
                    {idx === 0 ? 'A' : 'B'}
                  </span>
                )}
                <span className="absolute left-1 top-0.5 text-[9px] font-bold text-slate-300">
                  {idx === 0 ? 'A' : 'B'}
                </span>
                {idx === 0 && (
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-semibold text-slate-400">
                    1
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pequeno vão entre equipamentos e consumíveis */}
        <div className="h-8 w-px bg-white/15" aria-hidden="true" />

        {/* Grupo 2: 4 slots de consumíveis (tecla 2 alterna, E usa) */}
        <div className="flex items-center gap-1.5" aria-label="Consumíveis">
          {([0, 1, 2, 3] as const).map((idx) => {
            const itemId = inventario.consumiveisBarra[idx];
            const qtd = contarItemNaMochila(inventario, itemId);
            const ativo = !modoConstrucao && inventario.consumivelAtivoIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelecionarConsumivel(idx)}
                title={
                  itemId
                    ? `${CATALOGO_ITENS[itemId].nome} (Tecla 2 alterna · E usa)`
                    : 'Slot de consumível vazio (Tecla 2)'
                }
                className={`relative flex h-12 w-12 items-center justify-center rounded-lg border transition ${
                  ativo
                    ? 'border-emerald-300 bg-[#1a2c2b] shadow-[0_0_10px_rgba(110,231,183,0.22)]'
                    : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30'
                }`}
              >
                {itemId && qtd > 0 && (
                  <>
                    <IconeItem itemId={itemId} className="h-7 w-7" />
                    <span className="absolute right-1 top-0.5 text-[10px] font-bold text-[#f4c668]">
                      {qtd}
                    </span>
                  </>
                )}
                {idx === 0 && (
                  <span className="absolute bottom-0.5 left-1 text-[8px] font-semibold text-slate-400">
                    2
                  </span>
                )}
                {ativo && (
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-bold text-emerald-300">
                    E
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Pequeno vão entre consumíveis e construção */}
        <div className="h-8 w-px bg-white/15" aria-hidden="true" />

        {/* Grupo 3: 5 atalhos de construção (só itens equipados no inventário; C abre o modo construção) */}
        <div className="flex items-center gap-1.5" aria-label="Construção" data-atalhos-construcao="equipados">
          {([0, 1, 2, 3, 4] as const).map((idx) => {
            const tipo = barraLimpa[idx];
            const ativo = modoConstrucao && !!tipo && inventario.construcaoAtivaIdx === idx;
            const qtd = tipo ? contarItemNaMochila(inventario, tipo) : 0;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (tipo) onSelecionarConstrucao(idx, tipo);
                }}
                title={
                  tipo
                    ? `${CATALOGO_ITENS[tipo].nome} ×${qtd} (C abre o modo construção · ${idx + 1} escolhe no modo construção)`
                    : `Atalho de construção ${idx + 1} vazio: equipe um tijolo, bancada ou item de construção no inventário`
                }
                className={`relative flex h-12 w-12 items-center justify-center rounded-lg border transition ${
                  ativo
                    ? 'border-[#f4c668] bg-[#2a2217] shadow-[0_0_10px_rgba(244,198,104,0.3)]'
                    : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30'
                }`}
              >
                {tipo ? (
                  <>
                    <IconeItem itemId={tipo} className="h-7 w-7" />
                    <span className="absolute right-1 top-0.5 text-[10px] font-bold text-[#f4c668]">{qtd}</span>
                  </>
                ) : (
                  <span className="text-[10px] text-slate-600">{idx + 1}</span>
                )}
                {idx === 0 && (
                  <span className="absolute bottom-0.5 left-1 text-[8px] font-semibold text-slate-400">
                    C
                  </span>
                )}
                {ativo && (
                  <span className="absolute bottom-0.5 right-1 text-[8px] font-bold text-[#f4c668]">
                    {idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

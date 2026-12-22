import { useState } from 'react';
import { Hammer, Shield, X } from 'lucide-react';
import {
  CATALOGO_ITENS,
  LABEL_APLICACAO,
  LABEL_CATEGORIA_ECONOMIA,
  SUBABAS_CRIACAO,
  contarItemNaMochila,
  receitasCriacaoDaSubAba,
  type SubAbaCriacao,
  podeFabricarReceita,
  type AtributosJogador,
  type EstadoInventario,
  type ReceitaFabricacao,
  type SlotEquipamentoId,
  ehItemPosicionavelConstrucao,
  type IndiceConstrucao,
} from '../jogo/inventarioLogica';
import { IconeItem } from './IconeItem';
import { PreviaPersonagem3D } from './PreviaPersonagem3D';

interface MenuInventarioProps {
  inventario: EstadoInventario;
  atributos: AtributosJogador;
  energiaAtual: number;
  onFechar: () => void;
  onUsarItemSlot: (slotIdx: number) => void;
  onEquiparSlot: (slotIdx: number) => void;
  onDesequipar: (slotEquip: SlotEquipamentoId) => void;
  onDescartarSlot: (slotIdx: number) => void;
  onCriarItem: (receita: ReceitaFabricacao) => { ok: boolean; erro?: string };
  /** "Equipar na construção": envia o item posicionável para um atalho do modo construção (tecla C). */
  onEquiparConstrucaoSlot: (slotIdx: number) => void;
  onDesequiparConstrucao?: (idx: IndiceConstrucao) => void;
  onEquiparConsumivelSlot?: (slotIdx: number) => void;
  onDesequiparConsumivel?: (idx: 0 | 1 | 2 | 3) => void;
  /** Tocha Improvisada na mão esquerda (slot próprio). */
  tochaMaoEsquerda?: { equipada: boolean; acesa: boolean; restanteSeg: number };
  onAlternarTocha?: () => void;
}

interface SlotEquipProps {
  label: string;
  slotId: SlotEquipamentoId;
  itemId: EstadoInventario['equipados'][SlotEquipamentoId];
  onDesequipar: (slotId: SlotEquipamentoId) => void;
}

function SlotEquip({ label, slotId, itemId, onDesequipar }: SlotEquipProps) {
  const def = itemId ? CATALOGO_ITENS[itemId] : null;
  return (
    <button
      type="button"
      onClick={() => {
        if (itemId) onDesequipar(slotId);
      }}
      title={def ? `${def.nome} (clique para desequipar)` : label}
      className={`group relative flex h-[72px] w-[72px] flex-col items-center justify-center rounded-xl border transition ${
        def
          ? 'border-[#f4c668]/55 bg-[#1b2733] hover:border-[#f4c668]'
          : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30'
      }`}
    >
      {def ? (
        <IconeItem itemId={def.id} className="h-12 w-12" />
      ) : (
        <span className="text-[9px] font-medium uppercase tracking-wide text-slate-400">
          {label}
        </span>
      )}
      {def && (
        <span className="absolute -bottom-1.5 rounded bg-[#0e161e] px-1 text-[8px] font-semibold uppercase tracking-wide text-[#f4c668]">
          {label}
        </span>
      )}
    </button>
  );
}

export function MenuInventario({
  inventario,
  atributos,
  energiaAtual,
  onFechar,
  onUsarItemSlot,
  onEquiparSlot,
  onDesequipar,
  onDescartarSlot,
  onCriarItem,
  onEquiparConstrucaoSlot,
  onDesequiparConstrucao,
  onEquiparConsumivelSlot,
  onDesequiparConsumivel,
  tochaMaoEsquerda,
  onAlternarTocha,
}: MenuInventarioProps) {
  const [slotSel, setSlotSel] = useState<number>(0);
  const [slotHover, setSlotHover] = useState<number | null>(null);
  const [abaEsquerda, setAbaEsquerda] = useState<'equipamentos' | 'criar'>('equipamentos');
  const [subAbaCriacao, setSubAbaCriacao] = useState<SubAbaCriacao>('equipamentos');
  const [msgCraft, setMsgCraft] = useState<{ texto: string; erro: boolean } | null>(null);

  const idxDetalhe = slotHover !== null && inventario.mochila[slotHover] ? slotHover : slotSel;
  const slotAtivo = inventario.mochila[idxDetalhe] ?? null;
  const defAtiva = slotAtivo ? CATALOGO_ITENS[slotAtivo.itemId] : null;
  const estaminaExibida = Math.min(Math.round(energiaAtual), atributos.estaminaMax);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 px-4"
      onContextMenu={(e) => {
        e.preventDefault();
        onFechar();
      }}
    >
      <div data-janela-inventario="tamanho-maximo-fixo" className="flex h-[min(92vh,760px)] w-[min(97vw,1280px)] max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-slate-200/15 bg-[#0e161e]/96 p-4 sm:p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4c668]">
              Inventário &amp; Equipamento
            </h2>
            <p className="text-[11px] text-slate-400">
              Pressione <span className="font-semibold text-slate-200">Q</span>,{' '}
              <span className="font-semibold text-slate-200">Botão direito</span> ou{' '}
              <span className="font-semibold text-slate-200">Esc</span> para fechar
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMsgCraft(null);
                setAbaEsquerda((a) => (a === 'criar' ? 'equipamentos' : 'criar'));
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                abaEsquerda === 'criar'
                  ? 'border-[#f4c668] bg-[#f4c668]/25 text-[#f4c668]'
                  : 'border-[#f4c668]/45 bg-[#f4c668]/12 text-[#f4c668] hover:bg-[#f4c668]/22'
              }`}
            >
              {abaEsquerda === 'criar' ? (
                <>
                  <Shield className="h-3.5 w-3.5" />
                  Equipamentos
                </>
              ) : (
                <>
                  <Hammer className="h-3.5 w-3.5" />
                  Criar item
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar inventário"
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:border-[#f4c668]/50 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="scroll-fino grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto md:grid-cols-[1.3fr_1fr] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
          {/* LADO ESQUERDO: Aba de equipamentos do personagem OU lista de fabricação manual */}
          <div
            data-painel-esquerdo={abaEsquerda}
            className={`flex min-h-0 flex-col gap-3 rounded-lg border border-white/10 bg-[#121c26]/90 p-3.5 ${
              'overflow-hidden max-md:overflow-y-auto'
            }`}
          >
            {abaEsquerda === 'equipamentos' ? (
            <div data-aba-equipamentos="sem-rolagem" className="grid h-full min-h-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(250px,0.9fr)]">
            <div className="relative flex min-h-0 flex-col items-center justify-center rounded-lg border border-white/10 bg-[radial-gradient(circle_at_50%_40%,#24374a_0%,#0f1821_75%)] px-3 py-3">
              {/* Topo: Elmo sobre a cabeça e Adorno ao lado */}
              <div className="mb-2 flex items-center gap-3 pl-16">
                <SlotEquip
                  label="Elmo"
                  slotId="elmo"
                  itemId={inventario.equipados.elmo}
                  onDesequipar={onDesequipar}
                />
                <SlotEquip
                  label="Adorno"
                  slotId="adorno"
                  itemId={inventario.equipados.adorno}
                  onDesequipar={onDesequipar}
                />
              </div>

              {/* Meio: Armadura/Botas à esquerda, Personagem 3D ao centro, Arma/Escudo/Mochila à direita */}
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex flex-col gap-3">
                  <SlotEquip
                    label="Armadura"
                    slotId="armadura"
                    itemId={inventario.equipados.armadura}
                    onDesequipar={onDesequipar}
                  />
                  <SlotEquip
                    label="Botas"
                    slotId="botas"
                    itemId={inventario.equipados.botas}
                    onDesequipar={onDesequipar}
                  />
                </div>

                <PreviaPersonagem3D equipados={inventario.equipados} />

                <div className="flex flex-col gap-2.5">
                  <SlotEquip
                    label="Arma"
                    slotId="arma"
                    itemId={inventario.equipados.arma}
                    onDesequipar={onDesequipar}
                  />
                  <SlotEquip
                    label="Escudo"
                    slotId="escudo"
                    itemId={inventario.equipados.escudo}
                    onDesequipar={onDesequipar}
                  />
                  <SlotEquip
                    label="Mochila"
                    slotId="mochila"
                    itemId={inventario.equipados.mochila}
                    onDesequipar={onDesequipar}
                  />
                </div>
              </div>
            </div>

            <div className="flex min-h-0 flex-col gap-2">
              {/* 4 slots de consumíveis (botão Equipar em qualquer consumível) */}
              <div className="rounded-lg border border-emerald-300/20 bg-[#0b1219]/80 px-3 py-2">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-200/80">
                  Consumíveis (Tecla 2 alterna · E usa)
                </div>
                <div className="flex items-center gap-2">
                  {([0, 1, 2, 3] as const).map((ci) => {
                    const cid = inventario.consumiveisBarra[ci];
                    const cdef = cid ? CATALOGO_ITENS[cid] : null;
                    const cqtd = cid ? contarItemNaMochila(inventario, cid) : 0;
                    return (
                      <button
                        key={ci}
                        type="button"
                        onClick={() => {
                          if (cid && onDesequiparConsumivel) onDesequiparConsumivel(ci);
                        }}
                        title={
                          cdef
                            ? `${cdef.nome} (clique para tirar do slot)`
                            : `Slot de consumível ${ci + 1} vazio`
                        }
                        className={`relative flex h-11 w-11 items-center justify-center rounded-lg border transition ${
                          inventario.consumivelAtivoIdx === ci && cdef
                            ? 'border-emerald-300 bg-[#1a2c2b]'
                            : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30'
                        }`}
                      >
                        {cdef ? (
                          <>
                            <IconeItem itemId={cdef.id} className="h-7 w-7" />
                            <span className="absolute right-0.5 top-0 text-[9px] font-bold text-[#f4c668]">{cqtd}</span>
                          </>
                        ) : (
                          <span className="text-[9px] text-slate-500">{ci + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mão esquerda: Tocha Improvisada (slot próprio, independente da arma da mão direita) */}
              <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-orange-300/25 bg-[#0b1219]/80 px-3 py-2">
                <button
                  type="button"
                  onClick={() => {
                    if (tochaMaoEsquerda?.equipada && onAlternarTocha) onAlternarTocha();
                  }}
                  title={
                    tochaMaoEsquerda?.equipada
                      ? 'Tocha Improvisada na mão esquerda (clique para apagar/acender · Tecla F)'
                      : 'Mão esquerda vazia: selecione uma Tocha Improvisada na mochila e clique em Equipar'
                  }
                  className={
                    'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition ' +
                    (tochaMaoEsquerda?.equipada && tochaMaoEsquerda.acesa
                      ? 'border-orange-300 bg-[#3a2210] shadow-[0_0_10px_rgba(255,150,50,0.45)]'
                      : 'border-white/15 bg-[#0b1219]/85 hover:border-white/30')
                  }
                >
                  {tochaMaoEsquerda?.equipada ? (
                    <IconeItem itemId="tocha_improvisada" className="h-7 w-7" />
                  ) : (
                    <span className="text-[9px] text-slate-500">vazia</span>
                  )}
                </button>
                <div className="min-w-0 text-[10px] leading-snug">
                  <div className="font-semibold uppercase tracking-wide text-orange-200/85">Mão esquerda · Tocha</div>
                  {tochaMaoEsquerda?.equipada ? (
                    <div className="text-slate-300">
                      {tochaMaoEsquerda.acesa ? 'Acesa' : 'Apagada'} ·{' '}
                      <span className="tabular-nums font-semibold text-orange-200">
                        {Math.floor(Math.max(0, Math.ceil(tochaMaoEsquerda.restanteSeg)) / 60)}:
                        {(Math.max(0, Math.ceil(tochaMaoEsquerda.restanteSeg)) % 60).toString().padStart(2, '0')}
                      </span>{' '}
                      restantes (clique na tocha ou tecla F para apagar/acender)
                    </div>
                  ) : (
                    <div className="text-slate-400">Equipe uma Tocha Improvisada para iluminar por 5:00.</div>
                  )}
                </div>
              </div>

              {/* Atalhos do modo construção (tecla C): só itens equipados pelo jogador */}
              <div className="mt-2 rounded-lg border border-amber-300/25 bg-[#0b1219]/80 px-3 py-2" data-atalhos-construcao-inventario="true">
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200/85">
                  Construção (Tecla C posiciona)
                </div>
                <div className="flex items-center gap-2">
                  {([0, 1, 2, 3, 4] as const).map((ci) => {
                    const cid = inventario.construcaoBarra[ci];
                    const cdef = cid && contarItemNaMochila(inventario, cid) > 0 ? CATALOGO_ITENS[cid] : null;
                    const cqtd = cid ? contarItemNaMochila(inventario, cid) : 0;
                    return (
                      <button
                        key={ci}
                        type="button"
                        onClick={() => {
                          if (cdef && onDesequiparConstrucao) onDesequiparConstrucao(ci);
                        }}
                        title={
                          cdef
                            ? `${cdef.nome} ×${cqtd} (clique para tirar do atalho de construção)`
                            : `Atalho de construção ${ci + 1} vazio`
                        }
                        className={`relative flex h-11 w-11 items-center justify-center rounded-lg border transition ${
                          cdef ? 'border-amber-300/40 bg-[#1f1a12] hover:border-amber-300/70' : 'border-white/15 bg-[#0b1219]/85'
                        }`}
                      >
                        {cdef ? (
                          <>
                            <IconeItem itemId={cdef.id} className="h-7 w-7" />
                            <span className="absolute right-0.5 top-0 text-[9px] font-bold text-[#f4c668]">{cqtd}</span>
                          </>
                        ) : (
                          <span className="text-[9px] text-slate-500">{ci + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 text-[10px] leading-snug text-slate-400">
                  Selecione um tijolo, escada, bancada, forja ou forno na mochila e clique em "Equipar na construção".
                </div>
              </div>

            {/* Resumo dos atributos do jogador */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border border-white/10 bg-[#0b1219]/90 px-3 py-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Vida total</span>
                <span className="font-semibold text-rose-300">
                  {atributos.vidaTotal}/{atributos.vidaMax}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Dano</span>
                <span className="font-semibold text-amber-200">
                  {atributos.dano} {atributos.dano === 1 ? '(soco)' : 'dps'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Estamina</span>
                <span className="font-semibold text-emerald-300">
                  {estaminaExibida}/{atributos.estaminaMax}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Proteção</span>
                <span className="font-semibold text-sky-300">{atributos.protecao}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Fome</span>
                <span className="font-semibold text-slate-200">{atributos.fome}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Sono</span>
                <span className="font-semibold text-slate-200">{atributos.sono}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Carga</span>
                <span
                  className={`font-semibold ${
                    atributos.cargaAtual > atributos.cargaMax
                      ? 'text-red-400'
                      : 'text-slate-100'
                  }`}
                >
                  {atributos.cargaAtual.toFixed(1)}/{atributos.cargaMax}kg
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Mochila</span>
                <span className="font-semibold text-slate-100">
                  {atributos.slotsUsados}/{atributos.slotsMax}
                </span>
              </div>
            </div>
            </div>
            </div>
            ) : (
            <div className="flex h-full flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#f4c668]">
                    Fabricação manual
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Não precisa de mesa nem fornalha
                  </p>
                </div>
                {msgCraft && (
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                      msgCraft.erro
                        ? 'bg-red-500/20 text-red-200'
                        : 'bg-emerald-500/20 text-emerald-200'
                    }`}
                  >
                    {msgCraft.texto}
                  </span>
                )}
              </div>

              {/* Sub-abas da Criação: Equipamentos · Construção · Fabricação */}
              <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Categorias de criação">
                {SUBABAS_CRIACAO.map((sub) => {
                  const ativa = subAbaCriacao === sub.id;
                  const qtd = receitasCriacaoDaSubAba(sub.id).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={ativa}
                      onClick={() => {
                        setSubAbaCriacao(sub.id);
                        setMsgCraft(null);
                      }}
                      className={'rounded-md border px-2 py-1.5 text-[11px] font-semibold transition ' + (
                        ativa
                          ? 'border-[#f4c668] bg-[#f4c668]/22 text-[#f4c668]'
                          : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                      )}
                    >
                      {sub.label}
                      <span className="ml-1 text-[9px] font-normal text-slate-400">({qtd})</span>
                    </button>
                  );
                })}
              </div>

              <div data-lista-criacao="6-por-vez" className="scroll-fino grid min-h-0 auto-rows-min grid-cols-1 content-start gap-1 overflow-y-auto pr-1 md:flex-1 md:grid-cols-2">
                {receitasCriacaoDaSubAba(subAbaCriacao).map((receita) => {
                  const def = CATALOGO_ITENS[receita.resultadoId];
                  const status = podeFabricarReceita(inventario, receita, 1);
                  return (
                    <div
                      key={receita.id}
                      className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-[#0b1219]/90 px-1.5 py-0.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-[#16222e]">
                          <IconeItem itemId={def.id} className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[11px] leading-tight font-semibold text-slate-100">
                            {def.nome}
                          </div>
                          {receita.nota && (
                            <div className="truncate text-[9px] leading-tight text-slate-400" title={receita.nota}>
                              {receita.nota}
                            </div>
                          )}
                          <div className="mt-0.5 flex flex-wrap gap-0.5">
                            {receita.ingredientes.map((ing) => {
                              const ingDef = CATALOGO_ITENS[ing.itemId];
                              const tem = contarItemNaMochila(inventario, ing.itemId);
                              const ok = tem >= ing.quantidade;
                              return (
                                <span
                                  key={ing.itemId}
                                  className={`rounded border px-1 py-0 text-[9px] leading-[13px] font-medium ${
                                    ok
                                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                                      : 'border-red-400/30 bg-red-500/10 text-red-200'
                                  }`}
                                >
                                  {ing.quantidade} un. {ingDef.nome} ({tem}/{ing.quantidade})
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!status.pode}
                        onClick={() => {
                          const res = onCriarItem(receita);
                          if (res.ok) {
                            setMsgCraft({ texto: `Criado: ${def.nome}`, erro: false });
                          } else {
                            setMsgCraft({ texto: res.erro ?? 'Sem recursos', erro: true });
                          }
                        }}
                        title={status.pode ? `Criar ${def.nome}` : status.motivo}
                        className={`shrink-0 rounded-md border px-3 py-1.5 text-[11px] font-semibold transition ${
                          status.pode
                            ? 'border-[#f4c668]/55 bg-[#f4c668]/20 text-[#f4c668] hover:bg-[#f4c668]/30'
                            : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                        }`}
                      >
                        Criar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          {/* LADO DIREITO: Mochila simples com 10 slots (2 linhas × 5 colunas) */}
          <div className="flex min-h-0 flex-col justify-between gap-3 rounded-lg border border-white/10 bg-[#121c26]/90 p-3.5">
            <div className="min-h-0 md:flex-1 md:overflow-hidden">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wide text-slate-200">
                  Mochila simples
                </span>
                <span className="text-slate-400">
                  {atributos.cargaAtual.toFixed(1)} / {atributos.cargaMax} kg
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {inventario.mochila.map((slot, idx) => {
                  const def = slot ? CATALOGO_ITENS[slot.itemId] : null;
                  const pesoSlot = slot && def ? def.peso * slot.quantidade : 0;
                  const selecionado = slotSel === idx;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlotSel(idx)}
                      onMouseEnter={() => setSlotHover(idx)}
                      onMouseLeave={() => setSlotHover(null)}
                      onDoubleClick={() => {
                        if (!def) return;
                        if (def.categoria === 'consumivel') onUsarItemSlot(idx);
                        else if (def.categoria === 'equipamento') onEquiparSlot(idx);
                      }}
                      className={`relative flex min-h-[68px] aspect-square flex-col items-center justify-center rounded-xl border p-1 transition ${
                        selecionado
                          ? 'border-[#f4c668] bg-[#223142]'
                          : def
                            ? 'border-white/20 bg-[#0d161f] hover:border-white/40'
                            : 'border-white/10 bg-[#091017]/80 hover:border-white/20'
                      }`}
                    >
                      {slot && def && (
                        <>
                          <IconeItem itemId={def.id} className="h-12 w-12" />
                          <span className="absolute right-1.5 top-1 rounded bg-black/65 px-1 text-[11px] font-bold leading-tight text-[#f4c668]">
                            {slot.quantidade}
                          </span>
                          {def.tierFerramenta && (
                            <span className="absolute left-1 top-1 rounded bg-sky-900/80 px-1 text-[9px] font-bold text-sky-200">
                              T{def.tierFerramenta}
                            </span>
                          )}
                          <span className="absolute bottom-1 left-1 text-[8px] font-medium text-slate-400">
                            {pesoSlot.toFixed(1)}kg
                          </span>
                          {def.durabilidadeMax && (
                            <div className="absolute inset-x-1 bottom-0.5 h-1 overflow-hidden rounded-full bg-black/75">
                              <div
                                className="h-full bg-emerald-400"
                                style={{
                                  width: `${Math.max(
                                    0,
                                    Math.min(
                                      100,
                                      ((slot.durabilidade ?? def.durabilidadeMax) /
                                        def.durabilidadeMax) *
                                        100,
                                    ),
                                  )}%`,
                                }}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2.5 text-[10px] text-slate-400">
                Limite por slot: consumível 20 · recurso 99 · equipamento 1
              </p>
            </div>

            {/* Painel de detalhes do slot selecionado: altura FIXA com rolagem interna (nunca expande a janela) */}
            <div data-card-detalhes="altura-fixa" className="scroll-fino h-[210px] shrink-0 overflow-y-auto rounded-lg border border-white/10 bg-[#0b1219]/90 p-3">
              {slotAtivo && defAtiva ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#f4c668]/30 bg-[#16222e]">
                        <IconeItem itemId={defAtiva.id} className="h-14 w-14" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-base font-semibold text-slate-100">
                            {defAtiva.nome}
                          </span>
                          <span className="rounded border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                            {LABEL_CATEGORIA_ECONOMIA[defAtiva.categoriaEconomia]}
                          </span>
                          <span className="rounded border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            Valor: {defAtiva.valorBase}
                          </span>
                          {defAtiva.tierFerramenta && (
                            <span className="rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                              Tier {defAtiva.tierFerramenta} · Coleta ×{defAtiva.multiplicadorColeta ?? defAtiva.tierFerramenta}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {slotAtivo.quantidade}/{defAtiva.maxStack} ·{' '}
                          {(defAtiva.peso * slotAtivo.quantidade).toFixed(1)} kg total (
                          {defAtiva.peso.toFixed(1)} kg un.)
                          {defAtiva.durabilidadeMax && (
                            <>
                              {' '}
                              · Dur.{' '}
                              <span className="font-semibold text-emerald-300">
                                {slotAtivo.durabilidade ?? defAtiva.durabilidadeMax}/
                                {defAtiva.durabilidadeMax}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {defAtiva.descricao}
                  </p>
                  {defAtiva.aplicacoes && defAtiva.aplicacoes.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {defAtiva.aplicacoes.map((ap) => (
                        <span
                          key={ap.tipo}
                          className="rounded border border-[#f4c668]/35 bg-[#f4c668]/10 px-1.5 py-0.5 text-[9px] font-medium text-[#f4c668]"
                        >
                          {LABEL_APLICACAO[ap.tipo]}: nv. {ap.nivel}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {defAtiva.categoria === 'consumivel' && onEquiparConsumivelSlot && (
                      <button
                        type="button"
                        onClick={() => onEquiparConsumivelSlot(slotSel)}
                        title="Equipar em um dos 4 slots de consumíveis (Tecla 2 alterna · E usa)"
                        className="rounded-md border border-emerald-300/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30"
                      >
                        {inventario.consumiveisBarra.includes(defAtiva.id) ? 'Equipado ✓' : 'Equipar'}
                      </button>
                    )}
                    {defAtiva.categoria === 'consumivel' && (
                      <button
                        type="button"
                        onClick={() => onUsarItemSlot(slotSel)}
                        className="rounded-md border border-[#f4c668]/50 bg-[#f4c668]/20 px-3 py-1.5 text-xs font-semibold text-[#f4c668] transition hover:bg-[#f4c668]/30"
                      >
                        Usar
                      </button>
                    )}
                    {defAtiva.categoria === 'equipamento' && (
                      <button
                        type="button"
                        onClick={() => onEquiparSlot(slotSel)}
                        className="rounded-md border border-sky-300/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/30"
                      >
                        {defAtiva.id === 'tocha_improvisada' ? 'Equipar na mão esquerda' : 'Equipar'}
                      </button>
                    )}
                    {ehItemPosicionavelConstrucao(defAtiva.id) && (
                      <button
                        type="button"
                        onClick={() => onEquiparConstrucaoSlot(idxDetalhe)}
                        title="Equipar no atalho de construção. Depois aperte C para abrir o modo construção e posicionar no mundo."
                        className="rounded-md border border-amber-300/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30"
                      >
                        {inventario.construcaoBarra.includes(defAtiva.id)
                          ? 'Equipado na construção ✓'
                          : 'Equipar na construção'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDescartarSlot(slotSel)}
                      className="rounded-md border border-red-400/35 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-5 text-center text-xs text-slate-500">
                  Slot vazio
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

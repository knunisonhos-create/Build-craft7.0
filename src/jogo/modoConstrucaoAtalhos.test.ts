import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ITENS_POSICIONAVEIS_CONSTRUCAO,
  RECEITAS_MANUAIS,
  adicionarItemNaMochila,
  contarItemNaMochila,
  criarEstadoInventarioInicial,
  desequiparConstrucao,
  descartarSlotMochila,
  ehEstacaoPosicionavel,
  ehItemPosicionavelConstrucao,
  equiparConstrucaoDaMochila,
  limparAtalhosConstrucaoSemEstoque,
  obterItemConstrucaoAtivo,
  proximoAtalhoConstrucao,
  removerItemDaMochila,
  selecionarAtalhoConstrucao,
  type EstadoInventario,
  type TipoItemId,
} from './inventarioLogica';

function invCom(itens: Array<[TipoItemId, number]>): EstadoInventario {
  let inv = criarEstadoInventarioInicial();
  for (const [id, q] of itens) inv = adicionarItemNaMochila(inv, id, q).inv;
  return inv;
}
const idxDe = (inv: EstadoInventario, id: TipoItemId) => inv.mochila.findIndex((s) => s?.itemId === id);
const ler = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('modo construção começa vazio: nenhum tijolo infinito e nenhum tijolo de barro zerado', () => {
  const inv = criarEstadoInventarioInicial();
  assert.deepEqual(inv.construcaoBarra, [null, null, null, null, null]);
  assert.equal(obterItemConstrucaoAtivo(inv), null);
  const barra = ler('../ui/BarraAcoes.tsx');
  assert.ok(!barra.includes("tipo === 'tijolo_argila' || tipo === 'escada_madeira_amarrada'"), 'contagem só para alguns tipos (resto infinito)');
  assert.match(barra, /nenhum item equipado/);
});

test('equipar e desequipar itens posicionáveis nos atalhos de construção', () => {
  const itens: TipoItemId[] = [
    'mesa_artesanato',
    'forno_tijolos_profissional',
    'bancada_culinaria',
    'escada_madeira_amarrada',
    'tijolo_argila',
  ];
  let inv = invCom(itens.map((id) => [id, 2] as [TipoItemId, number]));
  itens.forEach((id, i) => {
    const r = equiparConstrucaoDaMochila(inv, idxDe(inv, id));
    assert.equal(r.ok, true, id);
    assert.equal(r.slot, i, id);
    inv = r.inv;
    // equipar não consome o item da mochila
    assert.equal(contarItemNaMochila(inv, id), 2, id);
  });
  assert.deepEqual(inv.construcaoBarra, itens);
  // repetir seleciona o atalho existente
  const rep = equiparConstrucaoDaMochila(inv, idxDe(inv, 'mesa_artesanato'));
  assert.equal(rep.jaEquipado, true);
  assert.equal(rep.inv.construcaoAtivaIdx, 0);
  // 6º item substitui o atalho ativo
  inv = adicionarItemNaMochila(inv, 'forja_cobre', 1).inv;
  inv = selecionarAtalhoConstrucao(inv, 3);
  const sexto = equiparConstrucaoDaMochila(inv, idxDe(inv, 'forja_cobre'));
  assert.equal(sexto.slot, 3);
  assert.equal(sexto.inv.construcaoBarra[3], 'forja_cobre');
  // desequipar
  const des = desequiparConstrucao(inv, 1);
  assert.equal(des.construcaoBarra[1], null);
  assert.equal(contarItemNaMochila(des, 'forno_tijolos_profissional'), 2);
  // item não posicionável é recusado
  const pao = equiparConstrucaoDaMochila(inv, idxDe(inv, 'pao'));
  assert.equal(pao.ok, false);
});

test('todas as estações, escadas e blocos são posicionáveis; recursos comuns não', () => {
  for (const id of ['mesa_artesanato', 'bancada_culinaria', 'forja_cobre', 'forja_ferro', 'forno_tijolos', 'forno_tijolos_profissional', 'escada_madeira_amarrada', 'tijolo_argila', 'tijolo_barro', 'bloco_pedra', 'tabua_madeira'] as TipoItemId[]) {
    assert.equal(ehItemPosicionavelConstrucao(id), true, id);
  }
  for (const id of ['mesa_artesanato', 'bancada_culinaria', 'forja_cobre', 'forja_ferro', 'forno_tijolos', 'forno_tijolos_profissional'] as TipoItemId[]) {
    assert.equal(ehEstacaoPosicionavel(id), true, id);
  }
  assert.equal(ehEstacaoPosicionavel('tijolo_argila'), false);
  assert.equal(ehItemPosicionavelConstrucao('madeira'), false);
  assert.equal(ITENS_POSICIONAVEIS_CONSTRUCAO.length, 11);
});

test('posicionar consome 1 do inventário (nunca infinito) e limpa o atalho quando chega a 0', () => {
  for (const id of ['mesa_artesanato', 'tijolo_argila', 'tijolo_barro', 'bloco_pedra', 'tabua_madeira', 'escada_madeira_amarrada'] as TipoItemId[]) {
    let inv = invCom([[id, 2]]);
    inv = equiparConstrucaoDaMochila(inv, idxDe(inv, id)).inv;
    inv = removerItemDaMochila(inv, id, 1).inv;
    assert.equal(contarItemNaMochila(inv, id), 1, id);
    assert.ok(inv.construcaoBarra.includes(id as never), `${id} continua equipado com 1`);
    inv = removerItemDaMochila(inv, id, 1).inv;
    assert.equal(contarItemNaMochila(inv, id), 0, id);
    assert.ok(!inv.construcaoBarra.includes(id as never), `${id} sai do atalho ao zerar`);
    assert.equal(obterItemConstrucaoAtivo(inv), null);
    // sem estoque não dá para posicionar de novo
    assert.equal(removerItemDaMochila(inv, id, 1).ok, false);
  }
});

test('descartar o último também tira o item do atalho; ativo pula para outro atalho ocupado', () => {
  let inv = invCom([['tijolo_argila', 1], ['mesa_artesanato', 1]]);
  inv = equiparConstrucaoDaMochila(inv, idxDe(inv, 'tijolo_argila')).inv;
  inv = equiparConstrucaoDaMochila(inv, idxDe(inv, 'mesa_artesanato')).inv;
  inv = selecionarAtalhoConstrucao(inv, 0);
  inv = descartarSlotMochila(inv, idxDe(inv, 'tijolo_argila'));
  assert.equal(inv.construcaoBarra[0], null);
  assert.equal(obterItemConstrucaoAtivo(inv), 'mesa_artesanato');
  assert.equal(proximoAtalhoConstrucao(inv).construcaoAtivaIdx, 1);
  assert.equal(limparAtalhosConstrucaoSemEstoque(inv), inv);
});

test('os 3 blocos antes infinitos agora têm receita normal de fabricação', () => {
  for (const id of ['tijolo_barro', 'bloco_pedra', 'tabua_madeira']) {
    assert.ok(RECEITAS_MANUAIS.some((r) => r.resultadoId === id), id);
  }
  const app = ler('../App.tsx');
  assert.ok(!app.includes("if (tipo !== 'tijolo_argila') return true;"), 'blocos infinitos no App');
  assert.ok(app.includes('onColocarEstacaoConstrucao'));
});

test('menu do inventário não posiciona direto: oferece "Equipar na construção"', () => {
  const menu = ler('../ui/MenuInventario.tsx');
  assert.ok(!menu.includes('no chão'), 'botão de colocar direto ainda existe');
  assert.ok(!menu.includes('onColocarFornoSlot') && !menu.includes('onColocarForjaSlot'));
  assert.match(menu, /Equipar na construção/);
  assert.match(menu, /data-atalhos-construcao-inventario/);
  const app = ler('../App.tsx');
  assert.ok(!app.includes('handleColocarFornoSlot') && !app.includes('handleColocarForjaSlot'));
});

test('inventário: janela fixa e larga, aba Equipamentos sem rolagem e criação com 6+ receitas visíveis', () => {
  const menu = ler('../ui/MenuInventario.tsx');
  assert.match(menu, /data-janela-inventario="tamanho-maximo-fixo"/);
  assert.match(menu, /w-\[min\(97vw,1280px\)\]/);
  assert.match(menu, /data-aba-equipamentos="sem-rolagem"/);
  assert.match(menu, /md:grid-cols-2/);
});

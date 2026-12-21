
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATALOGO_ITENS,
  RECEITAS_MANUAIS,
  adicionarItemNaMochila,
  consumirItemAtivo,
  contarItemNaMochila,
  criarEstadoInventarioInicial,
  fabricarReceitaManual,
  type TipoItemId,
} from './inventarioLogica';
import {
  DANO_ARBUSTO_ESPINHOS,
  RECEITAS_BANCADA_CULINARIA,
  avaliarColetaNodo,
  calcularDropsColetaNodo,
  fabricarNaForja,
  nodoReaparece,
  obterReceitasForja,
} from './recursosForjasLogica';
import {
  COOLDOWN_ESPINHOS_PASSAGEM_MS,
  DANO_ESPINHOS_PASSAGEM,
  DURACAO_BUFF_SOPA_ROXA_SEG,
  ativarBuffSopaRoxa,
  avaliarPassagemArbustoEspinhos,
  avancarBuffSopaRoxa,
  buffSopaRoxaAtivo,
  classificarTrabalhoNodo,
  custoEnergiaComBuffSopaRoxa,
  desequiparConsumivel,
  ehItemConsumivel,
  equiparConsumivelDaMochila,
  formatarTempoBuff,
  listarConsumiveisDoCatalogo,
  BUFF_SOPA_ROXA_INATIVO,
} from './culinariaLogica';
import { temSpritePixelArt } from '../ui/pixelArtSprites';

function invCom(itens: Array<[TipoItemId, number]>) {
  let inv = criarEstadoInventarioInicial();
  inv = { ...inv, mochila: inv.mochila.map(() => null) };
  for (const [id, q] of itens) inv = adicionarItemNaMochila(inv, id, q).inv;
  return inv;
}

test('todo consumível do catálogo pode ser equipado com Equipar em um dos 4 slots de consumíveis', () => {
  const consumiveis = listarConsumiveisDoCatalogo();
  for (const id of ['pao', 'erva_medicinal', 'cogumelo', 'amora_roxa', 'sopa_cogumelo_roxa'] as TipoItemId[]) {
    assert.ok(consumiveis.includes(id), id + ' deveria ser consumível');
  }
  for (const id of consumiveis) {
    assert.ok(ehItemConsumivel(id));
    const inv = invCom([[id, 3]]);
    const idx = inv.mochila.findIndex((s) => s?.itemId === id);
    const base = { ...inv, consumiveisBarra: [null, null, null, null] as typeof inv.consumiveisBarra };
    const res = equiparConsumivelDaMochila(base, idx);
    assert.equal(res.ok, true, id);
    assert.equal(res.slot, 0);
    assert.equal(res.inv.consumiveisBarra[0], id);
    assert.equal(res.inv.consumivelAtivoIdx, 0);
    // o item continua na mochila (o slot guarda a referência)
    assert.equal(contarItemNaMochila(res.inv, id), 3);
    // equipar de novo apenas seleciona o slot existente (empilha visualmente)
    const res2 = equiparConsumivelDaMochila(res.inv, idx);
    assert.equal(res2.jaEquipado, true);
    assert.equal(res2.inv.consumiveisBarra.filter((x) => x === id).length, 1);
    // consumir pelo slot funciona
    const uso = consumirItemAtivo(res.inv, res.inv.consumiveisBarra[0]!);
    assert.equal(uso.consumiu, true, id);
  }
  // não consumíveis não podem ser equipados
  const invPedra = invCom([['pedra', 2]]);
  const ip = invPedra.mochila.findIndex((s) => s?.itemId === 'pedra');
  assert.equal(equiparConsumivelDaMochila(invPedra, ip).ok, false);
});

test('equipar consumíveis preenche slots livres em ordem, substitui quando cheio e permite desequipar', () => {
  let inv = invCom([['pao', 1], ['erva_medicinal', 1], ['cogumelo', 1], ['amora_roxa', 1], ['sopa_cogumelo_roxa', 1]]);
  inv = { ...inv, consumiveisBarra: [null, null, null, null], consumivelAtivoIdx: 0 };
  const ordem: TipoItemId[] = ['pao', 'erva_medicinal', 'cogumelo', 'amora_roxa'];
  ordem.forEach((id, i) => {
    const idx = inv.mochila.findIndex((s) => s?.itemId === id);
    const r = equiparConsumivelDaMochila(inv, idx);
    assert.equal(r.slot, i);
    inv = r.inv;
  });
  assert.deepEqual(inv.consumiveisBarra, ordem);
  const idxSopa = inv.mochila.findIndex((s) => s?.itemId === 'sopa_cogumelo_roxa');
  inv = { ...inv, consumivelAtivoIdx: 2 };
  const cheio = equiparConsumivelDaMochila(inv, idxSopa);
  assert.equal(cheio.substituiu, 'cogumelo');
  assert.equal(cheio.inv.consumiveisBarra[2], 'sopa_cogumelo_roxa');
  const alvo = equiparConsumivelDaMochila(inv, idxSopa, 3);
  assert.equal(alvo.inv.consumiveisBarra[3], 'sopa_cogumelo_roxa');
  assert.equal(alvo.inv.consumivelAtivoIdx, 3);
  const semSlot = desequiparConsumivel(alvo.inv, 0);
  assert.equal(semSlot.consumiveisBarra[0], null);
  assert.equal(contarItemNaMochila(semSlot, 'pao'), 1);
});

test('arbusto com espinhos: dano ao atravessar e ao colher sem foice; com foice rende amora roxa sem dano', () => {
  // atravessar
  const dentro = avaliarPassagemArbustoEspinhos(0.3, 0.6, 5000, -1e9);
  assert.equal(dentro.dano, DANO_ESPINHOS_PASSAGEM);
  assert.ok(dentro.dano > 0);
  const logoDepois = avaliarPassagemArbustoEspinhos(0.3, 0.6, 5000 + 16, dentro.ultimoDanoMs);
  assert.equal(logoDepois.dano, 0, 'não pode causar dano a cada frame');
  const depoisCooldown = avaliarPassagemArbustoEspinhos(0.3, 0.6, 5000 + COOLDOWN_ESPINHOS_PASSAGEM_MS, dentro.ultimoDanoMs);
  assert.equal(depoisCooldown.dano, DANO_ESPINHOS_PASSAGEM);
  assert.equal(avaliarPassagemArbustoEspinhos(1.5, 0.6, 9000, -1e9).dano, 0, 'fora do arbusto não há dano');

  // colher sem foice
  for (const ferr of [null, 'machado_pedra', 'picareta_pedra'] as Array<TipoItemId | null>) {
    const r = avaliarColetaNodo('arbusto_espinhos', ferr);
    assert.equal(r.permitido, false);
    assert.equal(r.danoJogador, DANO_ARBUSTO_ESPINHOS);
    assert.equal(r.danoAoNodo, 0);
  }
  // colher com foice
  const foice = avaliarColetaNodo('arbusto_espinhos', 'foice_pedra');
  assert.equal(foice.permitido, true);
  assert.equal(foice.danoJogador, 0);
  const drops = calcularDropsColetaNodo('arbusto_espinhos', 'foice_pedra');
  assert.ok((drops.find((d) => d.itemId === 'amora_roxa')?.quantidade ?? 0) >= 1);
});

test('cogumelos do mundo são coletáveis com a mão e rendem o item cogumelo', () => {
  const r = avaliarColetaNodo('cogumelo', null);
  assert.equal(r.permitido, true);
  assert.equal(r.danoJogador, 0);
  assert.ok(calcularDropsColetaNodo('cogumelo', null).some((d) => d.itemId === 'cogumelo' && d.quantidade >= 1));
  assert.equal(nodoReaparece('cogumelo'), true);
});

test('fabricar tigela de madeira, odre de couro e bancada culinária; sopa só na bancada culinária', () => {
  for (const id of ['cogumelo', 'amora_roxa', 'tigela_madeira', 'odre_couro', 'bancada_culinaria', 'sopa_cogumelo_roxa'] as TipoItemId[]) {
    const def = CATALOGO_ITENS[id];
    assert.ok(def, id);
    assert.ok(def.categoriaEconomia);
    assert.ok(def.valorBase > 0);
    assert.equal(temSpritePixelArt(id), true, id + ' sem sprite 16x16');
  }
  for (const id of ['tigela_madeira', 'odre_couro', 'bancada_culinaria'] as TipoItemId[]) {
    const receita = RECEITAS_MANUAIS.find((r) => r.resultadoId === id);
    assert.ok(receita, 'receita manual de ' + id);
    let inv = invCom(receita!.ingredientes.map((g) => [g.itemId, g.quantidade] as [TipoItemId, number]));
    const res = fabricarReceitaManual(inv, receita!);
    assert.equal(res.ok, true, res.erro);
    assert.ok(contarItemNaMochila(res.inv, id) >= 1);
  }

  const receitas = obterReceitasForja('bancada_culinaria');
  assert.equal(receitas, RECEITAS_BANCADA_CULINARIA);
  const sopa = receitas.find((r) => r.resultadoId === 'sopa_cogumelo_roxa')!;
  assert.deepEqual(
    sopa.ingredientes.map((g) => [g.itemId, g.quantidade]).sort(),
    [['amora_roxa', 1], ['cogumelo', 1], ['tigela_madeira', 1]],
  );
  assert.equal(sopa.requerMartelo, false);
  // sopa não está nas receitas manuais nem em outras estações
  assert.ok(!RECEITAS_MANUAIS.some((r) => r.resultadoId === 'sopa_cogumelo_roxa'));
  for (const est of ['mesa_artesanato', 'forja_cobre', 'forja_ferro'] as const) {
    assert.ok(!obterReceitasForja(est).some((r) => r.resultadoId === 'sopa_cogumelo_roxa'));
  }
  const inv = invCom([['tigela_madeira', 1], ['cogumelo', 1], ['amora_roxa', 1]]);
  const feito = fabricarNaForja(inv, sopa);
  assert.equal(feito.ok, true, feito.erro);
  assert.equal(contarItemNaMochila(feito.inv, 'sopa_cogumelo_roxa'), 1);
  assert.equal(contarItemNaMochila(feito.inv, 'tigela_madeira'), 0);
  assert.equal(contarItemNaMochila(feito.inv, 'cogumelo'), 0);
  assert.equal(contarItemNaMochila(feito.inv, 'amora_roxa'), 0);
  const semAmora = fabricarNaForja(invCom([['tigela_madeira', 1], ['cogumelo', 1]]), sopa);
  assert.equal(semAmora.ok, false);
});

test('Sopa de Cogumelo Roxa: buff de 300s reduz pela metade a energia de trabalho em madeira/pedra e expira', () => {
  const inv = invCom([['sopa_cogumelo_roxa', 1]]);
  const uso = consumirItemAtivo(inv, 'sopa_cogumelo_roxa');
  assert.equal(uso.consumiu, true);
  assert.ok((uso.def?.fomeAlivio ?? 0) > 0);

  let buff = ativarBuffSopaRoxa();
  assert.equal(buff.restanteSeg, 300);
  assert.equal(DURACAO_BUFF_SOPA_ROXA_SEG, 300);
  assert.equal(buffSopaRoxaAtivo(buff), true);

  assert.equal(classificarTrabalhoNodo('arvore_carvalho'), 'madeira');
  assert.equal(classificarTrabalhoNodo('arvore_nobre'), 'madeira');
  assert.equal(classificarTrabalhoNodo('rocha_grande'), 'pedra');
  assert.equal(classificarTrabalhoNodo('veio_ferro'), 'pedra');
  assert.equal(classificarTrabalhoNodo('arbusto_espinhos'), 'outro');

  const ativo = buffSopaRoxaAtivo(buff);
  assert.equal(custoEnergiaComBuffSopaRoxa(10, ativo, 'madeira'), 5);
  assert.equal(custoEnergiaComBuffSopaRoxa(10, ativo, 'pedra'), 5);
  assert.equal(custoEnergiaComBuffSopaRoxa(10, ativo, 'outro'), 10, 'não reduz energia fora de madeira/pedra');

  buff = avancarBuffSopaRoxa(buff, 1);
  assert.equal(formatarTempoBuff(buff.restanteSeg), '4:59');
  buff = avancarBuffSopaRoxa(buff, 298);
  assert.equal(buff.restanteSeg, 1);
  assert.equal(buffSopaRoxaAtivo(buff), true);
  buff = avancarBuffSopaRoxa(buff, 1);
  assert.equal(buff.restanteSeg, 0);
  assert.equal(buffSopaRoxaAtivo(buff), false);
  assert.equal(custoEnergiaComBuffSopaRoxa(10, buffSopaRoxaAtivo(buff), 'madeira'), 10);
  assert.equal(custoEnergiaComBuffSopaRoxa(10, buffSopaRoxaAtivo(BUFF_SOPA_ROXA_INATIVO), 'pedra'), 10);
});

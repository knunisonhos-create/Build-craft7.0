import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alternarArmaAB,
  arcoEEscudoConflitam,
  criarEstadoInventarioInicial,
  desequiparSlot,
  equiparItemDaMochila,
  normalizarArcoEscudo,
  type EstadoInventario,
  type TipoItemId,
} from './inventarioLogica';
import {
  decidirAcaoCliquePrincipal,
  estaEmCombateComInimigoProximo,
  RAIO_COMBATE_INIMIGO_PROXIMO,
} from '../render/combateLogica';

function comItens(itens: TipoItemId[]): EstadoInventario {
  const inv = criarEstadoInventarioInicial();
  const mochila = inv.mochila.slice();
  itens.forEach((itemId, i) => {
    mochila[i] = { itemId, quantidade: 1 };
  });
  return { ...inv, mochila };
}

function idx(inv: EstadoInventario, id: TipoItemId): number {
  return inv.mochila.findIndex((s) => s !== null && s.itemId === id);
}

function contar(inv: EstadoInventario, id: TipoItemId): number {
  let n = inv.mochila.filter((s) => s?.itemId === id).length;
  n += inv.armasAB.filter((a) => a === id).length;
  n += inv.equipados.escudo === id ? 1 : 0;
  return n;
}

test('equipar arco com escudo equipado guarda o escudo na mochila', () => {
  for (const arco of ['arco_simples', 'arco_ferro'] as const) {
    let inv = comItens(['escudo_madeira', arco]);
    inv = equiparItemDaMochila(inv, idx(inv, 'escudo_madeira'));
    assert.equal(inv.equipados.escudo, 'escudo_madeira');
    inv = equiparItemDaMochila(inv, idx(inv, arco));
    assert.equal(inv.armasAB[inv.armaAtivaIdx], arco);
    assert.equal(inv.equipados.arma, arco);
    assert.equal(inv.equipados.escudo, null);
    assert.ok(idx(inv, 'escudo_madeira') >= 0);
    assert.equal(arcoEEscudoConflitam(inv), false);
    assert.equal(contar(inv, 'escudo_madeira'), 1);
  }
});

test('equipar escudo com arco equipado guarda o arco na mochila', () => {
  for (const arco of ['arco_simples', 'arco_ferro'] as const) {
    let inv = comItens([arco, 'escudo_madeira']);
    inv = equiparItemDaMochila(inv, idx(inv, arco));
    assert.equal(inv.equipados.arma, arco);
    inv = equiparItemDaMochila(inv, idx(inv, 'escudo_madeira'));
    assert.equal(inv.equipados.escudo, 'escudo_madeira');
    assert.equal(inv.armasAB[0], null);
    assert.equal(inv.armasAB[1], null);
    assert.equal(inv.equipados.arma, null);
    assert.ok(idx(inv, arco) >= 0);
    assert.equal(arcoEEscudoConflitam(inv), false);
    assert.equal(contar(inv, arco), 1);
  }
});

test('escudo com arco na mão secundária (A/B) também remove o arco; espada + escudo continua permitido', () => {
  let inv = comItens(['espada_ferro', 'arco_simples', 'escudo_madeira']);
  if (idx(inv, 'espada_ferro') < 0) return; // id inexistente
  inv = equiparItemDaMochila(inv, idx(inv, 'espada_ferro'));
  inv = equiparItemDaMochila(inv, idx(inv, 'arco_simples'));
  inv = equiparItemDaMochila(inv, idx(inv, 'escudo_madeira'));
  assert.equal(inv.equipados.escudo, 'escudo_madeira');
  assert.equal(inv.armasAB.includes('arco_simples'), false);
  assert.equal(contar(inv, 'arco_simples'), 1);

  let inv2 = comItens(['espada_ferro', 'escudo_madeira']);
  inv2 = equiparItemDaMochila(inv2, idx(inv2, 'espada_ferro'));
  inv2 = equiparItemDaMochila(inv2, idx(inv2, 'escudo_madeira'));
  assert.equal(inv2.equipados.escudo, 'escudo_madeira');
  assert.equal(inv2.armasAB.includes('espada_ferro'), true);
});

test('alternar para o arco (tecla 1) com escudo equipado guarda o escudo', () => {
  // Estado inconsistente montado à mão (ex.: vindo de versão antiga): arco em B, espada ativa, escudo equipado
  let inv = comItens([]);
  inv = {
    ...inv,
    armasAB: ['espada_ferro', 'arco_simples'],
    armasABDur: [100, 50],
    armaAtivaIdx: 0,
    equipados: { ...inv.equipados, arma: 'espada_ferro', escudo: 'escudo_madeira' },
  };
  inv = alternarArmaAB(inv);
  assert.equal(inv.armasAB[inv.armaAtivaIdx], 'arco_simples');
  assert.equal(inv.equipados.escudo, null);
  assert.ok(idx(inv, 'escudo_madeira') >= 0);
  assert.equal(arcoEEscudoConflitam(inv), false);
});

test('mochila cheia: equipar o conflitante é recusado sem perder itens nem juntar arco e escudo', () => {
  // Espada ativa + outra arma em B + escudo; mochila cheia (a espada substituída ocupa o slot do arco)
  let inv = comItens(['arco_simples']);
  inv = {
    ...inv,
    armasAB: ['espada_ferro', 'espada'],
    armasABDur: [100, 100],
    armaAtivaIdx: 0,
    equipados: { ...inv.equipados, arma: 'espada_ferro', escudo: 'escudo_madeira' },
    mochila: inv.mochila.map((s) => s ?? { itemId: 'pedra' as TipoItemId, quantidade: 1 }),
  };
  const depois = equiparItemDaMochila(inv, idx(inv, 'arco_simples'));
  assert.equal(depois, inv);
  assert.equal(depois.equipados.escudo, 'escudo_madeira');
  assert.equal(arcoEEscudoConflitam(depois), false);

  // Inverso: arco ativo + arco em B, mochila cheia -> equipar escudo teria de guardar 2 arcos, recusado
  let inv2 = comItens(['escudo_madeira']);
  inv2 = {
    ...inv2,
    armasAB: ['arco_simples', 'arco_ferro'],
    armasABDur: [50, 140],
    armaAtivaIdx: 0,
    equipados: { ...inv2.equipados, arma: 'arco_simples' },
    mochila: inv2.mochila.map((s) => s ?? { itemId: 'pedra' as TipoItemId, quantidade: 1 }),
  };
  const depois2 = equiparItemDaMochila(inv2, idx(inv2, 'escudo_madeira'));
  assert.equal(depois2, inv2);
  assert.equal(depois2.equipados.escudo, null);
  assert.equal(arcoEEscudoConflitam(depois2), false);
});

test('normalizar estado com arco e escudo juntos separa os dois', () => {
  let inv = comItens(['arco_simples']);
  inv = equiparItemDaMochila(inv, idx(inv, 'arco_simples'));
  const conflito: EstadoInventario = {
    ...inv,
    equipados: { ...inv.equipados, escudo: 'escudo_madeira' },
  };
  assert.equal(arcoEEscudoConflitam(conflito), true);
  const ok = normalizarArcoEscudo(conflito);
  assert.equal(arcoEEscudoConflitam(ok), false);
  assert.equal(ok.equipados.escudo, null);
  const d = desequiparSlot(ok, 'arma');
  assert.equal(d.equipados.escudo, null);
});

test('inimigo hostil vivo por perto coloca o jogador em combate; longe, morto ou passivo não', () => {
  assert.equal(RAIO_COMBATE_INIMIGO_PROXIMO, 8);
  assert.equal(
    estaEmCombateComInimigoProximo(0, 0, [{ x: 5, z: 3, vivo: true, hostil: true }]),
    true,
  );
  assert.equal(
    estaEmCombateComInimigoProximo(0, 0, [{ x: 12, z: 0, vivo: true, hostil: true }]),
    false,
  );
  assert.equal(
    estaEmCombateComInimigoProximo(0, 0, [{ x: 3, z: 0, vivo: false, hostil: true }]),
    false,
  );
  assert.equal(
    estaEmCombateComInimigoProximo(0, 0, [{ x: 3, z: 0, vivo: true, hostil: false }]),
    false,
  );
  // Perseguindo de um pouco mais longe ainda conta como combate
  assert.equal(
    estaEmCombateComInimigoProximo(0, 0, [{ x: 10, z: 0, vivo: true, hostil: true, perseguindo: true }]),
    true,
  );
  assert.equal(estaEmCombateComInimigoProximo(0, 0, []), false);
});

test('em combate o clique ataca em vez de coletar; sem inimigo perto coleta normalmente', () => {
  const emCombate = estaEmCombateComInimigoProximo(10, 10, [{ x: 14, z: 10, vivo: true, hostil: true }]);
  assert.equal(decidirAcaoCliquePrincipal(true, emCombate), 'atacar');
  const semCombate = estaEmCombateComInimigoProximo(10, 10, [{ x: 40, z: 10, vivo: true, hostil: true }]);
  assert.equal(decidirAcaoCliquePrincipal(true, semCombate), 'coletar');
  assert.equal(decidirAcaoCliquePrincipal(false, false), 'atacar');
});

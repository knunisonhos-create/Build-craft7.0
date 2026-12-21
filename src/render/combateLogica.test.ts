import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CARGA_MAX_PADRAO,
  CATALOGO_ITENS,
  adicionarItemNaMochila,
  calcularPesoTotal,
  criarEstadoInventarioInicial,
} from '../jogo/inventarioLogica';
import {
  intersecarSegmentoCilindroVertical,
  obterDropsCriatura,
  testarAcertoCone,
} from './combateLogica';

test('golpe em cone atinge criatura à frente e ignora atrás ou fora do alcance', () => {
  const origem = { x: 0, y: 1.65, z: 0 };
  const frente = { x: 0, y: 0, z: -1 };
  const cone60 = Math.PI / 3;

  // À frente dentro do alcance comum (2.2)
  const hitFrente = testarAcertoCone(origem, frente, 2.2, cone60, {
    x: 0,
    y: 0,
    z: -2.0,
    raio: 0.45,
    altura: 1.7,
  });
  assert.equal(hitFrente.acertou, true);

  // Atrás do jogador
  const hitAtras = testarAcertoCone(origem, frente, 2.2, cone60, {
    x: 0,
    y: 0,
    z: 1.8,
    raio: 0.45,
    altura: 1.7,
  });
  assert.equal(hitAtras.acertou, false);

  // Lateral fora do cone de 60°
  const hitLateral = testarAcertoCone(origem, frente, 2.2, cone60, {
    x: 2.0,
    y: 0,
    z: -0.2,
    raio: 0.4,
    altura: 1.7,
  });
  assert.equal(hitLateral.acertou, false);

  // Distância 3.0: erra com arma comum (2.2), acerta com lança (3.2)
  const alvoMedio = { x: 0, y: 0, z: -3.2, raio: 0.4, altura: 1.7 };
  assert.equal(testarAcertoCone(origem, frente, 2.2, cone60, alvoMedio).acertou, false);
  assert.equal(testarAcertoCone(origem, frente, 3.2, cone60, alvoMedio).acertou, true);
});

test('projétil de flecha detecta impacto em criaturas terrestres e voadoras e ignora desvios', () => {
  // Alvo terrestre à frente em z = -10
  const tTerra = intersecarSegmentoCilindroVertical(
    { x: 0, y: 1.5, z: -8 },
    { x: 0, y: 1.2, z: -12 },
    0.25,
    { x: 0, y: 0, z: -10, raio: 0.45, altura: 1.7 },
  );
  assert.ok(tTerra !== null && tTerra >= 0 && tTerra <= 1);

  // Alvo voador (pombo/harpia) em altura y = 5..6
  const tVoador = intersecarSegmentoCilindroVertical(
    { x: 0, y: 5.3, z: 0 },
    { x: 0, y: 5.3, z: -10 },
    0.25,
    { x: 0, y: 4.8, z: -6, raio: 0.35, altura: 1.0 },
  );
  assert.ok(tVoador !== null && tVoador > 0.5 && tVoador < 0.7);

  // Passa por baixo do voador — não acerta
  const tErraY = intersecarSegmentoCilindroVertical(
    { x: 0, y: 1.5, z: 0 },
    { x: 0, y: 1.5, z: -10 },
    0.25,
    { x: 0, y: 4.8, z: -6, raio: 0.35, altura: 1.0 },
  );
  assert.equal(tErraY, null);

  // Passa longe em X — não acerta
  const tErraX = intersecarSegmentoCilindroVertical(
    { x: 3.0, y: 1.2, z: 0 },
    { x: 3.0, y: 1.2, z: -10 },
    0.25,
    { x: 0, y: 0, z: -5, raio: 0.45, altura: 1.7 },
  );
  assert.equal(tErraX, null);
});

test('drops respeitam catálogo, aldeões/guardas não deixam drop e inventário valida espaço/peso', () => {
  assert.deepEqual(obterDropsCriatura('aldeao'), []);
  assert.deepEqual(obterDropsCriatura('aldea'), []);
  assert.deepEqual(obterDropsCriatura('guarda'), []);

  const dropsVaca = obterDropsCriatura('vaca', () => 0.1);
  assert.ok(dropsVaca.some((d) => d.itemId === 'carne_crua'));
  assert.ok(dropsVaca.some((d) => d.itemId === 'couro'));

  const dropsPombo = obterDropsCriatura('pombo', () => 0.1);
  assert.ok(dropsPombo.some((d) => d.itemId === 'pena'));

  const dropsEsqueleto = obterDropsCriatura('esqueleto', () => 0.1);
  assert.ok(dropsEsqueleto.some((d) => d.itemId === 'osso'));

  for (const id of ['carne_crua', 'couro', 'pena', 'osso', 'essencia_sombria'] as const) {
    assert.equal(CATALOGO_ITENS[id].categoria, 'recurso');
    assert.equal(CATALOGO_ITENS[id].maxStack, 99);
    assert.ok(CATALOGO_ITENS[id].peso > 0);
  }

  let inv = criarEstadoInventarioInicial();
  const r = adicionarItemNaMochila(inv, 'carne_crua', 2);
  assert.equal(r.adicionados, 2);
  inv = r.inv;
  assert.ok(calcularPesoTotal(inv) <= CARGA_MAX_PADRAO);
});

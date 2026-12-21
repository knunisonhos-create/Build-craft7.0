import assert from 'node:assert/strict';
import test from 'node:test';
import { indiceTile } from '../dados/tiles';
import {
  FAMILIA_AREIA,
  FAMILIA_GRAMA,
  FAMILIA_NEVE_GELO,
  FAMILIA_ROCHA,
  FAMILIA_TERRA,
  calcularTransicaoTile,
  familiaTerrenoTile,
  pesoTransicaoLado,
} from './transicaoTerreno';
import { gerarChunk } from '../gen/geracao';
import { PARAMETROS_PADRAO } from '../tipos';

test('classifica famílias de terreno (gelo, grama, areia, terra, rocha)', () => {
  assert.equal(familiaTerrenoTile(indiceTile('gelo_fino')), FAMILIA_NEVE_GELO);
  assert.equal(familiaTerrenoTile(indiceTile('neve_acumulada')), FAMILIA_NEVE_GELO);
  assert.equal(familiaTerrenoTile(indiceTile('grama_baixa')), FAMILIA_GRAMA);
  assert.equal(familiaTerrenoTile(indiceTile('areia_dourada')), FAMILIA_AREIA);
  assert.equal(familiaTerrenoTile(indiceTile('terra_comum')), FAMILIA_TERRA);
  assert.equal(familiaTerrenoTile(indiceTile('afloramento_rochoso')), FAMILIA_ROCHA);
});

test('bordas entre terrenos diferentes geram faixa de transição dos dois lados (2 tiles)', () => {
  const gelo = indiceTile('gelo_fino');
  const grama = indiceTile('grama_baixa');
  // tile de gelo com vizinho leste de grama
  const tGelo = calcularTransicaoTile(gelo, [gelo, grama, gelo, gelo]);
  assert.equal(tGelo.lados, 2);
  // tile de grama com vizinho oeste de gelo
  const tGrama = calcularTransicaoTile(grama, [grama, grama, grama, gelo]);
  assert.equal(tGrama.lados, 8);
  // interior sem vizinhos diferentes: sem transição
  assert.equal(calcularTransicaoTile(grama, [grama, indiceTile('grama_alta'), grama, grama]).lados, 0);
  // areia/grama, terra/grama, pedra/grama também fazem transição
  assert.ok(calcularTransicaoTile(indiceTile('areia_dourada'), [grama, -1, -1, -1]).lados !== 0);
  assert.ok(calcularTransicaoTile(indiceTile('terra_comum'), [-1, grama, -1, -1]).lados !== 0);
  assert.ok(calcularTransicaoTile(indiceTile('afloramento_rochoso'), [-1, -1, grama, -1]).lados !== 0);
  // o peso da mistura é maior junto à borda do vizinho
  assert.ok(pesoTransicaoLado(3, 0.05, 0.5) > pesoTransicaoLado(3, 0.95, 0.5));
});

test('malha de chunk carrega atributos de transição com vértices finitos', () => {
  const res = gerarChunk(4, 4, 'teste-transicao', 1, { ...PARAMETROS_PADRAO, seed: 'teste-transicao' });
  const m = res.malhaTerreno;
  assert.ok(m);
  assert.ok(m!.transTopo && m!.transTopo.length === m!.positions.length / 3);
  assert.ok(m!.transViz && m!.transViz.length === (m!.positions.length / 3) * 16);
  let topo = 0;
  for (const v of m!.transTopo!) if (v > 0.5) topo++;
  assert.ok(topo > 0);
  for (const p of m!.positions) assert.ok(Number.isFinite(p));
});

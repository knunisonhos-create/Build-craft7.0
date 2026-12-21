import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aplicarDanoVida,
  calcularVidaTotal,
  contarCoracoesVivos,
  criarEstadoVidaInicial,
  regenerarVidaSegundo,
} from './vidaLogica';

test('inicia com 4 corações cheios (10 pixels cada)', () => {
  const s = criarEstadoVidaInicial();
  assert.deepEqual(s.coracoes, [10, 10, 10, 10]);
  assert.deepEqual(s.explodido, [false, false, false, false]);
  assert.equal(s.morto, false);
  assert.equal(calcularVidaTotal(s), 40);
  assert.equal(contarCoracoesVivos(s), 4);
});

test('dano menor que 10 come pixels da direita para a esquerda e regenera 1 px/s', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 4, 'slime');
  assert.deepEqual(s.coracoes, [10, 10, 10, 6]);
  assert.deepEqual(s.explodido, [false, false, false, false]);

  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 10, 7]);
  s = regenerarVidaSegundo(s);
  s = regenerarVidaSegundo(s);
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 10, 10]);
  // Não ultrapassa 10
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 10, 10]);
});

test('coração que chega a 0 explode permanentemente e não regenera mais', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 6, 'lobo');
  assert.deepEqual(s.coracoes, [10, 10, 10, 4]);
  s = aplicarDanoVida(s, 4, 'lobo');
  assert.deepEqual(s.coracoes, [10, 10, 10, 0]);
  assert.deepEqual(s.explodido, [false, false, false, true]);
  assert.equal(s.explosoes.length, 1);
  assert.equal(s.explosoes[0].indice, 3);

  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 10, 0]);
  assert.equal(contarCoracoesVivos(s), 3);
});

test('golpe único maior que 10 explode imediatamente o coração mais à esquerda', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 12, 'monstro_neves');
  assert.deepEqual(s.coracoes, [0, 10, 10, 10]);
  assert.deepEqual(s.explodido, [true, false, false, false]);
  assert.equal(s.explosoes[0].indice, 0);

  s = aplicarDanoVida(s, 15, 'lobisomem');
  assert.deepEqual(s.coracoes, [0, 0, 10, 10]);
  assert.deepEqual(s.explodido, [true, true, false, false]);
  assert.equal(s.explosoes[0].indice, 1);

  // Não regenera corações explodidos
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [0, 0, 10, 10]);
});

test('perder os 4 corações mata o jogador', () => {
  let s = criarEstadoVidaInicial();
  for (let i = 0; i < 4; i++) {
    s = aplicarDanoVida(s, 12, 'lobisomem');
  }
  assert.equal(s.morto, true);
  assert.equal(contarCoracoesVivos(s), 0);
  assert.equal(calcularVidaTotal(s), 0);
});

test('dano pequeno que ultrapassa o coração ativo explode e transborda para o próximo à esquerda', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 8, 'javali');
  assert.deepEqual(s.coracoes, [10, 10, 10, 2]);
  s = aplicarDanoVida(s, 5, 'javali');
  assert.deepEqual(s.coracoes, [10, 10, 7, 0]);
  assert.deepEqual(s.explodido, [false, false, false, true]);
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 8, 0]);
});

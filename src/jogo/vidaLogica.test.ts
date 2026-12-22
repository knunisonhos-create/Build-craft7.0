import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type EstadoVida,
  aplicarDanoVida,
  calcularVidaTotal,
  contarCoracoesVivos,
  criarEstadoVidaInicial,
  INTERVALO_REGEN_VIDA_SEG,
  ATRASO_REGEN_VIDA_APOS_DANO_SEG,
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

function passarSegundos(s: EstadoVida, n: number): EstadoVida {
  for (let i = 0; i < n; i++) s = regenerarVidaSegundo(s);
  return s;
}

test('dano menor que 10 come pixels da direita para a esquerda e regenera devagar (1 px a cada 4 s após 6 s sem dano)', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 4, 'slime');
  assert.deepEqual(s.coracoes, [10, 10, 10, 6]);
  assert.deepEqual(s.explodido, [false, false, false, false]);

  // Antes, 1 s depois do dano já regenerava; agora espera 6 s e mais 4 s
  s = passarSegundos(s, 8);
  assert.deepEqual(s.coracoes, [10, 10, 10, 6]);
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 10, 7]);
  s = passarSegundos(s, 12);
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

test('golpe único maior que 10 explode imediatamente o coração mais à direita', () => {
  let s = criarEstadoVidaInicial();
  s = aplicarDanoVida(s, 12, 'monstro_neves');
  assert.deepEqual(s.coracoes, [10, 10, 10, 0]);
  assert.deepEqual(s.explodido, [false, false, false, true]);
  assert.equal(s.explosoes[0].indice, 3);

  s = aplicarDanoVida(s, 15, 'lobisomem');
  assert.deepEqual(s.coracoes, [10, 10, 0, 0]);
  assert.deepEqual(s.explodido, [false, false, true, true]);
  assert.equal(s.explosoes[0].indice, 2);

  // Não regenera corações explodidos
  s = regenerarVidaSegundo(s);
  assert.deepEqual(s.coracoes, [10, 10, 0, 0]);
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
  s = passarSegundos(s, 9);
  assert.deepEqual(s.coracoes, [10, 10, 8, 0]);
});

test('regeneração de vida lenta: taxa nova é 4x mais lenta e respeita o atraso pós-dano', () => {
  assert.equal(INTERVALO_REGEN_VIDA_SEG, 4);
  assert.equal(ATRASO_REGEN_VIDA_APOS_DANO_SEG, 6);

  let s = aplicarDanoVida(criarEstadoVidaInicial(), 3, 'lobo');
  assert.equal(calcularVidaTotal(s), 37);

  // Durante o atraso (6 s) nada regenera
  s = passarSegundos(s, ATRASO_REGEN_VIDA_APOS_DANO_SEG);
  assert.equal(calcularVidaTotal(s), 37);

  // Depois, +1 pixel a cada 4 s (1º pixel 9 s após o dano)
  s = passarSegundos(s, INTERVALO_REGEN_VIDA_SEG - 2);
  assert.equal(calcularVidaTotal(s), 37);
  s = regenerarVidaSegundo(s);
  assert.equal(calcularVidaTotal(s), 38);
  s = passarSegundos(s, INTERVALO_REGEN_VIDA_SEG);
  assert.equal(calcularVidaTotal(s), 39);

  // Em 20 s após o dano: antes recuperava 3 px (vida cheia em 3 s); agora só 3 px em 17 s
  let t = aplicarDanoVida(criarEstadoVidaInicial(), 3, 'lobo');
  t = passarSegundos(t, 8);
  assert.equal(calcularVidaTotal(t), 37);
  t = passarSegundos(t, 8);
  assert.equal(calcularVidaTotal(t), 39);
  t = passarSegundos(t, 4);
  assert.equal(calcularVidaTotal(t), 40);

  // Levar dano de novo reinicia o atraso
  t = aplicarDanoVida(t, 1, 'lobo');
  assert.equal(calcularVidaTotal(t), 39);
  t = passarSegundos(t, 8);
  assert.equal(calcularVidaTotal(t), 39);
  t = regenerarVidaSegundo(t);
  assert.equal(calcularVidaTotal(t), 40);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LIMIAR_QUEDA_CACHOEIRA,
  conterNivelAguaPorMargem,
  deveEmitirCachoeiraLateral,
  escolherCodigoFaceLateralAgua,
} from './cachoeiraLogica';

test('margem seca nunca emite cachoeira lateral mesmo com grande desnível', () => {
  assert.equal(deveEmitirCachoeiraLateral(false, 4.0, 0.5), false);
  assert.equal(deveEmitirCachoeiraLateral(false, 12.0, 2.0), false);
  assert.equal(escolherCodigoFaceLateralAgua(false, 4.0, 0.5), 7);
});

test('queda real água para água acima de 4 lajes (>= 5 lajes) emite cachoeira', () => {
  assert.equal(deveEmitirCachoeiraLateral(true, 3.0, 1.5), true);
  assert.equal(deveEmitirCachoeiraLateral(true, 2.0 + 1.25, 2.0), true);
  assert.equal(deveEmitirCachoeiraLateral(true, 2.0 + LIMIAR_QUEDA_CACHOEIRA * 2, 2.0), true);
  assert.equal(escolherCodigoFaceLateralAgua(true, 3.0, 1.5), 6);
});

test('água no mesmo nível ou desnível de até 4 lajes (rampa inclinada) não emite cachoeira', () => {
  assert.equal(deveEmitirCachoeiraLateral(true, 2.0, 2.0), false);
  assert.equal(deveEmitirCachoeiraLateral(true, 2.50, 2.0), false);
  assert.equal(deveEmitirCachoeiraLateral(true, 3.00, 2.0), false);
  assert.equal(deveEmitirCachoeiraLateral(true, 2.0 + LIMIAR_QUEDA_CACHOEIRA * 0.5, 2.0), false);
  assert.equal(deveEmitirCachoeiraLateral(true, 1.5, 2.5), false);
  assert.equal(escolherCodigoFaceLateralAgua(true, 2.0, 2.0), 7);
});

test('contenção por margem mantém nível normal quando o banco é mais alto', () => {
  assert.equal(conterNivelAguaPorMargem(10, 12), 10);
  assert.equal(conterNivelAguaPorMargem(10, 10), 10);
  assert.equal(conterNivelAguaPorMargem(10, Number.POSITIVE_INFINITY), 10);
});

test('contenção por margem abaixa água que ficaria suspensa acima do banco seco', () => {
  assert.equal(conterNivelAguaPorMargem(36, 32), 32);
  assert.equal(conterNivelAguaPorMargem(232, 108), 108);
  assert.equal(conterNivelAguaPorMargem(5, 0), 1);
  assert.equal(conterNivelAguaPorMargem(1, 0), 1);
});

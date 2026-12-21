import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_PROF_RIO_LAJES,
  avaliarPassoRio,
  calcularNivelRioShallow,
  nivelSemPicoIsolado,
} from './hidrologiaLogica';

test('avaliarPassoRio prefere relevo mais baixo e evita escavação desnecessária', () => {
  const descida = avaliarPassoRio(18, 20, 0.5, 0.2, 0);
  const reto = avaliarPassoRio(21, 20, 0.5, 0.2, 0);
  const escavaLeve = avaliarPassoRio(23, 20, 0.5, 0.2, 0);

  assert.equal(descida.valido, true);
  assert.equal(descida.escavacao, 0);
  assert.equal(descida.proxAgua, 17);

  assert.equal(reto.valido, true);
  assert.equal(reto.escavacao, 0);
  assert.equal(reto.proxAgua, 20);

  assert.equal(escavaLeve.valido, true);
  assert.equal(escavaLeve.escavacao, 2);
  assert.ok(descida.score < reto.score);
  assert.ok(reto.score < escavaLeve.score);
});

test('avaliarPassoRio bloqueia escavação acima de MAX_PROF_RIO_LAJES', () => {
  const paredeAlta = avaliarPassoRio(20 + MAX_PROF_RIO_LAJES + 2, 20, 1.0, 1.0, 0);
  assert.equal(paredeAlta.valido, false);
});

test('calcularNivelRioShallow limita profundidade máxima a 4 lajes abaixo da superfície', () => {
  assert.equal(calcularNivelRioShallow(14, 1), 10);
  assert.equal(calcularNivelRioShallow(14, 12), 12);
  assert.equal(calcularNivelRioShallow(14, 14), 13);
  assert.equal(calcularNivelRioShallow(3, 1), 1);
});

test('nivelSemPicoIsolado derruba muros ou pilares de água acima de todos os vizinhos sem afetar quedas reais', () => {
  // Pilar isolado 5 lajes acima de um lago plano
  assert.equal(nivelSemPicoIsolado(15, 10, 4), 10);
  // Borda de cachoeira real: existe vizinho a montante no mesmo nível ou acima
  assert.equal(nivelSemPicoIsolado(15, 15, 2), 15);
  assert.equal(nivelSemPicoIsolado(12, 15, 2), 12);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FATOR_ZOOM_MAPA_EM_0,
  FATOR_ZOOM_MAPA_EM_40,
  PASSO_ZOOM_MAPA_BOTAO,
  PASSO_ZOOM_MAPA_RODA,
  ZOOM_MAPA_PCT_MAX,
  ZOOM_MAPA_PCT_MIN,
  ZOOM_MAPA_PCT_PADRAO,
  fatorZoomMapa,
  limitarZoomMapaPct,
  passoZoomMapa,
  pxPorTileMapa,
  rotuloZoomMapa,
} from './mapaZoomLogica';

test('limites do zoom do mapa: 0% a 40%, padrão dentro do intervalo', () => {
  assert.equal(ZOOM_MAPA_PCT_MIN, 0);
  assert.equal(ZOOM_MAPA_PCT_MAX, 40);
  assert.ok(ZOOM_MAPA_PCT_PADRAO >= 0 && ZOOM_MAPA_PCT_PADRAO <= 40);
  assert.equal(limitarZoomMapaPct(-15), 0);
  assert.equal(limitarZoomMapaPct(0), 0);
  assert.equal(limitarZoomMapaPct(22), 22);
  assert.equal(limitarZoomMapaPct(40), 40);
  assert.equal(limitarZoomMapaPct(180), 40);
  assert.equal(limitarZoomMapaPct(600), 40);
  assert.equal(limitarZoomMapaPct(Number.NaN), ZOOM_MAPA_PCT_PADRAO);
});

test('0% é afastamento máximo visível (escala > 0) e 40% é o antigo mínimo 0,4', () => {
  assert.ok(fatorZoomMapa(0) > 0);
  assert.ok(pxPorTileMapa(0) > 0);
  assert.ok(Math.abs(fatorZoomMapa(0) - FATOR_ZOOM_MAPA_EM_0) < 1e-12);
  assert.ok(Math.abs(fatorZoomMapa(40) - FATOR_ZOOM_MAPA_EM_40) < 1e-12);
  assert.ok(Math.abs(fatorZoomMapa(40) - 0.4) < 1e-12);
  // Em 0% a escala é 5× menor que em 40% (área explorada ainda visível).
  assert.ok(Math.abs(pxPorTileMapa(40) / pxPorTileMapa(0) - 5) < 1e-9);
  // Escala cresce de forma estritamente monotônica de 0% a 40%.
  let anterior = pxPorTileMapa(0);
  for (let p = 1; p <= 40; p++) {
    const atual = pxPorTileMapa(p);
    assert.ok(atual > anterior, `escala deve crescer em ${p}%`);
    anterior = atual;
  }
  // Fora do intervalo a escala é limitada (nunca zero, nunca acima do máximo).
  assert.equal(pxPorTileMapa(-100), pxPorTileMapa(0));
  assert.equal(pxPorTileMapa(1000), pxPorTileMapa(40));
});

test('passos dos botões e da roda respeitam 0% e 40%', () => {
  assert.equal(passoZoomMapa(40, 1, PASSO_ZOOM_MAPA_BOTAO), 40);
  assert.equal(passoZoomMapa(0, -1, PASSO_ZOOM_MAPA_BOTAO), 0);
  assert.equal(passoZoomMapa(40, -1, PASSO_ZOOM_MAPA_BOTAO), 36);
  assert.equal(passoZoomMapa(0, 1, PASSO_ZOOM_MAPA_BOTAO), 4);
  assert.equal(passoZoomMapa(39, 1, PASSO_ZOOM_MAPA_RODA), 40);
  assert.equal(passoZoomMapa(1, -1, PASSO_ZOOM_MAPA_RODA), 0);

  let p = ZOOM_MAPA_PCT_PADRAO;
  const vistos = new Set<number>([p]);
  for (let i = 0; i < 30; i++) {
    p = passoZoomMapa(p, -1, PASSO_ZOOM_MAPA_BOTAO);
    vistos.add(p);
    assert.ok(p >= 0 && p <= 40);
  }
  assert.equal(p, 0);
  for (let i = 0; i < 30; i++) {
    p = passoZoomMapa(p, 1, PASSO_ZOOM_MAPA_RODA);
    vistos.add(p);
    assert.ok(p >= 0 && p <= 40);
  }
  assert.equal(p, 40);
  assert.ok(vistos.has(0) && vistos.has(40));
});

test('rótulo exibido fica sempre entre 0% e 40%', () => {
  assert.equal(rotuloZoomMapa(0), '0%');
  assert.equal(rotuloZoomMapa(40), '40%');
  assert.equal(rotuloZoomMapa(-3), '0%');
  assert.equal(rotuloZoomMapa(180), '40%');
  for (let p = -10; p <= 700; p += 0.5) {
    const n = Number(rotuloZoomMapa(p).replace('%', ''));
    assert.ok(n >= 0 && n <= 40, `rótulo fora do intervalo para ${p}: ${n}`);
  }
});

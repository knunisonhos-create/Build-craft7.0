import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHANCE_PERMITIR_HOSTIL_BASE,
  COOLDOWN_MORTE_HOSTIL_MIN_BASE,
  COOLDOWN_SPAWN_HOSTIL_MIN_BASE,
  DIST_MIN_ENTRE_HOSTIS_BASE,
  HORAS_FIM_PRIMEIRO_DIA,
  MAX_HOSTIS_REGIAO_BASE,
  calcularAvancoHorasRelogio,
  obterDiaNoMundo,
  obterMultiplicadorEncontroInimigos,
  obterParametrosEncontroInimigos,
} from './encontroInimigosLogica';

describe('encontroInimigosLogica — taxa de inimigos após as primeiras 24 horas', () => {
  it('mantém a taxa base durante todo o Dia 1 (< 24 h)', () => {
    for (const h of [0, 1, 5, 12, 19, 23, 23.99]) {
      assert.equal(obterMultiplicadorEncontroInimigos(h), 1, `horas=${h}`);
      const p = obterParametrosEncontroInimigos(h);
      assert.equal(p.maxHostisRegiao, MAX_HOSTIS_REGIAO_BASE);
      assert.equal(p.chancePermitirHostil, CHANCE_PERMITIR_HOSTIL_BASE);
      assert.equal(p.cooldownSpawnMin, COOLDOWN_SPAWN_HOSTIL_MIN_BASE);
      assert.equal(p.cooldownMorteMin, COOLDOWN_MORTE_HOSTIL_MIN_BASE);
      assert.equal(p.distMinEntreHostis, DIST_MIN_ENTRE_HOSTIS_BASE);
      assert.equal(obterDiaNoMundo(h), 1);
    }
    // valores base originais do gerenciador de criaturas
    assert.equal(MAX_HOSTIS_REGIAO_BASE, 10);
    assert.equal(CHANCE_PERMITIR_HOSTIL_BASE, 0.18);
    assert.equal(COOLDOWN_SPAWN_HOSTIL_MIN_BASE, 22);
    assert.equal(COOLDOWN_MORTE_HOSTIL_MIN_BASE, 32);
    assert.equal(DIST_MIN_ENTRE_HOSTIS_BASE, 22);
  });

  it('aumenta a taxa de encontro a partir de 24 h (Dia 2 em diante)', () => {
    for (const h of [HORAS_FIM_PRIMEIRO_DIA, 24.5, 30, 48, 100]) {
      assert.ok(obterMultiplicadorEncontroInimigos(h) > 1, `horas=${h}`);
      const base = obterParametrosEncontroInimigos(0);
      const p = obterParametrosEncontroInimigos(h);
      assert.ok(p.maxHostisRegiao > base.maxHostisRegiao);
      assert.ok(p.chancePermitirHostil > base.chancePermitirHostil);
      assert.ok(p.chancePermitirHostil <= 1);
      assert.ok(p.cooldownSpawnMin < base.cooldownSpawnMin);
      assert.ok(p.cooldownSpawnVar < base.cooldownSpawnVar);
      assert.ok(p.cooldownMorteMin < base.cooldownMorteMin);
      assert.ok(p.cooldownMorteVar < base.cooldownMorteVar);
      assert.ok(p.distMinEntreHostis < base.distMinEntreHostis);
      assert.ok(obterDiaNoMundo(h) >= 2);
    }
    const d2 = obterParametrosEncontroInimigos(24);
    assert.equal(d2.maxHostisRegiao, 13);
    assert.ok(Math.abs(d2.chancePermitirHostil - 0.315) < 1e-9);
  });

  it('trata valores inválidos como início do mundo', () => {
    assert.equal(obterMultiplicadorEncontroInimigos(Number.NaN), 1);
    assert.equal(obterMultiplicadorEncontroInimigos(-5), 1);
    assert.equal(obterDiaNoMundo(Number.POSITIVE_INFINITY), 1);
  });

  it('mede o avanço do relógio incluindo a virada da meia-noite e o sono', () => {
    assert.ok(Math.abs(calcularAvancoHorasRelogio(10, 10.5) - 0.5) < 1e-9);
    assert.ok(Math.abs(calcularAvancoHorasRelogio(23.9, 0.1) - 0.2) < 1e-9);
    // dormir à noite (22h) até 6h = 8 h
    assert.ok(Math.abs(calcularAvancoHorasRelogio(22, 6) - 8) < 1e-9);
    // ajuste manual pequeno para trás não conta
    assert.equal(calcularAvancoHorasRelogio(10, 9), 0);
    assert.equal(calcularAvancoHorasRelogio(10, 10), 0);
  });
});

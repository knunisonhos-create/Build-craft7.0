import assert from 'node:assert/strict';
import test from 'node:test';
import { LISTA_BIOMAS } from '../../dados/biomas';
import { hashSeed } from '../ruido';
import { avaliarBiomaAncoras, criarContextoRuidoBiomas } from './biomasIlha';
import {
  MIN_BIOMAS_CONTINENTE,
  avaliarFatorRadialContinente,
  gerarMundoContinente,
} from './continente';
import { avaliarIlhasNoPonto, criarContextoRuidoIlhas } from './ilhas';
import { CacheMacroCelulas } from './macrocelulas';

test('catálogo possui ao menos 20 biomas distintos com índices contínuos', () => {
  assert.ok(LISTA_BIOMAS.length >= 20, `Esperado >= 20 biomas, obtido ${LISTA_BIOMAS.length}`);
  const ids = new Set<string>();
  LISTA_BIOMAS.forEach((b, i) => {
    assert.equal(b.indice, i, `Índice fora de ordem para ${b.id}`);
    assert.ok(!ids.has(b.id), `ID duplicado: ${b.id}`);
    ids.add(b.id);
    assert.ok(b.tiles.length >= 10, `Bioma ${b.id} deve ter regras suficientes de tiles`);
  });
});

test('continente é finito: regiões distantes são apenas oceano aberto', () => {
  const seed = hashSeed('continente-finito-teste-1');
  const cache = new CacheMacroCelulas(seed, 0, 0, 40, 'arquipelago', 16, 0);
  assert.equal(cache.obter(5, 5).ilhas.length, 0);
  assert.equal(cache.obter(-8, 12).tipo, 'mar_aberto');

  const pontosLonge: Array<[number, number]> = [
    [10000, 0],
    [-10000, 0],
    [0, 10000],
    [0, -10000],
    [6000, 6000],
  ];
  const ctxIlhas = criarContextoRuidoIlhas(seed);
  for (const [x, z] of pontosLonge) {
    const ilhas = cache.coletarIlhasNaRegiao(x - 16, z - 16, x + 16, z + 16);
    assert.equal(ilhas.length, 0, `Não deveria haver terra em (${x}, ${z})`);
    const am = avaliarIlhasNoPonto(ilhas, ctxIlhas, x, z, 1.0, 0.2);
    assert.equal(am.ehTerra, false);
  }
});

test('continente tem forma aleatória não-circular e ilhas satélites ao redor', () => {
  const m1 = gerarMundoContinente(hashSeed('seed-alfa-111'));
  const m2 = gerarMundoContinente(hashSeed('seed-beta-222'));

  // Contorno não-circular
  let rMin = Infinity;
  let rMax = -Infinity;
  let diffContorno = 0;
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    const r1 = avaliarFatorRadialContinente(ang, m1.continente.harmonicosContorno);
    const r2 = avaliarFatorRadialContinente(ang, m2.continente.harmonicosContorno);
    rMin = Math.min(rMin, r1);
    rMax = Math.max(rMax, r1);
    diffContorno += Math.abs(r1 - r2);
  }
  assert.ok(rMax / rMin >= 1.25, `Contorno muito circular: razão ${(rMax / rMin).toFixed(2)}`);
  assert.ok(diffContorno > 3.0, 'Seeds diferentes devem gerar contornos bem distintos');

  // Ilhas satélites ao redor do continente
  assert.ok(m1.ilhasSatelite.length >= 12 && m1.ilhasSatelite.length <= 18);
  assert.ok(m2.ilhasSatelite.length >= 12 && m2.ilhasSatelite.length <= 18);
});

test('pelo menos 20 biomas distintos aparecem efetivamente sobre a terra do continente', () => {
  const seeds = ['mundo-alpha-1', 'mundo-beta-2', 'mundo-gamma-3'];
  for (const s of seeds) {
    const seedNum = hashSeed(s);
    const mundo = gerarMundoContinente(seedNum, 0, 0, 40, 2);
    const ctxIlhas = criarContextoRuidoIlhas(seedNum);
    const ctxBiomas = criarContextoRuidoBiomas(seedNum);
    const encontrados = new Set<number>();

    // Testa diretamente cada âncora do continente (mais uma grade radial)
    for (const a of mundo.continente.ancoras) {
      const amIlha = avaliarIlhasNoPonto([mundo.continente], ctxIlhas, a.x, a.z, 1.0, 0.2);
      if (!amIlha.ehTerra) continue;
      const amB = avaliarBiomaAncoras(
        amIlha.ilhaPrincipal,
        ctxBiomas,
        a.x,
        a.z,
        amIlha.mascara,
        amIlha.margemCosta,
        0,
        0,
      );
      encontrados.add(amB.bioma);
    }

    // Amostra anel de costa para verificar costa_dunas também
    for (let k = 0; k < 48; k++) {
      const ang = (k / 48) * Math.PI * 2;
      const rHarm = avaliarFatorRadialContinente(ang, mundo.continente.harmonicosContorno);
      const dist = mundo.continente.raio * rHarm * 0.96;
      const lx = Math.cos(ang) * dist * mundo.continente.escalaX;
      const lz = Math.sin(ang) * dist * mundo.continente.escalaZ;
      const x = mundo.continente.cx + (lx * mundo.continente.cosRot - lz * mundo.continente.sinRot);
      const z = mundo.continente.cz + (lx * mundo.continente.sinRot + lz * mundo.continente.cosRot);
      const amIlha = avaliarIlhasNoPonto([mundo.continente], ctxIlhas, x, z, 1.0, 0.2);
      if (!amIlha.ehTerra) continue;
      const amB = avaliarBiomaAncoras(
        amIlha.ilhaPrincipal,
        ctxBiomas,
        x,
        z,
        amIlha.mascara,
        amIlha.margemCosta,
        0,
        0,
      );
      encontrados.add(amB.bioma);
    }

    assert.ok(
      encontrados.size >= MIN_BIOMAS_CONTINENTE,
      `Seed ${s}: esperado >= ${MIN_BIOMAS_CONTINENTE} biomas em terra, obtido ${encontrados.size}: [${[...encontrados].sort((a, b) => a - b).join(', ')}]`,
    );
  }
});

test('biomaInicial escolhido aparece no ponto de spawn sugerido em terra', () => {
  for (const biomaInicial of [0, 1, 2, 3, 6, 7]) {
    const seedNum = hashSeed(`spawn-bioma-${biomaInicial}`);
    const mundo = gerarMundoContinente(seedNum, 0, 0, 40, biomaInicial);
    const ctxIlhas = criarContextoRuidoIlhas(seedNum);
    const ctxBiomas = criarContextoRuidoBiomas(seedNum);
    const [sx, sz] = mundo.spawnSugerido;
    const amIlha = avaliarIlhasNoPonto([mundo.continente], ctxIlhas, sx, sz, 1.0, 0.2);
    assert.equal(amIlha.ehTerra, true, `Spawn do bioma ${biomaInicial} deve estar em terra`);
    const amB = avaliarBiomaAncoras(
      amIlha.ilhaPrincipal,
      ctxBiomas,
      sx,
      sz,
      amIlha.mascara,
      amIlha.margemCosta,
      0,
      0,
    );
    assert.equal(amB.bioma, biomaInicial, `Spawn deveria cair no bioma ${biomaInicial}, caiu em ${amB.bioma}`);
  }
});

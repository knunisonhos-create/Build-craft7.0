import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarChunk } from './geracao';
import { PARAMETROS_PADRAO, TAMANHO_CHUNK } from '../tipos';
import {
  ESCALA_ROCHA_MINERAVEL_BASE,
  ESCALA_ROCHA_MINERAVEL_VAR,
  TIPOS_ROCHA_GRANDE,
  ehCandidatoRochaGrande,
  ladoCelulaRochaGrande,
} from './mundo/propsChunk';

test('rochas mineráveis têm metade do tamanho anterior (1.38–1.80 -> 0.69–0.90)', () => {
  assert.ok(Math.abs(ESCALA_ROCHA_MINERAVEL_BASE - 1.38 / 2) < 1e-9);
  assert.ok(Math.abs(ESCALA_ROCHA_MINERAVEL_BASE + ESCALA_ROCHA_MINERAVEL_VAR - 1.8 / 2) < 1e-9);
});

test('cada célula de bioma tem no máximo um candidato a rocha grande', () => {
  for (let b = 0; b < 23; b++) {
    const lado = ladoCelulaRochaGrande(b);
    assert.ok(lado >= 23 && lado <= 30, `lado razoável para bioma ${b}`);
    for (let cz = -2; cz < 2; cz++) {
      for (let cx = -2; cx < 2; cx++) {
        let n = 0;
        for (let z = cz * lado; z < (cz + 1) * lado; z++) {
          for (let x = cx * lado; x < (cx + 1) * lado; x++) {
            if (ehCandidatoRochaGrande(x, z, b, 777)) n++;
          }
        }
        assert.equal(n, 1);
      }
    }
  }
});

test('rochas grandes/veios aparecem de forma esparsa (~1 a cada 30×30 tiles) e com escala reduzida', () => {
  const mineraveis = new Set(['rocha_grande', 'veio_minerio', 'veio_carvao', 'veio_cobre', 'veio_ferro', 'veio_prata', 'veio_ouro']);
  let tiles = 0;
  let grandes = 0;
  let maiorEscalaMin = 0;
  for (const seed of ['adenilson', 'monstervinculum', 'abc']) {
    for (let cz = -9; cz < 9; cz++) {
      for (let cx = -9; cx < 9; cx++) {
        const res = gerarChunk(cx, cz, seed, 1, { ...PARAMETROS_PADRAO, seed });
        const d = res.dados;
        tiles += TAMANHO_CHUNK * TAMANHO_CHUNK;
        for (const lote of res.lotesProps ?? []) {
          if (!TIPOS_ROCHA_GRANDE.has(lote.tipo)) continue;
          for (let k = 0; k < lote.quantidade; k++) {
            const o = k * 9;
            const lx = Math.min(TAMANHO_CHUNK - 1, Math.max(0, Math.floor(lote.dados[o]) - cx * TAMANHO_CHUNK));
            const lz = Math.min(TAMANHO_CHUNK - 1, Math.max(0, Math.floor(lote.dados[o + 2]) - cz * TAMANHO_CHUNK));
            if (d.ehAnelNascente[lz * TAMANHO_CHUNK + lx] === 1) continue; // anel de nascente é proposital
            grandes++;
            if (mineraveis.has(lote.tipo)) maiorEscalaMin = Math.max(maiorEscalaMin, lote.dados[o + 3]);
          }
        }
      }
    }
  }
  const tilesPorRocha = tiles / Math.max(1, grandes);
  assert.ok(grandes > 0, 'deve haver rochas grandes no mundo');
  assert.ok(
    tilesPorRocha >= 600,
    `rochas grandes deveriam ser esparsas (~1/900 tiles), obtido 1 a cada ${tilesPorRocha.toFixed(0)} tiles`,
  );
  assert.ok(
    tilesPorRocha <= 2200,
    `rochas grandes não deveriam sumir do mundo, obtido 1 a cada ${tilesPorRocha.toFixed(0)} tiles`,
  );
  assert.ok(maiorEscalaMin > 0 && maiorEscalaMin <= 0.9 + 1e-6, `escala minerável máxima ${maiorEscalaMin}`);
});

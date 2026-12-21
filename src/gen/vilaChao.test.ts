import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarChunk } from './geracao';
import { PARAMETROS_PADRAO, TAMANHO_CHUNK } from '../tipos';
import { chunkDentroExclusaoJanela } from '../render/exclusaoJanelaLogica';

test('chunks da vila aplanada têm alturas finitas e malha de terreno não vazia', () => {
  const zona = { mundoX: 70, mundoZ: 70, alturaAlvo: 3, raioPlano: 17.5, raioTransicao: 6.5 };
  const params = { ...PARAMETROS_PADRAO, seed: 'vila-chao', zonasAplanadas: [zona] };
  const cx0 = Math.floor((zona.mundoX - 24) / TAMANHO_CHUNK);
  const cx1 = Math.floor((zona.mundoX + 24) / TAMANHO_CHUNK);
  for (let cz = cx0; cz <= cx1; cz++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const res = gerarChunk(cx, cz, 'vila-chao', 1, params);
      for (const h of res.dados.elevacao) assert.ok(Number.isFinite(h), 'altura finita');
      assert.ok(res.malhaTerreno, `chunk ${cx},${cz} deve ter malha de terreno`);
      assert.ok(res.malhaTerreno!.positions.length > 0);
      assert.ok(res.malhaTerreno!.indices.length > 0);
      for (const p of res.malhaTerreno!.positions) assert.ok(Number.isFinite(p));
    }
  }
});

test('chunks da janela inicial liberados após aplanar a vila passam a ser desenhados pelo streaming', () => {
  const caixa = { cxMin: 0, cxMax: 7, czMin: 0, czMax: 7 };
  const liberados = new Set<string>();
  assert.equal(chunkDentroExclusaoJanela(caixa, 4, 4, liberados), true);
  liberados.add('4,4');
  assert.equal(chunkDentroExclusaoJanela(caixa, 4, 4, liberados), false);
  assert.equal(chunkDentroExclusaoJanela(caixa, 5, 4, liberados), true);
  assert.equal(chunkDentroExclusaoJanela(caixa, 9, 9, liberados), false);
});

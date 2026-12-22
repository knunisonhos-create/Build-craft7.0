import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarChunk, obterCentroIlhaInicial, obterOuCriarContextoMundo } from './geracao';
import { PARAMETROS_PADRAO, TAMANHO_CHUNK } from '../tipos';
import { LISTA_BIOMAS } from '../dados/biomas';
import { LISTA_TILES, biomaPermiteCacto, obterClusterEspecial } from '../dados/tiles';

const SEEDS = ['abc', 'teste', '123', 'floresta', 'x9', 'buildcraft'];
const RAIO = 12;

interface Contagem {
  cactosForaArido: number;
  cactosArido: number;
  exemplos: string[];
}

function contarCactos(seed: string): Contagem {
  const p = { ...PARAMETROS_PADRAO, seed };
  const c = obterCentroIlhaInicial(p);
  const cx0 = Math.floor(c[0] / TAMANHO_CHUNK);
  const cz0 = Math.floor(c[1] / TAMANHO_CHUNK);
  const res: Contagem = { cactosForaArido: 0, cactosArido: 0, exemplos: [] };
  for (let cz = cz0 - RAIO; cz <= cz0 + RAIO; cz++) {
    for (let cx = cx0 - RAIO; cx <= cx0 + RAIO; cx++) {
      const r = gerarChunk(cx, cz, seed, 1, p);
      const lote = r.lotesProps.find((l) => l.tipo === 'cacto');
      if (!lote) continue;
      for (let k = 0; k < lote.dados.length; k += 9) {
        const gx = Math.floor(lote.dados[k]);
        const gz = Math.floor(lote.dados[k + 2]);
        const lx = gx - cx * TAMANHO_CHUNK;
        const lz = gz - cz * TAMANHO_CHUNK;
        if (lx < 0 || lz < 0 || lx >= TAMANHO_CHUNK || lz >= TAMANHO_CHUNK) continue;
        const i = lz * TAMANHO_CHUNK + lx;
        const bIdx = r.dados.bioma[i];
        if (biomaPermiteCacto(bIdx)) {
          res.cactosArido++;
        } else {
          res.cactosForaArido++;
          if (res.exemplos.length < 5) {
            res.exemplos.push(seed + ' @' + gx + ',' + gz + ' ' + LISTA_BIOMAS[bIdx]?.id + '/' + LISTA_TILES[r.dados.tile[i]]?.id);
          }
        }
      }
    }
  }
  return res;
}

test('cactos nunca nascem fora de biomas áridos (várias seeds)', () => {
  let totalArido = 0;
  for (const seed of SEEDS) {
    const c = contarCactos(seed);
    assert.equal(c.cactosForaArido, 0, 'cactos fora de bioma árido: ' + c.exemplos.join('; '));
    totalArido += c.cactosArido;
  }
  assert.ok(totalArido > 0, 'cactos devem continuar nascendo em biomas áridos');
});

test('pontos especiais cactal só existem em biomas áridos', () => {
  const idx = (id: string) => LISTA_BIOMAS.findIndex((b) => b.id === id);
  const naoAridos = LISTA_BIOMAS.map((b, i) => i).filter((i) => !biomaPermiteCacto(i));
  assert.ok(naoAridos.includes(idx('floresta_temperada')));
  let cactalDeserto = 0;
  for (const seed of ['abc', 'teste', '123', 'floresta']) {
    const seedNum = obterOuCriarContextoMundo(seed, { ...PARAMETROS_PADRAO, seed }).seedNum;
    for (let gz = -1200; gz < 1200; gz += 3) {
      for (let gx = -1200; gx < 1200; gx += 3) {
        for (const b of naoAridos) {
          const cl = obterClusterEspecial(gx, gz, seedNum, b);
          assert.ok(!cl || cl.tipo !== 'cactal', 'cactal em bioma ' + LISTA_BIOMAS[b].id);
        }
        const cd = obterClusterEspecial(gx, gz, seedNum, 3);
        if (cd && cd.tipo === 'cactal') cactalDeserto++;
        const semBioma = obterClusterEspecial(gx, gz, seedNum);
        assert.ok(!semBioma || semBioma.tipo !== 'cactal');
      }
    }
  }
  assert.ok(cactalDeserto > 0, 'deserto deve continuar tendo cactais');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarChunk } from '../gen/geracao';
import { LISTA_TILES, TILE_RGB, indiceTile } from '../dados/tiles';
import { PARAMETROS_PADRAO } from '../tipos';
import { chunksVisiveisMapa, contarCoresDistintas } from './mapaTerrenoLogica';
import {
  RAIO_REVELACAO_MAPA,
  RAIO_REVELACAO_MAPA_BASE,
  revelarAreaExplorada,
} from '../jogo/sobrevivenciaLogica';

function rgb(id: string): [number, number, number] {
  const i = indiceTile(id) * 3;
  return [TILE_RGB[i], TILE_RGB[i + 1], TILE_RGB[i + 2]];
}

test('cores do mapa distinguem água, neve/gelo, areia, rocha e grama (não é verde uniforme)', () => {
  const agua = rgb('mar');
  const neve = rgb('neve_acumulada');
  const areia = rgb('areia_dourada');
  const rocha = rgb('afloramento_rochoso');
  const grama = rgb('grama_baixa');
  const todas = [agua, neve, areia, rocha, grama].map((c) => c.join(','));
  assert.equal(new Set(todas).size, 5);
  assert.ok(agua[2] > agua[1] && agua[2] > agua[0], 'água azulada');
  assert.ok(neve[0] > 190 && neve[1] > 190 && neve[2] > 190, 'neve clara');
  assert.ok(areia[0] > areia[2] && areia[1] > areia[2], 'areia amarelada');
  assert.ok(grama[1] > grama[0] && grama[1] > grama[2], 'grama esverdeada');
  void LISTA_TILES;
});

test('chunks reais do mundo geram cores de terreno variadas para o mapa expandido', () => {
  const cores = new Set<string>();
  for (let cz = -6; cz <= 30; cz += 3) {
    for (let cx = -6; cx <= 30; cx += 3) {
      const res = gerarChunk(cx, cz, 'mapa-teste', 1, { ...PARAMETROS_PADRAO, seed: 'mapa-teste' });
      const tiles = res.dados.tile;
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i] * 3;
        cores.add(`${TILE_RGB[t]},${TILE_RGB[t + 1]},${TILE_RGB[t + 2]}`);
      }
    }
  }
  assert.ok(cores.size >= 4, `esperava várias cores de terreno, veio ${cores.size}`);
  const vis = chunksVisiveisMapa(256, 256, 780, 560, 4.2 * 1.8);
  assert.ok(vis.length > 10);
  assert.ok(contarCoresDistintas(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255, 1, 2, 3, 255])) === 2);
});

test('raio de revelação da névoa de guerra foi dobrado (22 -> 44 tiles)', () => {
  assert.equal(RAIO_REVELACAO_MAPA, RAIO_REVELACAO_MAPA_BASE * 2);
  assert.equal(RAIO_REVELACAO_MAPA, 44);
  const novo = new Set<string>();
  revelarAreaExplorada(novo, 0, 0);
  const antigo = new Set<string>();
  revelarAreaExplorada(antigo, 0, 0, 22);
  assert.ok(novo.size > antigo.size * 3, `novo=${novo.size} antigo=${antigo.size}`);
  // célula a ~40 tiles de distância agora é revelada; a 50 não
  assert.ok(novo.has(`${Math.floor(40 / 4)},0`));
  assert.ok(!novo.has(`${Math.floor(52 / 4)},0`));
});

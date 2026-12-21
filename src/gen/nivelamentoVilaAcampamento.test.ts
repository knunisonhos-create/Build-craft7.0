import assert from 'node:assert/strict';
import test from 'node:test';
import { gerarChunk, obterCentroIlhaInicial } from './geracao';
import { PARAMETROS_PADRAO, TAMANHO_CHUNK } from '../tipos';
import {
  ANGULO_HORTA_VILA,
  DIST_HORTA_CENTRO_VILA,
  HORTA_COLUNAS,
  HORTA_LINHAS,
  RAIO_PLANO_ACAMPAMENTO,
  RAIO_PLANO_VILA,
} from '../jogo/iaVilaLogica';
import { ColisaoProps3D } from '../render/colisaoProps';
import { centroGlobalChunkJanela } from '../render/exclusaoJanelaLogica';

const cacheChunks = new Map<string, ReturnType<typeof gerarChunk>['dados']>();

function lerTile(seed: string, params: typeof PARAMETROS_PADRAO, gx: number, gz: number) {
  const cx = Math.floor(gx / TAMANHO_CHUNK);
  const cz = Math.floor(gz / TAMANHO_CHUNK);
  const chave = seed + '|' + cx + ',' + cz + '|' + JSON.stringify(params.zonasAplanadas ?? []);
  let d = cacheChunks.get(chave);
  if (!d) {
    d = gerarChunk(cx, cz, seed, 1, params).dados;
    cacheChunks.set(chave, d);
  }
  const i = (gz - cz * TAMANHO_CHUNK) * TAMANHO_CHUNK + (gx - cx * TAMANHO_CHUNK);
  return { elevacao: d.elevacao[i], tipoAgua: d.tipoAgua[i] };
}

for (const seed of ['vila-chao', 'mundo42']) {
  test('vila + horta 4x7 e acampamento ficam planos na altura do poco/fogueira, sem agua (' + seed + ')', () => {
    const p0 = { ...PARAMETROS_PADRAO, seed };
    const [sx, sz] = obterCentroIlhaInicial(p0);
    const vx = Math.round(sx) + 20;
    const vz = Math.round(sz) + 12;
    const alvo = lerTile(seed, p0, vx, vz).elevacao;
    const centro = { x: vx + 0.5, z: vz + 0.5 };

    const pv = { ...p0, zonasAplanadas: [{ mundoX: centro.x, mundoZ: centro.z, alturaAlvo: alvo, raioPlano: RAIO_PLANO_VILA, raioTransicao: 7 }] };
    let baixo = 0;
    let alto = 0;
    for (let gz = vz - 24; gz <= vz + 24; gz++) {
      for (let gx = vx - 24; gx <= vx + 24; gx++) {
        const d = Math.hypot(gx + 0.5 - centro.x, gz + 0.5 - centro.z);
        if (d > RAIO_PLANO_VILA - 0.75) continue;
        const antes = lerTile(seed, p0, gx, gz).elevacao;
        if (antes < alvo - 0.01) baixo++;
        if (antes > alvo + 0.01) alto++;
        const dep = lerTile(seed, pv, gx, gz);
        assert.ok(Math.abs(dep.elevacao - alvo) < 1e-6, 'tile da vila nao esta na altura do poco');
        assert.equal(dep.tipoAgua, 0, 'agua dentro da vila');
      }
    }
    assert.ok(baixo > 0, 'deveria haver terreno baixo levantado');
    assert.ok(alto > 0, 'deveria haver terreno alto abaixado');

    const hx = centro.x + Math.cos(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
    const hz = centro.z + Math.sin(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
    for (const sxh of [-1, 1]) {
      for (const szh of [-1, 1]) {
        for (const m of [0, 2]) {
          const x = hx + sxh * (HORTA_COLUNAS * 0.5 + m);
          const z = hz + szh * (HORTA_LINHAS * 0.5 + m);
          assert.ok(Math.hypot(x - centro.x, z - centro.z) <= RAIO_PLANO_VILA, 'horta fora do raio plano');
          const dep = lerTile(seed, pv, Math.floor(x), Math.floor(z));
          assert.ok(Math.abs(dep.elevacao - alvo) < 1e-6);
          assert.equal(dep.tipoAgua, 0);
        }
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.35;
      assert.ok(8.4 + 2.6 < RAIO_PLANO_VILA);
      const dep = lerTile(seed, pv, Math.floor(centro.x + Math.cos(a) * 10.5), Math.floor(centro.z + Math.sin(a) * 10.5));
      assert.ok(Math.abs(dep.elevacao - alvo) < 1e-6);
    }

    const pc = { ...p0, zonasAplanadas: [{ mundoX: centro.x, mundoZ: centro.z, alturaAlvo: alvo, raioPlano: RAIO_PLANO_ACAMPAMENTO, raioTransicao: 5 }] };
    for (let gz = vz - 9; gz <= vz + 9; gz++) {
      for (let gx = vx - 9; gx <= vx + 9; gx++) {
        const d = Math.hypot(gx + 0.5 - centro.x, gz + 0.5 - centro.z);
        if (d > RAIO_PLANO_ACAMPAMENTO - 0.75) continue;
        const dep = lerTile(seed, pc, gx, gz);
        assert.ok(Math.abs(dep.elevacao - alvo) < 1e-6, 'acampamento nao plano na altura da fogueira');
        assert.equal(dep.tipoAgua, 0);
      }
    }
    assert.ok(Math.hypot(1.5, 0.8) + 1.2 < RAIO_PLANO_ACAMPAMENTO);
  });
}

test('poco central da vila tem colisao solida (jogador nao atravessa o centro)', () => {
  const col = new ColisaoProps3D();
  col.registrarCilindros('vila_estruturas', [{ x: 10, z: 10, yBase: 2.5, raio: 1.15, altura: 3.1 }]);
  const [x, z] = col.resolverColisaoHorizontal(10, 10, 3.0, 1.7, 0.35);
  assert.ok(Math.hypot(x - 10, z - 10) >= 1.15 + 0.35 - 1e-6);
  const [x2, z2] = col.resolverColisaoHorizontal(10.9, 10, 3.0, 1.7, 0.35);
  assert.ok(Math.hypot(x2 - 10, z2 - 10) >= 1.15 + 0.35 - 1e-6);
  const livre = col.resolverColisaoHorizontal(13, 10, 3.0, 1.7, 0.35);
  assert.deepEqual(livre, [13, 10]);
});

test('centro global dos chunks da janela inicial nao soma a origem da janela', () => {
  const origemJanelaX = 208;
  const offsetCenaX = -origemJanelaX - 72;
  const centroGlobal = 13 * 16 + 8;
  const userData = centroGlobal + offsetCenaX;
  assert.equal(centroGlobalChunkJanela(userData, offsetCenaX), centroGlobal);
});

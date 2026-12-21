import assert from 'node:assert/strict';
import test from 'node:test';
import { LISTA_TILES } from '../dados/tiles';
import { construirMalhaChunk } from './malhaChunks';
import { criarContextoGeracaoMundo, gerarChunk, obterCentroIlhaInicial } from '../gen/geracao';
import { AGUA_FOZ, AGUA_LAGOA, AGUA_MAR, AGUA_NENHUMA, AGUA_RIO } from '../gen/rios';
import { RuidoSimplex2D } from '../gen/ruido';
import {
  ALTURA_AGUA_MAR,
  ALTURA_LAJE,
  PARAMETROS_PADRAO,
  TAMANHO_CHUNK,
  type DadosChunkPuro,
} from '../tipos';

const TILE_SECO = LISTA_TILES.findIndex((t) => !t.ehAgua);

function criarDadosChunkTeste(cx = 0, cz = 0): DadosChunkPuro {
  const n = TAMANHO_CHUNK * TAMANHO_CHUNK;
  const dimHalo1 = TAMANHO_CHUNK + 2;
  const haloN = dimHalo1 * dimHalo1;
  return {
    cx,
    cz,
    lod: 1,
    seed: 'teste',
    dimHalo1,
    altitude: new Float32Array(n).fill(0.5),
    lajes: new Int16Array(n).fill(20),
    elevacao: new Float32Array(n).fill(5.0),
    inclinacao: new Float32Array(n),
    temperatura: new Float32Array(n).fill(22),
    umidade: new Float32Array(n).fill(0.6),
    bioma: new Uint8Array(n).fill(1),
    vegetacao: new Float32Array(n).fill(0.5),
    fertilidade: new Float32Array(n).fill(0.5),
    pedregosidade: new Float32Array(n).fill(0.1),
    fluxo: new Float32Array(n).fill(0.4),
    tipoAgua: new Uint8Array(n).fill(AGUA_NENHUMA),
    tile: new Uint16Array(n).fill(TILE_SECO),
    escarpa: new Uint8Array(n),
    fluxoDirX: new Float32Array(n).fill(1),
    fluxoDirY: new Float32Array(n).fill(0),
    aguaLajes: new Int16Array(n),
    ehNascente: new Uint8Array(n),
    ehAnelNascente: new Uint8Array(n),
    haloLajes: new Int16Array(haloN).fill(20),
    haloElevacao: new Float32Array(haloN).fill(5.0),
    haloAltitude: new Float32Array(haloN).fill(0.5),
    haloTipoAgua: new Uint8Array(haloN).fill(AGUA_NENHUMA),
    haloTile: new Uint16Array(haloN).fill(TILE_SECO),
    haloAguaLajes: new Int16Array(haloN),
    estatisticas: {
      histogramaDelta: new Uint32Array(8),
      bordasTerra: 0,
      bordasBarranco: 0,
      tilesAlteradosAbertura: 0,
      tilesAlteradosEsbeltez: 0,
      tilesAlteradosEspigao: 0,
      tempos: {
        macroMs: 0,
        biomasMs: 0,
        envelopeMs: 0,
        alturaMs: 0,
        aguaMs: 0,
        tilesMs: 0,
        posProcMs: 0,
        malhaMs: 0,
        propsMs: 0,
        totalMs: 0,
      },
    },
  };
}

const TILE_RIO = LISTA_TILES.findIndex((t) => t.id === 'agua_rasa_rio_corrente');

function pintarAguaTile(
  d: DadosChunkPuro,
  lx: number,
  lz: number,
  tipo: number,
  aguaLaje: number,
  lajeFundo = Math.max(1, aguaLaje - 2),
): void {
  const hx = lx + 1;
  const hz = lz + 1;
  const hi = hz * d.dimHalo1 + hx;
  d.haloTipoAgua[hi] = tipo;
  d.haloAguaLajes[hi] = aguaLaje;
  d.haloLajes[hi] = lajeFundo;
  d.haloElevacao[hi] = lajeFundo * ALTURA_LAJE;
  d.haloTile[hi] = TILE_RIO;
  if (lx >= 0 && lx < TAMANHO_CHUNK && lz >= 0 && lz < TAMANHO_CHUNK) {
    const ci = lz * TAMANHO_CHUNK + lx;
    d.tipoAgua[ci] = tipo;
    d.aguaLajes[ci] = aguaLaje;
    d.lajes[ci] = lajeFundo;
    d.elevacao[ci] = lajeFundo * ALTURA_LAJE;
    d.tile[ci] = TILE_RIO;
  }
}

test('rio em encosta: degraus <= 2 lajes viram rampas inclinadas sem cachoeira nem parede lateral contra terra', () => {
  const d = criarDadosChunkTeste(0, 0);
  // Canal ao longo de z = 6..8 descendo de 12 -> 10 -> 8 -> 7 -> 6 (diferenças de 1 e 2 lajes)
  const niveis = [12, 12, 10, 10, 8, 8, 7, 7, 6, 6];
  for (let i = 0; i < niveis.length; i++) {
    const lx = 2 + i;
    const h = niveis[i];
    for (let lz = 6; lz <= 8; lz++) {
      // Fundo irregular sob a água (varia entre h-1 e h-4) não deve alterar o nível da superfície!
      const fundoVar = (lx + lz) % 2 === 0 ? h - 1 : h - 4;
      pintarAguaTile(d, lx, lz, AGUA_RIO, h, fundoVar);
    }
    // Margens secas acima do nível da água
    for (const lzMargem of [5, 9]) {
      const ci = lzMargem * TAMANHO_CHUNK + lx;
      const hi = (lzMargem + 1) * d.dimHalo1 + (lx + 1);
      d.lajes[ci] = h + 2;
      d.elevacao[ci] = (h + 2) * ALTURA_LAJE;
      d.haloLajes[hi] = h + 2;
      d.haloElevacao[hi] = (h + 2) * ALTURA_LAJE;
    }
  }

  const ruido = new RuidoSimplex2D(123);
  const { malhaAgua } = construirMalhaChunk(d, 123, ruido, PARAMETROS_PADRAO, false);
  assert.ok(malhaAgua, 'malhaAgua deve ser gerada');

  // Nenhuma face de cachoeira (tipo === 6) nem face lateral contra terra deve existir
  let qtdCachoeira = 0;
  let temInclinacao = false;
  const ysTopo = new Set<number>();
  for (let v = 0; v < malhaAgua.tipos.length; v++) {
    if (Math.abs(malhaAgua.tipos[v] - 6) < 0.1) qtdCachoeira++;
    const y = malhaAgua.positions[v * 3 + 1];
    ysTopo.add(Math.round(y * 1000) / 1000);
  }
  assert.equal(qtdCachoeira, 0, 'desníveis <= 2 lajes não devem gerar cachoeiras verticais');

  // Verifica que há alturas intermediárias de rampa (ex.: (12+10)/2 = 11 lajes = 2.75, (8+7)/2 = 7.5 lajes = 1.875)
  temInclinacao = ysTopo.has(2.75) && ysTopo.has(1.875);
  assert.ok(temInclinacao, `cantos devem formar rampas contínuas entre degraus <= 2 lajes (ys=${Array.from(ysTopo).join(',')})`);

  // Verifica que vértices compartilhados na divisa entre tiles da rampa possuem exatamente a mesma altura Y
  const mapaVertices = new Map<string, number>();
  for (let v = 0; v < malhaAgua.tipos.length; v++) {
    const x = Math.round(malhaAgua.positions[v * 3] * 1000);
    const y = malhaAgua.positions[v * 3 + 1];
    const z = Math.round(malhaAgua.positions[v * 3 + 2] * 1000);
    const key = `${x},${z}`;
    const prev = mapaVertices.get(key);
    if (prev !== undefined) {
      assert.ok(Math.abs(prev - y) < 1e-5, `fresta encontrada em (${x / 1000},${z / 1000}): ${prev} vs ${y}`);
    } else {
      mapaVertices.set(key, y);
    }
  }

  // Verifica que o fundo irregular sob a água não criou "calombos" na superfície plana de um mesmo trecho (lx = 2..3 -> nível 12 -> Y = 3.0)
  for (let v = 0; v < malhaAgua.tipos.length; v++) {
    const x = malhaAgua.positions[v * 3];
    const y = malhaAgua.positions[v * 3 + 1];
    const z = malhaAgua.positions[v * 3 + 2];
    if (x >= 2 && x <= 3 && z >= 6 && z <= 9) {
      assert.ok(Math.abs(y - 3.0) < 1e-5, `trecho plano deve permanecer em Y=3.0 independente do fundo, veio ${y}`);
    }
  }
});

test('cachoeira: queda >= 5 lajes emite cortina vertical sem tijolo saliente e com crista inclinada no topo', () => {
  const d = criarDadosChunkTeste(0, 0);
  // Topo em lx = 4..5 nível 10 (2.5m, leito 8), queda em lx = 6..7 nível 5 (1.25m, leito 3 -> diferença 5 lajes)
  for (let lz = 6; lz <= 8; lz++) {
    pintarAguaTile(d, 4, lz, AGUA_RIO, 10, 8);
    pintarAguaTile(d, 5, lz, AGUA_RIO, 10, 8);
    pintarAguaTile(d, 6, lz, AGUA_RIO, 5, 3);
    pintarAguaTile(d, 7, lz, AGUA_RIO, 5, 3);
  }
  const ruido = new RuidoSimplex2D(456);
  const { malhaAgua } = construirMalhaChunk(d, 456, ruido, PARAMETROS_PADRAO, false);
  assert.ok(malhaAgua);

  let verticesCachoeira = 0;
  let verticesTijoloTopo = 0;
  let temCristaInclinada = false;
  for (let v = 0; v < malhaAgua.tipos.length; v++) {
    const x = malhaAgua.positions[v * 3];
    const y = malhaAgua.positions[v * 3 + 1];
    const z = malhaAgua.positions[v * 3 + 2];
    if (Math.abs(malhaAgua.tipos[v] - 2) < 0.1) {
      verticesTijoloTopo++;
    }
    if (Math.abs(malhaAgua.tipos[v] - 6) < 0.1) {
      verticesCachoeira++;
      // Toda face vertical de cachoeira deve ficar rente à transição x = 6 (+ desloc 0.004) e dentro de z [6, 9]
      assert.ok(x >= 5.99 && x <= 6.01, `cachoeira com deslocamento excessivo/tijolo: x=${x}`);
      assert.ok(z >= 5.99 && z <= 9.01, `cachoeira encostando na margem seca: z=${z}`);
      assert.ok(y >= 1.24 && y <= 2.51, `altura fora da queda [1.25, 2.5]: y=${y}`);
    } else if (Math.abs(x - 6) < 1e-4 && y > 1.5 && y < 2.49) {
      temCristaInclinada = true;
    }
  }
  assert.ok(verticesCachoeira > 0, 'queda de 5 lajes deve emitir face vertical de cachoeira');
  assert.equal(verticesTijoloTopo, 0, 'tijolo saliente de topo (tipo 2) deve estar removido');
  assert.ok(temCristaInclinada, 'topo da cachoeira em x=6 deve ter inclinação suavizada na crista');
});

test('lagoa na divisa de chunks e rio encontrando o mar em geração real determinística', () => {
  const params = { ...PARAMETROS_PADRAO, seed: 'teste-agua-encosta-77' };
  const ctx = createContextoTeste(params);
  const [sx, sz] = obterCentroIlhaInicial(params);
  const cx0 = Math.floor(sx / TAMANHO_CHUNK);
  const cz0 = Math.floor(sz / TAMANHO_CHUNK);

  let totalRios = 0;
  let subidasRio = 0;
  let lagoasDivisaValidas = 0;
  let aguaAcimaMargemSeca = 0;

  const chunks = new Map<string, ReturnType<typeof gerarChunk>>();
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const cx = cx0 + dx;
      const cz = cz0 + dz;
      const res = gerarChunk(cx, cz, params.seed, 1, params, ctx);
      chunks.set(`${cx},${cz}`, res);
    }
  }

  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      const cx = cx0 + dx;
      const cz = cz0 + dz;
      const cur = chunks.get(`${cx},${cz}`)!;
      const east = chunks.get(`${cx + 1},${cz}`);
      const south = chunks.get(`${cx},${cz + 1}`);

      const d = cur.dados;
      for (let lz = 0; lz < TAMANHO_CHUNK; lz++) {
        for (let lx = 0; lx < TAMANHO_CHUNK; lx++) {
          const ci = lz * TAMANHO_CHUNK + lx;
          const ta = d.tipoAgua[ci];
          if (ta === AGUA_RIO) {
            totalRios++;
            const hCur = d.aguaLajes[ci];
            const fx = d.fluxoDirX[ci];
            const fz = d.fluxoDirY[ci];
            const stepX = Math.abs(fx) >= Math.abs(fz) ? Math.sign(fx) : 0;
            const stepZ = Math.abs(fz) > Math.abs(fx) ? Math.sign(fz) : 0;
            if (stepX !== 0 || stepZ !== 0) {
              const ni = (lz + 1 + stepZ) * d.dimHalo1 + (lx + 1 + stepX);
              if (d.haloTipoAgua[ni] === AGUA_RIO && d.haloAguaLajes[ni] > hCur) {
                subidasRio++;
              }
            }
            for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const ni = (lz + 1 + oz) * d.dimHalo1 + (lx + 1 + ox);
              const taViz = d.haloTipoAgua[ni];
              if (taViz === AGUA_NENHUMA && hCur >= 1 && d.haloLajes[ni] < hCur) {
                aguaAcimaMargemSeca++;
              }
            }
          }
        }
      }

      // Divisa Leste: verifica halo idêntico, lagoa no mesmo nível e vértices sem frestas
      if (east) {
        const dE = east.dados;
        for (let lz = 0; lz < TAMANHO_CHUNK; lz++) {
          const ciW = lz * TAMANHO_CHUNK + (TAMANHO_CHUNK - 1);
          const ciE = lz * TAMANHO_CHUNK;
          assert.equal(
            d.haloAguaLajes[(lz + 1) * d.dimHalo1 + TAMANHO_CHUNK],
            dE.haloAguaLajes[(lz + 1) * dE.dimHalo1],
            `halo W/E divergente em (${cx},${cz}) lz=${lz}`,
          );
          if (d.tipoAgua[ciW] === AGUA_LAGOA && dE.tipoAgua[ciE] === AGUA_LAGOA) {
            assert.equal(
              d.aguaLajes[ciW],
              dE.aguaLajes[ciE],
              `lagoa na divisa de chunk (${cx},${cz})-(${cx + 1},${cz}) z=${lz} deve ter mesmo nível`,
            );
            lagoasDivisaValidas++;
          }
        }
        if (cur.malhaAgua && east.malhaAgua) {
          const seamX = (cx + 1) * TAMANHO_CHUNK;
          const vertsW = coletarVertsBorda(cur.malhaAgua.positions, cur.malhaAgua.tipos, seamX, 'x');
          const vertsE = coletarVertsBorda(east.malhaAgua.positions, east.malhaAgua.tipos, seamX, 'x');
          for (const [k, ysW] of vertsW.entries()) {
            const ysE = vertsE.get(k);
            if (!ysE) continue;
            // Qualquer par onde os dois chunks não têm queda > 2 lajes deve coincidir exatamente
            const gzVert = k / 100;
            const lz = Math.floor(gzVert - cz * TAMANHO_CHUNK);
            const checarPar = (rowLz: number) => {
              if (rowLz < 0 || rowLz >= TAMANHO_CHUNK) return false;
              const tiW = d.tipoAgua[rowLz * TAMANHO_CHUNK + (TAMANHO_CHUNK - 1)];
              const tiE = dE.tipoAgua[rowLz * TAMANHO_CHUNK];
              if (tiW === AGUA_NENHUMA || tiE === AGUA_NENHUMA) return false;
              const hW = tiW === AGUA_MAR || tiW === AGUA_FOZ ? 0 : d.aguaLajes[rowLz * TAMANHO_CHUNK + (TAMANHO_CHUNK - 1)];
              const hE = tiE === AGUA_MAR || tiE === AGUA_FOZ ? 0 : dE.aguaLajes[rowLz * TAMANHO_CHUNK];
              return Math.abs(hW - hE) <= 4;
            };
            const parConectado =
              Math.abs(gzVert - Math.round(gzVert)) > 1e-3
                ? checarPar(lz)
                : checarPar(lz - 1) || checarPar(lz);
            if (parConectado) {
              const temMatch = ysW.some((yW) => ysE.some((yE) => Math.abs(yW - yE) < 1e-5));
              assert.ok(
                temMatch,
                `emenda Leste X=${seamX} Z=${gzVert}: [${ysW.join(',')}] vs [${ysE.join(',')}]`,
              );
            }
          }
        }
      }

      // Divisa Sul: verifica halo idêntico, lagoa no mesmo nível e vértices sem frestas
      if (south) {
        const dS = south.dados;
        for (let lx = 0; lx < TAMANHO_CHUNK; lx++) {
          const ciN = (TAMANHO_CHUNK - 1) * TAMANHO_CHUNK + lx;
          const ciS = lx;
          assert.equal(
            d.haloAguaLajes[TAMANHO_CHUNK * d.dimHalo1 + lx + 1],
            dS.haloAguaLajes[lx + 1],
            `halo N/S divergente em (${cx},${cz}) lx=${lx}`,
          );
          if (d.tipoAgua[ciN] === AGUA_LAGOA && dS.tipoAgua[ciS] === AGUA_LAGOA) {
            assert.equal(
              d.aguaLajes[ciN],
              dS.aguaLajes[ciS],
              `lagoa na divisa Sul de (${cx},${cz}) x=${lx} deve ter mesmo nível`,
            );
            lagoasDivisaValidas++;
          }
        }
        if (cur.malhaAgua && south.malhaAgua) {
          const seamZ = (cz + 1) * TAMANHO_CHUNK;
          const vertsN = coletarVertsBorda(cur.malhaAgua.positions, cur.malhaAgua.tipos, seamZ, 'z');
          const vertsS = coletarVertsBorda(south.malhaAgua.positions, south.malhaAgua.tipos, seamZ, 'z');
          for (const [k, ysN] of vertsN.entries()) {
            const ysS = vertsS.get(k);
            if (!ysS) continue;
            const gxVert = k / 100;
            const lx = Math.floor(gxVert - cx * TAMANHO_CHUNK);
            const checarPar = (colLx: number) => {
              if (colLx < 0 || colLx >= TAMANHO_CHUNK) return false;
              const tiN = d.tipoAgua[(TAMANHO_CHUNK - 1) * TAMANHO_CHUNK + colLx];
              const tiS = dS.tipoAgua[colLx];
              if (tiN === AGUA_NENHUMA || tiS === AGUA_NENHUMA) return false;
              const hN = tiN === AGUA_MAR || tiN === AGUA_FOZ ? 0 : d.aguaLajes[(TAMANHO_CHUNK - 1) * TAMANHO_CHUNK + colLx];
              const hS = tiS === AGUA_MAR || tiS === AGUA_FOZ ? 0 : dS.aguaLajes[colLx];
              return Math.abs(hN - hS) <= 4;
            };
            const parConectado =
              Math.abs(gxVert - Math.round(gxVert)) > 1e-3
                ? checarPar(lx)
                : checarPar(lx - 1) || checarPar(lx);
            if (parConectado) {
              const temMatch = ysN.some((yN) => ysS.some((yS) => Math.abs(yN - yS) < 1e-5));
              assert.ok(
                temMatch,
                `emenda Sul Z=${seamZ} X=${gxVert}: [${ysN.join(',')}] vs [${ysS.join(',')}]`,
              );
            }
          }
        }
      }
    }
  }

  assert.ok(totalRios > 0, 'seed de teste deve conter rios');
  assert.ok(lagoasDivisaValidas > 0, 'seed de teste deve conter lagoas atravessando divisas de chunks');
  assert.equal(subidasRio, 0, 'água de rio nunca deve subir no sentido da correnteza');
  assert.equal(aguaAcimaMargemSeca, 0, 'margem seca nunca deve ficar abaixo do nível da água');
});

test('encontro do rio com o mar: foz no nível 0 conecta suavemente em rampa sem degrau nem parede contra o oceano', () => {
  const d = criarDadosChunkTeste(0, 0);
  const TILE_FOZ = LISTA_TILES.findIndex((t) => t.id === 'foz_de_rio');
  const TILE_MAR = LISTA_TILES.findIndex((t) => t.id === 'mar');

  // Rio desce 2 -> 1 -> foz (0) -> mar (0) entre lx = 4..12, lz = 6..8
  for (let lz = 6; lz <= 8; lz++) {
    pintarAguaTile(d, 4, lz, AGUA_RIO, 2, 0);
    pintarAguaTile(d, 5, lz, AGUA_RIO, 2, 0);
    pintarAguaTile(d, 6, lz, AGUA_RIO, 1, 0);
    pintarAguaTile(d, 7, lz, AGUA_RIO, 1, 0);
    for (let lx = 8; lx <= 9; lx++) {
      pintarAguaTile(d, lx, lz, AGUA_FOZ, 0, 0);
      d.tile[lz * TAMANHO_CHUNK + lx] = TILE_FOZ;
      d.haloTile[(lz + 1) * d.dimHalo1 + (lx + 1)] = TILE_FOZ;
    }
    for (let lx = 10; lx <= 12; lx++) {
      pintarAguaTile(d, lx, lz, AGUA_MAR, 0, -2);
      d.tile[lz * TAMANHO_CHUNK + lx] = TILE_MAR;
      d.haloTile[(lz + 1) * d.dimHalo1 + (lx + 1)] = TILE_MAR;
    }
  }

  const ruido = new RuidoSimplex2D(999);
  const { malhaAgua } = construirMalhaChunk(d, 999, ruido, PARAMETROS_PADRAO, false);
  assert.ok(malhaAgua, 'malhaAgua da foz deve ser gerada');

  // Nenhuma face de cachoeira deve existir no encontro rio -> foz -> mar (1 -> 0 está dentro da rampa)
  for (let v = 0; v < malhaAgua.tipos.length; v++) {
    assert.ok(Math.abs(malhaAgua.tipos[v] - 6) > 0.1, 'foz e encontro com o mar não devem gerar cachoeira vertical');
    const x = malhaAgua.positions[v * 3];
    const y = malhaAgua.positions[v * 3 + 1];
    if (Math.abs(x - 8) < 1e-4) {
      assert.ok(Math.abs(y - 0.125) < 1e-5, `transição rio(1)->foz(0) deve formar rampa em 0.125, veio ${y}`);
    } else if (x >= 9 && x <= 13) {
      assert.ok(Math.abs(y - ALTURA_AGUA_MAR) < 1e-5, `encontro foz/mar deve estar nivelado em ${ALTURA_AGUA_MAR}, veio ${y} em x=${x}`);
    }
  }
});

function createContextoTeste(params: typeof PARAMETROS_PADRAO) {
  return criarContextoGeracaoMundo(params.seed, 777, params);
}

function coletarVertsBorda(
  positions: Float32Array,
  tipos: Float32Array,
  valorCoord: number,
  eixo: 'x' | 'z',
): Map<number, number[]> {
  const mapa = new Map<number, number[]>();
  for (let i = 0; i < tipos.length; i++) {
    if (tipos[i] > 5.5) continue;
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const match = eixo === 'x' ? Math.abs(x - valorCoord) < 1e-4 : Math.abs(z - valorCoord) < 1e-4;
    if (!match) continue;
    const outro = Math.round((eixo === 'x' ? z : x) * 100);
    let arr = mapa.get(outro);
    if (!arr) {
      arr = [];
      mapa.set(outro, arr);
    }
    arr.push(y);
  }
  return mapa;
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { LISTA_TILES } from '../dados/tiles';
import { gerarChunk, gerarIlhaCompleta } from './geracao';
import {
  filtrarLotesPropsForaChunks,
  sincronizarChunksNoMapaInicial,
} from './mundo/sincronizarMapaAplanamento';
import { avaliarAlturaSuperficieMapa } from './relevoSuperficie';
import {
  RAIO_CHECAGEM_ACAMPAMENTO,
  RAIO_CHECAGEM_VILA,
  avaliarAreaEstruturaNoMapa,
  escolherLocalAcampamento,
  escolherLocalVila,
} from '../jogo/escolhaLocalEstrutura';
import {
  ANGULO_HORTA_VILA,
  DIST_HORTA_CENTRO_VILA,
  RAIO_PLANO_ACAMPAMENTO,
  RAIO_PLANO_VILA,
} from '../jogo/iaVilaLogica';
import { escolherSpawnJogador } from '../jogo/mundoAtivo';
import { ALTURA_LAJE, PARAMETROS_PADRAO, TAMANHO_CHUNK, type LotePropInstancias } from '../tipos';
import { VilaHexagonal } from '../render/vila';

const SEEDS_SECA = [
  'tropico-415',
  'vila-chao',
  'mundo42',
  'floresta-99',
  'serra-7',
  'planicie-2026',
];

test('escolha de local do acampamento e da vila rejeita agua e encostas ingremes em 6 seeds (antes do aplanamento)', () => {
  for (const seed of SEEDS_SECA) {
    const mapa = gerarIlhaCompleta({ ...PARAMETROS_PADRAO, seed, tamanho: 128 });
    const { spawn } = escolherSpawnJogador(mapa);
    const camp = escolherLocalAcampamento(mapa, spawn.x, spawn.y, 0);
    const vila = escolherLocalVila(mapa, camp.gx, camp.gz);

    const avCamp = avaliarAreaEstruturaNoMapa(mapa, camp.gx, camp.gz, RAIO_CHECAGEM_ACAMPAMENTO);
    assert.equal(
      avCamp.aguaCount,
      0,
      `Seed ${seed}: acampamento em (${camp.gx},${camp.gz}) tinha ${avCamp.aguaCount} tiles de agua no raio ${RAIO_CHECAGEM_ACAMPAMENTO}`,
    );
    assert.equal(
      avCamp.degrausIngremes,
      0,
      `Seed ${seed}: acampamento em (${camp.gx},${camp.gz}) tinha ${avCamp.degrausIngremes} degraus ingremes`,
    );

    const avVila = avaliarAreaEstruturaNoMapa(mapa, vila.gx, vila.gz, RAIO_CHECAGEM_VILA);
    assert.equal(
      avVila.aguaCount,
      0,
      `Seed ${seed}: vila em (${vila.gx},${vila.gz}) tinha ${avVila.aguaCount} tiles de agua no raio ${RAIO_CHECAGEM_VILA}`,
    );

    const distEntre = Math.hypot(vila.gx - camp.gx, vila.gz - camp.gz);
    assert.ok(
      distEntre >= 30,
      `Seed ${seed}: vila e acampamento ficaram muito proximos (dist=${distEntre.toFixed(1)})`,
    );
  }
});

test('sincronizacao de chunks aplanados unifica visual, fisica (avaliarAlturaSuperficieMapa), agua e props/colisores', () => {
  const seed = 'vila-chao';
  const mapa = gerarIlhaCompleta({ ...PARAMETROS_PADRAO, seed, tamanho: 128 });
  const origX = mapa.origemX ?? 0;
  const origZ = mapa.origemZ ?? 0;
  const metade = mapa.tamanho * 0.5;
  const offsetCenaX = -origX - metade;
  const offsetCenaZ = -origZ - metade;

  const { spawn } = escolherSpawnJogador(mapa);
  const camp = escolherLocalAcampamento(mapa, spawn.x, spawn.y, 0);
  const vila = escolherLocalVila(mapa, camp.gx, camp.gz);

  const zonas = [
    {
      mundoX: camp.cenaX - offsetCenaX,
      mundoZ: camp.cenaZ - offsetCenaZ,
      alturaAlvo: camp.alturaBase,
      raioPlano: RAIO_PLANO_ACAMPAMENTO,
      raioTransicao: 5.0,
    },
    {
      mundoX: vila.cenaX - offsetCenaX,
      mundoZ: vila.cenaZ - offsetCenaZ,
      alturaAlvo: vila.alturaBase,
      raioPlano: RAIO_PLANO_VILA,
      raioTransicao: 7.0,
    },
  ];
  const paramsComZonas = { ...mapa.parametros, zonasAplanadas: zonas };

  // Regenera todos os chunks afetados pelas duas zonas e sincroniza no mapa inicial
  const regenerados = [];
  const chavesRegeneradas = new Set<string>();
  for (const zona of zonas) {
    const raioTotal = zona.raioPlano + zona.raioTransicao + 3;
    const cxMin = Math.floor((zona.mundoX - raioTotal) / TAMANHO_CHUNK);
    const cxMax = Math.floor((zona.mundoX + raioTotal) / TAMANHO_CHUNK);
    const czMin = Math.floor((zona.mundoZ - raioTotal) / TAMANHO_CHUNK);
    const czMax = Math.floor((zona.mundoZ + raioTotal) / TAMANHO_CHUNK);
    for (let cz = czMin; cz <= czMax; cz++) {
      for (let cx = cxMin; cx <= cxMax; cx++) {
        const chave = `${cx},${cz}`;
        if (chavesRegeneradas.has(chave)) continue;
        chavesRegeneradas.add(chave);
        const res = gerarChunk(cx, cz, seed, 1, paramsComZonas);
        regenerados.push({ cx, cz, dados: res.dados });
      }
    }
  }

  const atualizados = sincronizarChunksNoMapaInicial(mapa, origX, origZ, regenerados);
  assert.ok(atualizados > 0, 'deveria atualizar tiles no mapa inicial');

  // Verifica que TODOS os tiles internos do acampamento e da vila (incl. horta) tem fisica === visual e zero agua
  const verificarDiscoPlano = (centroGx: number, centroGz: number, raioPlano: number, alturaAlvo: number, nome: string) => {
    const lajeAlvo = Math.max(1, Math.round(alturaAlvo / ALTURA_LAJE));
    const rChecar = raioPlano - 1.0;
    let checados = 0;
    for (let tz = Math.max(1, Math.floor(centroGz - rChecar)); tz <= Math.min(mapa.tamanho - 2, Math.ceil(centroGz + rChecar)); tz++) {
      for (let tx = Math.max(1, Math.floor(centroGx - rChecar)); tx <= Math.min(mapa.tamanho - 2, Math.ceil(centroGx + rChecar)); tx++) {
        const dist = Math.hypot(tx - centroGx, tz - centroGz);
        if (dist > rChecar) continue;
        const idx = tz * mapa.tamanho + tx;
        assert.equal(mapa.lajes[idx], lajeAlvo, `${nome}: laje em (${tx},${tz}) fora do plato`);
        assert.equal(mapa.elevacao[idx], alturaAlvo, `${nome}: elevacao em (${tx},${tz}) fora do plato`);
        assert.equal(mapa.tipoAgua[idx], 0, `${nome}: tipoAgua residual em (${tx},${tz})`);
        assert.equal(Boolean(LISTA_TILES[mapa.tile[idx]]?.ehAgua), false, `${nome}: tile de agua residual em (${tx},${tz})`);

        // Consulta exata usada pela fisica do jogador e criaturas (avaliarAlturaSuperficieMapa)
        const yCentro = avaliarAlturaSuperficieMapa(mapa, tx, tz, 0.5, 0.5);
        const yCanto = avaliarAlturaSuperficieMapa(mapa, tx, tz, 0.15, 0.85);
        assert.equal(yCentro, alturaAlvo, `${nome}: fisica centro (${tx},${tz}) != altura visual ${alturaAlvo}`);
        assert.equal(yCanto, alturaAlvo, `${nome}: fisica canto (${tx},${tz}) != altura visual ${alturaAlvo}`);
        checados++;
      }
    }
    assert.ok(checados > 50, `${nome}: poucos tiles checados (${checados})`);
  };

  verificarDiscoPlano(camp.gx, camp.gz, RAIO_PLANO_ACAMPAMENTO, camp.alturaBase, 'acampamento');
  verificarDiscoPlano(vila.gx, vila.gz, RAIO_PLANO_VILA, vila.alturaBase, 'vila');

  // Verifica filtragem de props/colisores antigos nos chunks liberados
  const lotesMock: LotePropInstancias[] = [
    {
      tipo: 'pedra',
      quantidade: 2,
      dados: new Float32Array([
        // Prop dentro da vila (deve ser removido)
        vila.cenaX, vila.alturaBase, vila.cenaZ, 1, 0, 1, 1, 1, 0,
        // Prop bem fora de qualquer chunk regenerado (deve ser mantido)
        vila.cenaX + 999, 2.0, vila.cenaZ + 999, 1, 0, 1, 1, 1, 0,
      ]),
    },
  ];
  const filtrados = filtrarLotesPropsForaChunks(lotesMock, offsetCenaX, offsetCenaZ, chavesRegeneradas);
  assert.equal(filtrados.length, 1);
  assert.equal(filtrados[0].quantidade, 1);
  assert.equal(filtrados[0].dados[0], vila.cenaX + 999);
});

test('todas as 5 casas da vila (incl. Loja), poco central e horta 4x7 sao gerados exatamente na mesma altura Y', () => {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 32,
      height: 32,
      getContext: () => ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        textBaseline: '',
      }),
    }),
  };

  try {
    const vila = new VilaHexagonal();
    const alturaPlato = 3.25;
    // Passa propositalmente um sampler ruidoso para provar que todas as estruturas travam na alturaBaseFixa
    vila.construir(
      10,
      -8,
      (x, z) => alturaPlato + Math.sin(x * 0.7 + z * 0.5) * 1.5,
      false,
      () => false,
      alturaPlato,
    );

    assert.equal(vila.alturaBase, alturaPlato);
    assert.equal(vila.casas.length, 5);
    for (const casa of vila.casas) {
      assert.equal(
        casa.y,
        alturaPlato,
        `Casa ${casa.indice} (ehLoja=${casa.ehLoja}) ficou em y=${casa.y} em vez de ${alturaPlato}`,
      );
    }
    assert.ok(vila.posicaoBalcaoLoja, 'Loja deve ter balcao posicionado');
    assert.equal(vila.posicaoBalcaoLoja.y, alturaPlato + 1.1);

    // Verifica que a horta 4x7 tambem foi criada na mesma alturaBase (baseHorta.position.y === alturaPlato + 0.04)
    const hx = 10 + Math.cos(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
    const hz = -8 + Math.sin(ANGULO_HORTA_VILA) * DIST_HORTA_CENTRO_VILA;
    let achouBaseHorta = false;
    vila.grupo.traverse((obj) => {
      if (Math.hypot(obj.position.x - hx, obj.position.z - hz) < 0.01 && Math.abs(obj.position.y - (alturaPlato + 0.04)) < 1e-6) {
        achouBaseHorta = true;
      }
    });
    assert.equal(achouBaseHorta, true, 'Base da horta 4x7 deve estar exatamente na altura do plato da vila');

    vila.dispose();
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const readFileSyncSafe = (f: string) => readFileSync(f, 'utf8');
import {
  resolverMixAmbiente,
  IDS_TRILHAS_AMBIENTE,
  GANHO_BASE_TRILHA,
  ID_TRILHA_CHUVA,
  NOMES_ORIGINAIS_TRILHAS,
  type IdTrilhaAmbiente,
} from './sistemaTrilha';

const BIOMAS = [
  'floresta_temperada', 'floresta_tropical', 'savana', 'deserto', 'planicie', 'pantano', 'taiga',
  'montanha_roxa', 'costa_dunas', 'floresta_outonal', 'floresta_bambu', 'manguezal', 'tundra',
  'geleira', 'floresta_nevada', 'estepe', 'chapada', 'canion_vermelho', 'deserto_salgado',
  'oasis_tropical', 'pradaria_florida', 'pico_alpino', 'terras_vulcanicas', 'oceano',
];

test('toda faixa enviada pelo Adenilson existe em public/assets/audio e tem ganho definido', () => {
  assert.equal(IDS_TRILHAS_AMBIENTE.length, 7);
  for (const id of IDS_TRILHAS_AMBIENTE) {
    assert.ok(existsSync('public/assets/audio/' + id + '.mp3'), 'arquivo ausente: ' + id);
    assert.ok(GANHO_BASE_TRILHA[id] > 0 && GANHO_BASE_TRILHA[id] <= 1, 'ganho inválido: ' + id);
  }
});

test('os MP3 antigos de /assets/aistudio foram removidos', () => {
  const antigos = readdirSync('public/assets/aistudio').filter((f) => f.endsWith('.mp3'));
  assert.deepEqual(antigos, []);
});

test('cada faixa nova é alcançável por algum bioma/horário', () => {
  const alcancadas = new Set<IdTrilhaAmbiente>();
  for (const emJogo of [true, false]) {
    for (const biomaId of BIOMAS) {
      for (const hora of [1, 6, 9, 12, 15, 18, 20, 23]) {
        for (const ehAgua of [false, true]) {
          const mix = resolverMixAmbiente({ emJogo, biomaId, hora, intensidadeChuva: 0, ehAgua });
          alcancadas.add(mix.principal);
          assert.ok(mix.pesoPrincipal > 0 && mix.pesoPrincipal <= 1);
        }
      }
    }
  }
  for (const id of IDS_TRILHAS_AMBIENTE) {
    if (id === ID_TRILHA_CHUVA) continue; // a chuva é camada, não trilha principal
    assert.ok(alcancadas.has(id), 'faixa nunca usada: ' + id);
  }
  assert.ok(!alcancadas.has(ID_TRILHA_CHUVA), 'a faixa de chuva não deve ser trilha principal de bioma');
});

test('mapeamento por bioma e horário segue os nomes das faixas', () => {
  const dia = (biomaId: string, extra: Partial<{ ehAgua: boolean }> = {}) =>
    resolverMixAmbiente({ emJogo: true, biomaId, hora: 10, intensidadeChuva: 0, ...extra }).principal;
  const noite = (biomaId: string) =>
    resolverMixAmbiente({ emJogo: true, biomaId, hora: 22, intensidadeChuva: 0 }).principal;

  assert.equal(dia('floresta_temperada'), 'bosque_passaros');
  assert.equal(dia('floresta_outonal'), 'bosque_passaros');
  assert.equal(dia('savana'), 'passaros_floresta');
  assert.equal(dia('floresta_tropical'), 'floresta_fechada_passaros');
  assert.equal(dia('floresta_bambu'), 'floresta_fechada_passaros');
  assert.equal(dia('pantano'), 'floresta_fechada_passaros');
  assert.equal(dia('deserto'), 'vento_montanhas');
  assert.equal(dia('canion_vermelho'), 'vento_montanhas');
  assert.equal(dia('pico_alpino'), 'vento_montanhas');
  assert.equal(dia('geleira'), 'vento_suave_inverno');
  assert.equal(dia('planicie'), 'vento_suave_inverno');
  assert.equal(dia('planicie', { ehAgua: true }), 'vento_suave_inverno');

  assert.equal(noite('planicie'), 'noite_grilos_planicie');
  assert.equal(noite('floresta_temperada'), 'noite_grilos_planicie');
  assert.equal(noite('pantano'), 'noite_grilos_planicie');
  assert.equal(noite('pico_alpino'), 'vento_montanhas');
  assert.equal(noite('deserto'), 'vento_montanhas');
  assert.equal(noite('geleira'), 'vento_suave_inverno');
});

test('chuva abaixa a trilha principal, com mais força na faixa de grilos, e ativa a camada de chuva', () => {
  const seco = resolverMixAmbiente({ emJogo: true, biomaId: 'planicie', hora: 22, intensidadeChuva: 0 });
  const chuva = resolverMixAmbiente({ emJogo: true, biomaId: 'planicie', hora: 22, intensidadeChuva: 1 });
  assert.equal(seco.pesoChuva, 0);
  assert.ok(chuva.pesoChuva > 0.9);
  assert.ok(chuva.pesoPrincipal < seco.pesoPrincipal * 0.45);

  const secoDia = resolverMixAmbiente({ emJogo: true, biomaId: 'floresta_temperada', hora: 10, intensidadeChuva: 0 });
  const chuvaDia = resolverMixAmbiente({ emJogo: true, biomaId: 'floresta_temperada', hora: 10, intensidadeChuva: 1 });
  assert.ok(chuvaDia.pesoPrincipal > secoDia.pesoPrincipal * 0.55);
});

test('a chuva usa a faixa "chuva .mp3" do Adenilson (chuva com vento e trovão) como camada', () => {
  assert.equal(ID_TRILHA_CHUVA, 'chuva_vento_trovao');
  assert.equal(NOMES_ORIGINAIS_TRILHAS[ID_TRILHA_CHUVA], 'chuva .mp3');
  assert.ok(existsSync('public/assets/audio/chuva_vento_trovao.mp3'));
  assert.ok(!existsSync('public/assets/audio/deserto_canion_vento.mp3'));
  const fonte = readFileSyncSafe('src/audio/sistemaTrilha.ts');
  assert.ok(fonte.includes("chuva_vento_trovao: '/assets/audio/chuva_vento_trovao.mp3'"));
  assert.ok(fonte.includes('this.garantirCanal(ID_TRILHA_CHUVA)'), 'a camada de chuva deve tocar a faixa do usuário');
  assert.ok(!fonte.includes('chuvaProcedural'), 'a chuva procedural não é mais usada na trilha');
  const leve = resolverMixAmbiente({ emJogo: true, biomaId: 'deserto', hora: 12, intensidadeChuva: 0.3 });
  const forte = resolverMixAmbiente({ emJogo: true, biomaId: 'deserto', hora: 12, intensidadeChuva: 1 });
  assert.ok(leve.pesoChuva > 0 && forte.pesoChuva > leve.pesoChuva, 'peso da chuva cresce com a intensidade');
});

test('biomas áridos usam vento de montanha, não a faixa de chuva', () => {
  for (const b of ['deserto', 'canion_vermelho', 'deserto_salgado', 'terras_vulcanicas']) {
    for (const hora of [10, 22]) {
      assert.equal(resolverMixAmbiente({ emJogo: true, biomaId: b, hora, intensidadeChuva: 0 }).principal, 'vento_montanhas', b);
    }
  }
});

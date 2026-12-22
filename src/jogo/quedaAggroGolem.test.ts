import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  avaliarImpactoQueda,
  calcularDanoQueda,
  ALTURA_QUEDA_ENERGIA_TILES,
  ALTURA_QUEDA_DANO_TILES,
} from './vidaLogica';
import { avaliarColisaoArmaMonstro } from '../render/combateLogica';
import { GerenciadorCriaturas } from '../render/gerenciadorCriaturas';
import type { TipoCriatura } from '../render/criaturas/catalogo';

// ---- Dano de queda (escala de tiles: 1 bloco = 4 tiles) ----
test('queda abaixo de 8 tiles (2 blocos) não causa dano nem perda de energia', () => {
  assert.equal(ALTURA_QUEDA_ENERGIA_TILES, 8);
  assert.equal(ALTURA_QUEDA_DANO_TILES, 12);
  for (const h of [0, 3, 7.9]) {
    assert.deepEqual(avaliarImpactoQueda(h, false), { danoVida: 0, zeraEnergia: false });
  }
});

test('queda entre 8 e 12 tiles zera toda a energia sem causar dano de vida', () => {
  for (const h of [8, 9.5, 11.9]) {
    assert.deepEqual(avaliarImpactoQueda(h, false), { danoVida: 0, zeraEnergia: true });
    assert.equal(calcularDanoQueda(h, false), 0);
  }
});

test('queda a partir de 12 tiles (3 blocos) causa dano progressivo de vida e zera energia', () => {
  const i12 = avaliarImpactoQueda(12, false);
  const i16 = avaliarImpactoQueda(16, false);
  const i22 = avaliarImpactoQueda(22, false);
  assert.equal(i12.zeraEnergia, true);
  assert.ok(i12.danoVida >= 4 && i12.danoVida <= 6, '12 tiles machuca ~5 (' + i12.danoVida + ')');
  assert.ok(i16.danoVida > i12.danoVida && i22.danoVida >= 40, 'dano cresce até ficar letal');
});

test('cair na água amortece a queda completamente (0 dano e 0 perda de energia)', () => {
  assert.deepEqual(avaliarImpactoQueda(10, true), { danoVida: 0, zeraEnergia: false });
  assert.deepEqual(avaliarImpactoQueda(30, true), { danoVida: 0, zeraEnergia: false });
});

// ---- Golpe diagonal do "golem" (Troll Gigante / Monstro das Neves) ----
function ponto(progresso: number, diagonal: boolean) {
  return avaliarColisaoArmaMonstro({
    monstroX: 0, monstroY: 0, monstroZ: 0, monstroYaw: 0, escala: 2.0, alcanceArma: 3.5,
    progressoAnim: progresso, jogadorX: 0, jogadorY: 1, jogadorZ: 2, golpeDiagonal: diagonal,
  }).pontoArma;
}

test('golpe diagonal varre lateralmente e verticalmente durante a janela ativa', () => {
  const ini = ponto(0.36, true);
  const meio = ponto(0.5, true);
  const fim = ponto(0.64, true);
  const lateral = ini.x - fim.x;
  const vertical = ini.y - fim.y;
  assert.ok(lateral > 1.0, 'deve haver componente horizontal/lateral relevante (' + lateral + ')');
  assert.ok(vertical > 1.0, 'deve haver componente vertical (' + vertical + ')');
  assert.ok(ini.x > meio.x && meio.x > fim.x, 'varre da direita para a esquerda');
  assert.ok(ini.y > meio.y && meio.y > fim.y, 'desce do alto para baixo');
});

test('golpe padrão continua sem componente diagonal vertical', () => {
  assert.equal(ponto(0.36, false).y, ponto(0.64, false).y);
});

// ---- Perseguição ao ser atingido de longe ----
type EntTeste = {
  uid: number; x: number; y: number; z: number; vida: number;
  estadoHostil: string; tempoProvocado: number; def: { id: string; raioDeteccao: number };
};
type GerTeste = {
  grupo: THREE.Group;
  entidades: EntTeste[];
  criarEntidade(tipo: TipoCriatura, x: number, z: number, y: number, aldeia: boolean, sombras: boolean): EntTeste;
  atingirCriaturaPorProjetil(a: THREE.Vector3, b: THREE.Vector3, r: number, d: number): { uid: number } | null;
  atualizar(ctx: unknown): void;
};

function instalarCanvasFalso() {
  const g = globalThis as unknown as { document?: unknown };
  if (g.document) return;
  const ctx2d = new Proxy({ createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) }, { get: (t, p) => (p in t ? (t as Record<string | symbol, unknown>)[p] : p === 'canvas' ? {} : () => undefined), set: () => true });
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
}

function ctxBase(jx: number, jz: number) {
  return {
    dt: 0.1, tempo: 1, hora: 12, jogadorX: jx, jogadorY: 1, jogadorZ: jz, jogadorMorto: false,
    modoAtivo: true, isSoftwareGl: true, usarSombras: false,
    vila: { centro: { x: 5000, z: 5000 }, raio: 10 },
    amostrarMundo: () => ({ altura: 0, ehAgua: false, biomaId: 'planicie' }),
    onDanoJogador: () => undefined,
  };
}

test('monstro atingido por flecha de longe inicia perseguição e corre em direção ao jogador', () => {
  instalarCanvasFalso();
  const ger = new GerenciadorCriaturas() as unknown as GerTeste;
  const troll = ger.criarEntidade('troll', 0, 0, 0, false, false);
  const dist = 45; // bem além do raio de detecção (16) e do limite de desistência
  assert.ok(dist > troll.def.raioDeteccao * 2.2);
  const jogador = { x: 0, z: dist };

  const acerto = ger.atingirCriaturaPorProjetil(
    new THREE.Vector3(0, 0.8, dist - 1),
    new THREE.Vector3(0, 0.8, -1),
    0.6,
    5,
  );
  assert.ok(acerto, 'a flecha deve acertar o troll');
  assert.equal(troll.estadoHostil, 'perseguindo');
  assert.ok(troll.tempoProvocado > 0);

  const zAntes = troll.z;
  for (let i = 0; i < 20; i++) ger.atualizar(ctxBase(jogador.x, jogador.z));
  assert.equal(troll.estadoHostil, 'perseguindo', 'continua perseguindo mesmo longe');
  assert.ok(troll.z > zAntes + 0.5, 'deve avançar em direção ao jogador (' + zAntes + ' -> ' + troll.z + ')');
});

test('goblin de matilha atingido de longe alerta os companheiros próximos', () => {
  instalarCanvasFalso();
  const ger = new GerenciadorCriaturas() as unknown as GerTeste;
  const a = ger.criarEntidade('goblin', 0, 0, 0, false, false);
  const b = ger.criarEntidade('goblin', 6, 2, 0, false, false);
  const longe = ger.criarEntidade('goblin', 40, 0, 0, false, false);
  ger.atingirCriaturaPorProjetil(new THREE.Vector3(0, 0.6, 40), new THREE.Vector3(0, 0.6, -1), 0.6, 3);
  assert.equal(a.estadoHostil, 'perseguindo');
  assert.equal(b.estadoHostil, 'perseguindo', 'companheiro próximo deve ser alertado');
  assert.equal(longe.estadoHostil, 'patrulha', 'goblin distante da matilha não é alertado');
});

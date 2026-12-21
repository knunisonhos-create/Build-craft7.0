import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calcularDanoQueda, ALTURA_QUEDA_SEGURA_BLOCOS } from './vidaLogica';
import { avaliarColisaoArmaMonstro } from '../render/combateLogica';
import { GerenciadorCriaturas } from '../render/gerenciadorCriaturas';
import type { TipoCriatura } from '../render/criaturas/catalogo';

// ---- Dano de queda ----
test('queda segura até 3,5 blocos não causa dano', () => {
  assert.equal(ALTURA_QUEDA_SEGURA_BLOCOS, 3.5);
  assert.equal(calcularDanoQueda(0, false), 0);
  assert.equal(calcularDanoQueda(3, false), 0); // pulo normal (3 blocos)
  assert.equal(calcularDanoQueda(3.5, false), 0);
});

test('quedas altas causam dano progressivo', () => {
  const d5 = calcularDanoQueda(5, false);
  const d8 = calcularDanoQueda(8, false);
  const d14 = calcularDanoQueda(14, false);
  assert.ok(d5 >= 5 && d5 <= 9, 'queda de 5 blocos machuca ~7 (' + d5 + ')');
  assert.ok(d8 >= 17 && d8 <= 23, 'queda de 8 blocos machuca ~20 (' + d8 + ')');
  assert.ok(d14 >= 40, 'queda de 14+ blocos é letal (' + d14 + ')');
  assert.ok(d5 < d8 && d8 < d14);
});

test('cair na água amortece a queda', () => {
  assert.equal(calcularDanoQueda(8, true), 0);
  assert.equal(calcularDanoQueda(30, true), 0);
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

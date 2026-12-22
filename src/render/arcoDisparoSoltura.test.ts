// Regressão: o arco carregava ao segurar o botão, mas soltar o botão nunca disparava a flecha,
// porque o callback onBotaoEsquerdoSolto (ligado a tratarSolturaArco no engine) nunca era chamado.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';

type Listener = (e: any) => void;
class AlvoEventos {
  listeners = new Map<string, Set<Listener>>();
  addEventListener(tipo: string, fn: Listener) {
    if (!this.listeners.has(tipo)) this.listeners.set(tipo, new Set());
    this.listeners.get(tipo)!.add(fn);
  }
  removeEventListener(tipo: string, fn: Listener) {
    this.listeners.get(tipo)?.delete(fn);
  }
  despachar(tipo: string, e: any) {
    for (const fn of this.listeners.get(tipo) ?? []) fn({ type: tipo, ...e });
  }
}

const janela = new AlvoEventos();
const documento = Object.assign(new AlvoEventos(), { pointerLockElement: null as unknown });
const g = globalThis as any;
g.window ??= janela;
g.document ??= documento;

import { ControladorPrimeiraPessoa } from './cameraPrimeiraPessoa';
import {
  atualizarPuxadaArco,
  criarEstadoTensaoArco,
  iniciarPuxadaArco,
  soltarPuxadaArco,
  type EstadoTensaoArco,
} from './combateLogica';
import { SistemaProjeteisEImpactos } from './projeteis';
import {
  adicionarItemNaMochila,
  contarItemNaMochila,
  criarEstadoInventarioInicial,
  removerItemDaMochila,
  type EstadoInventario,
} from '../jogo/inventarioLogica';

function criarCanvas() {
  const alvo = new AlvoEventos();
  return Object.assign(alvo, {
    style: {},
    requestPointerLock: () => Promise.resolve(),
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
    hasPointerCapture: () => false,
  });
}

function montarCamera() {
  const canvas = criarCanvas();
  let solturas = 0;
  const ctrl = new ControladorPrimeiraPessoa(canvas as any, 800, 600, {
    onHoverTile: () => {},
    onCliqueTile: () => {},
    onTentarCruzarTile: () => true,
    onObterInfoTerreno: () => ({ naAgua: false, naPonte: false, naJangada: false, lentoFloresta: false, lentoSubida: false }),
    onPointerLockChange: () => {},
    onBotaoEsquerdoSolto: () => {
      solturas++;
    },
  } as any);
  ctrl.definirAtivo(true);
  return { ctrl, canvas, solturas: () => solturas };
}

test('soltar o botão esquerdo na janela (pointer lock) avisa a soltura do arco', () => {
  const { ctrl, solturas } = montarCamera();
  (g.window as AlvoEventos).despachar('pointerup', { button: 0, pointerType: 'mouse' });
  assert.equal(solturas(), 1);
  ctrl.dispose();
});

test('soltar o botão esquerdo via mouseup também avisa a soltura do arco', () => {
  const { ctrl, solturas } = montarCamera();
  (g.window as AlvoEventos).despachar('mouseup', { button: 0 });
  assert.equal(solturas(), 1);
  ctrl.dispose();
});

test('soltar o botão direito não dispara a soltura do arco', () => {
  const { ctrl, solturas } = montarCamera();
  (g.window as AlvoEventos).despachar('pointerup', { button: 2, pointerType: 'mouse' });
  (g.window as AlvoEventos).despachar('mouseup', { button: 2 });
  assert.equal(solturas(), 0);
  ctrl.dispose();
});

test('após dispose a câmera não escuta mais a soltura', () => {
  const { ctrl, solturas } = montarCamera();
  ctrl.dispose();
  (g.window as AlvoEventos).despachar('pointerup', { button: 0, pointerType: 'mouse' });
  assert.equal(solturas(), 0);
});

test('engine liga onBotaoEsquerdoSolto a tratarSolturaArco', () => {
  const src = readFileSync(new URL('./engine.ts', import.meta.url), 'utf8');
  assert.match(src, /onBotaoEsquerdoSolto:\s*\(\)\s*=>\s*this\.tratarSolturaArco\(\)/);
});

/** Replica o fluxo do engine: puxar -> segurar -> soltar -> consumir flecha -> criar projétil. */
function simularTiro(invInicial: EstadoInventario, tempoSegurandoSeg: number) {
  let inv = invInicial;
  const projeteis = new SistemaProjeteisEImpactos();
  let estado: EstadoTensaoArco = criarEstadoTensaoArco();
  const avisos: string[] = [];

  // pointerdown com arco equipado
  const temFlecha = contarItemNaMochila(inv, 'flecha') > 0;
  if (!temFlecha) avisos.push('Sem flechas!');
  else estado = iniciarPuxadaArco(estado, 'arco_simples', temFlecha, true);
  const comecouPuxando = estado.puxando;

  // frames segurando
  const passos = Math.max(1, Math.round(tempoSegurandoSeg / (1 / 60)));
  for (let i = 0; i < passos && estado.puxando; i++) estado = atualizarPuxadaArco(estado, 1 / 60);
  const tensaoAntesSoltar = estado.tensao;

  // soltura (tratarSolturaArco)
  let disparou = false;
  if (estado.puxando) {
    const res = soltarPuxadaArco(estado, 4);
    estado = res.proximo;
    if (res.disparou) {
      const rem = removerItemDaMochila(inv, 'flecha', 1);
      if (!rem.ok) {
        avisos.push('Sem flechas!');
      } else {
        inv = rem.inv;
        projeteis.dispararFlecha(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, -1), res.velocidade, res.dano, false);
        disparou = true;
      }
    }
  }
  return { inv, disparou, comecouPuxando, tensaoAntesSoltar, flechasNoMundo: (projeteis as any).flechas.length, projeteis, avisos, estadoFinal: estado };
}

test('com flechas: segurar carrega o arco e soltar consome 1 flecha e cria o projétil', () => {
  const base = criarEstadoInventarioInicial();
  assert.equal(contarItemNaMochila(base, 'flecha'), 0, 'jogador começa sem flechas');
  const inv = adicionarItemNaMochila(base, 'flecha', 3).inv;
  const r = simularTiro(inv, 0.9);
  assert.equal(r.comecouPuxando, true);
  assert.ok(r.tensaoAntesSoltar > 0.9, 'arco carregou enquanto segurava');
  assert.equal(r.disparou, true);
  assert.equal(contarItemNaMochila(r.inv, 'flecha'), 2);
  assert.equal(r.flechasNoMundo, 1);
  assert.equal(r.estadoFinal.puxando, false);
  const f = (r.projeteis as any).flechas[0];
  assert.ok(f.vel.z < 0, 'flecha sai para frente');
});

test('carga parcial (toque rápido) também dispara ao soltar', () => {
  const inv = adicionarItemNaMochila(criarEstadoInventarioInicial(), 'flecha', 1).inv;
  const r = simularTiro(inv, 0);
  assert.equal(r.disparou, true);
  assert.equal(r.flechasNoMundo, 1);
  assert.equal(contarItemNaMochila(r.inv, 'flecha'), 0);
});

test('com 0 flechas: o arco não começa a carregar e nada é disparado', () => {
  const r = simularTiro(criarEstadoInventarioInicial(), 1);
  assert.equal(r.comecouPuxando, false);
  assert.equal(r.disparou, false);
  assert.equal(r.flechasNoMundo, 0);
  assert.ok(r.avisos.length > 0);
});

test('soltar sem estar puxando não dispara', () => {
  const res = soltarPuxadaArco(criarEstadoTensaoArco(), 4);
  assert.equal(res.disparou, false);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  criarEstadoCaminhoAgente,
  encontrarCaminhoTiles,
  proximoWaypointAgente,
  type ConsultaTilesPathfinder,
} from './pathfinderTiles';

function consultaDeGrade(bloqueios: Array<[number, number]>, agua: Array<[number, number]> = [], alturas?: Map<string, number>): ConsultaTilesPathfinder {
  const bloq = new Set([...bloqueios, ...agua].map(([x, z]) => x + ',' + z));
  return {
    bloqueado: (tx, tz) => bloq.has(tx + ',' + tz),
    altura: (tx, tz) => alturas?.get(tx + ',' + tz) ?? 1,
  };
}

function paredeVertical(x: number, z0: number, z1: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let z = z0; z <= z1; z++) out.push([x, z]);
  return out;
}

test('A* por tiles contorna uma parede (casa) e chega ao destino sem pisar em obstáculo', () => {
  const parede = paredeVertical(5, -6, 6);
  const consulta = consultaDeGrade(parede);
  const res = encontrarCaminhoTiles(1.5, 0.5, 9.5, 0.5, consulta);
  assert.equal(res.alcancou, true);
  assert.ok(res.pontos.length > 0);
  const bloq = new Set(parede.map(([x, z]) => x + ',' + z));
  for (const p of res.pontos) {
    assert.equal(bloq.has(Math.floor(p.x) + ',' + Math.floor(p.z)), false, 'waypoint em obstáculo');
  }
  const ultimo = res.pontos[res.pontos.length - 1];
  assert.ok(Math.hypot(ultimo.x - 9.5, ultimo.z - 0.5) < 0.01);
  assert.ok(res.pontos.some((p) => Math.abs(p.z - 0.5) > 5.5), 'rota deveria contornar a parede');
});

test('A* desvia do poço central, de árvores/rochas e da água', () => {
  const poco: Array<[number, number]> = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const arvores: Array<[number, number]> = [[3, 2], [3, 1], [3, 0], [3, -1]];
  const agua: Array<[number, number]> = [];
  for (let z = -4; z <= 4; z++) agua.push([-3, z]);
  const consulta = consultaDeGrade([...poco, ...arvores], agua);
  const res = encontrarCaminhoTiles(-6.5, 0.5, 6.5, 0.5, consulta);
  assert.equal(res.alcancou, true);
  const bloq = new Set([...poco, ...arvores, ...agua].map(([x, z]) => x + ',' + z));
  for (const p of res.pontos) {
    assert.equal(bloq.has(Math.floor(p.x) + ',' + Math.floor(p.z)), false);
  }
});

test('A* prefere contornar penhasco íngreme quando existe rota plana', () => {
  const alturas = new Map<string, number>();
  for (let z = -8; z <= 4; z++) alturas.set('4,' + z, 9);
  const consulta = consultaDeGrade([], [], alturas);
  const res = encontrarCaminhoTiles(1.5, 0.5, 7.5, 0.5, consulta);
  assert.equal(res.alcancou, true);
  const cruzouPenhasco = res.pontos.some((p) => Math.floor(p.x) === 4 && Math.floor(p.z) <= 4);
  assert.equal(cruzouPenhasco, false, 'não deveria subir o penhasco havendo passagem plana');
});

test('destino dentro de obstáculo leva ao tile livre mais próximo', () => {
  const consulta = consultaDeGrade([[8, 8]]);
  const res = encontrarCaminhoTiles(2.5, 8.5, 8.5, 8.5, consulta);
  assert.equal(res.alcancou, true);
  const ultimo = res.pontos[res.pontos.length - 1];
  assert.ok(Math.hypot(ultimo.x - 8.5, ultimo.z - 8.5) <= 1.6);
});

test('cache de caminho do agente recalcula com throttle e quando o destino anda > 2 tiles', () => {
  const consulta = consultaDeGrade(paredeVertical(5, -6, 6));
  const estado = criarEstadoCaminhoAgente();
  const wp1 = proximoWaypointAgente(estado, 1.5, 0.5, 9.5, 0.5, 0, consulta);
  assert.ok(wp1);
  const calc1 = estado.calculadoEm;
  proximoWaypointAgente(estado, 1.6, 0.5, 9.8, 0.6, 0.2, consulta);
  assert.equal(estado.calculadoEm, calc1);
  proximoWaypointAgente(estado, 1.6, 0.5, 9.5, 4.5, 1.0, consulta);
  assert.equal(estado.calculadoEm, 1.0);
});

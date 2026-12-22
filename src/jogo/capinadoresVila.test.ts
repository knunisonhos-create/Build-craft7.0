// Stub mínimo de canvas/document para instanciar a vila/grama em Node.
const ctxStub: any = new Proxy({}, { get: (_t, k) => (k === 'createImageData' || k === 'getImageData' ? ((_a: number, _b: number, w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)) })) : typeof k === 'string' ? () => {} : undefined), set: () => true });
(globalThis as any).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }) };
import test from 'node:test';
import assert from 'node:assert/strict';
import { VilaHexagonal } from '../render/vila';
import { GerenciadorCriaturas } from '../render/gerenciadorCriaturas';
import { CoberturaGrama } from '../render/coberturaGrama';
import { ColisaoProps3D } from '../render/colisaoProps';
import { gerarChunk, gerarJanelaMapa, obterCentroIlhaInicial } from '../gen/geracao';
import { PARAMETROS_PADRAO, TAMANHO_CHUNK } from '../tipos';
import { escolherLocalVila, escolherLocalAcampamento } from './escolhaLocalEstrutura';
import {
  RAIO_PLANO_VILA,
  escolherTufoCapinador,
  gerarPontosPatrulhaCapinador,
  pontoCapinaAlcancavel,
} from './iaVilaLogica';

function montarVila(seed: string) {
  const p0: any = { ...PARAMETROS_PADRAO, seed };
  const [sx, sz] = obterCentroIlhaInicial(p0);
  const mapa: any = gerarJanelaMapa(Math.floor(sx / TAMANHO_CHUNK), Math.floor(sz / TAMANHO_CHUNK), 6, p0);
  const origX = mapa.origemX ?? 0;
  const origZ = mapa.origemZ ?? 0;
  const metade = mapa.tamanho * 0.5;
  const offX = -origX - metade;
  const offZ = -origZ - metade;
  const camp: any = escolherLocalAcampamento(mapa, Math.floor(sx - origX), Math.floor(sz - origZ), 0);
  const vc: any = escolherLocalVila(mapa, camp.gx, camp.gz);
  const pA: any = {
    ...p0,
    zonasAplanadas: [{ mundoX: vc.cenaX - offX, mundoZ: vc.cenaZ - offZ, alturaAlvo: vc.alturaBase, raioPlano: RAIO_PLANO_VILA, raioTransicao: 7 }],
  };
  const v = new VilaHexagonal();
  v.construir(vc.cenaX, vc.cenaZ, () => vc.alturaBase, false, () => false, vc.alturaBase);
  const col = new ColisaoProps3D();
  col.registrarCilindros('v', v.obterCilindrosColisao());
  const g = new CoberturaGrama();
  const hc = v.celulasHorta;
  const xs = hc.map((c) => c.x);
  const zs = hc.map((c) => c.z);
  g.registrarAreaSemGrama(Math.min(...xs) - 0.8, Math.max(...xs) + 0.8, Math.min(...zs) - 0.8, Math.max(...zs) + 0.8);
  const gx0 = vc.cenaX - offX;
  const gz0 = vc.cenaZ - offZ;
  for (let czz = Math.floor((gz0 - 30) / 16); czz <= Math.floor((gz0 + 30) / 16); czz++)
    for (let cxx = Math.floor((gx0 - 30) / 16); cxx <= Math.floor((gx0 + 30) / 16); cxx++)
      g.criarMeshChunkStreaming(`${cxx},${czz}`, gerarChunk(cxx, czz, seed, 1, pA).dados, 12345, offX, offZ, 0.2, 0.35, []);
  return { v, col, g, vc };
}

test('tufos dentro/junto ao poco e dentro das casas nao sao alvos; os dois capinadores nao reservam o mesmo tufo', () => {
  const { v } = montarVila('abc');
  assert.equal(pontoCapinaAlcancavel(v, v.centroX + 0.2, v.centroZ - 0.1), false, 'tufo dentro do poco');
  assert.equal(pontoCapinaAlcancavel(v, v.centroX + 1.5, v.centroZ), false, 'tufo encostado no poco');
  assert.equal(pontoCapinaAlcancavel(v, v.casas[1].x, v.casas[1].z), false, 'tufo dentro de casa');
  assert.equal(pontoCapinaAlcancavel(v, v.centroX + 3.6, v.centroZ), true, 'tufo livre na praca');
  const tufos = [
    { id: 1, x: v.centroX + 0.3, z: v.centroZ },
    { id: 2, x: v.centroX + 4.0, z: v.centroZ + 0.5 },
    { id: 3, x: v.centroX + 4.5, z: v.centroZ + 1.0 },
  ];
  const a = escolherTufoCapinador(v, tufos, v.centroX + 5, v.centroZ, new Set(), new Set());
  assert.ok(a && a.id !== 1, 'nunca escolhe o tufo do poco');
  const b = escolherTufoCapinador(v, tufos, v.centroX + 5, v.centroZ, new Set([a!.id]), new Set());
  assert.ok(b && b.id !== a!.id && b.id !== 1, 'segundo capinador pega outro tufo');
  const pts = gerarPontosPatrulhaCapinador(v);
  assert.ok(pts.length >= 8);
  for (const p of pts) assert.ok(Math.hypot(p.x - v.centroX, p.z - v.centroZ) >= 3.0, 'patrulha longe do poco');
});

for (const seed of ['abc', 'mundo42']) {
  test('capinadores arrancam o mato da vila sem esbarrar no poco e patrulham longe do poco (' + seed + ')', () => {
    const { v, col, g, vc } = montarVila(seed);
    const gc = new GerenciadorCriaturas();
    gc.popularAldeia(v, () => ({ altura: vc.alturaBase, ehAgua: false, biomaId: 'planicie' }), false);
    const area = () => g.contarTufosVivosNaArea(vc.cenaX - 13.5, vc.cenaX + 13.5, vc.cenaZ - 13.5, vc.cenaZ + 13.5);
    const antes = area();
    const dt = 1 / 30;
    const ctx: any = {
      dt, tempo: 0, hora: 10,
      jogadorX: vc.cenaX + 60, jogadorY: vc.alturaBase, jogadorZ: vc.cenaZ + 60,
      jogadorMorto: false, modoAtivo: true, isSoftwareGl: true, usarSombras: false, vila: v,
      amostrarMundo: () => ({ altura: vc.alturaBase, ehAgua: false, biomaId: 'planicie' }),
      resolverColisao: (x: number, z: number, fy: number, a: number, r: number) => col.resolverColisaoHorizontal(x, z, fy, a, r),
      onDanoJogador: () => {},
      buscarGramaNaVila: (cx: number, cz: number, r: number) => g.buscarTufoProximo(cx, cz, r),
      listarGramaNaVila: (cx: number, cz: number, r: number) => g.listarTufosVivos(cx, cz, r),
      arrancarGramaNaVila: (id: number) => g.coletarGrama(id),
    };
    for (let k = 0; k < 60; k++) { ctx.tempo += dt; gc.atualizar(ctx); }
    let minD = Infinity;
    let minDPatrulha = Infinity;
    let viuCapinar = false;
    let alvosIguais = 0;
    let framesTrabalho = 0;
    for (let i = 0; i < 30 * 720; i++) {
      ctx.tempo += dt;
      gc.atualizar(ctx);
      const caps = (gc as any).entidades.filter((e: any) => e.papelVila === 'capinador');
      assert.equal(caps.length, 2);
      if (caps[0].tufoAlvoId !== undefined && caps[0].tufoAlvoId === caps[1].tufoAlvoId) alvosIguais++;
      for (const e of caps) {
        const d = Math.hypot(e.x - vc.cenaX, e.z - vc.cenaZ);
        minD = Math.min(minD, d);
        if (i > 30 * 420) minDPatrulha = Math.min(minDPatrulha, d);
        if (e.modoAnim === 'capinar') viuCapinar = true;
      }
      if (i === 30 * 240) framesTrabalho = antes - area();
    }
    const removidos = antes - area();
    assert.ok(framesTrabalho > 80, 'capinadores devem arrancar bastante mato nos primeiros 4 min: ' + framesTrabalho);
    assert.ok(removidos > 120, 'capinadores devem limpar o mato alcancavel da vila: ' + removidos);
    assert.ok(viuCapinar, 'devem usar a animacao capinar');
    assert.equal(alvosIguais, 0, 'os dois capinadores nunca miram o mesmo tufo');
    assert.ok(minD > 2.1, 'nunca encostam no poco (dist min ' + minD.toFixed(2) + ')');
    assert.ok(minDPatrulha > 2.1, 'patrulha sem mato fica longe do poco (dist min ' + minDPatrulha.toFixed(2) + ')');
  });
}

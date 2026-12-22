import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRILHO_CORPO_LUA,
  OPACIDADE_HALO_LUA,
  OPACIDADE_MOLDURA_LUA,
  TAMANHO_TEXTURA_LUA,
  gerarPixelsTexturaLua,
} from './luaTextura';
import { calcularFatoresCicloHora, calcularIntensidadesLuzHora, REFORCO_LUZ_NOITE } from './ceuLogica';

test('textura da lua é determinística, redonda e com transparência fora do disco', () => {
  const a = gerarPixelsTexturaLua(TAMANHO_TEXTURA_LUA);
  const b = gerarPixelsTexturaLua(TAMANHO_TEXTURA_LUA);
  assert.equal(a.length, TAMANHO_TEXTURA_LUA * TAMANHO_TEXTURA_LUA * 4);
  assert.deepEqual(a, b);
  // cantos transparentes
  assert.equal(a[3], 0);
  assert.equal(a[a.length - 1], 0);
  // centro opaco
  const c = ((TAMANHO_TEXTURA_LUA / 2) * TAMANHO_TEXTURA_LUA + TAMANHO_TEXTURA_LUA / 2) * 4;
  assert.equal(a[c + 3], 255);
});

test('textura da lua tem mares escuros e planaltos claros em tons prata, sem estourar em branco', () => {
  const N = TAMANHO_TEXTURA_LUA;
  const px = gerarPixelsTexturaLua(N);
  const vals: number[] = [];
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 250) vals.push(px[i]);
  vals.sort((x, y) => x - y);
  const p10 = vals[Math.floor(vals.length * 0.1)];
  const p90 = vals[Math.floor(vals.length * 0.9)];
  assert.ok(p90 - p10 > 35, `deve haver contraste entre mares e planaltos (p10=${p10}, p90=${p90})`);
  assert.ok(vals[vals.length - 1] < 245, 'nenhum pixel da lua deve ser branco puro estourado');
});

test('brilho da lua e do halo foram reduzidos', () => {
  assert.ok(BRILHO_CORPO_LUA < 1.0 && BRILHO_CORPO_LUA < 1.32);
  assert.ok(OPACIDADE_HALO_LUA <= 0.98 * 0.4);
  assert.ok(OPACIDADE_MOLDURA_LUA < 0.96);
});

test('iluminação noturna aumentou 10% mantendo o dia igual', () => {
  assert.equal(REFORCO_LUZ_NOITE, 0.1);
  const meia = calcularFatoresCicloHora(0.0);
  assert.ok(meia.noite > 0.999);
  const n = calcularIntensidadesLuzHora(meia);
  const perto = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  assert.ok(perto(n.intensidadeSol, 0.40 * 1.1), `luar ${n.intensidadeSol}`);
  assert.ok(perto(n.intensidadeHemi, 0.22 * 1.1), `hemi ${n.intensidadeHemi}`);
  assert.ok(perto(n.intensidadeAmbiente, 0.15 * 1.1), `amb ${n.intensidadeAmbiente}`);
  assert.ok(perto(n.intensidadeRim, 0.07 * 1.1), `rim ${n.intensidadeRim}`);
  assert.ok(perto(n.intensidadeEnv, 0.05 * 1.1), `env ${n.intensidadeEnv}`);
  const d = calcularIntensidadesLuzHora(calcularFatoresCicloHora(12.0));
  assert.ok(perto(d.intensidadeSol, 2.35));
  assert.ok(perto(d.intensidadeHemi, 0.78));
  assert.ok(perto(d.intensidadeAmbiente, 0.26));
  assert.ok(perto(d.intensidadeRim, 0.24));
  assert.ok(perto(d.intensidadeEnv, 0.26));
});

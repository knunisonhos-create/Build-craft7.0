import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DURACAO_CICLO_COMPLETO_SEGUNDOS,
  DURACAO_DIA_SEGUNDOS,
  DURACAO_NOITE_SEGUNDOS,
  HORA_INICIAL_JOGO,
  LADOS_HEXAGONO,
  avancarHoraCiclo,
  calcularFatoresCicloHora,
  calcularIntensidadesLuzHora,
  deformarVerticeNuvemLowPoly,
  gerarNuvensLowPoly,
} from './ceuLogica';

test('jogo inicia exatamente às 05:00 da manhã', () => {
  assert.equal(HORA_INICIAL_JOGO, 5.0);
  const f = calcularFatoresCicloHora(HORA_INICIAL_JOGO);
  assert.equal(f.horaNormalizada, 5.0);
  assert.ok(f.alba > 0, 'às 05:00 já deve haver início suave da aurora');
  assert.ok(f.noite > 0.85, 'às 05:00 a lua ainda está visível no céu');
});

test('astros usam geometria hexagonal regular de 6 lados', () => {
  assert.equal(LADOS_HEXAGONO, 6);
});

test('luz da lua à noite é escura e atmosférica, bem mais escura que o dia', () => {
  const fatoresNoite = calcularFatoresCicloHora(0.0);
  const luzNoite = calcularIntensidadesLuzHora(fatoresNoite);

  const fatoresDia = calcularFatoresCicloHora(12.0);
  const luzDia = calcularIntensidadesLuzHora(fatoresDia);

  assert.ok(
    luzNoite.intensidadeSol >= 0.30 && luzNoite.intensidadeSol <= 0.50,
    `luar direcional deve ser fraco entre 0.30 e 0.50 (atual: ${luzNoite.intensidadeSol})`,
  );
  assert.ok(luzNoite.intensidadeSol < luzDia.intensidadeSol, 'luar deve permanecer bem mais suave que o sol do meio-dia');
  assert.ok(
    luzNoite.intensidadeHemi >= 0.15 && luzNoite.intensidadeHemi <= 0.28 && luzNoite.intensidadeHemi < luzDia.intensidadeHemi,
    'hemisfério noturno deve ser escuro e menor que o do dia',
  );
  assert.ok(
    luzNoite.intensidadeAmbiente >= 0.10 &&
      luzNoite.intensidadeAmbiente <= 0.20 &&
      luzNoite.intensidadeAmbiente < luzNoite.intensidadeSol,
    'ambiente noturno deve ser escuro sem lavar o relevo dos blocos',
  );
  assert.ok(
    luzDia.intensidadeAmbiente >= 0.20 && luzDia.intensidadeAmbiente <= 0.40,
    'ambiente diurno deve equilibrar sombras sem perder o contraste do sol',
  );
  assert.ok(
    luzNoite.intensidadeRim >= 0.04 && luzNoite.intensidadeRim <= 0.10 && luzNoite.intensidadeRim < luzDia.intensidadeRim,
    'luz de recorte noturna deve ser discreta',
  );
  assert.ok(
    luzNoite.intensidadeEnv >= 0.03 && luzNoite.intensidadeEnv <= 0.08 && luzNoite.intensidadeEnv < luzDia.intensidadeEnv,
    'ambiente PBR noturno deve ser menor que o diurno',
  );
  assert.ok(
    luzNoite.exposicao >= 0.78 && luzNoite.exposicao <= 0.90 && luzNoite.exposicao < luzDia.exposicao,
    'exposição noturna deve manter boa legibilidade sem ultrapassar a diurna',
  );
  assert.equal(fatoresNoite.noite, 1.0);
  assert.equal(fatoresDia.dia, 1.0);
});

test('normalização de horas fora do intervalo 0..24 funciona corretamente', () => {
  const fNeg = calcularFatoresCicloHora(-1);
  assert.equal(fNeg.horaNormalizada, 23);
  const fAcima = calcularFatoresCicloHora(29);
  assert.equal(fAcima.horaNormalizada, 5);
});

test('nuvens low-poly possuem ângulos variados e vértices fechados sem frestas', () => {
  const a = deformarVerticeNuvemLowPoly(0.35, 0.25, -0.4);
  const b = deformarVerticeNuvemLowPoly(0.35, 0.25, -0.4);
  assert.deepEqual(a, b, 'deformação deve ser determinística para evitar frestas');

  const base = deformarVerticeNuvemLowPoly(0.2, -0.5, 0.2);
  assert.ok(base[1] > -0.5, 'base da nuvem deve ser suavemente achatada');

  const nuvens = gerarNuvensLowPoly(1120, 172);
  assert.ok(nuvens.length > 100, 'deve gerar vários volumes low-poly agrupados');
  const rotsDistintas = new Set(nuvens.map((n) => Math.round(n.rotY * 10)));
  assert.ok(rotsDistintas.size > 15, 'nuvens devem ter múltiplos ângulos variados');
  assert.ok(
    nuvens.some((n) => Math.abs(n.rotX) > 0.05 || Math.abs(n.rotZ) > 0.05),
    'nuvens devem ter inclinações em múltiplos eixos',
  );
});

test('ciclo completo dura 10 min de dia e 10 min de noite (20 min total)', () => {
  assert.equal(DURACAO_DIA_SEGUNDOS, 600);
  assert.equal(DURACAO_NOITE_SEGUNDOS, 600);
  assert.equal(DURACAO_CICLO_COMPLETO_SEGUNDOS, 1200);

  const fimDia = avancarHoraCiclo(6.0, DURACAO_DIA_SEGUNDOS);
  assert.ok(Math.abs(fimDia - 18.0) < 1e-6, `06:00 + 10 min deve resultar em 18:00 (atual: ${fimDia})`);

  const fimCiclo = avancarHoraCiclo(fimDia, DURACAO_NOITE_SEGUNDOS);
  assert.ok(Math.abs(fimCiclo - 6.0) < 1e-6, `18:00 + 10 min deve voltar a 06:00 (atual: ${fimCiclo})`);

  // Protege contra dt negativo ou NaN e envolve corretamente após a meia-noite
  assert.equal(avancarHoraCiclo(23.5, -5), 23.5);
  assert.equal(avancarHoraCiclo(23.5, Number.NaN), 23.5);
  const aposMeiaNoite = avancarHoraCiclo(23.9, 10);
  assert.ok(aposMeiaNoite >= 0 && aposMeiaNoite < 0.2, `deve dar a volta após 24h (atual: ${aposMeiaNoite})`);
});

test('noite ficou nitidamente mais escura que a versão anterior (metade ou menos da luz antiga)', () => {
  const luzNoite = calcularIntensidadesLuzHora(calcularFatoresCicloHora(0.0));
  assert.ok(luzNoite.intensidadeSol <= 0.80 * 0.55, 'luar noturno reduzido para ~metade');
  assert.ok(luzNoite.intensidadeHemi <= 0.52 * 0.5, 'hemisfério noturno reduzido para metade ou menos');
  assert.ok(luzNoite.intensidadeAmbiente <= 0.42 * 0.5, 'ambiente noturno reduzido para metade ou menos');
  assert.ok(luzNoite.intensidadeEnv <= 0.14 * 0.5, 'reflexo de ambiente noturno reduzido');
  assert.ok(luzNoite.brilhoAgua < 0.44, 'água mais escura à noite');
  // o dia continua igual
  const luzDia = calcularIntensidadesLuzHora(calcularFatoresCicloHora(12.0));
  assert.ok(Math.abs(luzDia.intensidadeSol - 2.35) < 1e-6);
  assert.ok(Math.abs(luzDia.intensidadeAmbiente - 0.26) < 1e-6);
});

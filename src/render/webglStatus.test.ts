import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OPCOES_CONTEXTO_WEBGL2,
  classificarFalhaWebGL,
  deveInterromperFallbackWebGL,
  montarDiagnosticoFalhaWebGL,
} from './webglStatus.ts';

test('OPCOES_CONTEXTO_WEBGL2 inclui fallback sem MSAA e defaults do navegador', () => {
  assert.ok(OPCOES_CONTEXTO_WEBGL2.length >= 3);
  assert.equal(OPCOES_CONTEXTO_WEBGL2[0].antialias, true);
  assert.equal(OPCOES_CONTEXTO_WEBGL2[1].antialias, false);
  assert.equal(OPCOES_CONTEXTO_WEBGL2[OPCOES_CONTEXTO_WEBGL2.length - 1].atributos, undefined);
});

test('deveInterromperFallbackWebGL identifica GPU desativada ou bloqueada', () => {
  assert.equal(
    deveInterromperFallbackWebGL(
      'GL_VENDOR = Disabled, GL_RENDERER = Disabled, ErrorMessage = BindToCurrentSequence failed',
    ),
    true,
  );
  assert.equal(
    deveInterromperFallbackWebGL('Web page caused context loss and was blocked'),
    true,
  );
  assert.equal(deveInterromperFallbackWebGL('MSAA not supported'), false);
});

test('classificarFalhaWebGL categoriza corretamente cada cenário', () => {
  assert.equal(classificarFalhaWebGL('', false), 'sem_suporte');
  assert.equal(
    classificarFalhaWebGL('Web page caused context loss and was blocked', true),
    'bloqueado',
  );
  assert.equal(
    classificarFalhaWebGL('GL_VENDOR = Disabled, BindToCurrentSequence failed', true),
    'desativado',
  );
  assert.equal(classificarFalhaWebGL('Attribute mismatch', true), 'contexto');
});

test('montarDiagnosticoFalhaWebGL gera mensagens e dicas em português com detalhe truncado', () => {
  const longo = 'x'.repeat(300);
  const diag = montarDiagnosticoFalhaWebGL('desativado', longo);
  assert.equal(diag.motivo, 'desativado');
  assert.ok(diag.titulo.length > 0);
  assert.ok(diag.dicas.length >= 2);
  assert.equal(diag.detalhe.length, 220);
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  avaliarColisaoArmaMonstro,
  obterParametrosAtaqueArma,
  obterTamanhoBandoCriatura,
} from '../render/combateLogica';
import {
  aplicarComidaSobrevivencia,
  aplicarSonoSobrevivencia,
  avancarSobrevivencia,
  energiaTravadaPorSobrevivencia,
  revelarAreaExplorada,
} from './sobrevivenciaLogica';

describe('combateLogica — estamina, cooldown, bandos e colisão de arma', () => {
  it('calcula cooldown e custo de estamina distintos por tipo de arma', () => {
    const desarmado = obterParametrosAtaqueArma(null);
    const faca = obterParametrosAtaqueArma('adaga');
    const machado = obterParametrosAtaqueArma('machado_pedra');
    const espada = obterParametrosAtaqueArma('espada_ferro');

    assert.ok(desarmado.custoEnergia > 0 && desarmado.cooldownSeg > 0);
    assert.ok(faca.cooldownSeg < machado.cooldownSeg, 'faca deve ser mais rápida que machado');
    assert.ok(faca.custoEnergia < machado.custoEnergia, 'faca deve gastar menos estamina que machado');
    assert.ok(espada.custoEnergia >= 10 && espada.cooldownSeg >= 0.45);
  });

  it('gera bandos de 3 a 5 goblins e 2 a 3 lobos', () => {
    for (const r of [0, 0.25, 0.5, 0.99]) {
      const g = obterTamanhoBandoCriatura('goblin', () => r);
      const gn = obterTamanhoBandoCriatura('goblin_neve', () => r);
      const l = obterTamanhoBandoCriatura('lobo', () => r);
      const t = obterTamanhoBandoCriatura('troll', () => r);
      assert.ok(g >= 3 && g <= 5, 'goblin bando deve ser 3..5');
      assert.ok(gn >= 3 && gn <= 5, 'goblin_neve bando deve ser 3..5');
      assert.ok(l >= 2 && l <= 3, 'lobo bando deve ser 2..3');
      assert.equal(t, 1, 'troll spawna sozinho');
    }
  });

  it('só aplica dano de monstro na janela ativa do golpe e quando a arma alcança o jogador', () => {
    const base = {
      monstroX: 0,
      monstroY: 0,
      monstroZ: 0,
      monstroYaw: 0, // olhando para +Z
      escala: 1.0,
      alcanceArma: 1.45,
      progressoAnim: 0.5,
      jogadorX: 0,
      jogadorY: 0.9,
      jogadorZ: 1.35,
    };

    // Fora da janela ativa (windup inicial e recovery final)
    assert.equal(avaliarColisaoArmaMonstro({ ...base, progressoAnim: 0.15 }).acertou, false);
    assert.equal(avaliarColisaoArmaMonstro({ ...base, progressoAnim: 0.85 }).acertou, false);

    // Dentro da janela ativa e na linha da arma
    assert.equal(avaliarColisaoArmaMonstro(base).acertou, true);

    // Jogador esquivou para longe do ponto de colisão da arma
    assert.equal(
      avaliarColisaoArmaMonstro({ ...base, jogadorX: 2.8, jogadorZ: 0 }).acertou,
      false,
    );
  });
});

describe('sobrevivenciaLogica — fome (24h), sono (48h), energia travada e névoa', () => {
  it('zera fome em 24h e sono em 48h de jogo', () => {
    const apos24h = avancarSobrevivencia({ fome: 100, sono: 100 }, 24);
    assert.equal(apos24h.fome, 0);
    assert.ok(Math.abs(apos24h.sono - 50) < 0.01);

    const apos48h = avancarSobrevivencia({ fome: 100, sono: 100 }, 48);
    assert.equal(apos48h.fome, 0);
    assert.equal(apos48h.sono, 0);
  });

  it('trava energia quando fome ou sono chega a 0', () => {
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 10, sono: 10 }), false);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 0, sono: 80 }), true);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 80, sono: 0 }), true);
  });

  it('comer recupera fome rapidamente sem passar de 100', () => {
    const pos = aplicarComidaSobrevivencia({ fome: 30, sono: 60 }, 22);
    assert.ok(pos.fome > 60 && pos.fome <= 100);
    assert.equal(pos.sono, 60);
  });

  it('dormir restaura sono para 100% e desconta fome normalmente pelas horas dormidas', () => {
    const pos = aplicarSonoSobrevivencia({ fome: 80, sono: 20 }, 12);
    assert.equal(pos.sono, 100);
    assert.ok(Math.abs(pos.fome - 30) < 0.01, '12h dormindo devem consumir 50% da fome');
  });

  it('revela células de névoa de guerra ao redor do jogador', () => {
    const set = new Set<string>();
    const mudou1 = revelarAreaExplorada(set, 0, 0);
    assert.equal(mudou1, true);
    assert.ok(set.size >= 9);
    const mudou2 = revelarAreaExplorada(set, 0.5, 0.5);
    assert.equal(mudou2, false);
  });
});

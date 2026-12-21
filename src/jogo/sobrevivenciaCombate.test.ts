import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PAUSA_RECUPERACAO_ATAQUE_SEG,
  atualizarPuxadaArco,
  atualizarRegenEnergia,
  avaliarColisaoArmaMonstro,
  cancelarPuxadaArco,
  criarEstadoTensaoArco,
  iniciarPuxadaArco,
  obterParametrosAtaqueArma,
  obterTamanhoBandoCriatura,
  soltarPuxadaArco,
} from '../render/combateLogica';
import {
  aplicarComidaSobrevivencia,
  aplicarSonoSobrevivencia,
  avancarSobrevivencia,
  calcularEnergiaMaximaSobrevivencia,
  calcularPenalidadeLaranjaSobrevivencia,
  energiaTravadaPorSobrevivencia,
  revelarAreaExplorada,
} from './sobrevivenciaLogica';

describe('combateLogica — estamina, exaustão, arco, bandos e colisão de arma', () => {
  it('calcula cooldown e custo de estamina distintos por tipo de arma', () => {
    const desarmado = obterParametrosAtaqueArma(null);
    const adaga = obterParametrosAtaqueArma('adaga');
    const machado = obterParametrosAtaqueArma('machado_pedra');
    const espada = obterParametrosAtaqueArma('espada_ferro');

    assert.ok(desarmado.custoEnergia > 0 && desarmado.cooldownSeg > 0);
    assert.ok(adaga.cooldownSeg < machado.cooldownSeg, 'adaga deve ser mais rápida que machado');
    assert.ok(adaga.custoEnergia < machado.custoEnergia, 'adaga deve gastar menos estamina que machado');
    assert.ok(espada.custoEnergia >= 15 && espada.cooldownSeg >= 0.45);
  });

  it('ataques rápidos consecutivos drenam a energia até 0 e pausam regeneração durante janela de exaustão', () => {
    const params = obterParametrosAtaqueArma('espada_ferro');
    let energia = 100;
    let pausa = 0;
    let golpes = 0;
    while (energia >= params.custoEnergia && golpes < 10) {
      energia -= params.custoEnergia;
      pausa = PAUSA_RECUPERACAO_ATAQUE_SEG;
      golpes++;
      // Simula tempo entre golpes (cooldown) — não deve regenerar durante a pausa!
      const pos = atualizarRegenEnergia(energia, 100, pausa, params.cooldownSeg, false, false);
      assert.equal(pos.energia, energia, 'não deve regenerar energia enquanto estiver na pausa pós-ataque');
      energia = pos.energia;
      pausa = pos.pausaRestanteSeg;
    }
    assert.ok(golpes >= 5 && golpes <= 7, `esperava 5..7 golpes até cansar, deu ${golpes}`);
    assert.ok(energia < params.custoEnergia, 'energia deve acabar após golpes seguidos');

    // Após esperar a pausa acabar, volta a regenerar gradualmente
    const aposPausa = atualizarRegenEnergia(energia, 100, 0, 1.0, false, false);
    assert.ok(aposPausa.energia > energia);
  });

  it('arco: segura para puxar, solta para disparar com força proporcional e cancelar não dispara', () => {
    let arco = criarEstadoTensaoArco();
    arco = iniciarPuxadaArco(arco, 'arco_simples', true, true);
    assert.equal(arco.puxando, true);

    const curto = soltarPuxadaArco(atualizarPuxadaArco(arco, 0.1), 10);
    const cheio = soltarPuxadaArco(atualizarPuxadaArco(arco, 1.0), 10);
    assert.equal(curto.disparou, true);
    assert.equal(cheio.disparou, true);
    assert.ok(cheio.velocidade > curto.velocidade && cheio.dano > curto.dano);

    // Trocar de arma / cancelar zera puxada e soltar depois não dispara
    const cancelado = cancelarPuxadaArco();
    assert.equal(cancelado.puxando, false);
    assert.equal(soltarPuxadaArco(cancelado, 10).disparou, false);
  });

  it('gera bandos de 3 a 5 goblins e 2 a 3 lobos', () => {
    for (const r of [0, 0.25, 0.5, 0.99]) {
      const g = obterTamanhoBandoCriatura('goblin', () => r);
      const gn = obterTamanhoBandoCriatura('goblin_neve', () => r);
      const l = obterTamanhoBandoCriatura('lobo', () => r);
      const t = obterTamanhoBandoCriatura('troll', () => r);
      assert.ok(g >= 3 && g <= 5);
      assert.ok(gn >= 3 && gn <= 5);
      assert.ok(l >= 2 && l <= 3);
      assert.equal(t, 1);
    }
  });

  it('só aplica dano de monstro na janela ativa do golpe e quando a arma alcança o jogador', () => {
    const base = {
      monstroX: 0,
      monstroY: 0,
      monstroZ: 0,
      monstroYaw: 0,
      escala: 1.0,
      alcanceArma: 1.45,
      progressoAnim: 0.5,
      jogadorX: 0,
      jogadorY: 0.9,
      jogadorZ: 1.35,
    };

    assert.equal(avaliarColisaoArmaMonstro({ ...base, progressoAnim: 0.15 }).acertou, false);
    assert.equal(avaliarColisaoArmaMonstro({ ...base, progressoAnim: 0.85 }).acertou, false);
    assert.equal(avaliarColisaoArmaMonstro(base).acertou, true);
    assert.equal(avaliarColisaoArmaMonstro({ ...base, jogadorX: 2.8, jogadorZ: 0 }).acertou, false);
  });
});

describe('sobrevivenciaLogica — fome (24h), sono (48h), barrinha laranja progressiva (150%) e névoa', () => {
  it('zera fome em 24h e sono em 48h de jogo', () => {
    const apos24h = avancarSobrevivencia({ fome: 100, sono: 100 }, 24);
    assert.equal(apos24h.fome, 0);
    assert.ok(Math.abs(apos24h.sono - 50) < 0.01);

    const apos48h = avancarSobrevivencia({ fome: 100, sono: 100 }, 48);
    assert.equal(apos48h.fome, 0);
    assert.equal(apos48h.sono, 0);
  });

  it('limita energia com barrinha laranja da direita para esquerda zerando aos 150% combinados faltando', () => {
    // 100/100 -> 0% laranja, max 100
    assert.equal(calcularPenalidadeLaranjaSobrevivencia({ fome: 100, sono: 100 }), 0);
    assert.equal(calcularEnergiaMaximaSobrevivencia({ fome: 100, sono: 100 }), 100);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 100, sono: 100 }), false);

    // 50/75 -> falta 50 + 25 = 75 -> 50% laranja, max 50
    assert.ok(Math.abs(calcularPenalidadeLaranjaSobrevivencia({ fome: 50, sono: 75 }) - 0.5) < 0.001);
    assert.ok(Math.abs(calcularEnergiaMaximaSobrevivencia({ fome: 50, sono: 75 }) - 50) < 0.01);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 50, sono: 75 }), false);

    // 0/50 -> falta 100 + 50 = 150 -> 100% laranja, max 0 (travada)
    assert.equal(calcularPenalidadeLaranjaSobrevivencia({ fome: 0, sono: 50 }), 1);
    assert.equal(calcularEnergiaMaximaSobrevivencia({ fome: 0, sono: 50 }), 0);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 0, sono: 50 }), true);

    // 25/25 -> falta 75 + 75 = 150 -> 100% laranja, max 0 (travada)
    assert.equal(calcularPenalidadeLaranjaSobrevivencia({ fome: 25, sono: 25 }), 1);
    assert.equal(calcularEnergiaMaximaSobrevivencia({ fome: 25, sono: 25 }), 0);
    assert.equal(energiaTravadaPorSobrevivencia({ fome: 25, sono: 25 }), true);
  });

  it('comer recupera fome rapidamente sem passar de 100', () => {
    const pos = aplicarComidaSobrevivencia({ fome: 30, sono: 60 }, 22);
    assert.ok(pos.fome > 60 && pos.fome <= 100);
    assert.equal(pos.sono, 60);
  });

  it('dormir restaura sono para 100% e desconta fome normalmente pelas horas dormidas', () => {
    const pos = aplicarSonoSobrevivencia({ fome: 80, sono: 20 }, 12);
    assert.equal(pos.sono, 100);
    assert.ok(Math.abs(pos.fome - 30) < 0.01);
  });

  it('revela células de névoa de guerra ao redor do jogador', () => {
    const set = new Set<string>();
    assert.equal(revelarAreaExplorada(set, 0, 0), true);
    assert.ok(set.size >= 9);
    assert.equal(revelarAreaExplorada(set, 0.5, 0.5), false);
  });
});

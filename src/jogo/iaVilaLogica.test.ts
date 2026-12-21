import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASAS_VILA_NIVEL_1,
  HORTA_COLUNAS,
  HORTA_LINHAS,
  MORADORES_VILA_NIVEL_1,
  OFERTAS_LOJA_VILA,
  avaliarRotinaMorador,
  comprarItemLoja,
  contarMoedas,
  criarMoradoresVilaNivel1,
  escolherOrientacaoPortaLivre,
  gerarCelulasHorta4x7,
  venderItemLoja,
} from './iaVilaLogica';
import {
  SLOTS_MOCHILA_PADRAO,
  adicionarItemNaMochila,
  calcularCapacidadeMochila,
  criarEstadoInventarioInicial,
  equiparItemDaMochila,
} from './inventarioLogica';
import {
  PAUSA_RECUPERACAO_ATAQUE_SEG,
  REGEN_ENERGIA_ANDANDO_SEG,
  REGEN_ENERGIA_PARADO_SEG,
  atualizarRegenEnergia,
} from '../render/combateLogica';
import { obterInfoNodoColeta } from './recursosForjasLogica';
import { temSpritePixelArt } from '../ui/pixelArtSprites';

test('recarga de energia pós-golpe está 50% mais rápida mantendo cansaço em golpes seguidos', () => {
  assert.equal(PAUSA_RECUPERACAO_ATAQUE_SEG, 0.9);
  assert.equal(REGEN_ENERGIA_PARADO_SEG, 19.5);
  assert.equal(REGEN_ENERGIA_ANDANDO_SEG, 12);
  // Durante a pausa de 0,9s não regenera
  const p1 = atualizarRegenEnergia(50, 100, 0.9, 0.5, false, false);
  assert.equal(p1.energia, 50);
  // Após a pausa, recupera 19,5/s parado
  const p2 = atualizarRegenEnergia(50, 100, 0, 1.0, false, false);
  assert.equal(p2.energia, 69.5);
});

test('pedra pequena coletável não pede picareta/martelo; rocha_grande e veios continuam mineráveis', () => {
  assert.equal(obterInfoNodoColeta('pedra'), null);
  assert.ok(obterInfoNodoColeta('rocha_grande') !== null);
  assert.ok(obterInfoNodoColeta('veio_ouro') !== null);
});

test('Vila Nível 1 tem exatamente 5 casas e 10 moradores com os papéis pedidos', () => {
  assert.equal(CASAS_VILA_NIVEL_1, 5);
  const moradores = criarMoradoresVilaNivel1();
  assert.equal(moradores.length, MORADORES_VILA_NIVEL_1);
  assert.equal(moradores.length, 10);

  const contar = (papel: string) => moradores.filter((m) => m.papel === papel).length;
  assert.equal(contar('guarda'), 1);
  assert.equal(contar('vendedor'), 1);
  assert.equal(contar('capinador'), 2);
  assert.equal(contar('agricultor'), 2);
  assert.equal(contar('condutor_animal'), 1);
  assert.equal(contar('cuidador_galinhas'), 1);
  assert.equal(contar('morador'), 2);

  // Todos atribuídos às 5 casas (0..4)
  for (const m of moradores) {
    assert.ok(m.casaIdx >= 0 && m.casaIdx < 5);
  }
  const condutor = moradores.find((m) => m.papel === 'condutor_animal')!;
  assert.equal(condutor.animalCompanheiro, 'vaca');
  const cuidador = moradores.find((m) => m.papel === 'cuidador_galinhas')!;
  assert.equal(cuidador.animalCompanheiro, 'galinha');
  assert.ok((cuidador.qtdCompanheiros ?? 0) >= 2 && (cuidador.qtdCompanheiros ?? 0) <= 3);
});

test('rotina dia/noite: guarda vigia APENAS à noite; demais moradores dormem dentro das casas à noite', () => {
  // Dia (10:00)
  assert.equal(avaliarRotinaMorador('guarda', 10), 'dormindo');
  for (const papel of ['vendedor', 'capinador', 'agricultor', 'condutor_animal', 'cuidador_galinhas', 'morador'] as const) {
    assert.equal(avaliarRotinaMorador(papel, 10), 'ativo');
  }
  // Noite (22:00 e 03:00)
  for (const h of [22, 3]) {
    assert.equal(avaliarRotinaMorador('guarda', h), 'ativo');
    for (const papel of ['vendedor', 'capinador', 'agricultor', 'condutor_animal', 'cuidador_galinhas', 'morador'] as const) {
      assert.equal(avaliarRotinaMorador(papel, h), 'dormindo');
    }
  }
});

test('horta da vila tem exatamente 4×7 = 28 células', () => {
  assert.equal(HORTA_COLUNAS, 4);
  assert.equal(HORTA_LINHAS, 7);
  const cels = gerarCelulasHorta4x7(10, 20);
  assert.equal(cels.length, 28);
});

test('escolherOrientacaoPortaLivre evita direções bloqueadas por blocos/água', () => {
  // Se +Z (ang=0) estiver bloqueado, gira para uma direção livre
  const angLivre = escolherOrientacaoPortaLivre(0, 0, 1.0, 0, (x, z) => ({
    altura: z > 1.5 ? 4.0 : 1.0,
    bloqueado: z > 1.5 && Math.abs(x) < 1.5,
  }));
  assert.notEqual(angLivre, 0);

  // Se +Z estiver livre e plano, mantém voltado para a praça (ang=0)
  const angPraca = escolherOrientacaoPortaLivre(0, 0, 1.0, 0, () => ({ altura: 1.0, bloqueado: false }));
  assert.equal(angPraca, 0);
});

test('Loja da vila: venda gera moedas, compra entrega Bolsa de 15 slots que amplia a mochila', () => {
  assert.equal(temSpritePixelArt('moeda'), true);
  assert.equal(temSpritePixelArt('bolsa_mercador_15'), true);
  assert.ok(OFERTAS_LOJA_VILA.some((o) => o.itemId === 'bolsa_mercador_15'));

  let inv = criarEstadoInventarioInicial();
  // Adiciona 20 barras de ferro e vende para conseguir moedas
  inv = adicionarItemNaMochila(inv, 'barra_ferro', 20).inv;
  const idxFerro = inv.mochila.findIndex((s) => s?.itemId === 'barra_ferro');
  assert.ok(idxFerro >= 0);

  const venda = venderItemLoja(inv, idxFerro, 10);
  assert.equal(venda.sucesso, true);
  assert.ok(contarMoedas(venda.inventario) >= 100);

  // Compra a Bolsa da Loja (15 slots)
  const compra = comprarItemLoja(venda.inventario, 'loja_bolsa_15');
  assert.equal(compra.sucesso, true);
  const idxBolsa = compra.inventario.mochila.findIndex((s) => s?.itemId === 'bolsa_mercador_15');
  assert.ok(idxBolsa >= 0);

  // Equipar a bolsa amplia os slots da mochila em +15
  const equipado = equiparItemDaMochila(compra.inventario, idxBolsa);
  const cap = calcularCapacidadeMochila(equipado);
  assert.equal(cap.slotsMax, SLOTS_MOCHILA_PADRAO + 15);
  assert.equal(equipado.mochila.length, SLOTS_MOCHILA_PADRAO + 15);
});

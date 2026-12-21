import { criarEstadoVidaInicial } from './vidaLogica';
import { escolherRochaBioma, estaEmPontoMineracaoRaro } from '../gen/mundo/propsChunk';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATALOGO_ITENS,
  adicionarItemNaMochila,
  criarEstadoInventarioInicial,
  calcularAtributosJogador,
  equiparItemDaMochila,
  type TipoItemId,
} from './inventarioLogica';
import {
  DANO_ARBUSTO_ESPINHOS,
  RECEITAS_FORJA_COBRE,
  RECEITAS_FORJA_FERRO,
  RECEITAS_MESA_ARTESANATO,
  avaliarColetaNodo,
  calcularDropsColetaNodo,
  fabricarNaForja,
  jogadorPossuiMartelo,
  nodoReaparece,
  obterInfoNodoColeta,
  obterInfoFerramenta,
  podeFabricarNaForja,
} from './recursosForjasLogica';
import { obterDataUrlSpritePixelArt, temSpritePixelArt } from '../ui/pixelArtSprites';

test('todos os itens do catálogo possuem categoriaEconomia, valorBase > 0 e sprite pixel art 16x16', () => {
  const ids = Object.keys(CATALOGO_ITENS) as TipoItemId[];
  assert.ok(ids.length >= 55, 'catálogo deve conter os itens base e os novos recursos/ferramentas');
  for (const id of ids) {
    const def = CATALOGO_ITENS[id];
    assert.ok(def.categoriaEconomia, `item ${id} sem categoriaEconomia`);
    assert.ok(typeof def.valorBase === 'number' && def.valorBase > 0, `item ${id} com valorBase inválido`);
    assert.equal(temSpritePixelArt(id), true, `item ${id} sem sprite pixel art 16x16 válido`);
    const url = obterDataUrlSpritePixelArt(id);
    assert.ok(url.startsWith('data:image/'), `item ${id} não gerou data URL de sprite`);
  }
});

test('escada de tiers de ferramentas aplica multiplicadores 1x/2x/3x e bloqueia ferro/madeira nobre no Tier 1', () => {
  assert.equal(obterInfoFerramenta('picareta_pedra').multiplicador, 1);
  assert.equal(obterInfoFerramenta('picareta_cobre').multiplicador, 2);
  assert.equal(obterInfoFerramenta('picareta_ferro').multiplicador, 3);

  // Veio de ferro bloqueado para Tier 1 e liberado para Tier 2+
  assert.equal(avaliarColetaNodo('veio_ferro', 'picareta_pedra').permitido, false);
  assert.equal(avaliarColetaNodo('veio_ferro', 'picareta_cobre').permitido, true);
  assert.equal(avaliarColetaNodo('veio_ferro', 'martelo_ferro').permitido, true);

  // Árvore nobre bloqueada para machado de pedra e liberada para cobre/ferro
  assert.equal(avaliarColetaNodo('arvore_nobre', 'machado_pedra').permitido, false);
  assert.equal(avaliarColetaNodo('arvore_nobre', 'machado_cobre').permitido, true);
  assert.equal(avaliarColetaNodo('arvore_nobre', 'machado_ferro').permitido, true);

  // Rendimento multiplica conforme o tier da ferramenta
  const dropsT1 = calcularDropsColetaNodo('veio_cobre', 'picareta_pedra');
  const dropsT2 = calcularDropsColetaNodo('veio_cobre', 'picareta_cobre');
  const dropsT3 = calcularDropsColetaNodo('veio_cobre', 'picareta_ferro');
  const q1 = dropsT1.find((d) => d.itemId === 'minerio_cobre')?.quantidade ?? 0;
  const q2 = dropsT2.find((d) => d.itemId === 'minerio_cobre')?.quantidade ?? 0;
  const q3 = dropsT3.find((d) => d.itemId === 'minerio_ferro' || d.itemId === 'minerio_cobre')?.quantidade ?? 0;
  assert.equal(q2, q1 * 2);
  assert.equal(q3, q1 * 3);
});

test('arbusto com espinhos causa dano sem foice e colhe sem dano com foice', () => {
  const semFoice = avaliarColetaNodo('arbusto_espinhos', null);
  assert.equal(semFoice.permitido, false);
  assert.equal(semFoice.danoJogador, DANO_ARBUSTO_ESPINHOS);
  assert.ok(semFoice.aviso?.toLowerCase().includes('foice'));

  const comMachado = avaliarColetaNodo('arbusto_espinhos', 'machado_pedra');
  assert.equal(comMachado.permitido, false);
  assert.equal(comMachado.danoJogador, DANO_ARBUSTO_ESPINHOS);

  const comFoice = avaliarColetaNodo('arbusto_espinhos', 'foice_cobre');
  assert.equal(comFoice.permitido, true);
  assert.equal(comFoice.danoJogador, 0);
  assert.equal(comFoice.multiplicador, 2);

  const drops = calcularDropsColetaNodo('arbusto_espinhos', 'foice_cobre');
  assert.ok(drops.some((d) => d.itemId === 'fibra_grama' && d.quantidade >= 4));
  assert.ok(drops.some((d) => d.itemId === 'erva_medicinal' && d.quantidade >= 2));
  assert.ok(drops.some((d) => d.itemId === 'semente' && d.quantidade >= 2));
});

test('forja de cobre e forja de ferro exigem martelo para forjar equipamentos, mas fundem barras sem martelo', () => {
  let inv = criarEstadoInventarioInicial();
  inv = adicionarItemNaMochila(inv, 'minerio_cobre', 4).inv;
  inv = adicionarItemNaMochila(inv, 'madeira', 10).inv;
  inv = adicionarItemNaMochila(inv, 'fibra_grama', 6).inv;
  inv = adicionarItemNaMochila(inv, 'barra_cobre', 5).inv;

  const recFundirCobre = RECEITAS_FORJA_COBRE.find((r) => r.id === 'cobre_fundir_madeira')!;
  assert.equal(podeFabricarNaForja(inv, recFundirCobre).ok, true);

  const recPicaretaCobre = RECEITAS_FORJA_COBRE.find((r) => r.resultadoId === 'picareta_cobre')!;
  // Sem martelo deve bloquear
  assert.equal(jogadorPossuiMartelo(inv), false);
  const semMartelo = podeFabricarNaForja(inv, recPicaretaCobre);
  assert.equal(semMartelo.ok, false);
  assert.ok(semMartelo.motivo?.toLowerCase().includes('martelo'));

  // Com martelo equipado ou na mochila deve permitir e forjar
  inv = adicionarItemNaMochila(inv, 'martelo_pedra', 1).inv;
  const idxMartelo = inv.mochila.findIndex((s) => s?.itemId === 'martelo_pedra');
  inv = equiparItemDaMochila(inv, idxMartelo);
  assert.equal(jogadorPossuiMartelo(inv), true);

  const resForja = fabricarNaForja(inv, recPicaretaCobre);
  assert.equal(resForja.ok, true);

  // Forja de ferro também exige martelo para armas/ferramentas de ferro
  let invFerro = criarEstadoInventarioInicial();
  invFerro = adicionarItemNaMochila(invFerro, 'barra_ferro', 6).inv;
  invFerro = adicionarItemNaMochila(invFerro, 'madeira_nobre', 4).inv;
  const recPicaretaFerro = RECEITAS_FORJA_FERRO.find((r) => r.resultadoId === 'picareta_ferro')!;
  assert.equal(podeFabricarNaForja(invFerro, recPicaretaFerro).ok, false);
  invFerro = adicionarItemNaMochila(invFerro, 'martelo_cobre', 1).inv;
  assert.equal(podeFabricarNaForja(invFerro, recPicaretaFerro).ok, true);
});

test('regra estrita de regeneração: apenas moitas/arbustos reaparecem; rochas, minérios, árvores e galhos nunca', () => {
  assert.equal(nodoReaparece('arbusto'), true);
  assert.equal(nodoReaparece('arbusto_frutas'), true);
  assert.equal(nodoReaparece('arbusto_espinhos'), true);

  assert.equal(nodoReaparece('pedra'), false);
  assert.equal(nodoReaparece('pedra_grande'), false);
  assert.equal(nodoReaparece('rocha_grande'), false);
  assert.equal(nodoReaparece('veio_carvao'), false);
  assert.equal(nodoReaparece('veio_cobre'), false);
  assert.equal(nodoReaparece('veio_ferro'), false);
  assert.equal(nodoReaparece('arvore_temperada'), false);
  assert.equal(nodoReaparece('arvore_nobre'), false);
  assert.equal(nodoReaparece('graveto'), false);
  assert.equal(nodoReaparece('pedregulho'), false);
});

function golpesParaDerrubar(tipo: Parameters<typeof avaliarColetaNodo>[0], machado: TipoItemId): number {
  const vida = obterInfoNodoColeta(tipo)!.vidaMaxima;
  const dano = avaliarColetaNodo(tipo, machado).danoAoNodo;
  return Math.ceil(vida / dano);
}

test('árvore comum: 10 golpes com machado de pedra (10 madeiras), 7 com cobre e 5 com ferro', () => {
  assert.equal(golpesParaDerrubar('arvore_temperada', 'machado_pedra'), 10);
  assert.equal(golpesParaDerrubar('arvore_temperada', 'machado_cobre'), 7);
  assert.equal(golpesParaDerrubar('arvore_temperada', 'machado_ferro'), 5);

  const madeira = (m: TipoItemId) =>
    calcularDropsColetaNodo('arvore_temperada', m).find((d) => d.itemId === 'madeira')!.quantidade;
  assert.equal(madeira('machado_pedra'), 10);
  assert.equal(madeira('machado_cobre'), 13);
  assert.equal(madeira('machado_ferro'), 18);
});

test('árvore nobre: 10 golpes com cobre e 7 com ferro, com bom rendimento de madeira nobre', () => {
  assert.equal(golpesParaDerrubar('arvore_nobre', 'machado_cobre'), 10);
  assert.equal(golpesParaDerrubar('arvore_nobre', 'machado_ferro'), 7);
  const nobre = (m: TipoItemId) =>
    calcularDropsColetaNodo('arvore_nobre', m).find((d) => d.itemId === 'madeira_nobre')!.quantidade;
  assert.equal(nobre('machado_cobre'), 10);
  assert.equal(nobre('machado_ferro'), 14);
});

test('machado de pedra aguenta várias árvores completas (10 golpes cada)', () => {
  assert.ok((CATALOGO_ITENS.machado_pedra.durabilidadeMax ?? 0) >= 80);
});

test('rocha grande e veios: 10 golpes com pedra (10 pedras), 7 com cobre (13 pedras) e 5 com ferro (18 pedras)', () => {
  assert.equal(golpesParaDerrubar('rocha_grande', 'picareta_pedra'), 10);
  assert.equal(golpesParaDerrubar('rocha_grande', 'martelo_pedra'), 10);
  assert.equal(golpesParaDerrubar('rocha_grande', 'picareta_cobre'), 7);
  assert.equal(golpesParaDerrubar('rocha_grande', 'picareta_ferro'), 5);

  const pedra = (m: TipoItemId) =>
    calcularDropsColetaNodo('rocha_grande', m).find((d) => d.itemId === 'pedra')!.quantidade;
  assert.equal(pedra('picareta_pedra'), 10);
  assert.equal(pedra('martelo_pedra'), 10);
  assert.equal(pedra('picareta_cobre'), 13);
  assert.equal(pedra('picareta_ferro'), 18);

  assert.ok((CATALOGO_ITENS.picareta_pedra.durabilidadeMax ?? 0) >= 100);
  assert.ok((CATALOGO_ITENS.martelo_pedra.durabilidadeMax ?? 0) >= 100);
});

test('veios de prata e ouro exigem Tier 2+ e dropam pedra + minério de prata/ouro', () => {
  assert.equal(avaliarColetaNodo('veio_prata', 'picareta_pedra').permitido, false);
  assert.equal(avaliarColetaNodo('veio_ouro', 'martelo_pedra').permitido, false);
  assert.equal(golpesParaDerrubar('veio_prata', 'picareta_cobre'), 10);
  assert.equal(golpesParaDerrubar('veio_ouro', 'picareta_ferro'), 7);

  const dropsPrata = calcularDropsColetaNodo('veio_prata', 'picareta_cobre');
  assert.ok((dropsPrata.find((d) => d.itemId === 'pedra')?.quantidade ?? 0) >= 10);
  assert.ok((dropsPrata.find((d) => d.itemId === 'minerio_prata')?.quantidade ?? 0) >= 3);

  const dropsOuro = calcularDropsColetaNodo('veio_ouro', 'picareta_ferro');
  assert.ok((dropsOuro.find((d) => d.itemId === 'pedra')?.quantidade ?? 0) >= 10);
  assert.ok((dropsOuro.find((d) => d.itemId === 'minerio_ouro')?.quantidade ?? 0) >= 5);
});

test('distribuição de rochas por bioma gera ouro/prata em montanhas e pontos raros de mineração determinísticos', () => {
  const ouroMontanha = escolherRochaBioma(7, 10, true, 0.05);
  assert.equal(ouroMontanha.tipo, 'veio_ouro');
  const prataMontanha = escolherRochaBioma(7, 10, true, 0.20);
  assert.equal(prataMontanha.tipo, 'veio_prata');

  let clustersEncontrados = 0;
  for (let z = 0; z < 200; z += 4) {
    for (let x = 0; x < 200; x += 4) {
      if (estaEmPontoMineracaoRaro(x, z, 7, 12345)) clustersEncontrados++;
    }
  }
  assert.ok(clustersEncontrados > 0 && clustersEncontrados < 400, 'clusters devem existir e ser raros');
});

test('mesa de artesanato fabrica bolsas maiores que expandem espaços e carga do inventário', () => {
  const recBolsa = RECEITAS_MESA_ARTESANATO.find((r) => r.resultadoId === 'bolsa_couro');
  assert.ok(recBolsa, 'deve existir receita da bolsa de couro na mesa de artesanato');

  let inv = criarEstadoInventarioInicial();
  inv = adicionarItemNaMochila(inv, 'couro', 6).inv;
  inv = adicionarItemNaMochila(inv, 'fibra_grama', 8).inv;
  const fab = fabricarNaForja(inv, recBolsa!);
  assert.equal(fab.ok, true);

  const slotBolsa = fab.inv.mochila.findIndex((s) => s?.itemId === 'bolsa_couro');
  assert.ok(slotBolsa >= 0);
  const invEquipado = equiparItemDaMochila(fab.inv, slotBolsa);
  const attrs = calcularAtributosJogador(invEquipado, criarEstadoVidaInicial());
  assert.equal(attrs.slotsMax, 22, '10 base + 12 da bolsa de couro');
  assert.equal(invEquipado.mochila.length, 22);
  assert.equal(attrs.cargaMax, 70, '40 base + 30 da bolsa de couro');
});

/**
 * Geração determinística de props 3D por chunk (instâncias em lotes InstancedMesh).
 * Tudo depende somente de (seed, gx, gz), respeitando:
 * - Zero árvores em barrancos (Δ >= 5) ou encostas íngremes
 * - Zero árvores acima da linha das árvores do bioma (treeline)
 * - pinheiro_neve somente abaixo de TEMP_MAX_NEVE
 */

import { LISTA_BIOMAS } from '../../dados/biomas';
import {
  ehAncoraCelula,
  LISTA_TILES,
  biomaPermiteCacto,
  obterClusterEspecial,
  propInstanciaVisivel,
} from '../../dados/tiles';
import {
  ALTURA_AGUA_MAR,
  ALTURA_LAJE,
  LIMITE_RAMPA,
  TAMANHO_CHUNK,
  TEMP_MAX_NEVE,
  type DadosChunkPuro,
  type LotePropInstancias,
  type TipoProp,
  type ZonaAplanamento,
} from '../../tipos';
import { avaliarAlturaNaSuperficie, criarGeometriaTopTileVazia } from '../relevoSuperficie';
import { AGUA_FOZ, AGUA_LAGOA, AGUA_MAR, AGUA_OASIS, AGUA_RIO } from '../rios';
import { clamp, hash2D, hexParaRgb } from '../ruido';

const TIPOS_ARVORE_EXATA = new Set<TipoProp>([
  'arvore_temperada',
  'arvore_carvalho',
  'pinheiro',
  'pinheiro_neve',
  'betula',
  'arvore_tropical',
  'palmeira',
  'bambu',
  'acacia',
  'baoba',
  'cipreste',
  'arvore_morta',
  'arvore_nobre',
  'arvore_outonal',
  'arvore_salgueiro',
]);

/** Linha das árvores (em blocos) por índice de bioma. */
const LINHA_ARVORES_BLOCOS: ReadonlyArray<number> = [
  34, // 0: floresta_temperada
  42, // 1: floresta_tropical
  24, // 2: savana
  26, // 3: deserto
  22, // 4: planicie
  14, // 5: pantano
  52, // 6: taiga
  46, // 7: montanha_roxa
  10, // 8: costa_dunas
];


/** Tipos de rocha grande / veio (mineráveis ou decorativos grandes) sujeitos à densidade esparsa. */
export const TIPOS_ROCHA_GRANDE: ReadonlySet<TipoProp> = new Set<TipoProp>([
  'pedra_grande',
  'rocha_grande',
  'mesa_rocha',
  'veio_minerio',
  'veio_carvao',
  'veio_cobre',
  'veio_ferro',
  'veio_prata',
  'veio_ouro',
]);

/**
 * Lado (em tiles) da célula que pode conter no máximo UMA rocha grande/veio, por bioma.
 * Alvo geral ~1 a cada 30×30 tiles, variando por bioma: campos/planícies/pradarias mais abertos,
 * florestas esparsas, biomas rochosos/áridos/montanhosos um pouco mais pedregosos.
 */
export function ladoCelulaRochaGrande(bIdx: number): number {
  switch (bIdx) {
    // Montanhas, picos, cânions e terras vulcânicas: células de 23×23
    case 7:
    case 21:
    case 17:
    case 22:
      return 23;
    // Áridos/rochosos: deserto, savana, estepe, chapada, deserto salgado, costa de dunas, geleira: células de 25×25
    case 2:
    case 3:
    case 8:
    case 13:
    case 15:
    case 16:
    case 18:
      return 25;
    // Campos abertos: planície, pradaria florida: células de 30×30
    case 4:
    case 20:
      return 30;
    // Florestas, taiga, pântanos e demais: células de 29×29
    default:
      return 29;
  }
}

/** Verdadeiro se (gx, gz) é o único tile candidato a rocha grande dentro da sua célula do bioma. */
export function ehCandidatoRochaGrande(gx: number, gz: number, bIdx: number, seedNum: number): boolean {
  return ehAncoraCelula(gx, gz, ladoCelulaRochaGrande(bIdx), seedNum, 0x3d71a5c9, 0x6e2b9f13);
}

/** Escala das rochas mineráveis/veios: metade do tamanho anterior (1.38–1.80 → 0.69–0.90). */
export const ESCALA_ROCHA_MINERAVEL_BASE = 0.69;
export const ESCALA_ROCHA_MINERAVEL_VAR = 0.21;

/** Verifica se o tile (gx, gz) está dentro de um ponto raro de mineração (cluster de 4–7 pedras/veios). */
export function estaEmPontoMineracaoRaro(
  gx: number,
  gz: number,
  bIdx: number,
  seedNum: number,
): boolean {
  // Regiões de 28×28 tiles; apenas ~13% das regiões têm um ponto raro de mineração
  const regSize = 28;
  const rx = Math.floor(gx / regSize);
  const rz = Math.floor(gz / regSize);
  const rExiste = hash2D(rx * 31 + 7, rz * 47 + 13, seedNum ^ 0x6b41e9);
  const chanceReg =
    bIdx === 7 || bIdx === 6 ? 0.20 : bIdx === 3 || bIdx === 2 ? 0.14 : 0.10;
  if (rExiste >= chanceReg) return false;
  const cx = rx * regSize + 6 + Math.floor(hash2D(rx * 17, rz * 23, seedNum ^ 0x2c81a3) * (regSize - 12));
  const cz = rz * regSize + 6 + Math.floor(hash2D(rx * 29, rz * 11, seedNum ^ 0x91e4b7) * (regSize - 12));
  const dx = gx - cx;
  const dz = gz - cz;
  return dx * dx + dz * dz <= 4.2 * 4.2;
}

/** Escolhe o tipo de rocha/veio de minério conforme bioma, altitude e se está em um ponto raro. */
export function escolherRochaBioma(
  bIdx: number,
  hBlocos: number,
  emCluster: boolean,
  rTipo: number,
): { tipo: TipoProp; cor: string } {
  const ehMontanha = bIdx === 7 || bIdx === 6 || hBlocos >= 9;
  const ehArido = bIdx === 3 || bIdx === 2; // deserto / savana / cânion

  if (ehMontanha) {
    // Montanhas/picos: mais ferro, além de prata e ouro raros (ainda mais comuns em clusters)
    if (rTipo < (emCluster ? 0.14 : 0.07)) return { tipo: 'veio_ouro', cor: '#f5c542' };
    if (rTipo < (emCluster ? 0.30 : 0.16)) return { tipo: 'veio_prata', cor: '#d7e2f0' };
    if (rTipo < (emCluster ? 0.60 : 0.42)) return { tipo: 'veio_ferro', cor: '#8b95a6' };
    if (rTipo < 0.76) return { tipo: 'veio_cobre', cor: '#cf7038' };
    if (rTipo < 0.88) return { tipo: 'veio_carvao', cor: '#434852' };
    return { tipo: 'rocha_grande', cor: bIdx === 7 ? '#7b6d8c' : '#7f8690' };
  }

  if (ehArido) {
    // Savana/deserto/cânions: rico em cobre, algum ferro e ouro ocasional
    if (rTipo < (emCluster ? 0.09 : 0.04)) return { tipo: 'veio_ouro', cor: '#f5c542' };
    if (rTipo < (emCluster ? 0.16 : 0.08)) return { tipo: 'veio_prata', cor: '#d7e2f0' };
    if (rTipo < (emCluster ? 0.46 : 0.28)) return { tipo: 'veio_cobre', cor: '#cf7038' };
    if (rTipo < (emCluster ? 0.64 : 0.40)) return { tipo: 'veio_ferro', cor: '#8b95a6' };
    if (rTipo < 0.76) return { tipo: 'veio_carvao', cor: '#434852' };
    return { tipo: 'rocha_grande', cor: bIdx === 3 ? '#b59469' : '#8c8375' };
  }

  // Florestas, planícies, taiga e pântano: predominam rochas grandes, carvão e cobre; prata/ouro raros
  if (rTipo < (emCluster ? 0.06 : 0.02)) return { tipo: 'veio_ouro', cor: '#f5c542' };
  if (rTipo < (emCluster ? 0.16 : 0.06)) return { tipo: 'veio_prata', cor: '#d7e2f0' };
  if (rTipo < (emCluster ? 0.34 : 0.14)) return { tipo: 'veio_ferro', cor: '#8b95a6' };
  if (rTipo < (emCluster ? 0.60 : 0.34)) return { tipo: 'veio_cobre', cor: '#cf7038' };
  if (rTipo < (emCluster ? 0.80 : 0.56)) return { tipo: 'veio_carvao', cor: '#434852' };
  return { tipo: 'rocha_grande', cor: '#7f8690' };
}

export function gerarPropsChunk(
  dados: DadosChunkPuro,
  seedNum: number,
  espacamentoFloresta: number,
  getCanto: (lx: number, lz: number, cIdx: number) => number,
  zonasAplanadas?: ZonaAplanamento[],
): LotePropInstancias[] {
  const { cx, cz, dimHalo1, tile, bioma, tipoAgua, temperatura, lajes, elevacao, haloLajes } = dados;
  const origemX = cx * TAMANHO_CHUNK;
  const origemZ = cz * TAMANHO_CHUNK;

  const propsMap = new Map<TipoProp, number[]>();
  const addProp = (
    tipo: TipoProp,
    x: number,
    y: number,
    z: number,
    escala: number,
    rotY: number,
    r: number,
    g: number,
    b: number,
    vento: number,
  ) => {
    let arr = propsMap.get(tipo);
    if (!arr) {
      arr = [];
      propsMap.set(tipo, arr);
    }
    arr.push(x, y, z, escala, rotY, r, g, b, vento);
  };

  const auxGeo = criarGeometriaTopTileVazia();

  for (let lz = 0; lz < TAMANHO_CHUNK; lz++) {
    const gz = origemZ + lz;
    const hz = lz + 1;
    for (let lx = 0; lx < TAMANHO_CHUNK; lx++) {
      const gx = origemX + lx;
      const hx = lx + 1;
      const i = lz * TAMANHO_CHUNK + lx;
      const def = LISTA_TILES[tile[i]];
      const bIdx = bioma[i];
      const hLajes = lajes[i];
      const hBlocos = hLajes * ALTURA_LAJE;
      const ta = tipoAgua[i];
      const temAgua = ta !== AGUA_NENHUMA_LOCAL || def.ehAgua;

      // Mantém livres de árvores/pedras as áreas aplanadas de acampamento e vila
      if (zonasAplanadas && zonasAplanadas.length > 0) {
        let dentroZona = false;
        for (let zi = 0; zi < zonasAplanadas.length; zi++) {
          const z = zonasAplanadas[zi];
          const rLim = z.raioPlano + 1.2;
          const dx = gx + 0.5 - z.mundoX;
          const dz = gz + 0.5 - z.mundoZ;
          if (dx * dx + dz * dz <= rLim * rLim) {
            dentroZona = true;
            break;
          }
        }
        if (dentroZona) continue;
      }

      // 0) Anel de pedras 3D obrigatório ao redor de toda nascente
      if (!temAgua && dados.ehAnelNascente[i] === 1) {
        const yNW = getCanto(lx, lz, 0);
        const ySW = getCanto(lx, lz, 1);
        const ySE = getCanto(lx, lz, 2);
        const yNE = getCanto(lx, lz, 3);
        auxGeo.yNW = yNW;
        auxGeo.ySW = ySW;
        auxGeo.ySE = ySE;
        auxGeo.yNE = yNE;
        const jx = (hash2D(gx + 5, gz + 17, seedNum ^ 0x319a11) - 0.5) * 0.22;
        const jz = (hash2D(gx + 13, gz + 7, seedNum ^ 0x71c32d) - 0.5) * 0.22;
        const rot = hash2D(gx + 21, gz + 9, seedNum ^ 0x9934b1) * Math.PI * 2;
        const grande = hash2D(gx + 3, gz + 29, seedNum ^ 0x4512ef) > 0.42;
        const esc = grande
          ? 0.92 + hash2D(gx + 11, gz + 19, seedNum ^ 0x55a1c9) * 0.36
          : 1.05 + hash2D(gx + 11, gz + 19, seedNum ^ 0x55a1c9) * 0.38;
        const corVar = 0.86 + hash2D(gx + 19, gz + 3, seedNum ^ 0x11bc8e) * 0.24;
        const [pr0, pg0, pb0] = hexParaRgb(grande ? '#6e737b' : '#858b94');
        const spanNas = Math.max(yNW, ySW, ySE, yNE) - Math.min(yNW, ySW, ySE, yNE);
        const py = avaliarAlturaNaSuperficie(auxGeo, 0.5 + jx, 0.5 + jz) - (spanNas > 0.22 ? 0.16 : 0.08);
        addProp(
          grande ? 'pedra_grande' : 'pedra',
          gx + 0.5 + jx,
          py,
          gz + 0.5 + jz,
          esc,
          rot,
          clamp((pr0 / 255) * corVar, 0, 1),
          clamp((pg0 / 255) * corVar, 0, 1),
          clamp((pb0 / 255) * corVar, 0, 1),
          0,
        );
        continue;
      }

      // 1) Verifica se (gx, gz) faz parte de um ponto especial 15×15 de recurso concentrado
      const candidatoRocha = !temAgua && hLajes > 0 && ehCandidatoRochaGrande(gx, gz, bIdx, seedNum);
      let cluster = !temAgua && hLajes > 0 ? obterClusterEspecial(gx, gz, seedNum, bIdx) : null;
      // Cactos só existem em biomas áridos (deserto, cânion, chapada, salar)
      if (cluster && cluster.prop === 'cacto' && !biomaPermiteCacto(bIdx)) cluster = null;
      // Dentro de um ponto especial, o candidato a rocha grande que não recebeu objeto do cluster
      // segue para a etapa de mineração (senão a maioria dos candidatos era descartada).
      let pularClusterRocha = false;
      if (cluster) {
       blocoCluster: {
        if (dados.escarpa[i] === 1) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }
        const hN = haloLajes[(hz - 1) * dimHalo1 + hx];
        const hS = haloLajes[(hz + 1) * dimHalo1 + hx];
        const hO = haloLajes[hz * dimHalo1 + (hx - 1)];
        const hL = haloLajes[hz * dimHalo1 + (hx + 1)];
        const maxDelta = Math.max(
          Math.abs(hLajes - hN),
          Math.abs(hLajes - hS),
          Math.abs(hLajes - hO),
          Math.abs(hLajes - hL),
        );
        if (maxDelta > LIMITE_RAMPA) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }
        if (!ehAncoraCelula(gx, gz, cluster.espaco, seedNum, 0x517cc1b7, 0x9b5a3e21)) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }
        const hRandC = hash2D(gx * 7 + 3, gz * 11 + 5, seedNum ^ 0x44f12a8d);
        if (hRandC > cluster.densidade) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }
        // Pedreiras/minas especiais: rochas grandes esparsas (~1 a cada 30×30 tiles, conforme o bioma)
        if (TIPOS_ROCHA_GRANDE.has(cluster.prop) && !ehCandidatoRochaGrande(gx, gz, bIdx, seedNum)) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }

        const yNW = getCanto(lx, lz, 0);
        const ySW = getCanto(lx, lz, 1);
        const ySE = getCanto(lx, lz, 2);
        const yNE = getCanto(lx, lz, 3);
        const ehArvC = TIPOS_ARVORE_EXATA.has(cluster.prop);
        const spanC = Math.max(yNW, ySW, ySE, yNE) - Math.min(yNW, ySW, ySE, yNE);
        // Proíbe pedras/arbustos/objetos em inclinações acentuadas (ex.: rampas 45°) para não flutuarem
        if (ehArvC ? spanC > 0.52 : spanC > ALTURA_LAJE + 0.03) { if (candidatoRocha) { pularClusterRocha = true; break blocoCluster; } continue; }

        auxGeo.yNW = yNW;
        auxGeo.ySW = ySW;
        auxGeo.ySE = ySE;
        auxGeo.yNE = yNE;
        const inclinado = spanC > 0.12;
        const afundarTerra = ehArvC ? (0.08 + spanC * 0.45) : (0.06 + spanC * 0.42);
        const jx = ehArvC ? 0 : (hash2D(gx + 17, gz + 3, seedNum ^ 101) - 0.5) * 0.42;
        const jz = ehArvC ? 0 : (hash2D(gx + 7, gz + 29, seedNum ^ 211) - 0.5) * 0.42;
        const rot = ehArvC
          ? Math.floor(hash2D(gx + 11, gz + 13, seedNum ^ 307) * 6) * (Math.PI / 3)
          : hash2D(gx + 11, gz + 13, seedNum ^ 307) * Math.PI * 2;
        const alturaArvoreBlocos = 6 + Math.floor(hash2D(gx + 19, gz + 31, seedNum ^ 409) * 5);
        const escVar = 0.88 + hash2D(gx + 19, gz + 31, seedNum ^ 409) * 0.30;
        const esc = ehArvC ? alturaArvoreBlocos / 8.0 : cluster.escala * escVar;
        const corVar = 0.90 + hash2D(gx + 23, gz + 37, seedNum ^ 503) * 0.20;
        const [cr0, cg0, cb0] = hexParaRgb(cluster.corHex ?? def.corProp ?? def.cor);
        const py = avaliarAlturaNaSuperficie(auxGeo, 0.5 + jx, 0.5 + jz) - afundarTerra;
        const bInfo = LISTA_BIOMAS[bIdx];
        const tipoClusterProp: TipoProp =
          cluster.prop === 'pinheiro_neve' && temperatura[i] > TEMP_MAX_NEVE ? 'pinheiro' : cluster.prop;

        addProp(
          tipoClusterProp,
          gx + 0.5 + jx,
          py,
          gz + 0.5 + jz,
          esc,
          rot,
          clamp((cr0 / 255) * corVar, 0, 1),
          clamp((cg0 / 255) * corVar, 0, 1),
          clamp((cb0 / 255) * corVar, 0, 1),
          bInfo ? bInfo.ventoIntensidade : 0.6,
        );
        continue;
       }
      }
      if (pularClusterRocha && dados.escarpa[i] === 1) continue;

      // 1b) Pontos de mineração na superfície (grandes rochas, carvão, cobre, ferro) e arbustos com espinhos
      if (
        !temAgua &&
        hLajes > 0 &&
        dados.escarpa[i] === 0 &&
        (!def.prop || !TIPOS_ARVORE_EXATA.has(def.prop) || candidatoRocha)
      ) {
        const yNWm = getCanto(lx, lz, 0);
        const ySWm = getCanto(lx, lz, 1);
        const ySEm = getCanto(lx, lz, 2);
        const yNEm = getCanto(lx, lz, 3);
        const spanM = Math.max(yNWm, ySWm, ySEm, yNEm) - Math.min(yNWm, ySWm, ySEm, yNEm);
        // Candidatos esparsos a rocha grande aceitam pequenos degraus de 1 laje (afundando a base)
        if (spanM <= (candidatoRocha ? ALTURA_LAJE * 1.6 : ALTURA_LAJE * 0.90)) {
          auxGeo.yNW = yNWm;
          auxGeo.ySW = ySWm;
          auxGeo.ySE = ySEm;
          auxGeo.yNE = yNEm;
          const bInfoM = LISTA_BIOMAS[bIdx];
          const ventoM = bInfoM ? bInfoM.ventoIntensidade : 0.6;

          // Distribuição esparsa de rochas grandes e veios: no máximo 1 candidato por célula
          // de ~23–30 tiles de lado conforme o bioma (~1 a cada 30×30 tiles no geral).
          // Pontos raros de mineração apenas enriquecem o tipo de minério (sem amontoar rochas).
          const emClusterMin = estaEmPontoMineracaoRaro(gx, gz, bIdx, seedNum);
          if (ehCandidatoRochaGrande(gx, gz, bIdx, seedNum)) {
            const rTipo = hash2D(gx * 7 + 13, gz * 11 + 29, seedNum ^ 0x9934c2);
            const escRocha = escolherRochaBioma(bIdx, hBlocos, emClusterMin, rTipo);
            const rotM = hash2D(gx + 31, gz + 17, seedNum ^ 0x4129) * Math.PI * 2;
            // Tamanho reduzido à metade a pedido (antes 1.38–1.80); ainda maior que as pedrinhas de mão
            const escM =
              ESCALA_ROCHA_MINERAVEL_BASE +
              hash2D(gx + 9, gz + 27, seedNum ^ 0x7712) * ESCALA_ROCHA_MINERAVEL_VAR;
            const [mr, mg, mb] = hexParaRgb(escRocha.cor);
            const pyM = avaliarAlturaNaSuperficie(auxGeo, 0.5, 0.5) - (0.08 + spanM * 0.42);
            addProp(escRocha.tipo, gx + 0.5, pyM, gz + 0.5, escM, rotM, mr / 255, mg / 255, mb / 255, 0);
            continue;
          }

          // Cogumelos coletáveis em florestas, taiga, pântano/mangue e terrenos sombreados
          if ((bIdx === 0 || bIdx === 1 || bIdx === 5 || bIdx === 6 || bIdx === 9 || bIdx === 10 || bIdx === 13) &&
              ehAncoraCelula(gx, gz, 7, seedNum, 0x2f8c4d17, 0x6b1e93a5)) {
            const rCog = hash2D(gx * 3 + 29, gz * 7 + 13, seedNum ^ 0x51ac77);
            if (rCog < 0.30) {
              const rotC = hash2D(gx + 5, gz + 31, seedNum ^ 0x3c91) * Math.PI * 2;
              const escC = 0.85 + hash2D(gx + 17, gz + 3, seedNum ^ 0x77d2) * 0.35;
              const pyC = avaliarAlturaNaSuperficie(auxGeo, 0.5, 0.5) - 0.02;
              addProp('cogumelo', gx + 0.5, pyC, gz + 0.5, escC, rotC, 1, 1, 1, 0);
              continue;
            }
          }

          // Arbustos com espinhos (florestas, planícies, savana e pântano — exigem foice para colher sem dano)
          // (a floresta tropical usa a passagem dedicada no fim desta função, com densidade maior)
          if ((bIdx === 0 || bIdx === 2 || bIdx === 4 || bIdx === 5) &&
              ehAncoraCelula(gx, gz, 9, seedNum, 0x7c3e11, 0x29b4a5)) {
            const rEsp = hash2D(gx * 5 + 17, gz * 13 + 3, seedNum ^ 0x219f3d);
            if (rEsp < 0.32) {
              const rotE = hash2D(gx + 7, gz + 19, seedNum ^ 0x8231) * Math.PI * 2;
              const escE = 0.9 + hash2D(gx + 11, gz + 23, seedNum ^ 0x6142) * 0.28;
              const pyE = avaliarAlturaNaSuperficie(auxGeo, 0.5, 0.5) - (0.06 + spanM * 0.38);
              addProp('arbusto_espinhos', gx + 0.5, pyE, gz + 0.5, escE, rotE, 1, 1, 1, ventoM);
              continue;
            }
          }
        }
      }

      // 2) Fora de cluster especial: todos os recursos seguem o espaçamento N×N das árvores
      if (!def.prop || !def.densidadeProp) continue;
      // Tiles de cacto que vazam para biomas vizinhos não áridos (bordas) não geram cacto 3D
      if (def.prop === 'cacto' && !biomaPermiteCacto(bIdx)) continue;

      const ehArvore = TIPOS_ARVORE_EXATA.has(def.prop);

      // Checagem de barranco e treeline para árvores
      if (ehArvore) {
        if (temAgua || hLajes <= 0) continue;
        const treeline = LINHA_ARVORES_BLOCOS[bIdx] ?? 32;
        if (hBlocos > treeline) continue;

        const hN = haloLajes[(hz - 1) * dimHalo1 + hx];
        const hS = haloLajes[(hz + 1) * dimHalo1 + hx];
        const hO = haloLajes[hz * dimHalo1 + (hx - 1)];
        const hL = haloLajes[hz * dimHalo1 + (hx + 1)];
        const maxDelta = Math.max(
          Math.abs(hLajes - hN),
          Math.abs(hLajes - hS),
          Math.abs(hLajes - hO),
          Math.abs(hLajes - hL),
        );
        // Proíbe árvores em barrancos (Δ >= 5) ou escarpas
        if (maxDelta > LIMITE_RAMPA || dados.escarpa[i] === 1) continue;
      }

      // Rochas grandes decorativas vindas do tile (afloramentos, pedregulhos grandes, mesas, veios de tile)
      // seguem a mesma densidade esparsa das rochas mineráveis
      if (TIPOS_ROCHA_GRANDE.has(def.prop)) {
        if (!ehCandidatoRochaGrande(gx, gz, bIdx, seedNum)) continue;
      } else if (!propInstanciaVisivel(def, gx, gz, 0, 256, seedNum, espacamentoFloresta)) continue;

      const yNW = getCanto(lx, lz, 0);
      const ySW = getCanto(lx, lz, 1);
      const ySE = getCanto(lx, lz, 2);
      const yNE = getCanto(lx, lz, 3);

      // Rejeita árvores, pedras e demais objetos de solo em inclinações acentuadas (ex.: rampas de 45°)
      if (!temAgua) {
        const span = Math.max(yNW, ySW, ySE, yNE) - Math.min(yNW, ySW, ySE, yNE);
        if (ehArvore ? span > 0.52 : span > ALTURA_LAJE + 0.03) continue;
      }

      const bInfo = LISTA_BIOMAS[bIdx];
      const ventoBioma = bInfo ? bInfo.ventoIntensidade : 0.6;
      const [pr0, pg0, pb0] = hexParaRgb(def.corProp ?? def.cor);
      const baseEsc = def.escalaProp ?? 1.0;

      auxGeo.yNW = yNW;
      auxGeo.ySW = ySW;
      auxGeo.ySE = ySE;
      auxGeo.yNE = yNE;

      const inclinado = Math.max(Math.abs(yNW - ySE), Math.abs(ySW - yNE)) > 0.12;
      const afundarTerra = ehArvore ? (inclinado ? 0.30 : 0.06) : (inclinado ? 0.10 : 0.03);

      const yAgua =
        ta === AGUA_MAR || ta === AGUA_FOZ
          ? ALTURA_AGUA_MAR
          : ta === AGUA_RIO || ta === AGUA_LAGOA || ta === AGUA_OASIS
            ? Math.max(ALTURA_AGUA_MAR + 0.02, elevacao[i] - ALTURA_LAJE)
            : def.ehAgua
              ? Math.max(ALTURA_AGUA_MAR + 0.02, elevacao[i] - ALTURA_LAJE * 0.5)
              : -999;

      const jx = ehArvore ? 0 : (hash2D(gx + 17, gz + 3, seedNum ^ 101) - 0.5) * 0.56;
      const jz = ehArvore ? 0 : (hash2D(gx + 7, gz + 29, seedNum ^ 211) - 0.5) * 0.56;
      const rot = ehArvore
        ? Math.floor(hash2D(gx + 11, gz + 13, seedNum ^ 307) * 6) * (Math.PI / 3)
        : hash2D(gx + 11, gz + 13, seedNum ^ 307) * Math.PI * 2;

      const alturaArvoreBlocos = 6 + Math.floor(hash2D(gx + 19, gz + 31, seedNum ^ 409) * 5);
      const escVar = 0.84 + hash2D(gx + 19, gz + 31, seedNum ^ 409) * 0.34;
      const esc = ehArvore ? alturaArvoreBlocos / 8.0 : baseEsc * escVar;
      const corVar = 0.88 + hash2D(gx + 23, gz + 37, seedNum ^ 503) * 0.24;

      const py = !temAgua
        ? avaliarAlturaNaSuperficie(auxGeo, 0.5 + jx, 0.5 + jz) - afundarTerra
        : def.prop === 'vitoria_regia'
          ? yAgua + 0.025
          : def.prop === 'conchas'
            ? yAgua + 0.015
            : yAgua - 0.12;

      // Neve em pinheiros somente abaixo de TEMP_MAX_NEVE + maior variedade de espécies de árvores
      let tipoProp: TipoProp =
        def.prop === 'pinheiro_neve' && temperatura[i] > TEMP_MAX_NEVE
          ? 'pinheiro'
          : def.prop;
      let rFinal = clamp((pr0 / 255) * corVar, 0, 1);
      let gFinal = clamp((pg0 / 255) * corVar, 0, 1);
      let bFinal = clamp((pb0 / 255) * corVar, 0, 1);
      let escFinal = esc;

      if (ehArvore && tipoProp !== 'palmeira' && tipoProp !== 'bambu' && tipoProp !== 'arvore_morta') {
        const rEsp = hash2D(gx * 13 + 7, gz * 17 + 11, seedNum ^ 0x62a9d1);
        if (rEsp < 0.16 && (bIdx === 0 || bIdx === 1 || bIdx === 6 || bIdx === 7)) {
          tipoProp = 'arvore_nobre';
          escFinal = 1.12 + hash2D(gx + 3, gz + 5, seedNum ^ 0x91c3) * 0.24;
          const [nr, ng, nb] = hexParaRgb(bIdx === 6 ? '#264f36' : '#2b5e2e');
          rFinal = clamp((nr / 255) * corVar, 0, 1);
          gFinal = clamp((ng / 255) * corVar, 0, 1);
          bFinal = clamp((nb / 255) * corVar, 0, 1);
        } else if (rEsp >= 0.16 && rEsp < 0.30 && (bIdx === 0 || bIdx === 4)) {
          tipoProp = 'arvore_outonal';
          const corOut = rEsp < 0.23 ? '#c96b2b' : '#d6972e';
          const [or0, og0, ob0] = hexParaRgb(corOut);
          rFinal = clamp((or0 / 255) * corVar, 0, 1);
          gFinal = clamp((og0 / 255) * corVar, 0, 1);
          bFinal = clamp((ob0 / 255) * corVar, 0, 1);
        } else if (rEsp >= 0.30 && rEsp < 0.42 && (bIdx === 0 || bIdx === 4 || bIdx === 5)) {
          tipoProp = 'arvore_salgueiro';
          const [sr0, sg0, sb0] = hexParaRgb('#5a8f49');
          rFinal = clamp((sr0 / 255) * corVar, 0, 1);
          gFinal = clamp((sg0 / 255) * corVar, 0, 1);
          bFinal = clamp((sb0 / 255) * corVar, 0, 1);
        }
      }

      addProp(
        tipoProp,
        gx + 0.5 + jx,
        py,
        gz + 0.5 + jz,
        escFinal,
        rot,
        rFinal,
        gFinal,
        bFinal,
        ventoBioma,
      );
    }
  }

  // Passagem dedicada: arbustos com espinhos (amoras roxas) na FLORESTA TROPICAL.
  // Antes eles dependiam de o tile ter um prop 3D visível e de NÃO ser um tile de árvore,
  // e a selva é quase toda feita de tiles de árvore: na prática quase nunca nasciam lá
  // (~1 a cada 12.000 tiles). Agora cada célula de 6×6 tiles da floresta tropical tem um
  // ponto candidato próprio, em chão seco, firme e de preferência caminhável (clareiras,
  // moitas, samambaias...), longe de árvores/rochas já colocadas no mesmo tile.
  {
    const ocupados = new Set<number>();
    for (const arr of propsMap.values()) {
      for (let o = 0; o < arr.length; o += 9) {
        const tx = Math.floor(arr[o]);
        const tz = Math.floor(arr[o + 2]);
        ocupados.add((tx - origemX + 2) * 4096 + (tz - origemZ + 2));
      }
    }
    const lado = ESPACAMENTO_ARBUSTO_ESPINHOS_TROPICAL;
    const ventoTrop = LISTA_BIOMAS[1]?.ventoIntensidade ?? 0.48;
    const dentroZonaAplanada = (gx: number, gz: number) => {
      if (!zonasAplanadas) return false;
      for (const z of zonasAplanadas) {
        const rLim = z.raioPlano + 1.2;
        const dx = gx + 0.5 - z.mundoX;
        const dz = gz + 0.5 - z.mundoZ;
        if (dx * dx + dz * dz <= rLim * rLim) return true;
      }
      return false;
    };
    const elegivel = (lx: number, lz: number, exigeCaminhavel: boolean) => {
      if (lx < 0 || lz < 0 || lx >= TAMANHO_CHUNK || lz >= TAMANHO_CHUNK) return false;
      const i = lz * TAMANHO_CHUNK + lx;
      if (bioma[i] !== 1) return false;
      const def = LISTA_TILES[tile[i]];
      if (tipoAgua[i] !== AGUA_NENHUMA_LOCAL || def.ehAgua) return false;
      if (lajes[i] <= 0 || dados.escarpa[i] === 1) return false;
      if (exigeCaminhavel && !def.andavel) return false;
      if (dentroZonaAplanada(origemX + lx, origemZ + lz)) return false;
      if (ocupados.has((lx + 2) * 4096 + (lz + 2))) return false;
      const yNW = getCanto(lx, lz, 0);
      const ySW = getCanto(lx, lz, 1);
      const ySE = getCanto(lx, lz, 2);
      const yNE = getCanto(lx, lz, 3);
      return Math.max(yNW, ySW, ySE, yNE) - Math.min(yNW, ySW, ySE, yNE) <= ALTURA_LAJE * 0.9;
    };
    const cx0 = Math.floor(origemX / lado);
    const cz0 = Math.floor(origemZ / lado);
    const cx1 = Math.floor((origemX + TAMANHO_CHUNK - 1) / lado);
    const cz1 = Math.floor((origemZ + TAMANHO_CHUNK - 1) / lado);
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        if (hash2D(cx * 3 + 5, cz * 7 + 11, seedNum ^ 0x5e1a7b3) > CHANCE_ARBUSTO_ESPINHOS_TROPICAL) continue;
        const ax = cx * lado + Math.floor(hash2D(cx, cz, seedNum ^ 0x3a7c1d) * lado);
        const az = cz * lado + Math.floor(hash2D(cx, cz, seedNum ^ 0x6d2f9b) * lado);
        // Cada célula é resolvida só pelo chunk que contém a âncora. Se o tile escolhido cair
        // fora deste chunk, ele é descartado (nunca duplicado no chunk vizinho).
        if (ax < origemX || az < origemZ || ax >= origemX + TAMANHO_CHUNK || az >= origemZ + TAMANHO_CHUNK) continue;
        // Procura o tile elegível mais próximo da âncora: primeiro caminhável, depois qualquer chão firme.
        let escolhido: [number, number] | null = null;
        for (const exigeCaminhavel of [true, false]) {
          for (let raio = 0; raio <= 2 && !escolhido; raio++) {
            for (let dz = -raio; dz <= raio && !escolhido; dz++) {
              for (let dx = -raio; dx <= raio && !escolhido; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dz)) !== raio) continue;
                const gx = ax + dx;
                const gz = az + dz;
                // Só coloca quando o tile está dentro deste chunk (evita duplicar entre chunks vizinhos)
                const lx = gx - origemX;
                const lz = gz - origemZ;
                if (lx < 0 || lz < 0 || lx >= TAMANHO_CHUNK || lz >= TAMANHO_CHUNK) continue;
                if (elegivel(lx, lz, exigeCaminhavel)) escolhido = [lx, lz];
              }
            }
          }
          if (escolhido) break;
        }
        if (!escolhido) continue;
        const [lx, lz] = escolhido;
        const gx = origemX + lx;
        const gz = origemZ + lz;
        auxGeo.yNW = getCanto(lx, lz, 0);
        auxGeo.ySW = getCanto(lx, lz, 1);
        auxGeo.ySE = getCanto(lx, lz, 2);
        auxGeo.yNE = getCanto(lx, lz, 3);
        const span = Math.max(auxGeo.yNW, auxGeo.ySW, auxGeo.ySE, auxGeo.yNE) - Math.min(auxGeo.yNW, auxGeo.ySW, auxGeo.ySE, auxGeo.yNE);
        const rotE = hash2D(gx + 7, gz + 19, seedNum ^ 0x8231) * Math.PI * 2;
        const escE = 0.95 + hash2D(gx + 11, gz + 23, seedNum ^ 0x6142) * 0.28;
        const pyE = avaliarAlturaNaSuperficie(auxGeo, 0.5, 0.5) - (0.06 + span * 0.38);
        addProp('arbusto_espinhos', gx + 0.5, pyE, gz + 0.5, escE, rotE, 1, 1, 1, ventoTrop);
        ocupados.add((lx + 2) * 4096 + (lz + 2));
      }
    }
  }

  const lotes: LotePropInstancias[] = [];
  for (const [tipo, arr] of propsMap.entries()) {
    lotes.push({
      tipo,
      quantidade: arr.length / 9,
      dados: new Float32Array(arr),
    });
  }
  return lotes;
}

const AGUA_NENHUMA_LOCAL = 0;

/** Arbustos com espinhos (amoras roxas) na floresta tropical: lado da célula candidata e chance por célula. */
export const ESPACAMENTO_ARBUSTO_ESPINHOS_TROPICAL = 6;
export const CHANCE_ARBUSTO_ESPINHOS_TROPICAL = 0.7;

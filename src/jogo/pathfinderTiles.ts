/**
 * Pathfinder A* em grade de tiles para NPCs (aldeões), animais e monstros.
 *
 * Planeja uma rota do tile atual do agente até o tile de destino desviando de
 * obstáculos sólidos (casas, Loja, poço, árvores, rochas), água e desníveis/penhascos
 * íngremes. Cada agente guarda seu caminho (waypoints) e só recalcula com throttle
 * (a cada ~0.6 s), quando o destino anda mais de 2 tiles, quando o caminho acaba
 * ou quando o próximo waypoint ficou bloqueado.
 */

export interface ConsultaTilesPathfinder {
  /** true se o tile (tx, tz) é intransponível (obstáculo sólido ou água). */
  bloqueado(tx: number, tz: number): boolean;
  /** Altura do solo no centro do tile (null se desconhecida = não restringe). */
  altura(tx: number, tz: number): number | null;
}

export interface PontoCaminho {
  x: number;
  z: number;
}

export interface OpcoesPathfinder {
  /** Máximo de nós expandidos (limite de custo). */
  maxNos?: number;
  /** Margem (tiles) ao redor da caixa início/destino onde a busca pode passar. */
  margem?: number;
  /** Desnível máximo (em altura de mundo) entre tiles vizinhos considerado andável. */
  desnivelMax?: number;
  /** Permite atravessar tiles com desnível maior pagando custo alto (último recurso). */
  permitirDesnivelAlto?: boolean;
}

export interface ResultadoCaminho {
  /** Waypoints em coordenadas de mundo (centros de tiles), sem o tile inicial. */
  pontos: PontoCaminho[];
  /** true se o caminho termina no tile de destino (ou vizinho, se o destino era bloqueado). */
  alcancou: boolean;
  nosExpandidos: number;
}

const CUSTO_DESNIVEL_ALTO = 6;

class HeapMin {
  private f: number[] = [];
  private ids: number[] = [];
  get tamanho(): number {
    return this.ids.length;
  }
  push(id: number, prioridade: number): void {
    this.f.push(prioridade);
    this.ids.push(id);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.f[p] <= this.f[i]) break;
      this.trocar(i, p);
      i = p;
    }
  }
  pop(): number {
    const topo = this.ids[0];
    const ultimoId = this.ids.pop()!;
    const ultimoF = this.f.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = ultimoId;
      this.f[0] = ultimoF;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.ids.length && this.f[l] < this.f[m]) m = l;
        if (r < this.ids.length && this.f[r] < this.f[m]) m = r;
        if (m === i) break;
        this.trocar(i, m);
        i = m;
      }
    }
    return topo;
  }
  private trocar(a: number, b: number): void {
    const tf = this.f[a];
    this.f[a] = this.f[b];
    this.f[b] = tf;
    const ti = this.ids[a];
    this.ids[a] = this.ids[b];
    this.ids[b] = ti;
  }
}

function heuristica(ax: number, az: number, bx: number, bz: number): number {
  const dx = Math.abs(ax - bx);
  const dz = Math.abs(az - bz);
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}

/**
 * Procura o tile livre mais próximo de (tx, tz) num raio pequeno (para destinos dentro de obstáculos,
 * ex.: alvo encostado numa casa ou jogador sobre uma pedra).
 */
function tileLivreProximo(
  tx: number,
  tz: number,
  consulta: ConsultaTilesPathfinder,
  raioMax = 3,
): [number, number] | null {
  if (!consulta.bloqueado(tx, tz)) return [tx, tz];
  for (let r = 1; r <= raioMax; r++) {
    let melhor: [number, number] | null = null;
    let melhorD = Infinity;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (consulta.bloqueado(tx + dx, tz + dz)) continue;
        const d = dx * dx + dz * dz;
        if (d < melhorD) {
          melhorD = d;
          melhor = [tx + dx, tz + dz];
        }
      }
    }
    if (melhor) return melhor;
  }
  return null;
}

/**
 * A* 8-direções sobre a grade de tiles. Coordenadas de entrada em mundo contínuo.
 * Retorna waypoints (centros de tiles). Se não houver rota completa, devolve o melhor
 * caminho parcial até o nó mais próximo do destino (alcancou = false).
 */
export function encontrarCaminhoTiles(
  inicioX: number,
  inicioZ: number,
  destinoX: number,
  destinoZ: number,
  consulta: ConsultaTilesPathfinder,
  opcoes: OpcoesPathfinder = {},
): ResultadoCaminho {
  const maxNos = opcoes.maxNos ?? 1400;
  const margem = opcoes.margem ?? 8;
  const desnivelMax = opcoes.desnivelMax ?? 1.3;
  const permitirAlto = opcoes.permitirDesnivelAlto ?? true;

  const sx = Math.floor(inicioX);
  const sz = Math.floor(inicioZ);
  let gx = Math.floor(destinoX);
  let gz = Math.floor(destinoZ);

  const destinoLivre = tileLivreProximo(gx, gz, consulta);
  if (!destinoLivre) return { pontos: [], alcancou: false, nosExpandidos: 0 };
  gx = destinoLivre[0];
  gz = destinoLivre[1];

  if (sx === gx && sz === gz) {
    return { pontos: [{ x: destinoX, z: destinoZ }], alcancou: true, nosExpandidos: 0 };
  }

  const minX = Math.min(sx, gx) - margem;
  const maxX = Math.max(sx, gx) + margem;
  const minZ = Math.min(sz, gz) - margem;
  const maxZ = Math.max(sz, gz) + margem;
  const larg = maxX - minX + 1;
  const alt = maxZ - minZ + 1;
  const total = larg * alt;
  const idx = (tx: number, tz: number) => (tz - minZ) * larg + (tx - minX);

  // Cache de bloqueio/altura por tile da janela de busca
  const bloq = new Int8Array(total).fill(-1);
  const alturas = new Float32Array(total);
  const altConhecida = new Uint8Array(total);
  const estaBloqueado = (tx: number, tz: number): boolean => {
    const i = idx(tx, tz);
    if (bloq[i] < 0) {
      bloq[i] = consulta.bloqueado(tx, tz) ? 1 : 0;
      const h = consulta.altura(tx, tz);
      if (h !== null && Number.isFinite(h)) {
        alturas[i] = h;
        altConhecida[i] = 1;
      }
    }
    return bloq[i] === 1;
  };

  const gScore = new Float32Array(total).fill(Infinity);
  const veio = new Int32Array(total).fill(-1);
  const fechado = new Uint8Array(total);
  const aberto = new HeapMin();

  const iInicio = idx(sx, sz);
  gScore[iInicio] = 0;
  aberto.push(iInicio, heuristica(sx, sz, gx, gz));

  let melhorNo = iInicio;
  let melhorH = heuristica(sx, sz, gx, gz);
  let achou = false;
  let expandidos = 0;
  const iDestino = idx(gx, gz);

  const dirs: Array<[number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  while (aberto.tamanho > 0 && expandidos < maxNos) {
    const atual = aberto.pop();
    if (fechado[atual]) continue;
    fechado[atual] = 1;
    expandidos++;
    if (atual === iDestino) {
      achou = true;
      break;
    }
    const ax = (atual % larg) + minX;
    const az = Math.floor(atual / larg) + minZ;
    const hAtual = heuristica(ax, az, gx, gz);
    if (hAtual < melhorH) {
      melhorH = hAtual;
      melhorNo = atual;
    }
    estaBloqueado(ax, az);
    for (const [dx, dz, custo] of dirs) {
      const nx = ax + dx;
      const nz = az + dz;
      if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;
      const ni = idx(nx, nz);
      if (fechado[ni]) continue;
      // O tile inicial pode estar "bloqueado" (agente encostado), mas os demais não
      if (estaBloqueado(nx, nz)) continue;
      if (dx !== 0 && dz !== 0) {
        // Não corta quinas entre dois obstáculos
        if (estaBloqueado(ax + dx, az) || estaBloqueado(ax, az + dz)) continue;
      }
      let extra = 0;
      if (altConhecida[atual] && altConhecida[ni]) {
        const dh = Math.abs(alturas[ni] - alturas[atual]);
        if (dh > desnivelMax) {
          if (!permitirAlto) continue;
          extra = CUSTO_DESNIVEL_ALTO * dh;
        } else {
          extra = dh * 0.6;
        }
      }
      const tentativa = gScore[atual] + custo + extra;
      if (tentativa < gScore[ni]) {
        gScore[ni] = tentativa;
        veio[ni] = atual;
        aberto.push(ni, tentativa + heuristica(nx, nz, gx, gz));
      }
    }
  }

  const fim = achou ? iDestino : melhorNo;
  if (fim === iInicio) return { pontos: [], alcancou: false, nosExpandidos: expandidos };

  const tiles: Array<[number, number]> = [];
  let c = fim;
  while (c !== -1 && c !== iInicio) {
    tiles.push([(c % larg) + minX, Math.floor(c / larg) + minZ]);
    c = veio[c];
  }
  tiles.reverse();

  // Suavização: remove pontos colineares (mesma direção) para andar em linhas retas limpas
  const pontos: PontoCaminho[] = [];
  let px = sx;
  let pz = sz;
  for (let i = 0; i < tiles.length; i++) {
    const [tx, tz] = tiles[i];
    const prox = tiles[i + 1];
    if (prox) {
      const d1x = tx - px;
      const d1z = tz - pz;
      const d2x = prox[0] - tx;
      const d2z = prox[1] - tz;
      if (d1x === d2x && d1z === d2z) {
        continue;
      }
    }
    pontos.push({ x: tx + 0.5, z: tz + 0.5 });
    px = tx;
    pz = tz;
  }
  // Último ponto: posição exata do destino se ele está no tile final livre
  if (achou && Math.floor(destinoX) === gx && Math.floor(destinoZ) === gz && pontos.length > 0) {
    pontos[pontos.length - 1] = { x: destinoX, z: destinoZ };
  }
  return { pontos, alcancou: achou, nosExpandidos: expandidos };
}

/** Estado de caminho guardado por agente. */
export interface EstadoCaminhoAgente {
  pontos: PontoCaminho[];
  indice: number;
  destinoX: number;
  destinoZ: number;
  calculadoEm: number;
  alcancou: boolean;
}

export const INTERVALO_RECALCULO_CAMINHO = 0.6;
export const DIST_DESTINO_RECALCULO = 2.0;

export function criarEstadoCaminhoAgente(): EstadoCaminhoAgente {
  return { pontos: [], indice: 0, destinoX: NaN, destinoZ: NaN, calculadoEm: -Infinity, alcancou: false };
}

/**
 * Devolve o próximo waypoint que o agente deve seguir para chegar em (destinoX, destinoZ),
 * recalculando o caminho com throttle quando necessário. Retorna null se não há rota
 * (o chamador cai no movimento direto antigo).
 */
export function proximoWaypointAgente(
  estado: EstadoCaminhoAgente,
  x: number,
  z: number,
  destinoX: number,
  destinoZ: number,
  tempo: number,
  consulta: ConsultaTilesPathfinder,
  opcoes?: OpcoesPathfinder,
): PontoCaminho | null {
  // Avança waypoints já alcançados
  while (estado.indice < estado.pontos.length) {
    const p = estado.pontos[estado.indice];
    if (Math.hypot(p.x - x, p.z - z) < 0.38) estado.indice++;
    else break;
  }
  const esgotado = estado.indice >= estado.pontos.length;
  const destinoMudou =
    !Number.isFinite(estado.destinoX) ||
    Math.hypot(destinoX - estado.destinoX, destinoZ - estado.destinoZ) > DIST_DESTINO_RECALCULO;
  const proximo = esgotado ? null : estado.pontos[estado.indice];
  const bloqueadoAgora = proximo ? consulta.bloqueado(Math.floor(proximo.x), Math.floor(proximo.z)) : false;
  const podeRecalcular = tempo - estado.calculadoEm >= INTERVALO_RECALCULO_CAMINHO;

  const precisa =
    !Number.isFinite(estado.destinoX) ||
    (destinoMudou && podeRecalcular) ||
    (bloqueadoAgora && podeRecalcular) ||
    (esgotado &&
      Math.hypot(destinoX - x, destinoZ - z) > 0.6 &&
      (podeRecalcular || Math.hypot(destinoX - estado.destinoX, destinoZ - estado.destinoZ) > 0.6));

  if (precisa) {
    const res = encontrarCaminhoTiles(x, z, destinoX, destinoZ, consulta, opcoes);
    estado.pontos = res.pontos;
    estado.indice = 0;
    estado.destinoX = destinoX;
    estado.destinoZ = destinoZ;
    estado.calculadoEm = tempo;
    estado.alcancou = res.alcancou;
    while (estado.indice < estado.pontos.length) {
      const p = estado.pontos[estado.indice];
      if (Math.hypot(p.x - x, p.z - z) < 0.38) estado.indice++;
      else break;
    }
  }

  if (estado.indice >= estado.pontos.length) return null;
  return estado.pontos[estado.indice];
}

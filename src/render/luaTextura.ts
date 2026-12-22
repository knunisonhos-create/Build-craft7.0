/**
 * Textura procedural da lua (sem dependência de DOM/canvas, funciona em testes Node).
 *
 * Gera um disco lunar RGBA com:
 *   - planaltos cinza-prateados com granulação sutil
 *   - mares lunares (planícies de basalto mais escuras) em manchas suaves
 *   - crateras com piso escurecido, borda clara do lado iluminado e sombra do lado oposto
 *   - escurecimento de limbo suave para dar volume de esfera
 * Fora do disco os pixels são totalmente transparentes.
 */

export const TAMANHO_TEXTURA_LUA = 256;

/** Fator de brilho aplicado ao material da lua (antes era #f2f8ff × 1.32, estourado). */
export const BRILHO_CORPO_LUA = 0.92;
/** Opacidade máxima do halo aditivo da lua (antes 0.98). */
export const OPACIDADE_HALO_LUA = 0.30;
/** Opacidade máxima da moldura da lua (antes 0.96). */
export const OPACIDADE_MOLDURA_LUA = 0.55;

function hash2(x: number, y: number, semente: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(semente, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function suave(t: number): number {
  return t * t * (3 - 2 * t);
}

function ruidoValor(x: number, y: number, semente: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = suave(x - xi);
  const fy = suave(y - yi);
  const a = hash2(xi, yi, semente);
  const b = hash2(xi + 1, yi, semente);
  const c = hash2(xi, yi + 1, semente);
  const d = hash2(xi + 1, yi + 1, semente);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

function fbm(x: number, y: number, oitavas: number, semente: number): number {
  let soma = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let o = 0; o < oitavas; o++) {
    soma += ruidoValor(fx, fy, semente + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fy *= 2.03;
  }
  return soma / norm;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

interface Mancha {
  x: number;
  y: number;
  r: number;
}

// Mares lunares (coordenadas normalizadas no disco, -1..1)
const MARES: Mancha[] = [
  { x: -0.36, y: 0.34, r: 0.30 }, // Mare Imbrium
  { x: -0.10, y: 0.46, r: 0.20 }, // Mare Serenitatis
  { x: 0.22, y: 0.40, r: 0.24 }, // Mare Tranquillitatis
  { x: 0.46, y: 0.22, r: 0.16 }, // Mare Crisium
  { x: -0.52, y: 0.02, r: 0.22 }, // Oceanus Procellarum
  { x: -0.22, y: 0.10, r: 0.16 },
  { x: 0.02, y: 0.18, r: 0.13 },
  { x: -0.30, y: -0.22, r: 0.14 }, // Mare Nubium / Humorum
  { x: 0.40, y: -0.05, r: 0.11 }, // Mare Fecunditatis
];

interface Cratera extends Mancha {
  profundidade: number;
}

function gerarCrateras(): Cratera[] {
  const lista: Cratera[] = [];
  // Crateras grandes nomeadas
  lista.push({ x: -0.08, y: -0.62, r: 0.13, profundidade: 1.0 }); // Tycho
  lista.push({ x: -0.55, y: -0.36, r: 0.09, profundidade: 0.9 });
  lista.push({ x: 0.30, y: -0.30, r: 0.08, profundidade: 0.85 });
  lista.push({ x: 0.58, y: -0.42, r: 0.07, profundidade: 0.8 });
  lista.push({ x: -0.20, y: 0.70, r: 0.06, profundidade: 0.75 });
  // Crateras médias e pequenas espalhadas deterministicamente
  for (let i = 0; i < 70; i++) {
    const ang = hash2(i, 1, 91) * Math.PI * 2;
    const dist = Math.sqrt(hash2(i, 2, 91)) * 0.9;
    const r = 0.012 + Math.pow(hash2(i, 3, 91), 2.2) * 0.05;
    lista.push({
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist,
      r,
      profundidade: 0.45 + hash2(i, 4, 91) * 0.4,
    });
  }
  return lista;
}

const CRATERAS = gerarCrateras();

/**
 * Gera os pixels RGBA (tamanho × tamanho × 4) da textura lunar.
 */
export function gerarPixelsTexturaLua(tamanho: number = TAMANHO_TEXTURA_LUA): Uint8Array {
  const pixels = new Uint8Array(tamanho * tamanho * 4);
  // Direção da luz solar sobre a lua (canto superior esquerdo)
  const lx = -0.62;
  const ly = 0.62;

  for (let py = 0; py < tamanho; py++) {
    for (let px = 0; px < tamanho; px++) {
      const idx = (py * tamanho + px) * 4;
      const u = ((px + 0.5) / tamanho) * 2 - 1;
      const v = 1 - ((py + 0.5) / tamanho) * 2; // y para cima
      const rr = Math.sqrt(u * u + v * v);
      if (rr > 1.0) continue; // transparente fora do disco

      // Planaltos: cinza-prateado com granulação
      const gran = fbm(u * 7.0 + 3.1, v * 7.0 - 1.7, 5, 11);
      const fino = fbm(u * 26.0, v * 26.0, 3, 53);
      let lum = 0.70 + (gran - 0.5) * 0.16 + (fino - 0.5) * 0.07;

      // Mares: manchas escuras com bordas irregulares
      let mar = 0;
      const deform = (fbm(u * 3.2 + 8.0, v * 3.2 + 2.0, 4, 29) - 0.5) * 0.16;
      for (const m of MARES) {
        const d = Math.hypot(u - m.x, v - m.y) + deform;
        mar = Math.max(mar, 1 - smoothstep(m.r * 0.55, m.r * 1.05, d));
      }
      lum -= mar * 0.27;
      // leve tom mais frio nos mares
      let frio = mar * 0.02;

      // Crateras
      for (const c of CRATERAS) {
        const dx = u - c.x;
        const dy = v - c.y;
        const d = Math.hypot(dx, dy);
        if (d > c.r * 1.35) continue;
        const nd = d / c.r;
        const dirLuz = d > 1e-5 ? (dx / d) * lx + (dy / d) * ly : 0;
        // piso da cratera levemente escurecido
        const piso = 1 - smoothstep(0.55, 0.92, nd);
        lum -= piso * 0.10 * c.profundidade;
        // anel da borda: claro do lado da luz, sombra do lado oposto
        const anel = Math.exp(-Math.pow((nd - 0.95) / 0.16, 2));
        lum += anel * dirLuz * 0.20 * c.profundidade;
        // sombra interna junto à parede oposta à luz
        const sombraInterna = Math.exp(-Math.pow((nd - 0.72) / 0.2, 2));
        lum -= sombraInterna * Math.max(0, -dirLuz) * 0.12 * c.profundidade;
        // pico central em crateras grandes
        if (c.r >= 0.08) {
          const pico = Math.exp(-Math.pow(nd / 0.14, 2));
          lum += pico * 0.10;
        }
      }

      // Raios claros de Tycho (estrias radiais sutis)
      {
        const dx = u + 0.08;
        const dy = v + 0.62;
        const d = Math.hypot(dx, dy);
        if (d > 0.13 && d < 0.75) {
          const ang = Math.atan2(dy, dx);
          const estria = Math.pow(Math.max(0, Math.sin(ang * 9.0 + 0.7)), 6) + Math.pow(Math.max(0, Math.sin(ang * 5.0 + 2.1)), 8) * 0.7;
          const fade = (1 - smoothstep(0.2, 0.75, d)) * smoothstep(0.13, 0.2, d);
          lum += estria * fade * 0.07;
        }
      }

      // Escurecimento de limbo (volume de esfera)
      const nz = Math.sqrt(Math.max(0, 1 - rr * rr));
      lum *= 0.80 + 0.20 * Math.pow(nz, 0.6);

      lum = clamp01(lum);
      // tons prata levemente frios
      const rC = lum * 0.985;
      const gC = lum * 0.995;
      const bC = Math.min(1, lum * 1.02 + frio);

      // borda anti-serrilhada do disco
      const alpha = 1 - smoothstep(0.975, 1.0, rr);

      pixels[idx] = Math.round(rC * 255);
      pixels[idx + 1] = Math.round(gC * 255);
      pixels[idx + 2] = Math.round(bC * 255);
      pixels[idx + 3] = Math.round(alpha * 255);
    }
  }
  return pixels;
}

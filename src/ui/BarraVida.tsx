import { useEffect, useState } from 'react';
import { TOTAL_CORACOES, VIDA_POR_CORACAO, type EstadoVida } from '../jogo/vidaLogica';

/**
 * Máscara real 10×10 de coração em pixel art:
 *   '.' vazio transparente
 *   'o' contorno escuro
 *   'r' vermelho base
 *   'h' brilho claro (topo-esquerdo)
 *   's' sombra rubi (base/borda direita)
 */
const BITMAP_CORACAO: readonly string[] = [
  '.oo....oo.',
  'ohro..orro',
  'ohrr..rrro',
  'ohrrrrrrso',
  'orrrrrrrso',
  '.orrrrrso.',
  '..orrrso..',
  '...orso...',
  '....oo....',
  '..........',
];

const COR_PIXEL: Record<string, string> = {
  o: '#2b090e',
  r: '#e11d38',
  h: '#ff7a8a',
  s: '#9e0f24',
};

const PARTICULAS_EXPLOSAO = [
  { dx: -18, dy: -16, cor: '#ff4d6d' },
  { dx: 18, dy: -14, cor: '#e11d38' },
  { dx: -10, dy: -22, cor: '#ff8fa3' },
  { dx: 10, dy: -20, cor: '#c9184a' },
  { dx: -22, dy: -2, cor: '#e11d38' },
  { dx: 22, dy: 0, cor: '#ff4d6d' },
  { dx: -14, dy: 14, cor: '#9e0f24' },
  { dx: 14, dy: 16, cor: '#e11d38' },
  { dx: -4, dy: 18, cor: '#ff4d6d' },
  { dx: 6, dy: -8, cor: '#ffccd5' },
  { dx: -8, dy: 4, cor: '#a4133c' },
  { dx: 2, dy: -24, cor: '#ff758f' },
];

interface BarraVidaProps {
  estado: EstadoVida;
}

export function BarraVida({ estado }: BarraVidaProps) {
  const [estouros, setEstouros] = useState<Record<number, number>>({});

  useEffect(() => {
    if (estado.explosoes.length === 0) return;
    const idsLimpar: number[] = [];
    setEstouros((prev) => {
      const next = { ...prev };
      for (const e of estado.explosoes) {
        next[e.indice] = e.id;
        idsLimpar.push(e.indice);
      }
      return next;
    });
    const timer = window.setTimeout(() => {
      setEstouros((prev) => {
        const next = { ...prev };
        for (const idx of idsLimpar) {
          delete next[idx];
        }
        return next;
      });
    }, 680);
    return () => window.clearTimeout(timer);
  }, [estado.seqExplosao, estado.explosoes]);

  return (
    <div
      className="pointer-events-none fixed bottom-[88px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5"
      aria-label="Vida do jogador"
    >
      {Array.from({ length: TOTAL_CORACOES }, (_, idx) => {
        const hp = estado.coracoes[idx];
        const explodido = estado.explodido[idx];
        const estourando = estouros[idx];

        return (
          <div
            key={idx}
            className="relative flex h-9 w-9 items-center justify-center"
            data-coracao={idx}
            data-hp={hp}
            data-explodido={explodido ? '1' : '0'}
          >
            <svg
              viewBox={`0 0 ${VIDA_POR_CORACAO} ${VIDA_POR_CORACAO}`}
              className="h-9 w-9 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]"
              style={{ imageRendering: 'pixelated' }}
              shapeRendering="crispEdges"
            >
              {BITMAP_CORACAO.map((linha, y) =>
                linha.split('').map((ch, x) => {
                  if (ch === '.') return null;
                  if (explodido) {
                    // Coração explodido: apenas contorno esvaecido vazio
                    if (ch === 'o') {
                      return (
                        <rect
                          key={`${x}-${y}`}
                          x={x}
                          y={y}
                          width={1}
                          height={1}
                          fill="#3b1d22"
                          opacity={0.42}
                        />
                      );
                    }
                    return null;
                  }
                  const preenchido = x < hp;
                  if (ch === 'o') {
                    return (
                      <rect
                        key={`${x}-${y}`}
                        x={x}
                        y={y}
                        width={1}
                        height={1}
                        fill={preenchido ? COR_PIXEL.o : '#1f0d10'}
                        opacity={preenchido ? 1 : 0.72}
                      />
                    );
                  }
                  return (
                    <rect
                      key={`${x}-${y}`}
                      x={x}
                      y={y}
                      width={1}
                      height={1}
                      fill={preenchido ? COR_PIXEL[ch] : '#2b1216'}
                      opacity={preenchido ? 1 : 0.45}
                    />
                  );
                }),
              )}
            </svg>

            {estourando !== undefined && (
              <div key={estourando} className="pointer-events-none absolute inset-0 overflow-visible">
                {PARTICULAS_EXPLOSAO.map((p, pi) => (
                  <span
                    key={pi}
                    className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-[1px]"
                    style={{
                      backgroundColor: p.cor,
                      animation: 'heartPixelBurst 0.62s ease-out forwards',
                      ['--burst-x' as string]: `${p.dx}px`,
                      ['--burst-y' as string]: `${p.dy}px`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

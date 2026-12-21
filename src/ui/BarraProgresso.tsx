/**
 * Barra de progresso exibida enquanto o Web Worker gera o mapa e monta os chunks 32×32.
 */

interface PropsBarraProgresso {
  visivel: boolean;
  fracao: number;
  etapa: string;
}

export function BarraProgresso({ visivel, fracao, etapa }: PropsBarraProgresso) {
  if (!visivel) return null;
  const pct = Math.max(2, Math.min(100, Math.round(fracao * 100)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06111f]/55 px-4"
    >
      <div className="w-full max-w-sm rounded-xl border-2 border-[#f4c668]/45 bg-[#121a24] px-5 py-4 shadow-2xl">
        <div className="mb-2 flex items-center justify-between gap-3 text-xs">
          <span className="truncate font-medium text-slate-100">{etapa || 'Gerando ilha...'}</span>
          <span className="shrink-0 font-mono tabular-nums text-[#e7b963]">{pct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1b2937]">
          <div
            className="h-full rounded-full bg-[#d9a441] transition-[width] duration-150 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

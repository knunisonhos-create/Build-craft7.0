interface BarraEnergiaProps {
  energia: number;
  maxEnergia?: number;
  fome?: number;
  sono?: number;
}

export function BarraEnergia({
  energia,
  maxEnergia = 100,
  fome = 100,
  sono = 100,
}: BarraEnergiaProps) {
  const travada = fome <= 0.001 || sono <= 0.001 || maxEnergia <= 0;
  const limite = Math.max(0, Math.min(100, maxEnergia));
  const valor = travada ? 0 : Math.max(0, Math.min(limite, energia));
  const fomeClamped = Math.max(0, Math.min(100, fome));
  const sonoClamped = Math.max(0, Math.min(100, sono));

  const corEnergia = travada
    ? 'bg-red-600'
    : valor >= limite * 0.5
      ? 'bg-emerald-400'
      : valor >= limite * 0.25
        ? 'bg-amber-400'
        : 'bg-red-500 animate-pulse';

  const corFome =
    fomeClamped <= 15
      ? 'bg-red-500 animate-pulse'
      : fomeClamped <= 40
        ? 'bg-amber-400'
        : 'bg-orange-400';

  const corSono =
    sonoClamped <= 15
      ? 'bg-red-500 animate-pulse'
      : sonoClamped <= 40
        ? 'bg-sky-400'
        : 'bg-indigo-400';

  return (
    <div
      className="pointer-events-none fixed bottom-[132px] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5"
      aria-label="Status de sobrevivência e energia"
    >
      {travada && (
        <div className="rounded-full border border-red-400/50 bg-red-950/90 px-3 py-0.5 text-[11px] font-bold text-red-100 shadow-lg animate-pulse">
          {fomeClamped <= 0.001 && sonoClamped <= 0.001
            ? 'Sem energia: coma e durma!'
            : fomeClamped <= 0.001
              ? 'Sem energia: coma algo!'
              : 'Sem energia: durma para descansar!'}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/80 px-2 py-0.5 shadow">
          <span className="text-[10px] font-bold text-orange-300" title="Fome (zera em 24h)">
            FOME
          </span>
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
            <div
              className={'h-full rounded-full transition-[width] duration-150 ' + corFome}
              style={{ width: fomeClamped + '%' }}
            />
          </div>
          <span className="w-6 text-right text-[10px] font-semibold text-slate-200">
            {Math.round(fomeClamped)}%
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-white/15 bg-slate-950/80 px-2 py-0.5 shadow">
          <span className="text-[10px] font-bold text-indigo-300" title="Sono (zera em 48h)">
            SONO
          </span>
          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
            <div
              className={'h-full rounded-full transition-[width] duration-150 ' + corSono}
              style={{ width: sonoClamped + '%' }}
            />
          </div>
          <span className="w-6 text-right text-[10px] font-semibold text-slate-200">
            {Math.round(sonoClamped)}%
          </span>
        </div>
      </div>

      <div className="relative h-2 w-52 overflow-hidden rounded-full border border-white/25 bg-slate-950/85 shadow-lg">
        {limite < 100 && (
          <div
            className="absolute inset-y-0 right-0 bg-red-950/75"
            style={{ width: (100 - limite) + '%' }}
          />
        )}
        <div
          className={'h-full rounded-full transition-[width,background-color] duration-75 ' + corEnergia}
          style={{ width: valor + '%' }}
        />
      </div>
    </div>
  );
}

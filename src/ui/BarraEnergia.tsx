interface BarraEnergiaProps {
  energia: number;
  maxEnergia?: number;
}

export function BarraEnergia({ energia, maxEnergia = 100 }: BarraEnergiaProps) {
  const limite = Math.max(10, Math.min(100, maxEnergia));
  const valor = Math.max(0, Math.min(limite, energia));
  const visivel = valor < limite - 0.5 || limite < 99.5;
  const cor =
    valor >= limite * 0.5
      ? 'bg-emerald-400'
      : valor >= limite * 0.25
        ? 'bg-amber-400'
        : 'bg-red-500 animate-pulse';

  return (
    <div
      className={`pointer-events-none fixed bottom-[132px] left-1/2 z-30 -translate-x-1/2 transition-opacity duration-300 ${
        visivel ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden={!visivel}
    >
      <div className="relative h-2 w-48 overflow-hidden rounded-full border border-white/25 bg-slate-950/85 shadow-lg">
        {limite < 100 && (
          <div
            className="absolute inset-y-0 right-0 bg-red-950/75"
            style={{ width: `${100 - limite}%` }}
          />
        )}
        <div
          className={`h-full rounded-full transition-[width,background-color] duration-75 ${cor}`}
          style={{ width: `${valor}%` }}
        />
      </div>
    </div>
  );
}

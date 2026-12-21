import {
  calcularEnergiaMaximaSobrevivencia,
  calcularPenalidadeLaranjaSobrevivencia,
} from '../jogo/sobrevivenciaLogica';

interface BarraEnergiaProps {
  energia: number;
  maxEnergia?: number;
  fome?: number;
  sono?: number;
}

export function BarraEnergia({
  energia,
  maxEnergia,
  fome = 100,
  sono = 100,
}: BarraEnergiaProps) {
  const fomeClamped = Math.max(0, Math.min(100, fome));
  const sonoClamped = Math.max(0, Math.min(100, sono));
  const penalidadeFrac = calcularPenalidadeLaranjaSobrevivencia({
    fome: fomeClamped,
    sono: sonoClamped,
  });
  const penalidadeLaranjaPct = penalidadeFrac * 100;
  const limiteCalculado = calcularEnergiaMaximaSobrevivencia({
    fome: fomeClamped,
    sono: sonoClamped,
  });
  const limite = Math.max(
    0,
    Math.min(100, maxEnergia !== undefined ? Math.min(maxEnergia, limiteCalculado) : limiteCalculado),
  );
  const travada = limite <= 0.001;
  const valor = travada ? 0 : Math.max(0, Math.min(limite, energia));

  const corEnergia = travada
    ? 'bg-orange-600'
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
        <div className="rounded-full border border-orange-400/50 bg-orange-950/90 px-3 py-0.5 text-[11px] font-bold text-orange-100 shadow-lg animate-pulse">
          Sem energia: coma ou durma para recuperar!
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

      {/* Barra principal de energia: verde à esquerda e barrinha laranja de cansaço crescendo da direita para a esquerda */}
      <div className="relative h-2.5 w-56 overflow-hidden rounded-full border border-white/25 bg-slate-950/85 shadow-lg">
        <div
          className={'h-full transition-[width,background-color] duration-75 ' + corEnergia}
          style={{ width: valor + '%' }}
        />
        {penalidadeLaranjaPct > 0.2 && (
          <div
            className="absolute inset-y-0 right-0 border-l border-amber-200/80 bg-gradient-to-l from-orange-600 via-orange-500 to-amber-500/95 transition-[width] duration-150"
            style={{ width: penalidadeLaranjaPct + '%' }}
            title="Cansaço por fome/sono limitando sua energia máxima"
          />
        )}
      </div>
    </div>
  );
}

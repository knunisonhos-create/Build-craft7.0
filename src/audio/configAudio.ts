/**
 * Configurações persistentes de áudio do jogo (mudo, volume de trilha e volume de SFX).
 */

const CHAVE_AUDIO_STORAGE = 'build_craft_audio_v1';

export interface ConfigAudio {
  mudo: boolean;
  volumeMusica: number;
  volumeSfx: number;
}

const CONFIG_PADRAO: ConfigAudio = {
  mudo: false,
  volumeMusica: 0.68,
  volumeSfx: 0.34,
};

type OuvinteAudio = (config: ConfigAudio) => void;

const ouvintes = new Set<OuvinteAudio>();
let configAtual: ConfigAudio = carregarConfigAudio();

function limitar01(v: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function carregarConfigAudio(): ConfigAudio {
  try {
    const raw = window.localStorage.getItem(CHAVE_AUDIO_STORAGE);
    if (!raw) return { ...CONFIG_PADRAO };
    const parsed = JSON.parse(raw) as Partial<ConfigAudio>;
    return {
      mudo: typeof parsed.mudo === 'boolean' ? parsed.mudo : CONFIG_PADRAO.mudo,
      volumeMusica: limitar01(
        typeof parsed.volumeMusica === 'number' ? parsed.volumeMusica : CONFIG_PADRAO.volumeMusica,
        CONFIG_PADRAO.volumeMusica,
      ),
      volumeSfx: limitar01(
        typeof parsed.volumeSfx === 'number' ? parsed.volumeSfx : CONFIG_PADRAO.volumeSfx,
        CONFIG_PADRAO.volumeSfx,
      ),
    };
  } catch {
    return { ...CONFIG_PADRAO };
  }
}

function salvarConfigAudio(cfg: ConfigAudio): void {
  try {
    window.localStorage.setItem(CHAVE_AUDIO_STORAGE, JSON.stringify(cfg));
  } catch {
    // ignora limite de storage
  }
}

export function obterConfigAudio(): ConfigAudio {
  return configAtual;
}

export function atualizarConfigAudio(parcial: Partial<ConfigAudio>): ConfigAudio {
  const proxima: ConfigAudio = {
    mudo: typeof parcial.mudo === 'boolean' ? parcial.mudo : configAtual.mudo,
    volumeMusica:
      parcial.volumeMusica !== undefined
        ? limitar01(parcial.volumeMusica, configAtual.volumeMusica)
        : configAtual.volumeMusica,
    volumeSfx:
      parcial.volumeSfx !== undefined
        ? limitar01(parcial.volumeSfx, configAtual.volumeSfx)
        : configAtual.volumeSfx,
  };
  configAtual = proxima;
  salvarConfigAudio(proxima);
  ouvintes.forEach((fn) => fn(proxima));
  return proxima;
}

export function alternarMudoAudio(): boolean {
  const proximo = !configAtual.mudo;
  atualizarConfigAudio({ mudo: proximo });
  return proximo;
}

export function inscreverConfigAudio(fn: OuvinteAudio): () => void {
  ouvintes.add(fn);
  fn(configAtual);
  return () => {
    ouvintes.delete(fn);
  };
}

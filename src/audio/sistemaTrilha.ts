/**
 * Sistema de trilha sonora ambiente por bioma, horário (dia/noite) e chuva.
 * Realiza crossfade suave entre as 6 faixas enviadas em /assets/aistudio/,
 * mantendo a faixa de chuva como camada independente sobre o bioma atual.
 */

import { inscreverConfigAudio, obterConfigAudio } from './configAudio';
import { chuvaProcedural } from './chuvaProcedural';

export type IdTrilhaAmbiente =
  | 'floresta_dia'
  | 'floresta_verao'
  | 'noite_selva'
  | 'deserto_vento'
  | 'vento_suave'
  | 'chuva_leve';

const URLS_TRILHAS: Record<IdTrilhaAmbiente, string> = {
  floresta_dia: '/assets/aistudio/YouTube_Audio_Library_-_Spring_Day_Forest_3180d6e1.mp3',
  floresta_verao: '/assets/aistudio/YouTube_Audio_Library_-_Forest_Wind_Summer_d5dc50c7.mp3',
  noite_selva: '/assets/aistudio/YouTube_Audio_Library_-_Jungle_Atmosphere_Late_Night_00c9e247.mp3',
  deserto_vento: '/assets/aistudio/YouTube_Audio_Library_-_Desert_Howling_Wind_ce570ef6.mp3',
  vento_suave: '/assets/aistudio/YouTube_Audio_Library_-_Soft_Wind_08598a38.mp3',
  chuva_leve: '/assets/aistudio/YouTube_Audio_Library_-_Light_Rain_392ad14f.mp3',
};

/** Ganho base por faixa para equilibrar percepção sonora entre as gravações. */
const GANHO_BASE_TRILHA: Record<IdTrilhaAmbiente, number> = {
  floresta_dia: 0.92,
  floresta_verao: 0.94,
  noite_selva: 0.88,
  deserto_vento: 0.78,
  vento_suave: 0.90,
  chuva_leve: 0.95,
};

const BIOMAS_FLORESTA_VIVA = new Set([
  'floresta_temperada',
  'floresta_tropical',
  'floresta_bambu',
  'pradaria_florida',
  'oasis_tropical',
]);

const BIOMAS_FLORESTA_QUENTE = new Set([
  'floresta_outonal',
  'savana',
  'chapada',
]);

const BIOMAS_UMIDOS_PANTANO = new Set(['pantano', 'manguezal']);

const BIOMAS_ARIDOS_VENTO = new Set([
  'deserto',
  'canion_vermelho',
  'deserto_salgado',
  'terras_vulcanicas',
  'montanha_roxa',
  'pico_alpino',
  'geleira',
  'tundra',
]);

const BIOMAS_FRIOS_PINHEIRO = new Set(['taiga', 'floresta_nevada']);

const BIOMAS_ABERTOS_BRISA = new Set(['planicie', 'costa_dunas', 'estepe']);

export interface ContextoAmbienteAudio {
  emJogo: boolean;
  biomaId: string;
  hora: number;
  intensidadeChuva: number; // 0..1
  ehAgua?: boolean;
}

export interface MixAlvoAmbiente {
  principal: IdTrilhaAmbiente;
  pesoPrincipal: number;
  pesoChuva: number;
}

/**
 * Seleciona a trilha principal e a camada de chuva ideais para o momento atual.
 */
export function resolverMixAmbiente(ctx: ContextoAmbienteAudio): MixAlvoAmbiente {
  const horaNorm = ((ctx.hora % 24) + 24) % 24;
  const ehNoite = horaNorm >= 18.5 || horaNorm < 5.5;
  const ehTardeQuente = horaNorm >= 13.5 && horaNorm < 18.5;
  const ehCrepusculoUmido = horaNorm >= 16.0 || horaNorm < 7.0;
  const chuva = Math.max(0, Math.min(1, Number.isFinite(ctx.intensidadeChuva) ? ctx.intensidadeChuva : 0));

  if (!ctx.emJogo) {
    return {
      principal: ehNoite ? 'noite_selva' : 'vento_suave',
      pesoPrincipal: ehNoite ? 0.55 : 0.65,
      pesoChuva: 0,
    };
  }

  let principal: IdTrilhaAmbiente = 'vento_suave';
  let pesoPrincipal = 0.85;

  if (ctx.ehAgua || ctx.biomaId === 'oceano') {
    principal = 'vento_suave';
    pesoPrincipal = ehNoite ? 0.72 : 0.88;
  } else if (BIOMAS_ARIDOS_VENTO.has(ctx.biomaId)) {
    principal = 'deserto_vento';
    pesoPrincipal = ehNoite ? 0.95 : 0.82;
  } else if (BIOMAS_UMIDOS_PANTANO.has(ctx.biomaId)) {
    if (ehCrepusculoUmido) {
      principal = 'noite_selva';
      pesoPrincipal = ehNoite ? 0.95 : 0.78;
    } else {
      principal = 'floresta_verao';
      pesoPrincipal = 0.68;
    }
  } else if (BIOMAS_FLORESTA_VIVA.has(ctx.biomaId)) {
    if (ehNoite) {
      principal = 'noite_selva';
      pesoPrincipal = 0.92;
    } else if (ehTardeQuente) {
      principal = 'floresta_verao';
      pesoPrincipal = 0.88;
    } else {
      principal = 'floresta_dia';
      pesoPrincipal = 0.9;
    }
  } else if (BIOMAS_FLORESTA_QUENTE.has(ctx.biomaId)) {
    if (ehNoite) {
      principal = 'noite_selva';
      pesoPrincipal = 0.82;
    } else {
      principal = 'floresta_verao';
      pesoPrincipal = 0.9;
    }
  } else if (BIOMAS_FRIOS_PINHEIRO.has(ctx.biomaId)) {
    if (ehNoite) {
      principal = 'deserto_vento';
      pesoPrincipal = 0.78;
    } else {
      principal = 'vento_suave';
      pesoPrincipal = 0.88;
    }
  } else if (BIOMAS_ABERTOS_BRISA.has(ctx.biomaId)) {
    if (ehNoite && ctx.biomaId === 'planicie') {
      principal = 'noite_selva';
      pesoPrincipal = 0.72;
    } else {
      principal = 'vento_suave';
      pesoPrincipal = ehNoite ? 0.78 : 0.9;
    }
  } else if (ehNoite) {
    principal = 'noite_selva';
    pesoPrincipal = 0.82;
  }

  // Quando chove, abaixa a trilha principal para a chuva respirar; trilhas noturnas (grilos/insetos
  // da selva) são abafadas com mais força para não soar como "grilos misturados com a chuva".
  const fatorDuckChuva = 1 - chuva * (principal === 'noite_selva' ? 0.62 : 0.38);
  return {
    principal,
    pesoPrincipal: pesoPrincipal * fatorDuckChuva,
    pesoChuva: chuva > 0.02 ? Math.min(1, 0.25 + chuva * 0.75) : 0,
  };
}

interface CanalTrilha {
  el: HTMLAudioElement;
  volAtual: number;
  volAlvo: number;
  tentandoPlay: boolean;
}

class GerenciadorTrilhasAmbiente {
  private canais = new Map<IdTrilhaAmbiente, CanalTrilha>();
  private timerFade: number | null = null;
  private desbloqueado = false;
  private abaOculta = false;
  private iniciado = false;
  private ultimoContexto: ContextoAmbienteAudio = {
    emJogo: false,
    biomaId: 'floresta_temperada',
    hora: 8,
    intensidadeChuva: 0,
  };
  private unsubConfig: (() => void) | null = null;
  private trilhaAtivaAtual: IdTrilhaAmbiente = 'vento_suave';
  private listenersUnlock = false;

  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;

    this.unsubConfig = inscreverConfigAudio(() => {
      this.recalcularAlvos();
    });

    this.abaOculta = typeof document !== 'undefined' ? document.hidden : false;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.registrarUnlockGestos();
    chuvaProcedural.iniciar();

    this.recalcularAlvos();

    this.timerFade = window.setInterval(() => this.passoFade(), 80);
  }

  private registrarUnlockGestos(): void {
    if (this.listenersUnlock) return;
    this.listenersUnlock = true;
    const desbloquear = () => {
      this.desbloqueado = true;
      window.removeEventListener('pointerdown', desbloquear, true);
      window.removeEventListener('keydown', desbloquear, true);
      window.removeEventListener('touchstart', desbloquear, true);
      this.listenersUnlock = false;
      this.recalcularAlvos();
    };
    window.addEventListener('pointerdown', desbloquear, { capture: true, passive: true });
    window.addEventListener('keydown', desbloquear, { capture: true, passive: true });
    window.addEventListener('touchstart', desbloquear, { capture: true, passive: true });
  }

  private onVisibilityChange = (): void => {
    this.abaOculta = document.hidden;
    if (this.abaOculta) {
      this.canais.forEach((c) => {
        if (!c.el.paused) c.el.pause();
      });
    } else {
      this.recalcularAlvos();
    }
  };

  atualizarContexto(ctx: ContextoAmbienteAudio): void {
    this.ultimoContexto = ctx;
    this.recalcularAlvos();
  }

  obterTrilhaAtiva(): IdTrilhaAmbiente {
    return this.trilhaAtivaAtual;
  }

  private garantirCanal(id: IdTrilhaAmbiente): CanalTrilha {
    let canal = this.canais.get(id);
    if (!canal) {
      const el = new Audio(URLS_TRILHAS[id]);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      canal = { el, volAtual: 0, volAlvo: 0, tentandoPlay: false };
      this.canais.set(id, canal);
    }
    return canal;
  }

  private recalcularAlvos(): void {
    const cfg = obterConfigAudio();
    const fatorGlobal = cfg.mudo || this.abaOculta ? 0 : cfg.volumeMusica;
    const mix = resolverMixAmbiente(this.ultimoContexto);
    this.trilhaAtivaAtual = mix.principal;

    // Zera alvo de todos os canais existentes
    this.canais.forEach((c) => {
      c.volAlvo = 0;
    });

    // Ativa trilha principal
    const principal = this.garantirCanal(mix.principal);
    principal.volAlvo = Math.max(0, Math.min(1, fatorGlobal * mix.pesoPrincipal * GANHO_BASE_TRILHA[mix.principal]));

    // Camada de chuva: gerador procedural suave (o MP3 de chuva de 64 kb/s chiava como grilos/metal).
    // O MP3 'chuva_leve' não é mais reproduzido; se existir um canal antigo, ele fica em silêncio.
    chuvaProcedural.definirPeso(fatorGlobal > 0 ? mix.pesoChuva : 0);

    if (this.desbloqueado && !this.abaOculta) {
      this.canais.forEach((c) => {
        if (c.volAlvo > 0.004 && c.el.paused && !c.tentandoPlay) {
          c.tentandoPlay = true;
          c.el
            .play()
            .catch(() => {
              // navegador ainda bloqueou autoplay; tenta no próximo gesto
              this.desbloqueado = false;
              this.registrarUnlockGestos();
            })
            .finally(() => {
              c.tentandoPlay = false;
            });
        }
      });
    }
  }

  private passoFade(): void {
    if (this.abaOculta) return;
    // Transição suave (~2.5s para fade-in / ~2.0s para fade-out)
    const taxaSubida = 0.032;
    const taxaDescida = 0.04;

    this.canais.forEach((c) => {
      const diff = c.volAlvo - c.volAtual;
      if (Math.abs(diff) <= 0.002) {
        c.volAtual = c.volAlvo;
      } else if (diff > 0) {
        c.volAtual = Math.min(c.volAlvo, c.volAtual + Math.max(0.004, diff * 0.14, taxaSubida * 0.25));
      } else {
        c.volAtual = Math.max(c.volAlvo, c.volAtual - Math.max(0.004, -diff * 0.16, taxaDescida * 0.25));
      }

      const v = Math.max(0, Math.min(1, c.volAtual));
      if (Math.abs(c.el.volume - v) > 0.001) {
        c.el.volume = v;
      }

      if (c.volAlvo <= 0.001 && c.volAtual <= 0.002 && !c.el.paused) {
        c.el.pause();
      }
    });
  }

  dispose(): void {
    if (this.timerFade !== null) {
      window.clearInterval(this.timerFade);
      this.timerFade = null;
    }
    this.unsubConfig?.();
    this.unsubConfig = null;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canais.forEach((c) => {
      c.el.pause();
      c.el.src = '';
    });
    this.canais.clear();
    chuvaProcedural.dispose();
    this.iniciado = false;
  }
}

export const sistemaTrilha = new GerenciadorTrilhasAmbiente();

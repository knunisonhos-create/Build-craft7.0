/**
 * Sistema de trilha sonora ambiente por bioma, horário (dia/noite) e chuva.
 * Usa as faixas enviadas pelo Adenilson em /assets/audio/ (compactadas para 96 kb/s estéreo),
 * com crossfade suave entre biomas. A chuva usa a faixa "chuva .mp3" do Adenilson
 * (chuva com vento e trovão), como camada sobre a trilha do bioma.
 */

import { inscreverConfigAudio, obterConfigAudio } from './configAudio';

export type IdTrilhaAmbiente =
  | 'bosque_passaros'
  | 'passaros_floresta'
  | 'floresta_fechada_passaros'
  | 'noite_grilos_planicie'
  | 'vento_montanhas'
  | 'vento_suave_inverno'
  | 'chuva_vento_trovao';

/** Nome original de cada faixa na pasta do Drive (para referência). */
export const NOMES_ORIGINAIS_TRILHAS: Record<IdTrilhaAmbiente, string> = {
  bosque_passaros: 'bosque passaros.mp3',
  passaros_floresta: 'passaros floresta.mp3',
  floresta_fechada_passaros: 'florestqqa fechada muitos parraros.mp3',
  noite_grilos_planicie: 'noite vento sauve grilhos planicie.mp3',
  vento_montanhas: 'vento montanhas.mp3',
  vento_suave_inverno: 'vento planicie suave gelo talves.mp3 / vento suave e folhas.mp3 (arquivos idênticos)',
  chuva_vento_trovao: 'chuva .mp3',
};

export const IDS_TRILHAS_AMBIENTE: readonly IdTrilhaAmbiente[] = [
  'bosque_passaros',
  'passaros_floresta',
  'floresta_fechada_passaros',
  'noite_grilos_planicie',
  'vento_montanhas',
  'vento_suave_inverno',
  'chuva_vento_trovao',
];

const URLS_TRILHAS: Record<IdTrilhaAmbiente, string> = {
  bosque_passaros: '/assets/audio/bosque_passaros.mp3',
  passaros_floresta: '/assets/audio/passaros_floresta.mp3',
  floresta_fechada_passaros: '/assets/audio/floresta_fechada_passaros.mp3',
  noite_grilos_planicie: '/assets/audio/noite_grilos_planicie.mp3',
  vento_montanhas: '/assets/audio/vento_montanhas.mp3',
  vento_suave_inverno: '/assets/audio/vento_suave_inverno.mp3',
  chuva_vento_trovao: '/assets/audio/chuva_vento_trovao.mp3',
};

/**
 * Ganho base por faixa para equilibrar a percepção sonora entre as gravações,
 * compensando a sonoridade medida (LUFS) de cada arquivo.
 */
export const GANHO_BASE_TRILHA: Record<IdTrilhaAmbiente, number> = {
  bosque_passaros: 0.95,
  passaros_floresta: 0.9,
  floresta_fechada_passaros: 0.8,
  noite_grilos_planicie: 1.0,
  vento_montanhas: 0.82,
  vento_suave_inverno: 1.0,
  chuva_vento_trovao: 0.85,
};

const BIOMAS_BOSQUE = new Set(['floresta_temperada', 'pradaria_florida', 'floresta_outonal']);
const BIOMAS_FLORESTA_ABERTA = new Set(['savana', 'chapada']);
const BIOMAS_FLORESTA_FECHADA = new Set(['floresta_tropical', 'floresta_bambu', 'oasis_tropical']);
const BIOMAS_UMIDOS_PANTANO = new Set(['pantano', 'manguezal']);
const BIOMAS_ARIDOS_VENTO = new Set(['deserto', 'canion_vermelho', 'deserto_salgado', 'terras_vulcanicas']);
const BIOMAS_MONTANHA = new Set(['montanha_roxa', 'pico_alpino']);
const BIOMAS_FRIOS = new Set(['taiga', 'floresta_nevada', 'tundra', 'geleira']);
const BIOMAS_ABERTOS_BRISA = new Set(['planicie', 'costa_dunas', 'estepe']);

/** Faixa usada como camada de chuva (chuva com vento e trovão). */
export const ID_TRILHA_CHUVA: IdTrilhaAmbiente = 'chuva_vento_trovao';

/** Faixas com grilos/insetos noturnos, que são abafadas com mais força quando chove. */
const TRILHAS_COM_GRILOS = new Set<IdTrilhaAmbiente>(['noite_grilos_planicie']);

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
  const chuva = Math.max(0, Math.min(1, Number.isFinite(ctx.intensidadeChuva) ? ctx.intensidadeChuva : 0));

  if (!ctx.emJogo) {
    return {
      principal: ehNoite ? 'noite_grilos_planicie' : 'vento_suave_inverno',
      pesoPrincipal: ehNoite ? 0.55 : 0.65,
      pesoChuva: 0,
    };
  }

  let principal: IdTrilhaAmbiente = 'vento_suave_inverno';
  let pesoPrincipal = 0.85;
  const b = ctx.biomaId;

  if (ehNoite) {
    // À noite, grilos e vento suave dominam quase todos os biomas.
    if (BIOMAS_MONTANHA.has(b)) {
      principal = 'vento_montanhas';
      pesoPrincipal = 0.9;
    } else if (BIOMAS_ARIDOS_VENTO.has(b)) {
      principal = 'vento_montanhas';
      pesoPrincipal = 0.9;
    } else if (b === 'geleira' || b === 'tundra') {
      principal = 'vento_suave_inverno';
      pesoPrincipal = 0.85;
    } else {
      principal = 'noite_grilos_planicie';
      pesoPrincipal = BIOMAS_UMIDOS_PANTANO.has(b) || BIOMAS_FLORESTA_FECHADA.has(b) ? 0.95 : 0.85;
    }
  } else if (ctx.ehAgua || b === 'oceano') {
    principal = 'vento_suave_inverno';
    pesoPrincipal = 0.82;
  } else if (BIOMAS_BOSQUE.has(b)) {
    principal = 'bosque_passaros';
    pesoPrincipal = 0.9;
  } else if (BIOMAS_FLORESTA_ABERTA.has(b)) {
    principal = 'passaros_floresta';
    pesoPrincipal = 0.9;
  } else if (BIOMAS_FLORESTA_FECHADA.has(b)) {
    principal = 'floresta_fechada_passaros';
    pesoPrincipal = 0.9;
  } else if (BIOMAS_UMIDOS_PANTANO.has(b)) {
    principal = 'floresta_fechada_passaros';
    pesoPrincipal = 0.78;
  } else if (BIOMAS_ARIDOS_VENTO.has(b)) {
    principal = 'vento_montanhas';
    pesoPrincipal = 0.84;
  } else if (BIOMAS_MONTANHA.has(b)) {
    principal = 'vento_montanhas';
    pesoPrincipal = 0.86;
  } else if (BIOMAS_FRIOS.has(b)) {
    principal = 'vento_suave_inverno';
    pesoPrincipal = 0.95;
  } else if (BIOMAS_ABERTOS_BRISA.has(b)) {
    principal = 'vento_suave_inverno';
    pesoPrincipal = 0.9;
  }

  // Quando chove, abaixa a trilha principal para a chuva respirar; trilhas com grilos
  // são abafadas com mais força para não soar como "grilos misturados com a chuva".
  const fatorDuckChuva = 1 - chuva * (TRILHAS_COM_GRILOS.has(principal) ? 0.62 : 0.38);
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
  private trilhaAtivaAtual: IdTrilhaAmbiente = 'vento_suave_inverno';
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

    // Camada de chuva: faixa "chuva .mp3" (chuva com vento e trovão), com fade suave pela intensidade.
    const chuva = this.garantirCanal(ID_TRILHA_CHUVA);
    chuva.volAlvo = Math.max(0, Math.min(1, fatorGlobal * mix.pesoChuva * GANHO_BASE_TRILHA[ID_TRILHA_CHUVA]));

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
    this.iniciado = false;
  }
}

export const sistemaTrilha = new GerenciadorTrilhasAmbiente();

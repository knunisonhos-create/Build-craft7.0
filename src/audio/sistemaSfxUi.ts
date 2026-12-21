/**
 * Sistema de efeitos sonoros de interface (botões, abas, menus, inventário,
 * coleta e fabricação). Utiliza os arquivos WAV 48 kHz da biblioteca externa
 * "Small Hours — Cozy & RPG UI SFX" (MIT License), baixados localmente em
 * /assets/sfx/, com variação sutil de pitch para resposta orgânica e única.
 */

import { obterConfigAudio } from './configAudio';

export type TipoSfxUi =
  | 'click'
  | 'hover'
  | 'pebble'
  | 'confirm'
  | 'start'
  | 'latch'
  | 'cancel'
  | 'close'
  | 'denied'
  | 'tab'
  | 'menu_open'
  | 'equip'
  | 'craft'
  | 'gather'
  | 'drop';

const URLS_SFX: Record<TipoSfxUi, string> = {
  click: '/assets/sfx/click.wav',
  hover: '/assets/sfx/hover.wav',
  pebble: '/assets/sfx/pebble.wav',
  confirm: '/assets/sfx/confirm.wav',
  start: '/assets/sfx/start.wav',
  latch: '/assets/sfx/latch.wav',
  cancel: '/assets/sfx/cancel.wav',
  close: '/assets/sfx/close.wav',
  denied: '/assets/sfx/denied.wav',
  tab: '/assets/sfx/tab.wav',
  menu_open: '/assets/sfx/menu_open.wav',
  equip: '/assets/sfx/equip.wav',
  craft: '/assets/sfx/craft.wav',
  gather: '/assets/sfx/gather.wav',
  drop: '/assets/sfx/drop.wav',
};

const GANHO_SFX: Record<TipoSfxUi, number> = {
  click: 0.24,
  hover: 0.08,
  pebble: 0.22,
  confirm: 0.28,
  start: 0.34,
  latch: 0.24,
  cancel: 0.22,
  close: 0.22,
  denied: 0.26,
  tab: 0.22,
  menu_open: 0.26,
  equip: 0.28,
  craft: 0.34,
  gather: 0.28,
  drop: 0.26,
};

const COOLDOWN_MS: Partial<Record<TipoSfxUi, number>> = {
  hover: 85,
  click: 45,
  pebble: 45,
  gather: 90,
};

const JITTER_PITCH: Partial<Record<TipoSfxUi, number>> = {
  click: 0.045,
  hover: 0.06,
  pebble: 0.055,
  gather: 0.06,
  craft: 0.04,
  drop: 0.05,
};

let audioCtx: AudioContext | null = null;
const buffers = new Map<TipoSfxUi, AudioBuffer>();
const carregando = new Set<TipoSfxUi>();
const fallbackEls = new Map<TipoSfxUi, HTMLAudioElement>();
const ultimoDisparo = new Map<TipoSfxUi, number>();
let contextoDesbloqueado = false;
let listenerGlobalAtivo = false;
let ultimoBotaoHover: Element | null = null;

function garantirAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

async function carregarBuffer(tipo: TipoSfxUi): Promise<void> {
  if (buffers.has(tipo) || carregando.has(tipo)) return;
  const ctx = garantirAudioContext();
  if (!ctx) return;
  carregando.add(tipo);
  try {
    const resp = await fetch(URLS_SFX[tipo]);
    if (!resp.ok) return;
    const arr = await resp.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    buffers.set(tipo, decoded);
  } catch {
    // fallback HTMLAudioElement será usado caso necessário
  } finally {
    carregando.delete(tipo);
  }
}

export function precarregarSfxUi(): void {
  const todos = Object.keys(URLS_SFX) as TipoSfxUi[];
  for (let i = 0; i < todos.length; i++) {
    void carregarBuffer(todos[i]);
  }
}

function tocarFallback(tipo: TipoSfxUi, volFinal: number): void {
  try {
    let base = fallbackEls.get(tipo);
    if (!base) {
      base = new Audio(URLS_SFX[tipo]);
      base.preload = 'auto';
      fallbackEls.set(tipo, base);
    }
    const clone = base.cloneNode(true) as HTMLAudioElement;
    clone.volume = Math.max(0, Math.min(1, volFinal));
    void clone.play().catch(() => {});
  } catch {
    // ignora
  }
}

export function tocarSfxUi(tipo: TipoSfxUi, multiplicadorVolume = 1): void {
  const cfg = obterConfigAudio();
  if (cfg.mudo || cfg.volumeSfx <= 0.005) return;

  const agora = performance.now();
  const minGap = COOLDOWN_MS[tipo] ?? 30;
  const prev = ultimoDisparo.get(tipo) ?? 0;
  if (agora - prev < minGap) return;
  ultimoDisparo.set(tipo, agora);

  const volFinal = Math.max(0, Math.min(1, cfg.volumeSfx * GANHO_SFX[tipo] * multiplicadorVolume));
  if (volFinal <= 0.005) return;

  const ctx = garantirAudioContext();
  if (!ctx) {
    tocarFallback(tipo, volFinal);
    return;
  }

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const buf = buffers.get(tipo);
  if (!buf) {
    void carregarBuffer(tipo);
    tocarFallback(tipo, volFinal);
    return;
  }

  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const jitter = JITTER_PITCH[tipo] ?? 0;
    if (jitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    }
    const gain = ctx.createGain();
    gain.gain.value = volFinal;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
  } catch {
    tocarFallback(tipo, volFinal);
  }
}

function obterAlvoInterativo(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(
    'button, [role="button"], [role="tab"], [role="switch"], [data-sfx]',
  );
  return el instanceof HTMLElement ? el : null;
}

function resolverSfxPorElemento(el: HTMLElement): TipoSfxUi | 'none' {
  const custom = el.dataset.sfx;
  if (custom === 'none') return 'none';
  if (custom && custom in URLS_SFX) {
    return custom as TipoSfxUi;
  }

  if (el instanceof HTMLButtonElement && el.disabled) {
    return 'denied';
  }
  if (el.getAttribute('aria-disabled') === 'true') {
    return 'denied';
  }
  if (el.getAttribute('role') === 'tab') {
    return 'tab';
  }
  if (el.getAttribute('role') === 'switch') {
    return 'latch';
  }

  const aria = (el.getAttribute('aria-label') || '').toLowerCase();
  const texto = (el.textContent || '').trim().toLowerCase();

  if (
    aria.includes('fechar') ||
    texto === 'fechar' ||
    texto === 'não' ||
    texto === 'cancelar'
  ) {
    return 'close';
  }
  if (texto === 'voltar' || texto === 'voltar ao menu') {
    return 'cancel';
  }
  if (
    texto.includes('pressione para iniciar') ||
    texto === 'novo jogo' ||
    texto === 'renascer'
  ) {
    return 'start';
  }
  if (
    texto === 'sim' ||
    texto === 'concluir' ||
    texto === 'confirmar' ||
    texto === 'iniciar'
  ) {
    return 'confirm';
  }
  if (texto === 'menu' || texto.includes('opções')) {
    return 'menu_open';
  }

  return 'click';
}

/**
 * Instala ouvintes delegados globais para que todos os botões, abas e switches
 * da interface recebam feedback tátil sonoro consistente.
 */
export function iniciarSfxGlobalUi(): () => void {
  if (listenerGlobalAtivo) return () => {};
  listenerGlobalAtivo = true;

  const onFirstGesture = () => {
    contextoDesbloqueado = true;
    const ctx = garantirAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    precarregarSfxUi();
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  };

  const onClickCapture = (ev: MouseEvent) => {
    const el = obterAlvoInterativo(ev.target);
    if (!el) return;
    contextoDesbloqueado = true;
    const sfx = resolverSfxPorElemento(el);
    if (sfx !== 'none') {
      tocarSfxUi(sfx);
    }
  };

  const onPointerOver = (ev: PointerEvent) => {
    if (!contextoDesbloqueado || ev.pointerType === 'touch') return;
    const el = obterAlvoInterativo(ev.target);
    if (!el || el === ultimoBotaoHover) {
      if (!el) ultimoBotaoHover = null;
      return;
    }
    ultimoBotaoHover = el;
    if (el instanceof HTMLButtonElement && el.disabled) return;
    if (el.dataset.sfx === 'none') return;
    tocarSfxUi('hover');
  };

  window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  window.addEventListener('click', onClickCapture, { capture: true, passive: true });
  window.addEventListener('pointerover', onPointerOver, { passive: true });

  return () => {
    listenerGlobalAtivo = false;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
    window.removeEventListener('click', onClickCapture, true);
    window.removeEventListener('pointerover', onPointerOver);
  };
}

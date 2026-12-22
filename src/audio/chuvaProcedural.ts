/**
 * Chuva procedural suave gerada via Web Audio.
 *
 * Substitui o MP3 de chuva (64 kb/s), cujos artefatos de compressão nos agudos
 * soavam como grilos/metais chiando. Aqui a chuva é ruído rosa/marrom filtrado:
 * - corpo grave/médio quente (marrom, passa-baixa ~420 Hz)
 * - "chiado" macio da chuva (rosa, passa-baixa ~1500 Hz, corte 24 dB/oitava)
 * - nada relevante acima de ~2 kHz: sem chiado metálico, sem artefatos.
 */

import { inscreverConfigAudio, obterConfigAudio } from './configAudio';

const GANHO_MAX_CHUVA = 0.55;

function criarRuidoMarrom(ctx: AudioContext, segundos: number, canais = 2): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buf = ctx.createBuffer(canais, n, ctx.sampleRate);
  for (let c = 0; c < canais; c++) {
    const d = buf.getChannelData(c);
    let ultimo = 0;
    for (let i = 0; i < n; i++) {
      const branco = Math.random() * 2 - 1;
      ultimo = (ultimo + 0.02 * branco) / 1.02;
      d[i] = ultimo * 3.5;
    }
    // Suaviza a emenda do loop
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i] * t + d[n - fade + i] * (1 - t);
    }
  }
  return buf;
}

function criarRuidoRosa(ctx: AudioContext, segundos: number, canais = 2): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * segundos);
  const buf = ctx.createBuffer(canais, n, ctx.sampleRate);
  for (let c = 0; c < canais; c++) {
    const d = buf.getChannelData(c);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const branco = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + branco * 0.0555179;
      b1 = 0.99332 * b1 + branco * 0.0750759;
      b2 = 0.969 * b2 + branco * 0.153852;
      b3 = 0.8665 * b3 + branco * 0.3104856;
      b4 = 0.55 * b4 + branco * 0.5329522;
      b5 = -0.7616 * b5 - branco * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + branco * 0.5362) * 0.11;
      b6 = branco * 0.115926;
    }
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      d[i] = d[i] * t + d[n - fade + i] * (1 - t);
    }
  }
  return buf;
}

class GeradorChuvaProcedural {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private iniciado = false;
  private pesoChuva = 0;
  private abaOculta = false;
  private desbloqueado = false;
  private unsub: (() => void) | null = null;

  iniciar(): void {
    if (this.iniciado || typeof window === 'undefined') return;
    this.iniciado = true;
    this.abaOculta = typeof document !== 'undefined' ? document.hidden : false;
    this.unsub = inscreverConfigAudio(() => this.aplicarAlvo());
    document.addEventListener('visibilitychange', this.onVisibilidade);
    const desbloquear = () => {
      this.desbloqueado = true;
      window.removeEventListener('pointerdown', desbloquear, true);
      window.removeEventListener('keydown', desbloquear, true);
      window.removeEventListener('touchstart', desbloquear, true);
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      this.aplicarAlvo();
    };
    window.addEventListener('pointerdown', desbloquear, { capture: true, passive: true });
    window.addEventListener('keydown', desbloquear, { capture: true, passive: true });
    window.addEventListener('touchstart', desbloquear, { capture: true, passive: true });
  }

  private onVisibilidade = (): void => {
    this.abaOculta = document.hidden;
    if (this.abaOculta) {
      this.aplicarAlvo(true);
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
    } else {
      if (this.ctx && this.ctx.state === 'suspended' && this.desbloqueado) {
        void this.ctx.resume().catch(() => {});
      }
      this.aplicarAlvo();
    }
  };

  /** peso em 0..1 (mesmo peso de chuva calculado pelo mix ambiente). */
  definirPeso(peso: number): void {
    this.pesoChuva = Math.max(0, Math.min(1, Number.isFinite(peso) ? peso : 0));
    if (this.pesoChuva > 0.003) this.garantirGrafo();
    this.aplicarAlvo();
  }

  private garantirGrafo(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return;
    }
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;

    // Corte final de segurança: nada acima de ~2 kHz passa com força
    const corteFinal = ctx.createBiquadFilter();
    corteFinal.type = 'lowpass';
    corteFinal.frequency.value = 2000;
    corteFinal.Q.value = 0.6;

    master.connect(corteFinal);
    corteFinal.connect(ctx.destination);
    this.master = master;

    // Camada 1: corpo grave/médio quente (ruído marrom)
    const corpo = ctx.createBufferSource();
    corpo.buffer = criarRuidoMarrom(ctx, 6);
    corpo.loop = true;
    const corpoLP = ctx.createBiquadFilter();
    corpoLP.type = 'lowpass';
    corpoLP.frequency.value = 420;
    const corpoHP = ctx.createBiquadFilter();
    corpoHP.type = 'highpass';
    corpoHP.frequency.value = 60;
    const corpoGain = ctx.createGain();
    corpoGain.gain.value = 0.9;
    corpo.connect(corpoHP);
    corpoHP.connect(corpoLP);
    corpoLP.connect(corpoGain);
    corpoGain.connect(master);
    corpo.start();

    // Camada 2: chuva macia (ruído rosa, passa-baixa dupla ~1500 Hz)
    const chuva = ctx.createBufferSource();
    chuva.buffer = criarRuidoRosa(ctx, 7);
    chuva.loop = true;
    const chuvaHP = ctx.createBiquadFilter();
    chuvaHP.type = 'highpass';
    chuvaHP.frequency.value = 180;
    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 1500;
    lp1.Q.value = 0.5;
    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 1600;
    lp2.Q.value = 0.5;
    const chuvaGain = ctx.createGain();
    chuvaGain.gain.value = 0.75;
    chuva.connect(chuvaHP);
    chuvaHP.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(chuvaGain);
    chuvaGain.connect(master);
    chuva.start();

    // Variação lenta e sutil de intensidade (rajadas suaves), sem "batidas"
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.08;
    lfo.connect(lfoGain);
    lfoGain.connect(chuvaGain.gain);
    lfo.start();
  }

  private aplicarAlvo(imediato = false): void {
    if (!this.master || !this.ctx) return;
    const cfg = obterConfigAudio();
    const fator = cfg.mudo || this.abaOculta ? 0 : cfg.volumeMusica;
    const alvo = Math.max(0, Math.min(1, fator * this.pesoChuva * GANHO_MAX_CHUVA));
    const agora = this.ctx.currentTime;
    try {
      this.master.gain.cancelScheduledValues(agora);
      this.master.gain.setTargetAtTime(alvo, agora, imediato ? 0.01 : alvo > this.master.gain.value ? 1.1 : 0.8);
    } catch {
      this.master.gain.value = alvo;
    }
  }

  dispose(): void {
    this.unsub?.();
    this.unsub = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilidade);
    }
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.master = null;
    this.iniciado = false;
  }
}

export const chuvaProcedural = new GeradorChuvaProcedural();

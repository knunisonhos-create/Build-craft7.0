import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  FolderOpen,
  Play,
  Settings,
  Shuffle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  atualizarConfigAudio,
  inscreverConfigAudio,
  obterConfigAudio,
  type ConfigAudio,
} from '../audio/configAudio';
import type { QualidadeGrafica } from '../tipos';

import imgFlorestaTemperada from '../assets/images/bioma_floresta_temperada_v3_1797801063852.jpg';
import imgFlorestaTropical from '../assets/images/bioma_floresta_tropical_v2_1797801030530.jpg';
import imgSavana from '../assets/images/bioma_savana_hex_1797801014639.jpg';
import imgDeserto from '../assets/images/bioma_deserto_hex_1797801015634.jpg';
import imgTaiga from '../assets/images/bioma_taiga_v3_1797801046164.jpg';
import imgMontanhaRoxa from '../assets/images/bioma_montanha_roxa_v3_1797801048058.jpg';

const LOGO_URL = '/assets/aistudio/Create_stone_watchtower_logo_dc04572b_380aa465.jpg';

export type TelaMenu = 'titulo' | 'menu' | 'novo_jogo';

export interface OpcaoBiomaInicial {
  id: string;
  indice: number;
  nome: string;
  descricao: string;
  imagem: string;
  temperaturaGlobal: number;
  umidadeGlobal: number;
  corDestaque: string;
}

export const BIOMAS_SELECIONAVEIS: readonly OpcaoBiomaInicial[] = [
  {
    id: 'floresta_temperada',
    indice: 0,
    nome: 'Floresta Temperada',
    descricao: 'Carvalhos verdes, colinas suaves e rios cristalinos.',
    imagem: imgFlorestaTemperada,
    temperaturaGlobal: 0.0,
    umidadeGlobal: 0.08,
    corDestaque: '#5eb85b',
  },
  {
    id: 'floresta_tropical',
    indice: 1,
    nome: 'Floresta Tropical',
    descricao: 'Selva densa, cachoeiras altas e vegetação vibrante.',
    imagem: imgFlorestaTropical,
    temperaturaGlobal: 0.16,
    umidadeGlobal: 0.22,
    corDestaque: '#2ecc71',
  },
  {
    id: 'savana',
    indice: 2,
    nome: 'Savana',
    descricao: 'Acácias douradas, campos abertos e chapadas baixas.',
    imagem: imgSavana,
    temperaturaGlobal: 0.14,
    umidadeGlobal: -0.1,
    corDestaque: '#e6b84c',
  },
  {
    id: 'deserto',
    indice: 3,
    nome: 'Deserto',
    descricao: 'Dunas extensas, mesas esculpidas e cânions áridos.',
    imagem: imgDeserto,
    temperaturaGlobal: 0.24,
    umidadeGlobal: -0.26,
    corDestaque: '#e89848',
  },
  {
    id: 'taiga',
    indice: 6,
    nome: 'Taiga',
    descricao: 'Pinheiros altos, ar gelado e picos nevados.',
    imagem: imgTaiga,
    temperaturaGlobal: -0.22,
    umidadeGlobal: 0.04,
    corDestaque: '#6ec6f5',
  },
  {
    id: 'montanha_roxa',
    indice: 7,
    nome: 'Montanha Roxa',
    descricao: 'Paredões rochosos, cristais brilhantes e grandes vales.',
    imagem: imgMontanhaRoxa,
    temperaturaGlobal: -0.08,
    umidadeGlobal: 0.0,
    corDestaque: '#b47cff',
  },
];

function embaralharBiomas(): OpcaoBiomaInicial[] {
  const copia = [...BIOMAS_SELECIONAVEIS];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copia[i];
    copia[i] = copia[j];
    copia[j] = tmp;
  }
  return copia;
}

interface PropsTelaInicial {
  tela: TelaMenu;
  onMudarTela: (tela: TelaMenu) => void;
  onEscolherBioma: (bioma: OpcaoBiomaInicial) => void;
  temSave: boolean;
  resumoSave?: string;
  onCarregarJogo: () => void;
  carregandoMundo: boolean;
  qualidade: QualidadeGrafica;
  onMudarQualidade: (q: QualidadeGrafica) => void;
  raioRenderChunks: number;
  onMudarRaioRender: (r: number) => void;
  hora: number;
  onMudarHora: (h: number) => void;
  cicloAutomatico: boolean;
  onAlternarCiclo: () => void;
}

function formatarHora(h: number): string {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.floor((((h % 1) + 1) % 1) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function TelaInicial({
  tela,
  onMudarTela,
  onEscolherBioma,
  temSave,
  resumoSave,
  onCarregarJogo,
  carregandoMundo,
  qualidade,
  onMudarQualidade,
  raioRenderChunks,
  onMudarRaioRender,
  hora,
  onMudarHora,
  cicloAutomatico,
  onAlternarCiclo,
}: PropsTelaInicial) {
  const [modal, setModal] = useState<'opcoes' | 'creditos' | null>(null);
  const [biomasSortidos, setBiomasSortidos] = useState<OpcaoBiomaInicial[]>(() => embaralharBiomas());
  const [configAudio, setConfigAudio] = useState<ConfigAudio>(() => obterConfigAudio());

  useEffect(() => inscreverConfigAudio(setConfigAudio), []);

  // Re-sorteia a ordem dos 6 biomas sempre que o jogador abre "Novo Jogo"
  useEffect(() => {
    if (tela === 'novo_jogo') {
      setBiomasSortidos(embaralharBiomas());
    }
  }, [tela]);

  // Enter ou Espaço avança da tela inicial para o menu central
  useEffect(() => {
    if (tela !== 'titulo') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onMudarTela('menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tela, onMudarTela]);

  // Escape fecha modal ou volta do seletor de biomas
  useEffect(() => {
    if (tela === 'titulo') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modal) setModal(null);
      else if (tela === 'novo_jogo') onMudarTela('menu');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tela, modal, onMudarTela]);

  const fundoEscurecido = tela !== 'titulo';

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-[#0a2342] text-slate-100 select-none">
      {/* Arte de fundo em tela cheia */}
      <img
        src={LOGO_URL}
        alt="Build & Craft"
        className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-500 ${
          fundoEscurecido ? 'scale-105 brightness-[0.42]' : 'scale-100 brightness-100'
        }`}
        draggable={false}
      />

      {/* Scrim suave para leitura limpa dos botões sem tampar a torre */}
      {tela === 'titulo' ? (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#061326]/80 via-transparent to-[#061326]/20" />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#07162a]/70 via-[#07162a]/50 to-[#06111f]/85" />
      )}

      {/* ================================================================= */}
      {/* TELA 1: INÍCIO COM BOTÃO PULSANTE "PRESSIONE PARA INICIAR"        */}
      {/* ================================================================= */}
      {tela === 'titulo' && (
        <div
          className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end pb-12 sm:pb-16"
          onClick={() => onMudarTela('menu')}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMudarTela('menu');
            }}
            className="motion-safe:animate-pulse rounded-xl border-2 border-[#f4c668]/90 bg-[#1d232c]/88 px-8 py-3.5 text-base font-extrabold tracking-wider text-[#fff2cc] uppercase shadow-[0_8px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] transition hover:animate-none hover:scale-105 hover:border-[#ffe29b] hover:bg-[#2a313d] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f4c668] sm:px-10 sm:py-4 sm:text-lg"
          >
            Pressione para iniciar
          </button>
          <p className="mt-3 text-xs font-medium tracking-wide text-slate-200/80 drop-shadow">
            Clique ou pressione Enter
          </p>
        </div>
      )}

      {/* ================================================================= */}
      {/* TELA 2: MENU CENTRAL                                              */}
      {/* ================================================================= */}
      {tela === 'menu' && (
        <div className="relative flex h-full w-full items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#94a3b8]/35 bg-[#18202b]/94 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] sm:p-7">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-1 flex items-center gap-2 text-[#f4c668]">
                <Compass className="h-5 w-5" />
                <span className="text-xs font-bold tracking-[0.22em] uppercase">
                  Build &amp; Craft
                </span>
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Menu Principal
              </h1>
            </div>

            <nav className="flex flex-col gap-3" aria-label="Menu principal do jogo">
              <button
                type="button"
                disabled={carregandoMundo}
                onClick={() => onMudarTela('novo_jogo')}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border-2 border-[#f4c668]/80 bg-gradient-to-b from-[#d98a2b] to-[#a85f18] px-5 py-3.5 text-sm font-extrabold tracking-wide text-white uppercase shadow-[0_4px_14px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,235,180,0.35)] transition hover:brightness-110 active:translate-y-[1px] disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-current" />
                Novo Jogo
              </button>

              <button
                type="button"
                disabled={!temSave || carregandoMundo}
                onClick={onCarregarJogo}
                className="flex w-full flex-col items-center justify-center rounded-xl border border-slate-400/25 bg-[#232e3d] px-5 py-3 text-sm font-bold tracking-wide text-slate-100 uppercase transition hover:border-[#f4c668]/50 hover:bg-[#2c3a4d] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-[#f4c668]" />
                  Carregar Jogo
                </span>
                {temSave && resumoSave && (
                  <span className="mt-0.5 text-[11px] font-medium tracking-normal text-slate-300 normal-case">
                    {resumoSave}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setModal('opcoes')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-400/25 bg-[#232e3d] px-5 py-3 text-sm font-bold tracking-wide text-slate-100 uppercase transition hover:border-[#f4c668]/50 hover:bg-[#2c3a4d]"
              >
                <Settings className="h-4 w-4 text-sky-300" />
                Opções
              </button>

              <button
                type="button"
                onClick={() => setModal('creditos')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-400/25 bg-[#232e3d] px-5 py-3 text-sm font-bold tracking-wide text-slate-100 uppercase transition hover:border-[#f4c668]/50 hover:bg-[#2c3a4d]"
              >
                <BookOpen className="h-4 w-4 text-emerald-300" />
                Créditos
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TELA 3: ESCOLHA ENTRE OS 6 BIOMAS SORTIDOS                        */}
      {/* ================================================================= */}
      {tela === 'novo_jogo' && (
        <div className="relative flex h-full w-full flex-col overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-white drop-shadow sm:text-3xl">
                  Escolha seu Bioma Inicial
                </h2>
                <p className="mt-1 text-sm text-slate-200/85">
                  O novo mundo será gerado com você começando diretamente no bioma selecionado.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBiomasSortidos(embaralharBiomas())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/25 bg-[#1b2533]/92 px-3.5 py-2 text-xs font-bold tracking-wide text-slate-100 uppercase transition hover:border-[#f4c668]/60 hover:bg-[#263448] whitespace-nowrap"
                >
                  <Shuffle className="h-3.5 w-3.5 text-[#f4c668]" />
                  Sortear
                </button>
                <button
                  type="button"
                  onClick={() => onMudarTela('menu')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/25 bg-[#1b2533]/92 px-3.5 py-2 text-xs font-bold tracking-wide text-slate-100 uppercase transition hover:border-slate-300/50 hover:bg-[#263448] whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {biomasSortidos.map((bioma) => (
                <button
                  key={bioma.id}
                  type="button"
                  disabled={carregandoMundo}
                  onClick={() => onEscolherBioma(bioma)}
                  className="group relative flex flex-col overflow-hidden rounded-xl border-2 border-slate-200/20 bg-[#151d28] text-left shadow-[0_12px_28px_rgba(0,0,0,0.45)] transition duration-200 hover:-translate-y-1 hover:border-[#f4c668] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c668] disabled:cursor-wait disabled:opacity-60"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0e1929]">
                    <img
                      src={bioma.imagem}
                      alt={bioma.nome}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      draggable={false}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#101822] via-[#101822]/55 to-transparent" />
                    <span
                      className="absolute left-3 bottom-2.5 h-1.5 w-8 rounded-full shadow"
                      style={{ backgroundColor: bioma.corDestaque }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="px-4 py-3">
                    <h3 className="text-base font-extrabold tracking-tight text-white group-hover:text-[#ffd980]">
                      {bioma.nome}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-300/90">
                      {bioma.descricao}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: OPÇÕES                                                     */}
      {/* ================================================================= */}
      {modal === 'opcoes' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06111f]/75 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border-2 border-[#94a3b8]/35 bg-[#18202b] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-extrabold tracking-tight text-white">
                Opções
              </h3>
              <button
                type="button"
                aria-label="Fechar opções"
                onClick={() => setModal(null)}
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <span className="mb-2 block text-xs font-bold tracking-wider text-slate-300 uppercase">
                  Qualidade gráfica
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['baixa', 'media', 'alta'] as QualidadeGrafica[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onMudarQualidade(q)}
                      className={`rounded-lg border px-3 py-2 text-xs font-bold uppercase transition ${
                        qualidade === q
                          ? 'border-[#f4c668] bg-[#d98a2b]/25 text-[#ffe3a3]'
                          : 'border-slate-500/30 bg-[#232e3d] text-slate-300 hover:bg-[#2c3a4d]'
                      }`}
                    >
                      {q === 'media' ? 'Média' : q === 'alta' ? 'Alta' : 'Baixa'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-bold tracking-wider text-slate-300 uppercase">
                    Distância de visão
                  </span>
                  <span className="font-mono text-[#f4c668] tabular-nums">
                    {raioRenderChunks} chunks
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={14}
                  step={1}
                  value={raioRenderChunks}
                  onChange={(e) => onMudarRaioRender(Number(e.target.value))}
                  className="w-full accent-[#e59d3a]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-bold tracking-wider text-slate-300 uppercase">
                    Hora do dia
                  </span>
                  <span className="font-mono text-[#f4c668] tabular-nums">
                    {formatarHora(hora)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.1}
                  value={hora}
                  onChange={(e) => onMudarHora(Number(e.target.value))}
                  className="w-full accent-[#e59d3a]"
                />
                <label className="mt-2.5 flex cursor-pointer items-center justify-between text-xs text-slate-200">
                  <span>Ciclo automático de dia e noite (10 min / 10 min)</span>
                  <input
                    type="checkbox"
                    checked={cicloAutomatico}
                    onChange={onAlternarCiclo}
                    className="h-4 w-4 accent-[#e59d3a]"
                  />
                </label>
              </div>

              <div className="space-y-3 border-t border-slate-500/25 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-slate-300 uppercase">
                    Áudio e Trilha Sonora
                  </span>
                  <button
                    type="button"
                    data-sfx="latch"
                    onClick={() => atualizarConfigAudio({ mudo: !configAudio.mudo })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase transition ${
                      configAudio.mudo
                        ? 'border-red-400/45 bg-red-500/20 text-red-200'
                        : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                    }`}
                  >
                    {configAudio.mudo ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        Mudo
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        Ligado
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Ambiente / Biomas</span>
                    <span className="font-mono text-[#f4c668] tabular-nums">
                      {Math.round(configAudio.volumeMusica * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={configAudio.volumeMusica}
                    onChange={(e) =>
                      atualizarConfigAudio({ volumeMusica: Number(e.target.value), mudo: false })
                    }
                    className="w-full accent-[#e59d3a]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Botões e Efeitos</span>
                    <span className="font-mono text-[#f4c668] tabular-nums">
                      {Math.round(configAudio.volumeSfx * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={configAudio.volumeSfx}
                    onChange={(e) =>
                      atualizarConfigAudio({ volumeSfx: Number(e.target.value), mudo: false })
                    }
                    className="w-full accent-[#e59d3a]"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-xl border border-[#f4c668]/70 bg-[#2a3444] px-5 py-2 text-xs font-bold tracking-wide text-[#ffe3a3] uppercase transition hover:bg-[#354256]"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CRÉDITOS                                                   */}
      {/* ================================================================= */}
      {modal === 'creditos' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06111f]/75 p-4"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border-2 border-[#94a3b8]/35 bg-[#18202b] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-center gap-2 text-[#f4c668]">
              <Compass className="h-5 w-5" />
              <span className="text-xs font-bold tracking-[0.2em] uppercase">
                Build &amp; Craft
              </span>
            </div>
            <h3 className="text-xl font-black text-white">Créditos</h3>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Mundo procedural infinito em chunks com relevo de blocos inclinados, rios dinâmicos, cachoeiras e ciclo solar completo.
            </p>
            <div className="mt-5 space-y-1.5 border-t border-slate-500/25 pt-4 text-xs text-slate-400">
              <p>Controles: WASD para mover · Shift para correr · Espaço para pular</p>
              <p>Clique na tela para olhar ao redor · Esc para soltar o mouse</p>
              <p className="pt-1 text-[11px] text-slate-500">
                Efeitos de interface: Small Hours — Cozy &amp; RPG UI SFX (MIT)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              className="mt-6 rounded-xl border border-[#f4c668]/70 bg-[#2a3444] px-6 py-2 text-xs font-bold tracking-wide text-[#ffe3a3] uppercase transition hover:bg-[#354256]"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

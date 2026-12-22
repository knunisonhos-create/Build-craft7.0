import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  alternarMudoAudio,
  inscreverConfigAudio,
  obterConfigAudio,
} from './audio/configAudio';
import { iniciarSfxGlobalUi, tocarSfxUi } from './audio/sistemaSfxUi';
import { sistemaTrilha } from './audio/sistemaTrilha';
import { gerarIlhaCompleta } from './gen/geracao';
import GeradorMundoWorker from './gen/worker.ts?worker';
import { calcularZonasChuva, escolherSpawnJogador } from './jogo/mundoAtivo';
import {
  CARGA_MAX_PADRAO,
  CATALOGO_ITENS,
  RECEITA_TIJOLO_ARGILA,
  adicionarItemNaMochila,
  alternarArmaAB as alternarArmaABLogica,
  calcularAtributosJogador,
  calcularPesoTotal,
  consumirItemAtivo,
  contarItemNaMochila,
  criarBauTesteInicial,
  criarEstadoInventarioInicial,
  descartarSlotMochila,
  desequiparSlot,
  desgastarArmaAtiva,
  equiparItemDaMochila,
  fabricarReceitaManual,
  maxFabricavelReceita,
  obterArmaAtiva,
  removerItemDaMochila,
  transferirDaMochilaParaBau,
  transferirDoBauParaMochila,
  transferirTodosDoBauParaMochila,
  type EstadoInventario,
  type ReceitaFabricacao,
  type SlotEquipamentoId,
  type SlotInventario,
  limparAtalhosConstrucaoSemEstoque,
  obterItemConstrucaoAtivo,
  equiparConstrucaoDaMochila,
  desequiparConstrucao,
  selecionarAtalhoConstrucao,
  proximoAtalhoConstrucao,
  ehEstacaoPosicionavel,
  type IndiceConstrucao,
  type TipoItemId,
} from './jogo/inventarioLogica';
import {
  aplicarDanoVida,
  criarEstadoVidaInicial,
  regenerarVidaSegundo,
  restaurarUmCoracao,
  TOTAL_CORACOES,
  VIDA_POR_CORACAO,
  type EstadoVida,
} from './jogo/vidaLogica';
import { EngineIlha, type AlvoMiraFP } from './render/engine';
import { HORA_INICIAL_JOGO } from './render/ceuLogica';
import {
  ErroInicializacaoWebGL,
  type DiagnosticoFalhaWebGL,
} from './render/webglStatus';
import {
  ModoVisualizacao,
  PARAMETROS_PADRAO,
  type MensagemDoWorker,
  type ParametrosGeracao,
  type QualidadeGrafica,
  type ResultadoGeracaoWorker,
} from './tipos';
import { BarraAcoes } from './ui/BarraAcoes';
import { BarraEnergia } from './ui/BarraEnergia';
import { BarraProgresso } from './ui/BarraProgresso';
import { BarraVida } from './ui/BarraVida';
import { MenuBau } from './ui/MenuBau';
import { MenuLojaVila } from './ui/MenuLojaVila';
import { comprarItemLoja, ehNoiteVila, venderItemLoja } from './jogo/iaVilaLogica';
import { MenuForja, type EstadoForjaDados } from './ui/MenuForja';
import { MenuForno, type EstadoFornoDados } from './ui/MenuForno';
import { fabricarNaForja, type ReceitaForja, type TipoForja } from './jogo/recursosForjasLogica';
import {
  ativarBuffSopaRoxa,
  avancarBuffSopaRoxa,
  buffSopaRoxaAtivo,
  desequiparConsumivel,
  equiparConsumivelDaMochila,
  formatarTempoBuff,
  BUFF_SOPA_ROXA_INATIVO,
  type EstadoBuffSopaRoxa,
} from './jogo/culinariaLogica';
import {
  TOCHA_INATIVA,
  alternarTochaMaoEsquerda,
  avancarTocha,
  equiparTochaDaMochila,
  tochaIluminando,
  type EstadoTocha,
} from './jogo/tochaLogica';
import { IconeItem } from './ui/IconeItem';
import { MenuInventario } from './ui/MenuInventario';
import {
  aplicarSonoSobrevivencia,
  avancarSobrevivencia,
  calcularEnergiaMaximaSobrevivencia,
  energiaTravadaPorSobrevivencia,
  revelarAreaExplorada,
  type MarcadorMapa,
} from './jogo/sobrevivenciaLogica';
import { MapaExpandido } from './ui/MapaExpandido';
import { DialogoMissaoEvento } from './ui/DialogoMissaoEvento';
import {
  aceitarMissaoEvento,
  avancarTempoMissoesEvento,
  criarEstadoMissoesInicial,
  deveMostrarExclamacaoNpc,
  formatarResumoHudMissao,
  registrarAbateCriaturaMissao,
  registrarColetaItemPerdidoMissao,
  registrarEntregaMensagemOutraVilaMissao,
  registrarEstacaoConstruidaMissao,
  registrarVendaLojaMissao,
  resgatarRecompensaMissaoEvento,
  sanitizarEstadoMissoesEvento,
  type EstadoMissoesEvento,
} from './jogo/missoesEventoLogica';
import { Minimapa, type HandleMinimapa, type MarcadoresMinimapa } from './ui/Minimapa';
import {
  BIOMAS_SELECIONAVEIS,
  TelaInicial,
  type OpcaoBiomaInicial,
  type TelaMenu,
} from './ui/TelaInicial';

const CHAVE_SAVE_LIMPO = 'build_craft_save_v1';

const PREFIXOS_SEED = [
  'vale',
  'cordilheira',
  'horizonte',
  'lagoa',
  'canion',
  'serra',
  'neblina',
  'brisa',
  'recife',
  'floresta',
];

interface SaveLimpo {
  parametros: ParametrosGeracao;
  biomaId: string;
  biomaNome: string;
  posX: number;
  posZ: number;
  horaDia: number;
  /** Horas de jogo decorridas desde o início do mundo (usado na taxa de inimigos após o Dia 1). */
  horasDecorridas?: number;
  energia: number;
  atualizadoEm: number;
  forjas?: EstadoForjaDados[];
  nodosEsgotados?: string[];
  moitasRespawn?: Record<string, number>;
  recursosChaoColetados?: string[];
  fome?: number;
  sono?: number;
  celulasExploradas?: string[];
  marcadoresMapa?: MarcadorMapa[];
  missoesEvento?: EstadoMissoesEvento | null;
}

function sortearSeed(prefixo?: string): string {
  const base = prefixo || PREFIXOS_SEED[Math.floor(Math.random() * PREFIXOS_SEED.length)];
  const n = Math.floor(100 + Math.random() * 899);
  return `${base}-${n}`;
}

function carregarSaveLimpo(): SaveLimpo | null {
  try {
    const raw = window.localStorage.getItem(CHAVE_SAVE_LIMPO);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<SaveLimpo>;
    if (
      !data ||
      !data.parametros ||
      typeof data.parametros.seed !== 'string' ||
      typeof data.posX !== 'number' ||
      typeof data.posZ !== 'number'
    ) {
      return null;
    }
    return {
      parametros: { ...PARAMETROS_PADRAO, ...data.parametros },
      biomaId: typeof data.biomaId === 'string' ? data.biomaId : 'floresta_temperada',
      biomaNome: typeof data.biomaNome === 'string' ? data.biomaNome : 'Mundo Salvo',
      posX: data.posX,
      posZ: data.posZ,
      horaDia: typeof data.horaDia === 'number' ? data.horaDia : HORA_INICIAL_JOGO,
      horasDecorridas:
        typeof data.horasDecorridas === 'number' && Number.isFinite(data.horasDecorridas) && data.horasDecorridas >= 0
          ? data.horasDecorridas
          : undefined,
      energia: typeof data.energia === 'number' ? data.energia : 100,
      atualizadoEm: typeof data.atualizadoEm === 'number' ? data.atualizadoEm : Date.now(),
      forjas: Array.isArray(data.forjas) ? data.forjas : [],
      nodosEsgotados: Array.isArray(data.nodosEsgotados) ? data.nodosEsgotados : [],
      moitasRespawn: data.moitasRespawn && typeof data.moitasRespawn === 'object' ? data.moitasRespawn : {},
      recursosChaoColetados: Array.isArray(data.recursosChaoColetados) ? data.recursosChaoColetados : [],
      fome: typeof data.fome === 'number' ? data.fome : 100,
      sono: typeof data.sono === 'number' ? data.sono : 100,
      celulasExploradas: Array.isArray(data.celulasExploradas) ? data.celulasExploradas : [],
      marcadoresMapa: Array.isArray(data.marcadoresMapa) ? data.marcadoresMapa : [],
      missoesEvento: sanitizarEstadoMissoesEvento(data.missoesEvento),
    };
  } catch {
    return null;
  }
}

function gravarSaveLimpo(save: SaveLimpo): void {
  try {
    window.localStorage.setItem(CHAVE_SAVE_LIMPO, JSON.stringify(save));
  } catch {
    // ignora limite de storage
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EngineIlha | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const minimapRef = useRef<HandleMinimapa | null>(null);
  const reqIdRef = useRef(0);
  const carregarAposGeracaoRef = useRef<{
    tipo: 'novo' | 'save';
    params: ParametrosGeracao;
    bioma?: OpcaoBiomaInicial;
    save?: SaveLimpo;
  } | null>(null);

  const [tela, setTela] = useState<TelaMenu | 'jogando'>('titulo');
  const [sessao3DAtiva, setSessao3DAtiva] = useState(false);
  const [mapa, setMapa] = useState<ResultadoGeracaoWorker | null>(null);
  const [gerando, setGerando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [etapa, setEtapa] = useState('Preparando terreno...');
  const [erro, setErro] = useState<string | null>(null);
  const [diagnosticoWebGL, setDiagnosticoWebGL] = useState<DiagnosticoFalhaWebGL | null>(null);
  const [tentativaEngine, setTentativaEngine] = useState(0);
  const [contextoPerdido, setContextoPerdido] = useState(false);

  const [qualidade, setQualidade] = useState<QualidadeGrafica>('alta');
  const [raioRenderChunks, setRaioRenderChunks] = useState(PARAMETROS_PADRAO.raioRenderChunks ?? 10);
  const [hora, setHora] = useState(HORA_INICIAL_JOGO);
  const [cicloAutomatico, setCicloAutomatico] = useState(true);
  const [audioMudo, setAudioMudo] = useState(() => obterConfigAudio().mudo);
  const [energiaFP, setEnergiaFP] = useState(100);
  const [tensaoArco, setTensaoArco] = useState(0);
  const [vida, setVida] = useState<EstadoVida>(() => criarEstadoVidaInicial());
  const [inventario, setInventario] = useState<EstadoInventario>(() => criarEstadoInventarioInicial());
  const [bau, setBau] = useState<Array<SlotInventario | null>>(() => criarBauTesteInicial());
  const [bauAberto, setBauAberto] = useState(false);
  const [lojaVilaAberto, setLojaVilaAberto] = useState(false);
  const [dialogoMissaoAberto, setDialogoMissaoAberto] = useState(false);
  const [missoesEvento, setMissoesEvento] = useState<EstadoMissoesEvento | null>(null);
  const [inventarioAberto, setInventarioAberto] = useState(false);
  const [buffSopaRoxa, setBuffSopaRoxa] = useState<EstadoBuffSopaRoxa>(BUFF_SOPA_ROXA_INATIVO);
  const buffSopaAtivo = buffSopaRoxaAtivo(buffSopaRoxa);
  // Tocha Improvisada na mão esquerda (slot próprio, independente da arma da mão direita)
  const [tocha, setTocha] = useState<EstadoTocha>(TOCHA_INATIVA);
  const tochaRef = useRef<EstadoTocha>(tocha);
  tochaRef.current = tocha;
  const tochaAcesa = tochaIluminando(tocha);
  useEffect(() => {
    engineRef.current?.definirTochaMaoEsquerda(tochaAcesa);
  }, [tochaAcesa, sessao3DAtiva]);
  useEffect(() => {
    if (!tochaAcesa || tela !== 'jogando') return;
    const id = window.setInterval(() => {
      const r = avancarTocha(tochaRef.current, 0.25);
      tochaRef.current = r.estado;
      setTocha(r.estado);
      if (r.apagou) setAvisoHud('A Tocha Improvisada queimou até o fim e se apagou.');
      if (timerAvisoRef.current !== null) window.clearTimeout(timerAvisoRef.current);
      timerAvisoRef.current = window.setTimeout(() => {
        setAvisoHud(null);
        timerAvisoRef.current = null;
      }, 2400);
    }, 250);
    return () => window.clearInterval(id);
  }, [tochaAcesa, tela]);
  useEffect(() => {
    engineRef.current?.definirBuffSopaRoxa(buffSopaAtivo);
  }, [buffSopaAtivo, sessao3DAtiva]);
  useEffect(() => {
    if (!buffSopaAtivo || tela !== 'jogando') return;
    const id = window.setInterval(() => {
      setBuffSopaRoxa((b) => avancarBuffSopaRoxa(b, 0.25));
    }, 250);
    return () => window.clearInterval(id);
  }, [buffSopaAtivo, tela]);
  const [mapaExpandidoAberto, setMapaExpandidoAberto] = useState(false);
  const [celulasExploradas, setCelulasExploradas] = useState<Set<string>>(() => new Set());
  const [marcadoresMapa, setMarcadoresMapa] = useState<MarcadorMapa[]>([]);
  const [posJogadorMapa, setPosJogadorMapa] = useState<{ x: number; z: number; yaw: number }>({
    x: 0,
    z: 0,
    yaw: 0,
  });
  const [fornos, setFornos] = useState<Record<string, EstadoFornoDados>>({});
  const [fornoAbertoId, setFornoAbertoId] = useState<string | null>(null);
  const [forjas, setForjas] = useState<Record<string, EstadoForjaDados>>({});
  const [forjaAbertoId, setForjaAbertoId] = useState<string | null>(null);
  const [alvoMira, setAlvoMira] = useState<AlvoMiraFP>({ tipo: 'nenhum' });
  const [avisoHud, setAvisoHud] = useState<string | null>(null);
  const [modalDormirAberto, setModalDormirAberto] = useState(false);
  const [dormindo, setDormindo] = useState(false);
  const [fadeSono, setFadeSono] = useState(0);
  const [modoConstrucao, setModoConstrucao] = useState(false);
  const [infoConstrucao, setInfoConstrucao] = useState<{
    ativo: boolean;
    modo: 'parede' | 'plano' | 'escada';
    ancorado: boolean;
    altura: number;
    comprimento: number;
    custo: number;
  }>({
    ativo: false,
    modo: 'parede',
    ancorado: false,
    altura: 1,
    comprimento: 0,
    custo: 0,
  });
  const [flashDano, setFlashDano] = useState(false);
  const timerFlashRef = useRef<number | null>(null);
  const timerAvisoRef = useRef<number | null>(null);
  const rafSonoRef = useRef<number | null>(null);
  const contadorFornoRef = useRef(1);
  const contadorForjaRef = useRef(1);
  const [saveExistente, setSaveExistente] = useState<SaveLimpo | null>(null);
  const [biomaAtual, setBiomaAtual] = useState<{ id: string; nome: string }>({
    id: BIOMAS_SELECIONAVEIS[0].id,
    nome: BIOMAS_SELECIONAVEIS[0].nome,
  });

  const atributos = useMemo(
    () => calcularAtributosJogador(inventario, vida),
    [inventario, vida],
  );

  const mostrarAvisoHud = useCallback((msg: string) => {
    setAvisoHud(msg);
    if (timerAvisoRef.current !== null) {
      window.clearTimeout(timerAvisoRef.current);
    }
    timerAvisoRef.current = window.setTimeout(() => {
      setAvisoHud(null);
      timerAvisoRef.current = null;
    }, 2400);
  }, []);

  const ultimoParamsRef = useRef<ParametrosGeracao>({ ...PARAMETROS_PADRAO });
  const fallbackGeracaoRef = useRef<((params: ParametrosGeracao, idRequisicao: number) => void) | null>(null);
  const horaRef = useRef(hora);
  const energiaRef = useRef(energiaFP);
  const biomaAtualRef = useRef(biomaAtual);
  const mapaRef = useRef<ResultadoGeracaoWorker | null>(null);
  const atributosRef = useRef(atributos);
  const inventarioRef = useRef(inventario);
  const bauRef = useRef(bau);
  const bauAbertoRef = useRef(bauAberto);
  const lojaVilaAbertoRef = useRef(lojaVilaAberto);
  const dialogoMissaoAbertoRef = useRef(dialogoMissaoAberto);
  const missoesEventoRef = useRef<EstadoMissoesEvento | null>(missoesEvento);
  const inventarioAbertoRef = useRef(inventarioAberto);
  const fornosRef = useRef(fornos);
  const fornoAbertoIdRef = useRef(fornoAbertoId);
  const forjasRef = useRef(forjas);
  const forjaAbertoIdRef = useRef(forjaAbertoId);
  const modalDormirRef = useRef(modalDormirAberto);
  const mapaExpandidoRef = useRef(mapaExpandidoAberto);
  const celulasExploradasRef = useRef(celulasExploradas);
  const marcadoresMapaRef = useRef(marcadoresMapa);
  const dormindoRef = useRef(dormindo);
  const vidaMortaRef = useRef(vida.morto);
  const modoConstrucaoRef = useRef(modoConstrucao);
  const infoConstrucaoRef = useRef(infoConstrucao);
  const telaRef = useRef(tela);
  const qualidadeRef = useRef(qualidade);
  const raioRenderChunksRef = useRef(raioRenderChunks);
  const cicloAutomaticoRef = useRef(cicloAutomatico);
  const ambienteAudioRef = useRef<{ biomaId: string; ehAgua: boolean; intensidadeChuva: number }>({
    biomaId: BIOMAS_SELECIONAVEIS[0].id,
    ehAgua: false,
    intensidadeChuva: 0,
  });
  const periodoChuvaRef = useRef(-1);

  useEffect(() => { horaRef.current = hora; }, [hora]);
  useEffect(() => { energiaRef.current = energiaFP; }, [energiaFP]);
  useEffect(() => { biomaAtualRef.current = biomaAtual; }, [biomaAtual]);
  useEffect(() => { mapaRef.current = mapa; }, [mapa]);
  useEffect(() => { atributosRef.current = atributos; }, [atributos]);
  useEffect(() => {
    inventarioRef.current = inventario;
    const maxEfetiva = calcularEnergiaMaximaSobrevivencia({ fome: inventario.fome, sono: inventario.sono });
    const travada = energiaTravadaPorSobrevivencia({ fome: inventario.fome, sono: inventario.sono });
    engineRef.current?.definirEnergiaMax(maxEfetiva);
    engineRef.current?.definirEnergiaTravadaSobrevivencia(travada);
    if (travada) {
      setEnergiaFP(0);
    } else {
      setEnergiaFP((atual) => Math.min(atual, maxEfetiva));
    }
  }, [inventario]);
  useEffect(() => { bauRef.current = bau; }, [bau]);
  useEffect(() => { bauAbertoRef.current = bauAberto; }, [bauAberto]);
  useEffect(() => { lojaVilaAbertoRef.current = lojaVilaAberto; }, [lojaVilaAberto]);
  useEffect(() => { dialogoMissaoAbertoRef.current = dialogoMissaoAberto; }, [dialogoMissaoAberto]);
  useEffect(() => { missoesEventoRef.current = missoesEvento; }, [missoesEvento]);

  // Sincroniza '!' amarelo do NPC, área laranja no mapa, item perdido e segunda vila com a engine 3D
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !missoesEvento) return;
    engine.definirExclamacaoMissao(deveMostrarExclamacaoNpc(missoesEvento, inventario));
    engine.sincronizarAlvoMissaoEvento(
      missoesEvento.missao,
      missoesEvento.status,
      missoesEvento.outraVila,
    );
  }, [missoesEvento, inventario]);
  useEffect(() => { inventarioAbertoRef.current = inventarioAberto; }, [inventarioAberto]);
  useEffect(() => { fornosRef.current = fornos; }, [fornos]);
  useEffect(() => { fornoAbertoIdRef.current = fornoAbertoId; }, [fornoAbertoId]);
  useEffect(() => { forjasRef.current = forjas; }, [forjas]);
  useEffect(() => { forjaAbertoIdRef.current = forjaAbertoId; }, [forjaAbertoId]);
  useEffect(() => { modalDormirRef.current = modalDormirAberto; }, [modalDormirAberto]);
  useEffect(() => { mapaExpandidoRef.current = mapaExpandidoAberto; }, [mapaExpandidoAberto]);
  useEffect(() => { celulasExploradasRef.current = celulasExploradas; }, [celulasExploradas]);
  useEffect(() => { marcadoresMapaRef.current = marcadoresMapa; }, [marcadoresMapa]);
  useEffect(() => { dormindoRef.current = dormindo; }, [dormindo]);
  useEffect(() => { vidaMortaRef.current = vida.morto; }, [vida.morto]);
  useEffect(() => { modoConstrucaoRef.current = modoConstrucao; }, [modoConstrucao]);
  useEffect(() => { infoConstrucaoRef.current = infoConstrucao; }, [infoConstrucao]);
  useEffect(() => { qualidadeRef.current = qualidade; }, [qualidade]);
  useEffect(() => { raioRenderChunksRef.current = raioRenderChunks; }, [raioRenderChunks]);
  useEffect(() => { cicloAutomaticoRef.current = cicloAutomatico; }, [cicloAutomatico]);
  useEffect(() => {
    telaRef.current = tela;
    sistemaTrilha.atualizarContexto({
      emJogo: tela === 'jogando',
      biomaId: ambienteAudioRef.current.biomaId,
      hora: horaRef.current,
      intensidadeChuva: ambienteAudioRef.current.intensidadeChuva,
      ehAgua: ambienteAudioRef.current.ehAgua,
    });
  }, [tela]);

  // Inicializa trilha sonora por bioma, SFX globais de botão e sincronia do estado mudo
  useEffect(() => {
    sistemaTrilha.iniciar();
    const pararSfx = iniciarSfxGlobalUi();
    const unsubAudio = inscreverConfigAudio((cfg) => setAudioMudo(cfg.mudo));
    return () => {
      unsubAudio();
      pararSfx();
      sistemaTrilha.dispose();
    };
  }, []);

  // Sincroniza zonas de chuva quando o período de 12h avança no mapa ativo
  useEffect(() => {
    if (tela !== 'jogando' || !mapa || !engineRef.current) return;
    const periodo = Math.floor(Math.max(0, hora) / 12);
    if (periodo === periodoChuvaRef.current) return;
    periodoChuvaRef.current = periodo;
    engineRef.current.definirZonasChuva(calcularZonasChuva(mapa, hora));
  }, [tela, mapa, hora]);

  // Lê o save limpo da sessão anterior
  useEffect(() => {
    setSaveExistente(carregarSaveLimpo());
  }, []);

  const solicitarGeracao = useCallback((params: ParametrosGeracao) => {
    ultimoParamsRef.current = params;
    reqIdRef.current += 1;
    const idRequisicao = reqIdRef.current;
    setGerando(true);
    setProgresso(0.05);
    setEtapa('Gerando bioma e relevo...');
    setErro(null);
    const worker = workerRef.current;
    if (worker) {
      try {
        worker.postMessage({ tipo: 'gerar', idRequisicao, parametros: params });
        return;
      } catch {
        workerRef.current = null;
      }
    }
    fallbackGeracaoRef.current?.(params, idRequisicao);
  }, []);

  // Inicializa engine Three.js + Web Worker sob demanda (apenas ao criar ou carregar mundo)
  useEffect(() => {
    if (!sessao3DAtiva) return;
    const mount = mountRef.current;
    if (!mount) return;

    let timerFallback: number | null = null;
    let worker: Worker | null = null;
    try {
      worker = new GeradorMundoWorker();
    } catch {
      worker = null;
    }
    workerRef.current = worker;

    setErro(null);
    setDiagnosticoWebGL(null);
    setContextoPerdido(false);

    let engine: EngineIlha;
    try {
      engine = new EngineIlha(mount, {
        onHoverTile: () => {},
        onCliqueTile: () => {},
        onTelemetria: () => {},
        onCantosMinimap: (cantos) => {
          minimapRef.current?.atualizarCantos(cantos);
        },
        onViewportMinimap: (vp) => {
          minimapRef.current?.atualizarViewportMundo(vp);
          setPosJogadorMapa((prev) => {
            if (
              Math.abs(prev.x - vp.mundoX) < 0.25 &&
              Math.abs(prev.z - vp.mundoZ) < 0.25 &&
              Math.abs(prev.yaw - (0)) < 0.08
            ) {
              return prev;
            }
            return { x: vp.mundoX, z: vp.mundoZ, yaw: 0 };
          });
          if (telaRef.current === 'jogando') {
            const mudou = revelarAreaExplorada(celulasExploradasRef.current, vp.mundoX, vp.mundoZ);
            if (mudou) {
              setCelulasExploradas(new Set(celulasExploradasRef.current));
            }
          }
        },
        onContextoPerdido: (perdido) => setContextoPerdido(perdido),
        onHoraAuto: (h) => {
          const horaAnterior = horaRef.current;
          horaRef.current = h;
          setHora(h);
          if (telaRef.current === 'jogando' && !dormindoRef.current && !vidaMortaRef.current) {
            let deltaHoras = h - horaAnterior;
            if (deltaHoras < -12) deltaHoras += 24;
            if (deltaHoras > 0 && deltaHoras < 2) {
              setInventario((prev) => {
                const prox = avancarSobrevivencia(
                  { fome: prev.fome, sono: prev.sono },
                  deltaHoras,
                );
                if (prox.fome === prev.fome && prox.sono === prev.sono) return prev;
                return { ...prev, fome: prox.fome, sono: prox.sono };
              });
              const atualM = missoesEventoRef.current;
              const mAtual = mapaRef.current;
              const vPos = engineRef.current?.obterPosicaoVilaMundo();
              if (atualM && mAtual && vPos) {
                const av = avancarTempoMissoesEvento(
                  atualM,
                  horaAnterior,
                  deltaHoras,
                  mAtual.parametros.seed,
                  vPos.mundoX,
                  vPos.mundoZ,
                  mAtual.parametros,
                );
                if (av.estado !== atualM) {
                  missoesEventoRef.current = av.estado;
                  setMissoesEvento(av.estado);
                  if (av.novoDia && av.estado.status === 'disponivel' && av.estado.missao) {
                    mostrarAvisoHud('Dia ' + av.estado.diaAtual + ': nova Missão de Evento disponível na vila!');
                  }
                }
              }
            }
          }
          sistemaTrilha.atualizarContexto({
            emJogo: telaRef.current === 'jogando',
            biomaId: ambienteAudioRef.current.biomaId,
            hora: h,
            intensidadeChuva: ambienteAudioRef.current.intensidadeChuva,
            ehAgua: ambienteAudioRef.current.ehAgua,
          });
        },
        onDanoJogador: (dano, fonte) => {
          const protecao = atributosRef.current.protecao;
          const danoMitigado = Math.max(1, dano - Math.floor(protecao * 0.5));
          setVida((atual) => {
            if (atual.morto) return atual;
            return aplicarDanoVida(atual, danoMitigado, fonte);
          });
          setFlashDano(true);
          if (timerFlashRef.current !== null) {
            window.clearTimeout(timerFlashRef.current);
          }
          timerFlashRef.current = window.setTimeout(() => {
            setFlashDano(false);
            timerFlashRef.current = null;
          }, 300);
        },
        onQuedaComDano: (alturaTiles, dano, zeraEnergia) => {
          if (vidaMortaRef.current) return;
          tocarSfxUi('drop');
          const tilesTxt = Math.round(alturaTiles);
          if (dano > 0) {
            const protecao = atributosRef.current.protecao;
            const danoFinal = Math.max(1, dano - Math.floor(protecao * 0.25));
            setVida((atual) => (atual.morto ? atual : aplicarDanoVida(atual, danoFinal, 'Queda')));
            setFlashDano(true);
            if (timerFlashRef.current !== null) window.clearTimeout(timerFlashRef.current);
            timerFlashRef.current = window.setTimeout(() => {
              setFlashDano(false);
              timerFlashRef.current = null;
            }, 300);
            mostrarAvisoHud(`Queda de ${tilesTxt} tiles! -${danoFinal} vida${zeraEnergia ? ' e energia zerada' : ''}`);
          } else if (zeraEnergia) {
            mostrarAvisoHud(`Aterrissagem pesada (${tilesTxt} tiles)! Energia zerada`);
          }
        },
        onInteragirSacoDormir: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            vidaMortaRef.current
          ) {
            return;
          }
          setModalDormirAberto(true);
        },
        onInteragirLojaVila: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return;
          }
          if (ehNoiteVila(horaRef.current)) {
            mostrarAvisoHud('A Loja está fechada à noite — o vendedor está dormindo!');
            tocarSfxUi('denied');
            return;
          }
          tocarSfxUi('menu_open');
          setLojaVilaAberto(true);
        },
        onInteragirNpcMissaoEvento: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            lojaVilaAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return;
          }
          if (ehNoiteVila(horaRef.current)) {
            mostrarAvisoHud('O aldeão está descansando — volte falar com ele de dia!');
            tocarSfxUi('denied');
            return;
          }
          tocarSfxUi('menu_open');
          setDialogoMissaoAberto(true);
        },
        onInteragirNpcOutraVila: () => {
          const atualM = missoesEventoRef.current;
          if (atualM && atualM.status === 'ativa' && atualM.missao?.tipo === 'mensagem_outra_vila') {
            const prox = registrarEntregaMensagemOutraVilaMissao(atualM);
            missoesEventoRef.current = prox;
            setMissoesEvento(prox);
            tocarSfxUi('confirm');
            mostrarAvisoHud('Mensagem entregue! Volte ao aldeão da sua vila para receber as moedas.');
          } else {
            tocarSfxUi('menu_open');
            mostrarAvisoHud('Aldeão da vila vizinha: “Seja bem-vindo à nossa vila!”');
          }
        },
        onColetarItemPerdidoMissao: () => {
          const atualM = missoesEventoRef.current;
          if (atualM && atualM.status === 'ativa' && atualM.missao?.tipo === 'item_perdido') {
            const nomeItem = atualM.missao.nomeItemPerdido ?? 'Item Perdido';
            const prox = registrarColetaItemPerdidoMissao(atualM);
            missoesEventoRef.current = prox;
            setMissoesEvento(prox);
            tocarSfxUi('confirm');
            mostrarAvisoHud(nomeItem + ' recuperado! Volte ao aldeão da vila para devolver.');
          }
        },
        onInteragirBau: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            modalDormirRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            vidaMortaRef.current
          ) {
            return;
          }
          setBauAberto(true);
        },
        onInteragirForja: (forjaId) => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return;
          }
          if (!forjasRef.current[forjaId]) return;
          setForjaAbertoId(forjaId);
        },
        onColetarDropsNodo: (drops) => {
          let inv = inventarioRef.current;
          const partes: string[] = [];
          for (const d of drops) {
            const add = adicionarItemNaMochila(inv, d.itemId, d.quantidade);
            if (add.adicionados > 0) {
              inv = add.inv;
              partes.push(`+${add.adicionados} ${CATALOGO_ITENS[d.itemId].nome}`);
            }
          }
          if (partes.length > 0) {
            tocarSfxUi('gather');
            inventarioRef.current = inv;
            setInventario(inv);
            mostrarAvisoHud(partes.join(' · '));
          } else {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila cheia');
          }
        },
        onAvisoColeta: (mensagem) => {
          tocarSfxUi('denied');
          mostrarAvisoHud(mensagem);
        },
        onInteragirForno: (fornoId) => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return;
          }
          if (!fornosRef.current[fornoId]) return;
          setFornoAbertoId(fornoId);
        },
        onColetarTerra: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return;
          }
          const add = adicionarItemNaMochila(inventarioRef.current, 'terra_seca', 1);
          if (add.adicionados <= 0) {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila cheia');
            return;
          }
          tocarSfxUi('gather');
          inventarioRef.current = add.inv;
          setInventario(add.inv);
          mostrarAvisoHud('+1 un. Terra seca');
        },
        onColetarGrama: () => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return false;
          }
          let inv = inventarioRef.current;
          const coletados: string[] = [];

          const addFibra = adicionarItemNaMochila(inv, 'fibra_grama', 1);
          if (addFibra.adicionados > 0) {
            inv = addFibra.inv;
            coletados.push('+1 un. Fibra de grama');
          }
          if (Math.random() < 0.35) {
            const addSem = adicionarItemNaMochila(inv, 'semente', 1);
            if (addSem.adicionados > 0) {
              inv = addSem.inv;
              coletados.push('+Sementes');
            }
          }
          if (Math.random() < 0.22) {
            const addMuda = adicionarItemNaMochila(inv, 'muda_arvore', 1);
            if (addMuda.adicionados > 0) {
              inv = addMuda.inv;
              coletados.push('+Muda de árvore');
            }
          }

          if (coletados.length === 0) {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila cheia');
            return false;
          }
          tocarSfxUi('gather');
          inventarioRef.current = inv;
          setInventario(inv);
          mostrarAvisoHud(coletados.join(' · '));
          return true;
        },
        onColetarRecursoChao: (subtipo) => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return false;
          }
          const add = adicionarItemNaMochila(inventarioRef.current, subtipo, 1);
          if (add.adicionados <= 0) {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila cheia');
            return false;
          }
          tocarSfxUi('gather');
          inventarioRef.current = add.inv;
          setInventario(add.inv);
          mostrarAvisoHud(
            subtipo === 'pedra' ? '+1 un. Pedra' : '+1 un. Madeira',
          );
          return true;
        },
        onColetarDrop: (itemId, quantidade) => {
          if (
            dormindoRef.current ||
            inventarioAbertoRef.current ||
            bauAbertoRef.current ||
            fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
            modalDormirRef.current ||
            vidaMortaRef.current
          ) {
            return false;
          }
          const def = CATALOGO_ITENS[itemId];
          const pesoAtual = calcularPesoTotal(inventarioRef.current);
          const pesoDrop = def.peso * quantidade;
          if (pesoAtual + pesoDrop > CARGA_MAX_PADRAO + 1e-4) {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila pesada demais');
            return false;
          }
          const add = adicionarItemNaMochila(inventarioRef.current, itemId, quantidade);
          if (add.adicionados < quantidade) {
            tocarSfxUi('denied');
            mostrarAvisoHud('Mochila cheia');
            return false;
          }
          tocarSfxUi('gather');
          inventarioRef.current = add.inv;
          setInventario(add.inv);
          mostrarAvisoHud(`+${quantidade} ${def.nome}`);
          return true;
        },
        onAcertoCriatura: (resultados) => {
          if (resultados.length === 0) return;
          const abates = resultados.filter((r) => r.morreu);
          const abate = abates[0];
          if (abate) {
            tocarSfxUi('drop');
            mostrarAvisoHud(`${abate.nome} derrotado!`);
            const atualM = missoesEventoRef.current;
            const eng = engineRef.current;
            if (atualM && eng && atualM.status === 'ativa') {
              let proxM = atualM;
              for (let k = 0; k < abates.length; k++) {
                const ab = abates[k];
                const posM = eng.cenaParaMundo(ab.x, ab.z);
                proxM = registrarAbateCriaturaMissao(proxM, ab.tipo, posM.mundoX, posM.mundoZ);
              }
              if (proxM !== atualM) {
                missoesEventoRef.current = proxM;
                setMissoesEvento(proxM);
                if (proxM.status === 'pronta_entrega') {
                  mostrarAvisoHud('Missão concluída! Volte ao aldeão da vila para receber suas moedas.');
                }
              }
            }
          } else {
            const primeiro = resultados[0];
            tocarSfxUi('pebble');
            mostrarAvisoHud(`-${primeiro.dano} (${primeiro.nome})`);
          }
        },
        onAlvoMiraChange: (alvo) => {
          setAlvoMira(alvo);
        },
        onVerificarDisponivelConstrucao: (tipo, qtdBlocos) => {
          // Nenhum bloco é infinito: todo item de construção consome do inventário.
          return contarItemNaMochila(inventarioRef.current, tipo) >= qtdBlocos;
        },
        onConfirmarConstrucao: (tipo, qtdBlocos) => {
          const disponivel = contarItemNaMochila(inventarioRef.current, tipo);
          const res = removerItemDaMochila(inventarioRef.current, tipo, qtdBlocos);
          if (!res.ok) {
            tocarSfxUi('denied');
            mostrarAvisoHud(
              `${CATALOGO_ITENS[tipo].nome}: precisa de ${qtdBlocos}, você tem ${disponivel}`,
            );
            return false;
          }
          tocarSfxUi('craft');
          const limpo = limparAtalhosConstrucaoSemEstoque(res.inv);
          inventarioRef.current = limpo;
          setInventario(limpo);
          mostrarAvisoHud(`-${qtdBlocos} ${CATALOGO_ITENS[tipo].nome}`);
          sincronizarItemModoConstrucao(limpo);
          return true;
        },
        onColocarEstacaoConstrucao: (tipo, pos) => {
          const engine = engineRef.current;
          if (!engine) return false;
          if (contarItemNaMochila(inventarioRef.current, tipo) < 1) {
            tocarSfxUi('denied');
            mostrarAvisoHud(`Você não tem ${CATALOGO_ITENS[tipo].nome} na mochila`);
            return false;
          }
          let id: string;
          if (tipo === 'forno_tijolos') {
            id = `forno_${contadorFornoRef.current}`;
            contadorFornoRef.current += 1;
            engine.colocarEstacaoEm(tipo, id, pos.x, pos.y, pos.z, pos.yaw);
            const proximoFornos = {
              ...fornosRef.current,
              [id]: { id, filaRestante: 0, progressoMs: 0, prontos: 0 },
            };
            fornosRef.current = proximoFornos;
            setFornos(proximoFornos);
          } else {
            id = `forja_${contadorForjaRef.current}`;
            contadorForjaRef.current += 1;
            engine.colocarEstacaoEm(tipo, id, pos.x, pos.y, pos.z, pos.yaw);
            const novaForja: EstadoForjaDados = { id, tipo, x: pos.x, y: pos.y, z: pos.z, yaw: pos.yaw };
            setForjas((prev) => {
              const next = { ...prev, [id]: novaForja };
              forjasRef.current = next;
              return next;
            });
          }
          const rem = removerItemDaMochila(inventarioRef.current, tipo, 1);
          const limpo = limparAtalhosConstrucaoSemEstoque(rem.ok ? rem.inv : inventarioRef.current);
          inventarioRef.current = limpo;
          setInventario(limpo);
          tocarSfxUi('craft');
          mostrarAvisoHud(`${CATALOGO_ITENS[tipo].nome} posicionada! (-1)`);
          sincronizarItemModoConstrucao(limpo);
          {
            const atualM = missoesEventoRef.current;
            const vPos = engine.obterPosicaoVilaMundo();
            if (atualM && vPos && atualM.status === 'ativa') {
              const posMundo = engine.cenaParaMundo(pos.x, pos.z);
              const proxM = registrarEstacaoConstruidaMissao(
                atualM,
                tipo,
                posMundo.mundoX,
                posMundo.mundoZ,
                vPos.mundoX,
                vPos.mundoZ,
              );
              if (proxM !== atualM) {
                missoesEventoRef.current = proxM;
                setMissoesEvento(proxM);
                if (proxM.status === 'pronta_entrega') {
                  mostrarAvisoHud('Estação construída para a vila! Volte ao aldeão para receber suas moedas.');
                }
              }
            }
          }
          return true;
        },
        onAtaqueArma: () => {
          setInventario((prev) => desgastarArmaAtiva(prev, 1));
        },
        onVerificarFlecha: () => contarItemNaMochila(inventarioRef.current, 'flecha') > 0,
        onConsumirFlecha: () => {
          const rem = removerItemDaMochila(inventarioRef.current, 'flecha', 1);
          if (!rem.ok) return false;
          inventarioRef.current = rem.inv;
          setInventario(rem.inv);
          return true;
        },
        onTensaoArcoChange: (t) => setTensaoArco(t),
        onBotaoDireito: () => {
          if (dormindoRef.current || vidaMortaRef.current) return;
          if (forjaAbertoIdRef.current !== null) {
            setForjaAbertoId(null);
            return;
          }
          if (fornoAbertoIdRef.current !== null) {
            setFornoAbertoId(null);
            return;
          }
          if (bauAbertoRef.current) {
            setBauAberto(false);
            return;
          }
          if (modalDormirRef.current) {
            setModalDormirAberto(false);
            return;
          }
          if (modoConstrucaoRef.current && infoConstrucaoRef.current.ancorado) {
            engineRef.current?.cancelarSelecaoConstrucao();
            return;
          }
          setInventarioAberto((aberto) => !aberto);
        },
        onEstadoConstrucao: (info) => {
          setInfoConstrucao(info);
          setModoConstrucao(info.ativo);
        },
        onAmbienteAudio: (info) => {
          ambienteAudioRef.current = info;
          sistemaTrilha.atualizarContexto({
            emJogo: telaRef.current === 'jogando',
            biomaId: info.biomaId,
            hora: horaRef.current,
            intensidadeChuva: info.intensidadeChuva,
            ehAgua: info.ehAgua,
          });
        },
        onAtingirLimiteMundo: () => mostrarAvisoHud('Você chegou ao limite do oceano'),
      });
    } catch (err) {
      worker?.terminate();
      workerRef.current = null;
      setGerando(false);
      if (err instanceof ErroInicializacaoWebGL) {
        setDiagnosticoWebGL(err.diagnostico);
        setErro(err.diagnostico.titulo);
      } else {
        console.error('[EngineIlha init]', err);
        setErro(
          err instanceof Error
            ? `Falha ao iniciar o motor 3D: ${err.message}`
            : 'Falha inesperada ao iniciar o motor 3D.',
        );
      }
      return;
    }
    engineRef.current = engine;
    engine.definirModo(ModoVisualizacao.TilesFinais);
    engine.definirMargemEsquerda(0);
    engine.definirQualidade(qualidadeRef.current);
    engine.definirCicloAutomatico(cicloAutomaticoRef.current);
    engine.definirParametrosStreaming(raioRenderChunksRef.current, PARAMETROS_PADRAO.uploadsPorFrame ?? 2);
    engine.definirArmaEquipada(obterArmaAtiva(inventarioRef.current).itemId);
    engine.definirEnergiaMax(atributosRef.current.estaminaMax);
    engine.definirJogadorMorto(vidaMortaRef.current);
    engine.definirBauAberto(bauAbertoRef.current);
    engine.definirBloqueadoInput(
      inventarioAbertoRef.current ||
        bauAbertoRef.current ||
        fornoAbertoIdRef.current !== null ||
            forjaAbertoIdRef.current !== null ||
        modalDormirRef.current ||
        dormindoRef.current ||
        vidaMortaRef.current,
    );

    engine.definirCallbacksPrimeiraPessoa({
      onTentarCruzarTile: () => true,
      onObterInfoTerreno: () => ({
        naAgua: false,
        naPonte: false,
        naJangada: false,
        lentoFloresta: false,
        lentoSubida: false,
      }),
      onPointerLockChange: () => {},
      onEnergiaChange: (energia) => setEnergiaFP(energia),
    });

    const aplicarResultado = (res: ResultadoGeracaoWorker) => {
      setMapa(res);
      mapaRef.current = res;
      engine.carregarMapa(res, true);
      engine.definirModo(ModoVisualizacao.TilesFinais);
      periodoChuvaRef.current = -1;
      engine.definirZonasChuva([]);
      setGerando(false);
      setProgresso(1);
      setErro(null);

      const pendente = carregarAposGeracaoRef.current;
      carregarAposGeracaoRef.current = null;
      if (!pendente) return;

      if (pendente.tipo === 'save' && pendente.save) {
        const s = pendente.save;
        setBiomaAtual({ id: s.biomaId, nome: s.biomaNome });
        setHora(s.horaDia);
        horaRef.current = s.horaDia;
        engine.definirHora(s.horaDia);
        // Saves antigos não guardam o tempo decorrido: estima pelas horas desde o início (05:00).
        engine.definirHorasDecorridasMundo(
          s.horasDecorridas ?? Math.max(0, s.horaDia - HORA_INICIAL_JOGO),
        );
        setEnergiaFP(s.energia);
        setVida(criarEstadoVidaInicial());
        setFornos({});
        fornosRef.current = {};
        setFornoAbertoId(null);
        const mapaForjas: Record<string, EstadoForjaDados> = {};
        if (Array.isArray(s.forjas)) {
          for (const fj of s.forjas) {
            mapaForjas[fj.id] = fj;
            engine.restaurarForja(fj.id, fj.tipo, fj.x, fj.y, fj.z, fj.yaw);
          }
          contadorForjaRef.current = s.forjas.length + 1;
        }
        setForjas(mapaForjas);
        forjasRef.current = mapaForjas;
        setForjaAbertoId(null);
        engine.importarEstadoColeta({
          nodosEsgotados: s.nodosEsgotados,
          moitasRespawn: s.moitasRespawn,
          recursosChaoColetados: s.recursosChaoColetados,
        });
        setAlvoMira({ tipo: 'nenhum' });
        setInventarioAberto(false);
        setModalDormirAberto(false);
        setDormindo(false);
        setFadeSono(0);
        setModoConstrucao(false);
        engine.definirModoConstrucao(false);
        engine.definirEstadoSonoAnim(0);
        setInventario((prev) => ({
          ...prev,
          fome: typeof s.fome === 'number' ? s.fome : 100,
          sono: typeof s.sono === 'number' ? s.sono : 100,
        }));
        const celulasSave = new Set<string>(s.celulasExploradas ?? []);
        revelarAreaExplorada(celulasSave, s.posX, s.posZ);
        celulasExploradasRef.current = celulasSave;
        setCelulasExploradas(new Set(celulasSave));
        setMarcadoresMapa(s.marcadoresMapa ?? []);
        setMapaExpandidoAberto(false);
        setTela('jogando');
        engine.definirModoJogo(true);
        engine.sincronizarPosicaoPrimeiraPessoa(s.posX, s.posZ);
        {
          const vPos = engine.obterPosicaoVilaMundo() ?? { mundoX: s.posX, mundoZ: s.posZ };
          const estM =
            s.missoesEvento ??
            criarEstadoMissoesInicial(res.parametros.seed, vPos.mundoX, vPos.mundoZ, res.parametros);
          missoesEventoRef.current = estM;
          setMissoesEvento(estM);
          setDialogoMissaoAberto(false);
        }
        engine.cameraCtrl.irParaTile(s.posX, s.posZ, true, 1.3);
        window.requestAnimationFrame(() => engine.solicitarPointerLock());
      } else if (pendente.tipo === 'novo') {
        const bioma = pendente.bioma;
        const mundo = escolherSpawnJogador(res, bioma?.indice);
        const infoBioma = bioma
          ? { id: bioma.id, nome: bioma.nome }
          : { id: 'floresta_temperada', nome: 'Novo Mundo' };
        setBiomaAtual(infoBioma);
        setHora(HORA_INICIAL_JOGO);
        horaRef.current = HORA_INICIAL_JOGO;
        engine.definirHora(HORA_INICIAL_JOGO);
        engine.definirHorasDecorridasMundo(0);
        setEnergiaFP(100);
        setVida(criarEstadoVidaInicial());
        setInventario(criarEstadoInventarioInicial());
        setBau(criarBauTesteInicial());
        setFornos({});
        fornosRef.current = {};
        setFornoAbertoId(null);
        setForjas({});
        forjasRef.current = {};
        setForjaAbertoId(null);
        setAlvoMira({ tipo: 'nenhum' });
        setBauAberto(false);
        setInventarioAberto(false);
        setModalDormirAberto(false);
        setDormindo(false);
        setFadeSono(0);
        setModoConstrucao(false);
        engine.definirModoConstrucao(false);
        engine.definirEstadoSonoAnim(0);
        setInventario((prev) => ({ ...prev, fome: 100, sono: 100 }));
        const celulasNovas = new Set<string>();
        revelarAreaExplorada(celulasNovas, mundo.spawn.x, mundo.spawn.y);
        celulasExploradasRef.current = celulasNovas;
        setCelulasExploradas(new Set(celulasNovas));
        setMarcadoresMapa([]);
        setMapaExpandidoAberto(false);
        setTela('jogando');
        engine.definirModoJogo(true);
        engine.sincronizarPosicaoPrimeiraPessoa(mundo.spawn.x, mundo.spawn.y);
        {
          const vPos = engine.obterPosicaoVilaMundo() ?? { mundoX: mundo.spawn.x, mundoZ: mundo.spawn.y };
          const estM = criarEstadoMissoesInicial(
            res.parametros.seed,
            vPos.mundoX,
            vPos.mundoZ,
            res.parametros,
          );
          missoesEventoRef.current = estM;
          setMissoesEvento(estM);
          setDialogoMissaoAberto(false);
        }
        engine.cameraCtrl.irParaTile(mundo.spawn.x, mundo.spawn.y, true, 1.3);
        window.requestAnimationFrame(() => engine.solicitarPointerLock());

        const novoSave: SaveLimpo = {
          parametros: res.parametros,
          biomaId: infoBioma.id,
          biomaNome: infoBioma.nome,
          posX: mundo.spawn.x,
          posZ: mundo.spawn.y,
          horaDia: HORA_INICIAL_JOGO,
          energia: 100,
          atualizadoEm: Date.now(),
        };
        gravarSaveLimpo(novoSave);
        setSaveExistente(novoSave);
      }
    };

    const executarFallback = (params: ParametrosGeracao, idRequisicao: number) => {
      if (timerFallback !== null) {
        window.clearTimeout(timerFallback);
      }
      timerFallback = window.setTimeout(() => {
        timerFallback = null;
        if (idRequisicao !== reqIdRef.current || !engineRef.current) return;
        try {
          const res = gerarIlhaCompleta(params, (fracao, etapaAtual) => {
            if (idRequisicao === reqIdRef.current) {
              setProgresso(fracao);
              setEtapa(etapaAtual);
            }
          });
          if (idRequisicao === reqIdRef.current) {
            aplicarResultado(res);
          }
        } catch (err) {
          if (idRequisicao === reqIdRef.current) {
            setGerando(false);
            setErro(err instanceof Error ? err.message : 'Falha ao gerar o mundo.');
          }
        }
      }, 0);
    };
    fallbackGeracaoRef.current = executarFallback;

    if (worker) {
      worker.onmessage = (ev: MessageEvent<MensagemDoWorker>) => {
        const msg = ev.data;
        if (msg.idRequisicao !== reqIdRef.current) return;
        if (msg.tipo === 'progresso') {
          setProgresso(msg.fracao);
          setEtapa(msg.etapa);
        } else if (msg.tipo === 'erro') {
          setGerando(false);
          setErro(msg.mensagem);
        } else if (msg.tipo === 'concluido') {
          aplicarResultado(msg.resultado);
        }
      };

      worker.onerror = (e) => {
        e.preventDefault();
        if (!workerRef.current || workerRef.current !== worker) return;
        try {
          worker.terminate();
        } catch {
          // ignora erro ao encerrar worker
        }
        workerRef.current = null;
        executarFallback(ultimoParamsRef.current, reqIdRef.current);
      };
    }

    // Dispara imediatamente a geração solicitada ao clicar em um bioma ou carregar save
    const pendenteInicial = carregarAposGeracaoRef.current;
    if (pendenteInicial) {
      solicitarGeracao(pendenteInicial.params);
    }

    return () => {
      reqIdRef.current += 1;
      if (timerFallback !== null) {
        window.clearTimeout(timerFallback);
        timerFallback = null;
      }
      if (timerFlashRef.current !== null) {
        window.clearTimeout(timerFlashRef.current);
        timerFlashRef.current = null;
      }
      if (timerAvisoRef.current !== null) {
        window.clearTimeout(timerAvisoRef.current);
        timerAvisoRef.current = null;
      }
      if (rafSonoRef.current !== null) {
        window.cancelAnimationFrame(rafSonoRef.current);
        rafSonoRef.current = null;
      }
      fallbackGeracaoRef.current = null;
      workerRef.current?.terminate();
      workerRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [sessao3DAtiva, tentativaEngine, mostrarAvisoHud, solicitarGeracao]);

  // Regenera +1 pixel a cada 4 s em corações vivos danificados (1..9), após 6 s sem levar dano
  useEffect(() => {
    if (tela !== 'jogando' || vida.morto) return;
    const id = window.setInterval(() => {
      setVida((atual) => regenerarVidaSegundo(atual));
    }, 1000);
    return () => window.clearInterval(id);
  }, [tela, vida.morto]);

  // Avança a queima dos fornos ativos (3 segundos por tijolo de argila)
  useEffect(() => {
    if (tela !== 'jogando') return;
    let ultimo = performance.now();
    const id = window.setInterval(() => {
      const agora = performance.now();
      const dt = Math.min(500, Math.max(0, agora - ultimo));
      ultimo = agora;

      const atual = fornosRef.current;
      const ids = Object.keys(atual);
      let mudou = false;
      const proximo: Record<string, EstadoFornoDados> = { ...atual };

      for (let i = 0; i < ids.length; i++) {
        const fid = ids[i];
        const f = atual[fid];
        if (f.filaRestante <= 0) continue;

        mudou = true;
        let progressoMs = f.progressoMs + dt;
        let filaRestante = f.filaRestante;
        let prontos = f.prontos;

        while (progressoMs >= 3000 && filaRestante > 0) {
          progressoMs -= 3000;
          filaRestante -= 1;
          prontos += 1;
        }
        if (filaRestante <= 0) {
          progressoMs = 0;
          engineRef.current?.definirFornoAtivo(fid, false);
        }
        proximo[fid] = { ...f, filaRestante, progressoMs, prontos };
      }

      if (mudou) {
        fornosRef.current = proximo;
        setFornos(proximo);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [tela]);

  // Informa o motor quando o jogador morre ou renasce e trava input durante modais/sono
  useEffect(() => {
    engineRef.current?.definirJogadorMorto(vida.morto);
  }, [vida.morto]);

  useEffect(() => {
    const travado =
      inventarioAberto ||
      bauAberto ||
      lojaVilaAberto ||
      dialogoMissaoAberto ||
      fornoAbertoId !== null ||
      forjaAbertoId !== null ||
      modalDormirAberto ||
      mapaExpandidoAberto ||
      dormindo ||
      vida.morto;
    engineRef.current?.definirBloqueadoInput(travado);
    if (travado) {
      engineRef.current?.sairPointerLock();
    }
  }, [
    inventarioAberto,
    bauAberto,
    lojaVilaAberto,
    dialogoMissaoAberto,
    fornoAbertoId,
    forjaAbertoId,
    modalDormirAberto,
    mapaExpandidoAberto,
    dormindo,
    vida.morto,
  ]);

  useEffect(() => {
    engineRef.current?.definirBauAberto(bauAberto);
  }, [bauAberto]);

  const armaAtivaId = useMemo(() => obterArmaAtiva(inventario).itemId, [inventario]);
  useEffect(() => {
    engineRef.current?.definirArmaEquipada(armaAtivaId);
  }, [armaAtivaId]);

  useEffect(() => {
    engineRef.current?.definirEnergiaMax(atributos.estaminaMax);
  }, [atributos.estaminaMax]);

  // Sincroniza opções gráficas, céu e streaming no engine
  useEffect(() => { engineRef.current?.definirQualidade(qualidade); }, [qualidade]);
  useEffect(() => { engineRef.current?.definirCicloAutomatico(cicloAutomatico); }, [cicloAutomatico]);
  useEffect(() => {
    engineRef.current?.definirParametrosStreaming(raioRenderChunks, PARAMETROS_PADRAO.uploadsPorFrame ?? 2);
  }, [raioRenderChunks]);

  const consumirPorId = useCallback((itemId: TipoItemId | null) => {
    if (!itemId) return;
    const res = consumirItemAtivo(inventarioRef.current, itemId);
    if (!res.consumiu || !res.def) return;
    setInventario(res.inv);
    if (res.def.energiaRestaura) {
      engineRef.current?.adicionarEnergia(res.def.energiaRestaura);
    }
    if (itemId === 'sopa_cogumelo_roxa') {
      setBuffSopaRoxa(ativarBuffSopaRoxa());
      engineRef.current?.definirBuffSopaRoxa(true);
      mostrarAvisoHud('Sopa de Cogumelo Roxa: -50% de energia em trabalhos de madeira e pedra por 5:00');
    }
    const cura = res.def.vidaRestaura ?? 0;
    if (cura > 0) {
      setVida((atual) => {
        if (atual.morto) return atual;
        const coracoes: [number, number, number, number] = [...atual.coracoes];
        let alvo = -1;
        let menor = VIDA_POR_CORACAO;
        for (let i = 0; i < TOTAL_CORACOES; i++) {
          if (!atual.explodido[i] && coracoes[i] > 0 && coracoes[i] < menor) {
            menor = coracoes[i];
            alvo = i;
          }
        }
        if (alvo < 0) return atual;
        coracoes[alvo] = Math.min(VIDA_POR_CORACAO, coracoes[alvo] + cura);
        return { ...atual, coracoes, explosoes: [] };
      });
    }
  }, []);

  const alternarArmaAB = useCallback(() => {
    setInventario((prev) => alternarArmaABLogica(prev));
  }, []);

  const selecionarConsumivel = useCallback((idx: 0 | 1 | 2 | 3) => {
    setInventario((prev) => ({
      ...prev,
      consumivelAtivoIdx: idx,
    }));
  }, []);

  /** Envia ao motor 3D o item atualmente selecionado nos atalhos de construção (ou null se vazio). */
  const sincronizarItemModoConstrucao = useCallback((inv: EstadoInventario) => {
    if (!modoConstrucaoRef.current) return;
    engineRef.current?.definirTipoConstrucao(obterItemConstrucaoAtivo(inv));
  }, []);

  const selecionarConstrucao = useCallback((idx: IndiceConstrucao, _tipo: TipoItemId) => {
    const inv = selecionarAtalhoConstrucao(inventarioRef.current, idx);
    inventarioRef.current = inv;
    setInventario(inv);
    setModoConstrucao(true);
    engineRef.current?.definirModoConstrucao(true, obterItemConstrucaoAtivo(inv));
  }, []);

  const alternarModoConstrucao = useCallback(() => {
    const proximo = !modoConstrucaoRef.current;
    const inv = limparAtalhosConstrucaoSemEstoque(inventarioRef.current);
    inventarioRef.current = inv;
    setInventario(inv);
    setModoConstrucao(proximo);
    engineRef.current?.definirModoConstrucao(proximo, obterItemConstrucaoAtivo(inv));
  }, []);

  const handleCriarItem = useCallback((receita: ReceitaFabricacao): { ok: boolean; erro?: string } => {
    const res = fabricarReceitaManual(inventarioRef.current, receita);
    if (!res.ok) {
      tocarSfxUi('denied');
      return { ok: false, erro: res.erro };
    }
    tocarSfxUi('craft');
    inventarioRef.current = res.inv;
    setInventario(res.inv);
    return { ok: true };
  }, []);

  /** "Equipar na construção": o item vai para um atalho de construção e é posicionado pelo modo construção (C). */
  const handleEquiparConstrucaoSlot = useCallback((slotIdx: number) => {
    const res = equiparConstrucaoDaMochila(inventarioRef.current, slotIdx);
    if (!res.ok) {
      tocarSfxUi('denied');
      mostrarAvisoHud(res.erro ?? 'Não foi possível equipar na construção');
      return;
    }
    tocarSfxUi('equip');
    inventarioRef.current = res.inv;
    setInventario(res.inv);
    const id = res.slot !== undefined ? res.inv.construcaoBarra[res.slot] : null;
    const nome = id ? CATALOGO_ITENS[id].nome : 'Item';
    mostrarAvisoHud(
      res.jaEquipado
        ? `${nome} já está no atalho de construção. Aperte C para posicionar.`
        : `${nome} equipado no atalho de construção ${(res.slot ?? 0) + 1}. Aperte C para posicionar.`,
    );
  }, [mostrarAvisoHud]);

  const handleDesequiparConstrucao = useCallback((idx: IndiceConstrucao) => {
    const inv = desequiparConstrucao(inventarioRef.current, idx);
    inventarioRef.current = inv;
    setInventario(inv);
    sincronizarItemModoConstrucao(inv);
  }, [sincronizarItemModoConstrucao]);

  const handleForjarItem = useCallback((receita: ReceitaForja): { ok: boolean; erro?: string } => {
    const res = fabricarNaForja(inventarioRef.current, receita);
    if (!res.ok) {
      tocarSfxUi('denied');
      return { ok: false, erro: res.erro };
    }
    tocarSfxUi('craft');
    inventarioRef.current = res.inv;
    setInventario(res.inv);
    return { ok: true };
  }, []);

  const handleIniciarFabricacaoForno = useCallback((fornoId: string, quantidade: number) => {
    const atualForno = fornosRef.current[fornoId];
    if (!atualForno || quantidade <= 0) return;

    const max = maxFabricavelReceita(inventarioRef.current, RECEITA_TIJOLO_ARGILA);
    if (quantidade > max) {
      mostrarAvisoHud('Recursos insuficientes para fabricar');
      return;
    }

    let invTemp = inventarioRef.current;
    const remTerra = removerItemDaMochila(invTemp, 'terra_seca', 4 * quantidade);
    if (!remTerra.ok) {
      mostrarAvisoHud('Falta terra seca');
      return;
    }
    invTemp = remTerra.inv;
    const remMadeira = removerItemDaMochila(invTemp, 'madeira', 1 * quantidade);
    if (!remMadeira.ok) {
      mostrarAvisoHud('Falta madeira');
      return;
    }
    invTemp = remMadeira.inv;

    inventarioRef.current = invTemp;
    setInventario(invTemp);

    const proximoFornos: Record<string, EstadoFornoDados> = {
      ...fornosRef.current,
      [fornoId]: {
        ...atualForno,
        filaRestante: atualForno.filaRestante + quantidade,
      },
    };
    fornosRef.current = proximoFornos;
    setFornos(proximoFornos);
    engineRef.current?.definirFornoAtivo(fornoId, true);
  }, [mostrarAvisoHud]);

  const handleColetarProntosForno = useCallback((fornoId: string) => {
    const atualForno = fornosRef.current[fornoId];
    if (!atualForno || atualForno.prontos <= 0) return;

    const add = adicionarItemNaMochila(inventarioRef.current, 'tijolo_argila', atualForno.prontos);
    if (add.adicionados <= 0) {
      mostrarAvisoHud('Mochila cheia');
      return;
    }

    inventarioRef.current = add.inv;
    setInventario(add.inv);

    const proximoFornos: Record<string, EstadoFornoDados> = {
      ...fornosRef.current,
      [fornoId]: {
        ...atualForno,
        prontos: atualForno.prontos - add.adicionados,
      },
    };
    fornosRef.current = proximoFornos;
    setFornos(proximoFornos);
    mostrarAvisoHud(`+${add.adicionados} tijolo${add.adicionados > 1 ? 's' : ''} de argila`);
  }, [mostrarAvisoHud]);

  // Atalhos de teclado: Q (inventário), 1 (A/B), 2 (consumíveis), E (usar), C (construção), 3 (trocar bloco), T (altura), Esc
  useEffect(() => {
    if (tela !== 'jogando') return;

    const onKeyDown = (ev: KeyboardEvent) => {
      const alvo = ev.target as HTMLElement | null;
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')) return;
      if (ev.repeat || dormindoRef.current || vidaMortaRef.current) return;

      if (ev.code === 'KeyM') {
        ev.preventDefault();
        setModalDormirAberto(false);
        setBauAberto(false);
        setFornoAbertoId(null);
        setForjaAbertoId(null);
        setInventarioAberto(false);
        setMapaExpandidoAberto((aberto) => !aberto);
        return;
      }

      if (ev.code === 'KeyQ') {
        ev.preventDefault();
        setModalDormirAberto(false);
        setBauAberto(false);
        setFornoAbertoId(null);
        setForjaAbertoId(null);
        setMapaExpandidoAberto(false);
        setInventarioAberto((aberto) => !aberto);
        return;
      }

      if (ev.code === 'Escape') {
        if (mapaExpandidoRef.current) {
          ev.preventDefault();
          setMapaExpandidoAberto(false);
        } else if (forjaAbertoIdRef.current !== null) {
          ev.preventDefault();
          setForjaAbertoId(null);
        } else if (fornoAbertoIdRef.current !== null) {
          ev.preventDefault();
          setFornoAbertoId(null);
        } else if (bauAbertoRef.current) {
          ev.preventDefault();
          setBauAberto(false);
        } else if (inventarioAbertoRef.current) {
          ev.preventDefault();
          setInventarioAberto(false);
        } else if (modalDormirRef.current) {
          ev.preventDefault();
          setModalDormirAberto(false);
        } else if (modoConstrucaoRef.current) {
          ev.preventDefault();
          if (infoConstrucaoRef.current.ancorado) {
            engineRef.current?.cancelarSelecaoConstrucao();
          } else {
            setModoConstrucao(false);
            engineRef.current?.definirModoConstrucao(false);
          }
        }
        return;
      }

      if (
        inventarioAbertoRef.current ||
        bauAbertoRef.current ||
        fornoAbertoIdRef.current !== null ||
        forjaAbertoIdRef.current !== null ||
        modalDormirRef.current ||
        mapaExpandidoRef.current
      ) {
        return;
      }

      const idxNumero = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(ev.code);
      if (modoConstrucaoRef.current && idxNumero >= 0 && ev.code !== 'Digit3') {
        // No modo construção, 1–5 escolhem o atalho de construção correspondente.
        ev.preventDefault();
        const inv = selecionarAtalhoConstrucao(inventarioRef.current, idxNumero as IndiceConstrucao);
        inventarioRef.current = inv;
        setInventario(inv);
        engineRef.current?.definirTipoConstrucao(obterItemConstrucaoAtivo(inv));
      } else if (ev.code === 'Digit1') {
        ev.preventDefault();
        alternarArmaAB();
      } else if (ev.code === 'Digit2') {
        ev.preventDefault();
        setInventario((prev) => ({
          ...prev,
          consumivelAtivoIdx: ((prev.consumivelAtivoIdx + 1) % 4) as 0 | 1 | 2 | 3,
        }));
      } else if (ev.code === 'KeyE') {
        ev.preventDefault();
        const inv = inventarioRef.current;
        consumirPorId(inv.consumiveisBarra[inv.consumivelAtivoIdx]);
      } else if (ev.code === 'KeyF') {
        ev.preventDefault();
        const atual = tochaRef.current;
        if (atual.equipada) {
          const prox = alternarTochaMaoEsquerda(atual);
          tochaRef.current = prox;
          setTocha(prox);
          mostrarAvisoHud(prox.acesa ? 'Tocha acesa na mão esquerda.' : 'Tocha apagada (o tempo restante foi guardado).');
        } else {
          const r = equiparTochaDaMochila(atual, inventarioRef.current);
          if (!r.ok) {
            mostrarAvisoHud('Sem Tocha Improvisada na mochila (crie com madeira, seiva e fibra).');
            return;
          }
          inventarioRef.current = r.inv;
          setInventario(r.inv);
          tochaRef.current = r.estado;
          setTocha(r.estado);
          mostrarAvisoHud(r.mensagem);
        }
      } else if (ev.code === 'KeyC') {
        ev.preventDefault();
        alternarModoConstrucao();
      } else if (ev.code === 'Digit3') {
        if (!modoConstrucaoRef.current) return;
        ev.preventDefault();
        const inv = inventarioRef.current;
        const prox = proximoAtalhoConstrucao(inventarioRef.current);
        inventarioRef.current = prox;
        setInventario(prox);
        engineRef.current?.definirTipoConstrucao(obterItemConstrucaoAtivo(prox));
      } else if (ev.code === 'KeyT') {
        if (!modoConstrucaoRef.current) return;
        const inv = inventarioRef.current;
        const ativoC = obterItemConstrucaoAtivo(inv);
        if (!ativoC || ativoC === 'escada_madeira_amarrada' || ehEstacaoPosicionavel(ativoC)) return;
        ev.preventDefault();
        engineRef.current?.elevarAlturaConstrucao();
      } else if (ev.code === 'KeyV') {
        if (!modoConstrucaoRef.current) return;
        const inv = inventarioRef.current;
        const ativoC = obterItemConstrucaoAtivo(inv);
        if (!ativoC || ativoC === 'escada_madeira_amarrada' || ehEstacaoPosicionavel(ativoC)) return;
        ev.preventDefault();
        const novoModo = engineRef.current?.alternarModoConstrucao();
        if (novoModo) {
          const nome =
            novoModo === 'plano'
              ? 'Plano (até 5 tiles + coluna)'
              : novoModo === 'escada'
                ? 'Escada (coluna a cada 4 tiles)'
                : 'Parede';
          mostrarAvisoHud(`Modo construção: ${nome}`);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tela, alternarArmaAB, alternarModoConstrucao, consumirPorId, mostrarAvisoHud]);

  const confirmarDormir = useCallback(() => {
    if (dormindoRef.current) return;
    setModalDormirAberto(false);
    setDormindo(true);
    setModoConstrucao(false);
    engineRef.current?.definirModoConstrucao(false);

    if (rafSonoRef.current !== null) {
      window.cancelAnimationFrame(rafSonoRef.current);
      rafSonoRef.current = null;
    }

    const horaInicioSono = horaRef.current;
    const ehNoite = horaInicioSono < 6 || horaInicioSono >= 18;
    const novaHora = ehNoite ? 6.0 : 19.0;
    const horasDormidas = ((novaHora - horaInicioSono) % 24 + 24) % 24 || 8;
    const tInicio = performance.now();
    let trocouHorario = false;

    const passo = (agora: number) => {
      const decorrido = agora - tInicio;
      if (decorrido < 700) {
        const t = decorrido / 700;
        const ease = t * t * (3 - 2 * t);
        setFadeSono(ease);
        engineRef.current?.definirEstadoSonoAnim(ease);
        rafSonoRef.current = window.requestAnimationFrame(passo);
        return;
      }

      if (!trocouHorario) {
        trocouHorario = true;
        horaRef.current = novaHora;
        setHora(novaHora);
        engineRef.current?.definirHora(novaHora);
        engineRef.current?.adicionarHorasDecorridasMundo(horasDormidas);
        setVida((atual) => restaurarUmCoracao(atual));
        setInventario((prev) => {
          const posSono = aplicarSonoSobrevivencia(
            { fome: prev.fome, sono: prev.sono },
            horasDormidas,
          );
          return { ...prev, fome: posSono.fome, sono: posSono.sono };
        });
        {
          const atualM = missoesEventoRef.current;
          const mAtual = mapaRef.current;
          const vPos = engineRef.current?.obterPosicaoVilaMundo();
          if (atualM && mAtual && vPos) {
            const av = avancarTempoMissoesEvento(
              atualM,
              horaInicioSono,
              horasDormidas,
              mAtual.parametros.seed,
              vPos.mundoX,
              vPos.mundoZ,
              mAtual.parametros,
            );
            if (av.estado !== atualM) {
              missoesEventoRef.current = av.estado;
              setMissoesEvento(av.estado);
              if (av.novoDia && av.estado.status === 'disponivel' && av.estado.missao) {
                mostrarAvisoHud('Dia ' + av.estado.diaAtual + ': nova Missão de Evento disponível na vila!');
              }
            }
          }
        }
      }

      if (decorrido < 1500) {
        const t = (decorrido - 700) / 800;
        const ease = 1 - t * t * (3 - 2 * t);
        setFadeSono(ease);
        engineRef.current?.definirEstadoSonoAnim(ease);
        rafSonoRef.current = window.requestAnimationFrame(passo);
        return;
      }

      setFadeSono(0);
      engineRef.current?.definirEstadoSonoAnim(0);
      setDormindo(false);
      rafSonoRef.current = null;
    };

    rafSonoRef.current = window.requestAnimationFrame(passo);
  }, []);

  const handleEscolherBioma = useCallback((bioma: OpcaoBiomaInicial) => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    const params: ParametrosGeracao = {
      ...PARAMETROS_PADRAO,
      seed: sortearSeed(bioma.id.split('_')[0]),
      temperaturaGlobal: bioma.temperaturaGlobal,
      umidadeGlobal: bioma.umidadeGlobal,
      biomaInicial: bioma.indice,
      raioRenderChunks,
    };
    carregarAposGeracaoRef.current = { tipo: 'novo', params, bioma };
    ultimoParamsRef.current = params;
    setGerando(true);
    setProgresso(0.05);
    setEtapa('Preparando motor 3D...');
    setErro(null);
    setDiagnosticoWebGL(null);
    setContextoPerdido(false);
    if (engineRef.current) {
      solicitarGeracao(params);
    } else {
      setSessao3DAtiva(true);
    }
  }, [raioRenderChunks, solicitarGeracao]);

  const handleCarregarJogo = useCallback(() => {
    const salvo = carregarSaveLimpo();
    if (!salvo) return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
    setSaveExistente(salvo);
    const params: ParametrosGeracao = {
      ...PARAMETROS_PADRAO,
      ...salvo.parametros,
      raioRenderChunks,
    };
    carregarAposGeracaoRef.current = { tipo: 'save', params, save: salvo };
    ultimoParamsRef.current = params;
    setGerando(true);
    setProgresso(0.05);
    setEtapa('Preparando motor 3D...');
    setErro(null);
    setDiagnosticoWebGL(null);
    setContextoPerdido(false);
    if (engineRef.current) {
      solicitarGeracao(params);
    } else {
      setSessao3DAtiva(true);
    }
  }, [raioRenderChunks, solicitarGeracao]);

  const handleVoltarMenu = useCallback(() => {
    const engine = engineRef.current;
    const mapaAtual = mapaRef.current;
    if (engine && mapaAtual) {
      const [gx, gz] = engine.cameraFP.obterTileAtual();
      const save: SaveLimpo = {
        parametros: mapaAtual.parametros,
        biomaId: biomaAtualRef.current.id,
        biomaNome: biomaAtualRef.current.nome,
        posX: gx,
        posZ: gz,
        horaDia: horaRef.current,
        horasDecorridas: engineRef.current?.obterHorasDecorridasMundo() ?? 0,
        energia: energiaRef.current,
        atualizadoEm: Date.now(),
        forjas: Object.values(forjasRef.current),
        fome: inventarioRef.current.fome,
        sono: inventarioRef.current.sono,
        celulasExploradas: Array.from(celulasExploradasRef.current),
        marcadoresMapa: marcadoresMapaRef.current,
        missoesEvento: missoesEventoRef.current,
        ...(engineRef.current ? engineRef.current.exportarEstadoColeta() : {}),
      };
      gravarSaveLimpo(save);
      setSaveExistente(save);
    }

    reqIdRef.current += 1;
    carregarAposGeracaoRef.current = null;
    fallbackGeracaoRef.current = null;

    if (rafSonoRef.current !== null) {
      window.cancelAnimationFrame(rafSonoRef.current);
      rafSonoRef.current = null;
    }

    workerRef.current?.terminate();
    workerRef.current = null;

    if (engine) {
      engine.sairPointerLock();
      engine.definirModoConstrucao(false);
      engine.definirModoJogo(false);
      engine.dispose();
      engineRef.current = null;
    }

    mapaRef.current = null;
    setMapa(null);
    periodoChuvaRef.current = -1;
    setGerando(false);
    setProgresso(0);
    setErro(null);
    setDiagnosticoWebGL(null);
    setContextoPerdido(false);
    setAlvoMira({ tipo: 'nenhum' });
    setBauAberto(false);
    setFornoAbertoId(null);
    setInventarioAberto(false);
    setMapaExpandidoAberto(false);
    setModalDormirAberto(false);
    setDormindo(false);
    setFadeSono(0);
    setModoConstrucao(false);
    setSessao3DAtiva(false);
    setTela('menu');
  }, []);

  const handleRenascer = useCallback(() => {
    setVida(criarEstadoVidaInicial());
    setInventario((prev) => ({ ...prev, fome: 100, sono: 100 }));
    setEnergiaFP(100);
    setMapaExpandidoAberto(false);
    setFlashDano(false);
    setBauAberto(false);
    setFornoAbertoId(null);
    setInventarioAberto(false);
    setModalDormirAberto(false);
    setDormindo(false);
    setFadeSono(0);
    setModoConstrucao(false);
    engineRef.current?.definirModoConstrucao(false);
    engineRef.current?.definirEstadoSonoAnim(0);
    engineRef.current?.renascerJogador();
  }, []);

  const resolverChunkMinimap = useCallback(
    (cx: number, cz: number, outRgba: Uint8ClampedArray) => {
      if (!engineRef.current) return { ok: false, provisorio: true };
      return engineRef.current.preencherChunkMinimapRgba(cx, cz, outRgba);
    },
    [],
  );

  const marcadoresMinimapa = useMemo<MarcadoresMinimapa>(() => ({
    modoJogo: true,
    spawn: null,
    jogador: null,
  }), []);

  const resumoSave = useMemo(() => {
    if (!saveExistente) return undefined;
    return `${saveExistente.biomaNome} · ${saveExistente.parametros.seed}`;
  }, [saveExistente]);

  return (
    <div
      data-tela={tela}
      data-hora={hora.toFixed(2)}
      className="relative h-full w-full overflow-hidden bg-[#0a1118] text-slate-100 select-none"
    >
      {/* Canvas Three.js montado sob demanda e visível apenas quando o mundo estiver pronto */}
      {sessao3DAtiva && (
        <div
          ref={mountRef}
          className={`absolute inset-0 h-full w-full ${
            tela === 'jogando' ? 'visible' : 'invisible pointer-events-none'
          }`}
        />
      )}

      {/* Tela inicial, menu central e seleção dos 6 biomas sortidos */}
      {tela !== 'jogando' && !diagnosticoWebGL && (
        <TelaInicial
          tela={tela}
          onMudarTela={setTela}
          onEscolherBioma={handleEscolherBioma}
          temSave={Boolean(saveExistente)}
          resumoSave={resumoSave}
          onCarregarJogo={handleCarregarJogo}
          carregandoMundo={gerando}
          qualidade={qualidade}
          onMudarQualidade={setQualidade}
          raioRenderChunks={raioRenderChunks}
          onMudarRaioRender={setRaioRenderChunks}
          hora={hora}
          onMudarHora={(h) => {
            setCicloAutomatico(false);
            horaRef.current = h;
            engineRef.current?.definirHora(h);
            setHora(h);
          }}
          cicloAutomatico={cicloAutomatico}
          onAlternarCiclo={() => setCicloAutomatico((v) => !v)}
        />
      )}

      {/* Card de recuperação quando WebGL2 não pode ser iniciado */}
      {diagnosticoWebGL && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a1118]/95 px-4">
          <div className="w-full max-w-md rounded-xl border border-red-400/30 bg-[#141f2a] p-6 text-slate-100 shadow-2xl">
            <h2 className="text-base font-semibold text-red-100">{diagnosticoWebGL.titulo}</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {diagnosticoWebGL.mensagem}
            </p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
              {diagnosticoWebGL.dicas.map((dica) => (
                <li key={dica}>{dica}</li>
              ))}
            </ul>
            {diagnosticoWebGL.detalhe && (
              <p className="mt-3 break-words rounded border border-white/10 bg-black/25 px-2.5 py-2 font-mono text-[10px] leading-snug text-slate-400">
                {diagnosticoWebGL.detalhe}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setTentativaEngine((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/35 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100 transition hover:bg-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recarregar página
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banners de erro geral ou perda de contexto WebGL */}
      {((erro && !diagnosticoWebGL) || contextoPerdido) && (
        <div className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-lg border border-red-400/35 bg-[#1a0f12] px-4 py-2.5 text-xs text-red-100 shadow-2xl">
            <span>{contextoPerdido ? 'Contexto WebGL perdido. Tentando restaurar...' : erro}</span>
            {!contextoPerdido && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="shrink-0 rounded border border-red-300/40 bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-50 transition hover:bg-red-500/35"
              >
                Recarregar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Barra de progresso ao gerar/carregar o mundo */}
      <BarraProgresso visivel={gerando} fracao={progresso} etapa={etapa} />

      {/* MODO DE JOGO EM PRIMEIRA PESSOA: apenas movimento, correr, pulo e energia */}
      {tela === 'jogando' && (
        <>
          <div className="fixed left-4 top-4 z-30 flex items-center gap-2">
            <button
              type="button"
              data-sfx="menu_open"
              onClick={handleVoltarMenu}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#141c26]/85 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-lg transition hover:border-[#f4c668]/70 hover:bg-[#1e2938]"
            >
              <Menu className="h-3.5 w-3.5 text-[#f4c668]" />
              Menu
            </button>
            <button
              type="button"
              data-sfx="latch"
              onClick={() => alternarMudoAudio()}
              aria-label={audioMudo ? 'Ativar áudio' : 'Silenciar áudio'}
              title={audioMudo ? 'Ativar áudio' : 'Silenciar áudio'}
              className="inline-flex items-center justify-center rounded-lg border border-white/20 bg-[#141c26]/85 p-1.5 text-slate-100 shadow-lg transition hover:border-[#f4c668]/70 hover:bg-[#1e2938]"
            >
              {audioMudo ? (
                <VolumeX className="h-3.5 w-3.5 text-red-300" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#f4c668]" />
              )}
            </button>
          </div>

          <div
            className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
            aria-hidden="true"
          >
            <div
              className="rounded-full bg-white/90 shadow-[0_0_4px_rgba(0,0,0,0.85)] transition-all duration-75"
              style={{
                width: tensaoArco > 0 ? `${Math.max(4, 10 - tensaoArco * 5)}px` : '6px',
                height: tensaoArco > 0 ? `${Math.max(4, 10 - tensaoArco * 5)}px` : '6px',
              }}
            />
            {tensaoArco > 0.01 && (
              <div className="mt-3 h-1.5 w-14 overflow-hidden rounded-full border border-white/30 bg-slate-950/80 shadow">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(tensaoArco * 100)}%` }}
                />
              </div>
            )}
          </div>

          {tocha.equipada && (
            <div
              className={
                'fixed left-4 z-30 flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold shadow-lg ' +
                (buffSopaAtivo ? 'top-[7.25rem] ' : 'top-20 ') +
                (tochaAcesa
                  ? 'border-orange-300/50 bg-[#2a1608]/88 text-orange-100'
                  : 'border-stone-400/40 bg-stone-900/85 text-stone-300')
              }
              title="Tocha Improvisada na mão esquerda (Tecla F apaga/acende)"
            >
              <IconeItem itemId="tocha_improvisada" className="h-6 w-6" />
              <span>Tocha</span>
              <span className="tabular-nums">{formatarTempoBuff(tocha.restanteSeg)}</span>
              {!tochaAcesa && <span className="text-[10px] font-normal">(apagada)</span>}
            </div>
          )}

          {buffSopaAtivo && (
            <div
              className="pointer-events-none fixed left-4 top-20 z-30 flex items-center gap-1.5 rounded-lg border border-purple-300/45 bg-[#1a1026]/88 px-2 py-1 text-xs font-semibold text-purple-100 shadow-lg"
              title="Sopa de Cogumelo Roxa: -50% de energia em trabalhos de madeira e pedra"
            >
              <IconeItem itemId="sopa_cogumelo_roxa" className="h-6 w-6" />
              <span className="tabular-nums">{formatarTempoBuff(buffSopaRoxa.restanteSeg)}</span>
            </div>
          )}

          <BarraVida estado={vida} />
          <BarraEnergia
            energia={energiaFP}
            maxEnergia={atributos.estaminaMax}
            fome={inventario.fome}
            sono={inventario.sono}
          />
          <BarraAcoes
            inventario={inventario}
            modoConstrucao={modoConstrucao}
            infoConstrucao={infoConstrucao}
            onAlternarArma={alternarArmaAB}
            onSelecionarConsumivel={selecionarConsumivel}
            onSelecionarConstrucao={selecionarConstrucao}
          />

          {!inventarioAberto &&
            !bauAberto &&
            fornoAbertoId === null &&
            !modalDormirAberto &&
            !dormindo &&
            !vida.morto &&
            !modoConstrucao &&
            alvoMira.tipo !== 'nenhum' && (
              <div className="pointer-events-none fixed bottom-[148px] left-1/2 z-20 -translate-x-1/2 rounded-lg border border-amber-300/35 bg-[#0e161e]/85 px-3 py-1.5 text-center text-xs font-medium text-amber-100 shadow-lg">
                {alvoMira.tipo === 'terra' && 'Clique esquerdo: Coletar terra seca'}
                {alvoMira.tipo === 'grama' && 'Clique esquerdo: Coletar grama'}
                {alvoMira.tipo === 'recurso_chao' &&
                  (alvoMira.subtipo === 'pedra'
                    ? 'Clique esquerdo: Coletar pedra'
                    : 'Clique esquerdo: Coletar madeira')}
                {alvoMira.tipo === 'drop' &&
                  `Clique esquerdo: Coletar ${CATALOGO_ITENS[alvoMira.itemId].nome}${
                    alvoMira.quantidade > 1 ? ` (×${alvoMira.quantidade})` : ''
                  }`}
                {alvoMira.tipo === 'forno' &&
                  `Clique esquerdo: Abrir forno${
                    (fornos[alvoMira.fornoId]?.prontos ?? 0) > 0
                      ? ` (${fornos[alvoMira.fornoId]!.prontos} pronto${fornos[alvoMira.fornoId]!.prontos > 1 ? 's' : ''})`
                      : ''
                  }`}
                {alvoMira.tipo === 'forja' &&
                  `Clique esquerdo: Abrir ${alvoMira.forjaTipo === 'forja_ferro'
                      ? 'Forja de Ferro'
                      : alvoMira.forjaTipo === 'mesa_artesanato'
                        ? 'Mesa de Artesanato'
                        : alvoMira.forjaTipo === 'bancada_culinaria'
                          ? 'Bancada Culinária'
                          : alvoMira.forjaTipo === 'forno_tijolos_profissional'
                            ? 'Forno de Tijolos Profissional'
                            : 'Forja de Cobre'
                  }`}
                {alvoMira.tipo === 'nodo_coleta' &&
                  `${alvoMira.nome} (${alvoMira.vida}/${alvoMira.vidaMax}) · ${alvoMira.dica}`}
                {alvoMira.tipo === 'bau' && 'Clique esquerdo: Abrir baú'}
                {alvoMira.tipo === 'saco_dormir' && 'Clique esquerdo: Dormir'}
                {alvoMira.tipo === 'loja_vila' && 'Clique esquerdo: Abrir Loja da Vila'}
                {alvoMira.tipo === 'npc_missao_evento' && 'Clique esquerdo: Falar com Aldeão (Missão de Evento)'}
                {alvoMira.tipo === 'npc_outra_vila' && 'Clique esquerdo: Falar com Morador da Vila Vizinha'}
                {alvoMira.tipo === 'item_perdido_missao' && `Clique esquerdo: Recuperar ${alvoMira.nome}`}
              </div>
            )}

          {missoesEvento && formatarResumoHudMissao(missoesEvento, inventario) && (
            <div className="pointer-events-none fixed left-4 top-16 z-30 max-w-sm rounded-xl border border-amber-300/35 bg-[#0c1520]/88 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-sm">
              {formatarResumoHudMissao(missoesEvento, inventario)}
            </div>
          )}

          {avisoHud && (
            <div className="pointer-events-none fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-lg border border-[#f4c668]/45 bg-[#0e161e]/92 px-3.5 py-1.5 text-xs font-semibold text-[#f4c668] shadow-xl">
              {avisoHud}
            </div>
          )}

          {dialogoMissaoAberto && missoesEvento && !vida.morto && !dormindo && (
            <DialogoMissaoEvento
              aberto={dialogoMissaoAberto}
              estado={missoesEvento}
              inventario={inventario}
              onFechar={() => setDialogoMissaoAberto(false)}
              onAceitar={() => {
                const prox = aceitarMissaoEvento(missoesEvento);
                missoesEventoRef.current = prox;
                setMissoesEvento(prox);
                tocarSfxUi('confirm');
                setDialogoMissaoAberto(false);
                if (prox.missao) {
                  mostrarAvisoHud('Missão aceita: ' + prox.missao.titulo);
                }
              }}
              onResgatar={() => {
                const res = resgatarRecompensaMissaoEvento(missoesEvento, inventarioRef.current);
                if (!res.ok) {
                  tocarSfxUi('denied');
                  mostrarAvisoHud(res.motivo ?? 'Não foi possível entregar a missão.');
                  return;
                }
                inventarioRef.current = res.inv;
                setInventario(res.inv);
                missoesEventoRef.current = res.estado;
                setMissoesEvento(res.estado);
                tocarSfxUi('confirm');
                setDialogoMissaoAberto(false);
                mostrarAvisoHud('Recompensa recebida: +' + res.moedasPagas + ' un. de Moedas!');
              }}
              onAbrirMapa={() => setMapaExpandidoAberto(true)}
            />
          )}

          {lojaVilaAberto && !vida.morto && !dormindo && (
            <MenuLojaVila
              inventario={inventario}
              onComprar={(ofertaId) => {
                const res = comprarItemLoja(inventarioRef.current, ofertaId);
                if (res.sucesso) {
                  setInventario(res.inventario);
                  tocarSfxUi('craft');
                } else {
                  tocarSfxUi('denied');
                }
                return { sucesso: res.sucesso, mensagem: res.mensagem };
              }}
              onVender={(slotIdx, qtd) => {
                const itemVendido = inventarioRef.current.mochila[slotIdx]?.itemId;
                const res = venderItemLoja(inventarioRef.current, slotIdx, qtd);
                if (res.sucesso) {
                  setInventario(res.inventario);
                  tocarSfxUi('confirm');
                  const atualM = missoesEventoRef.current;
                  if (itemVendido && atualM && atualM.status === 'ativa') {
                    const proxM = registrarVendaLojaMissao(atualM, itemVendido, qtd);
                    if (proxM !== atualM) {
                      missoesEventoRef.current = proxM;
                      setMissoesEvento(proxM);
                      if (proxM.status === 'pronta_entrega') {
                        mostrarAvisoHud('Venda concluída para a missão! Volte ao aldeão da vila.');
                      }
                    }
                  }
                } else {
                  tocarSfxUi('denied');
                }
                return { sucesso: res.sucesso, mensagem: res.mensagem };
              }}
              onFechar={() => setLojaVilaAberto(false)}
            />
          )}

          {forjaAbertoId && forjas[forjaAbertoId] && !vida.morto && !dormindo && (
            <MenuForja
              forja={forjas[forjaAbertoId]!}
              inventario={inventario}
              onForjar={handleForjarItem}
              onFechar={() => setForjaAbertoId(null)}
            />
          )}

          {inventarioAberto && !vida.morto && !dormindo && (
            <MenuInventario
              inventario={inventario}
              atributos={atributos}
              energiaAtual={energiaFP}
              onFechar={() => setInventarioAberto(false)}
              onUsarItemSlot={(slotIdx) => {
                const slot = inventarioRef.current.mochila[slotIdx];
                if (slot) consumirPorId(slot.itemId);
              }}
              onEquiparSlot={(slotIdx) => {
                const slotTocha = inventarioRef.current.mochila[slotIdx];
                if (slotTocha?.itemId === 'tocha_improvisada') {
                  // Mão esquerda: não mexe na arma/ferramenta da mão direita
                  const r = equiparTochaDaMochila(tochaRef.current, inventarioRef.current);
                  if (!r.ok) {
                    tocarSfxUi('denied');
                    mostrarAvisoHud(r.mensagem);
                    return;
                  }
                  tocarSfxUi('equip');
                  inventarioRef.current = r.inv;
                  setInventario(r.inv);
                  tochaRef.current = r.estado;
                  setTocha(r.estado);
                  mostrarAvisoHud(r.mensagem);
                  return;
                }
                tocarSfxUi('equip');
                setInventario((prev) => equiparItemDaMochila(prev, slotIdx));
              }}
              tochaMaoEsquerda={tocha}
              onAlternarTocha={() => {
                const atual = tochaRef.current;
                if (!atual.equipada) return;
                const prox = alternarTochaMaoEsquerda(atual);
                tocarSfxUi('equip');
                tochaRef.current = prox;
                setTocha(prox);
                mostrarAvisoHud(prox.acesa ? 'Tocha acesa na mão esquerda.' : 'Tocha apagada (o tempo restante foi guardado).');
              }}
              onDesequipar={(slotEquip: SlotEquipamentoId) => {
                tocarSfxUi('equip');
                setInventario((prev) => desequiparSlot(prev, slotEquip));
              }}
              onDescartarSlot={(slotIdx) => {
                tocarSfxUi('drop');
                setInventario((prev) => descartarSlotMochila(prev, slotIdx));
              }}
              onCriarItem={handleCriarItem}
              onEquiparConstrucaoSlot={handleEquiparConstrucaoSlot}
              onDesequiparConstrucao={handleDesequiparConstrucao}
              onEquiparConsumivelSlot={(slotIdx) => {
                const res = equiparConsumivelDaMochila(inventarioRef.current, slotIdx);
                if (!res.ok) {
                  tocarSfxUi('denied');
                  return;
                }
                tocarSfxUi('equip');
                inventarioRef.current = res.inv;
                setInventario(res.inv);
                const ci = res.slot ?? 0;
                const idEq = res.inv.consumiveisBarra[ci];
                const nome = idEq ? CATALOGO_ITENS[idEq].nome : 'Consumível';
                mostrarAvisoHud(
                  res.jaEquipado
                    ? nome + ' já está no slot de consumível ' + (ci + 1)
                    : nome + ' equipado no slot de consumível ' + (ci + 1) +
                        (res.substituiu ? ' (substituiu ' + CATALOGO_ITENS[res.substituiu].nome + ')' : ''),
                );
              }}
              onDesequiparConsumivel={(ci) => {
                tocarSfxUi('equip');
                setInventario((prev) => desequiparConsumivel(prev, ci));
              }}
            />
          )}

          {fornoAbertoId !== null && fornos[fornoAbertoId] && !vida.morto && !dormindo && (
            <MenuForno
              forno={fornos[fornoAbertoId]}
              inventario={inventario}
              onFechar={() => setFornoAbertoId(null)}
              onIniciarFabricacao={handleIniciarFabricacaoForno}
              onColetarProntos={handleColetarProntosForno}
            />
          )}

          {bauAberto && !vida.morto && !dormindo && (
            <MenuBau
              bau={bau}
              inventario={inventario}
              onFechar={() => setBauAberto(false)}
              onPegar={(bauIdx) => {
                const res = transferirDoBauParaMochila(inventarioRef.current, bauRef.current, bauIdx);
                if (res.transferiu) {
                  setInventario(res.inv);
                  setBau(res.bau);
                }
              }}
              onPegarTodos={() => {
                const res = transferirTodosDoBauParaMochila(inventarioRef.current, bauRef.current);
                if (res.qtd > 0) {
                  setInventario(res.inv);
                  setBau(res.bau);
                }
              }}
              onGuardar={(mochilaIdx) => {
                const res = transferirDaMochilaParaBau(inventarioRef.current, bauRef.current, mochilaIdx);
                if (res.transferiu) {
                  setInventario(res.inv);
                  setBau(res.bau);
                }
              }}
            />
          )}

          {modalDormirAberto && !vida.morto && !dormindo && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
              <div className="w-full max-w-xs rounded-xl border border-[#f4c668]/45 bg-[#0e161e]/95 p-5 text-center shadow-2xl">
                <p className="font-display text-base font-semibold text-slate-100">
                  {hora < 6 || hora >= 18
                    ? 'Deseja dormir até o amanhecer?'
                    : 'Deseja dormir até a noite?'}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Recupera 1 coração de vida.
                </p>
                <div className="mt-4 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={confirmarDormir}
                    className="rounded-lg border border-[#f4c668]/60 bg-[#f4c668]/25 px-5 py-2 text-xs font-semibold text-[#f4c668] transition hover:bg-[#f4c668]/35"
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalDormirAberto(false)}
                    className="rounded-lg border border-white/20 bg-white/10 px-5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/20"
                  >
                    Não
                  </button>
                </div>
              </div>
            </div>
          )}

          {fadeSono > 0.005 && (
            <div
              className="pointer-events-none fixed inset-0 z-50 bg-black"
              style={{ opacity: fadeSono }}
              aria-hidden="true"
            />
          )}

          {flashDano && (
            <div
              className="pointer-events-none fixed inset-0 z-10 bg-red-600/20 transition-opacity duration-300"
              aria-hidden="true"
            />
          )}

          {vida.morto && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 px-4">
              <div className="flex w-full max-w-xs flex-col items-center rounded-xl border border-red-400/35 bg-[#1b1214]/95 p-6 text-center shadow-2xl">
                <h2 className="font-display text-2xl font-bold text-red-100">Você morreu</h2>
                <p className="mt-2 text-xs text-red-100/75">
                  Todos os 4 corações foram destruídos.
                </p>
                <div className="mt-5 flex w-full flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleRenascer}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-300/45 bg-red-600/80 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Renascer
                  </button>
                  <button
                    type="button"
                    onClick={handleVoltarMenu}
                    className="inline-flex w-full items-center justify-center rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/20"
                  >
                    Voltar ao menu
                  </button>
                </div>
              </div>
            </div>
          )}

          <Minimapa
            ref={minimapRef}
            rgba={mapa?.minimapRgba ?? null}
            tamanhoMapa={mapa?.tamanho ?? 128}
            resolverChunk={resolverChunkMinimap}
            onIrParaTile={(gx, gz) => engineRef.current?.cameraCtrl.irParaTile(gx, gz, false)}
            marcadores={marcadoresMinimapa}
            onAbrirMapaExpandido={() => setMapaExpandidoAberto(true)}
            celulasExploradas={celulasExploradas}
            marcadoresCustom={marcadoresMapa}
          />

          <MapaExpandido
            aberto={mapaExpandidoAberto}
            onFechar={() => setMapaExpandidoAberto(false)}
            rgba={mapa?.minimapRgba ?? null}
            tamanhoMapa={mapa?.tamanho ?? 128}
            resolverChunk={resolverChunkMinimap}
            jogadorMundoX={posJogadorMapa.x}
            jogadorMundoZ={posJogadorMapa.z}
            jogadorYaw={posJogadorMapa.yaw}
            vila={engineRef.current?.obterPosicaoVilaMundo() ?? null}
            areaMissao={missoesEvento?.status === 'ativa' ? (missoesEvento.missao?.areaMapa ?? null) : null}
            outraVila={missoesEvento?.outraVila ? { mundoX: missoesEvento.outraVila.mundoX, mundoZ: missoesEvento.outraVila.mundoZ, nome: missoesEvento.outraVila.nome } : null}
            celulasExploradas={celulasExploradas}
            marcadores={marcadoresMapa}
            onAdicionarMarcador={(m) =>
              setMarcadoresMapa((prev) => [
                ...prev,
                { ...m, id: `mk_${Date.now()}_${Math.floor(Math.random() * 9999)}` },
              ])
            }
            onRemoverMarcador={(id) =>
              setMarcadoresMapa((prev) => prev.filter((m) => m.id !== id))
            }
          />
        </>
      )}
    </div>
  );
}

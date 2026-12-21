export type MotivoFalhaWebGL = 'desativado' | 'bloqueado' | 'sem_suporte' | 'contexto';

export interface OpcaoContextoWebGL2 {
  readonly rotulo: string;
  readonly atributos?: WebGLContextAttributes;
  readonly antialias: boolean;
  readonly alpha: boolean;
}

/**
 * Tentativas ordenadas de criação do contexto WebGL2.
 * Cada tentativa usa um canvas limpo e cai para opções mais leves caso
 * MSAA, alpha: false ou powerPreference padrão sejam rejeitados.
 */
export const OPCOES_CONTEXTO_WEBGL2: readonly OpcaoContextoWebGL2[] = [
  {
    rotulo: 'padrao-msaa',
    atributos: {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
    antialias: true,
    alpha: false,
  },
  {
    rotulo: 'sem-msaa',
    atributos: {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
    antialias: false,
    alpha: false,
  },
  {
    rotulo: 'low-power-alpha',
    atributos: {
      antialias: false,
      alpha: true,
      depth: true,
      stencil: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: false,
    },
    antialias: false,
    alpha: true,
  },
  {
    rotulo: 'defaults-navegador',
    atributos: undefined,
    antialias: false,
    alpha: true,
  },
];

export function deveInterromperFallbackWebGL(statusMessage: string): boolean {
  return /gl_vendor\s*=\s*disabled|gl_renderer\s*=\s*disabled|context loss and was blocked|webgl.*disabled|bindtocurrentsequence/i.test(
    statusMessage,
  );
}

export function classificarFalhaWebGL(
  statusMessage: string,
  possuiWebGL2Global: boolean,
): MotivoFalhaWebGL {
  const msg = statusMessage.trim();
  if (!possuiWebGL2Global) {
    return 'sem_suporte';
  }
  if (/context loss and was blocked|was blocked/i.test(msg)) {
    return 'bloqueado';
  }
  if (/gl_vendor\s*=\s*disabled|gl_renderer\s*=\s*disabled|bindtocurrentsequence|disabled/i.test(msg)) {
    return 'desativado';
  }
  return 'contexto';
}

export interface DiagnosticoFalhaWebGL {
  readonly motivo: MotivoFalhaWebGL;
  readonly titulo: string;
  readonly mensagem: string;
  readonly dicas: readonly string[];
  readonly detalhe: string;
}

export function montarDiagnosticoFalhaWebGL(
  motivo: MotivoFalhaWebGL,
  detalheBruto: string,
): DiagnosticoFalhaWebGL {
  const detalhe = detalheBruto.trim().slice(0, 220);

  if (motivo === 'bloqueado') {
    return {
      motivo,
      titulo: 'WebGL bloqueado temporariamente nesta aba',
      mensagem:
        'O navegador bloqueou a criação de gráficos 3D nesta aba após uma perda de contexto anterior.',
      dicas: [
        'Feche esta aba e abra o aplicativo em uma nova aba ou janela.',
        'Feche outras abas com jogos ou cenas 3D abertas.',
        'Se o bloqueio continuar, reinicie o navegador.',
      ],
      detalhe,
    };
  }

  if (motivo === 'desativado') {
    return {
      motivo,
      titulo: 'Aceleração gráfica / WebGL desativado',
      mensagem:
        'O navegador não liberou um contexto WebGL2 neste ambiente (aceleração gráfica desativada ou processo de GPU indisponível).',
      dicas: [
        'Ative "Usar aceleração gráfica quando disponível" nas configurações do navegador e reinicie.',
        'Tente abrir o aplicativo fora da prévia, em uma nova aba do navegador.',
        'Verifique se o navegador e o driver de vídeo estão atualizados.',
      ],
      detalhe,
    };
  }

  if (motivo === 'sem_suporte') {
    return {
      motivo,
      titulo: 'Navegador sem suporte a WebGL2',
      mensagem: 'Este jogo precisa de WebGL2 para renderizar o mundo 3D.',
      dicas: [
        'Use uma versão atual do Chrome, Edge, Firefox ou Safari.',
        'Confira se não há extensões bloqueando WebGL.',
      ],
      detalhe,
    };
  }

  return {
    motivo,
    titulo: 'Não foi possível iniciar o WebGL nesta aba',
    mensagem: 'O navegador recusou iniciar o contexto gráfico 3D agora.',
    dicas: [
      'Recarregue a página ou abra o aplicativo em uma nova aba.',
      'Ative a aceleração gráfica nas configurações do navegador.',
      'Feche abas pesadas que estejam usando gráficos 3D.',
    ],
    detalhe,
  };
}

export class ErroInicializacaoWebGL extends Error {
  readonly diagnostico: DiagnosticoFalhaWebGL;

  constructor(diagnostico: DiagnosticoFalhaWebGL) {
    super(diagnostico.mensagem);
    this.name = 'ErroInicializacaoWebGL';
    this.diagnostico = diagnostico;
  }
}

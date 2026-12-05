// Projeto de edição: `projetos/<AAAA-MM-DD>-<slug>/projeto.json`.
//
// O `projeto.json` guarda a ordem de envio dos clipes (D15), o hash e o
// caminho do original em `recebidos/`, o probe de entrada e o resultado da
// normalização (T06). Os próximos tickets acrescentam campos próprios
// (transcrição, timeline...) sem mudar os que já existem.
//
// Caminhos dentro do projeto.json são relativos e usam `/`:
// - `recebido.caminho`: relativo à pasta de trabalho (ex.: `recebidos/IMG_8415.MOV`);
// - `normalizado.caminho`: relativo à pasta do projeto (ex.: `normalizados/clipe-01.mp4`).
// Use `caminhoRecebido()` e `caminhoNormalizado()` para obter o absoluto.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import { ErroSeuEditor } from './erros.ts';
import { pastaProjetos, pastaSeuEditor, type Ambiente } from './pastas.ts';
import type { ProbeVideo, TipoHdr } from './probe.ts';

export const ARQUIVO_PROJETO = 'projeto.json';
export const PASTA_NORMALIZADOS = 'normalizados';
export const VERSAO_PROJETO = 1;

export type Enquadramento = 'exato' | 'corte' | 'barras';

export type EstadoNormalizacao = 'pendente' | 'pronto' | 'falhou';

export type Normalizacao = {
  estado: EstadoNormalizacao;
  /** Relativo à pasta do projeto (só com `estado: 'pronto'`). */
  caminho?: string;
  /** Probe do arquivo normalizado. */
  probe?: ProbeVideo;
  /** HDR convertido para SDR (`null` = a fonte já era SDR). */
  hdrConvertido?: TipoHdr;
  /** A fonte era menor que 1080×1920 e foi ampliada. */
  ampliado?: boolean;
  /** `exato` (já era 9:16), `corte` (cobriu e cortou ≤ 2%) ou `barras` (encaixou com barras pretas). */
  enquadramento?: Enquadramento;
  normalizadoEm?: string;
  /** Tempo gasto pelo ffmpeg, em segundos. */
  tempoS?: number;
  /** Erro da última tentativa (só com `estado: 'falhou'`). */
  erro?: { codigo: string; mensagem: string };
};

export type EstadoTranscricao = 'pronto' | 'falhou';

/** Estado da transcrição de um clipe (T07). O conteúdo fica em `transcricoes/<id>.json`. */
export type TranscricaoInfo = {
  estado: EstadoTranscricao;
  /** Relativo à pasta do projeto (ex.: `transcricoes/clipe-01.json`; só com `estado: 'pronto'`). */
  caminho?: string;
  /** Idioma do resultado (`pt`, `en`...), detectado ou forçado. */
  idioma?: string;
  modelo?: string;
  opcoes?: {
    /** Idioma pedido: `auto` ou um código. */
    idioma: string;
    realinhado: boolean;
    /** Argumentos do whisper-cli (sem modelo e arquivos). */
    whisper: string[];
  };
  palavras?: number;
  baixaConfianca?: number;
  /** Tempo total do clipe (extração + whisper + análise), em segundos. */
  tempoS?: number;
  /** Só o whisper, em segundos. */
  tempoWhisperS?: number;
  transcritoEm?: string;
  erro?: { codigo: string; mensagem: string };
};

/** Estado do rastreamento de rosto e máscara de um clipe (T09). */
export type RastreamentoInfo = {
  estado: 'pronto' | 'falhou';
  /** Relativos à pasta do projeto (só com `estado: 'pronto'`). */
  rosto?: string;
  mascara?: string | null;
  /** Amostras de rosto por segundo (10) e quadros por segundo da máscara (30). */
  amostragemHz?: number;
  fpsMascara?: number | null;
  quadros?: number;
  modelos?: { rosto: string; mascara: string; detector: string; tasksVision: string; delegate: 'CPU' | 'GPU' };
  /** Fração das amostras com rosto. */
  fracaoComRosto?: number;
  /** Tempo total e por etapa, em segundos. */
  tempoS?: number;
  tempos?: { extracaoS: number; inicioS: number; mascaraS: number; rostoS: number; totalS: number };
  rastreadoEm?: string;
  erro?: { codigo: string; mensagem: string };
};

export type Clipe = {
  /** `clipe-01`, `clipe-02`... estável e único no projeto. */
  id: string;
  /** Posição na ordem de envio (1, 2, 3...). A união acontece na timeline (T08). */
  ordem: number;
  nomeOriginal: string;
  /** Caminho absoluto de onde o arquivo foi enviado (só registro). */
  origem: string;
  recebido: {
    /** Relativo à pasta de trabalho (ex.: `recebidos/IMG_8415.MOV`). */
    caminho: string;
    sha256: string;
    bytes: number;
    recebidoEm: string;
  };
  /** Probe do original. */
  probe: ProbeVideo;
  normalizado: Normalizacao;
  /** Transcrição (T07). Ausente até `seueditor transcrever`. */
  transcricao?: TranscricaoInfo;
  /** Rastreamento de rosto e máscara (T09). Ausente até `seueditor rastrear`. */
  rastreamento?: RastreamentoInfo;
};

/**
 * Música do usuário (T11, D17): substitui a do catálogo. Os arquivos ficam em
 * `projetos/<p>/musica/`: o original intocado, `faixa.json` (uma faixa no
 * formato de `som/catalogo.json`, com `origem: "usuario"` e `arquivo`
 * relativo a `musica/`) e `analise.json` (a análise completa: curva de energia,
 * confiança do BPM, intensidade de viradas e drops).
 */
export type MusicaInfo = {
  /** Relativos à pasta do projeto. */
  arquivo: string;
  faixa: string;
  analise: string;
  nomeOriginal: string;
  /** Caminho absoluto de onde a música foi enviada (só registro). */
  origem: string;
  sha256: string;
  bytes: number;
  recebidaEm: string;
  /** Resumo, para não precisar abrir o `faixa.json`. */
  id: string;
  duracaoS: number;
  bpm: number | null;
  confiancaBpm: number;
  dropPrincipalS: number | null;
};

export type Projeto = {
  versao: typeof VERSAO_PROJETO;
  /** Nome dado pelo usuário/agente (ex.: "Dicas de café"). */
  nome: string;
  slug: string;
  /** Nome da pasta: `<AAAA-MM-DD>-<slug>`. */
  pasta: string;
  criadoEm: string;
  atualizadoEm: string;
  clipes: Clipe[];
  /** Música do usuário (T11). Ausente até `seueditor musica receber`. */
  musica?: MusicaInfo;
};

/** Texto em kebab-case sem acentos, até 60 caracteres. */
export function slugificar(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

/** Data local `AAAA-MM-DD`. */
export function dataLocal(data = new Date()): string {
  const d = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${d(data.getMonth() + 1)}-${d(data.getDate())}`;
}

export function idClipe(ordem: number): string {
  return `clipe-${String(ordem).padStart(2, '0')}`;
}

/** Caminho absoluto do original de um clipe em `recebidos/`. */
export function caminhoRecebido(clipe: Clipe, env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), ...clipe.recebido.caminho.split('/'));
}

/** Caminho absoluto do normalizado de um clipe, ou `null` se ainda não foi normalizado. */
export function caminhoNormalizado(pastaProjeto: string, clipe: Clipe): string | null {
  const rel = clipe.normalizado.caminho;
  return rel ? join(pastaProjeto, ...rel.split('/')) : null;
}

function ehProjeto(pasta: string): boolean {
  return existsSync(join(pasta, ARQUIVO_PROJETO));
}

function ehPasta(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Localiza um projeto existente a partir de um caminho, do nome da pasta
 * (`2026-12-04-tema`) ou do nome do projeto (`Tema`). Devolve a pasta
 * absoluta, ou `null` se não existe. Lança erro se o nome for ambíguo.
 */
export function localizarProjeto(referencia: string, env: Ambiente = process.env): string | null {
  const ref = referencia.trim();
  if (!ref) return null;
  if ((isAbsolute(ref) || ref.includes(sep) || ref.startsWith('.')) && ehPasta(ref)) {
    const pasta = resolve(ref);
    return ehProjeto(pasta) ? pasta : null;
  }
  const projetos = pastaProjetos(env);
  const direto = join(projetos, ref);
  if (ehPasta(direto) && ehProjeto(direto)) return direto;

  const slug = slugificar(ref);
  if (!slug) return null;
  const hoje = join(projetos, `${dataLocal()}-${slug}`);
  if (ehProjeto(hoje)) return hoje;

  let candidatos: string[] = [];
  try {
    candidatos = readdirSync(projetos)
      .filter((n) => /^\d{4}-\d{2}-\d{2}-/.test(n) && n.slice(11) === slug)
      .map((n) => join(projetos, n))
      .filter(ehProjeto)
      .sort();
  } catch {
    candidatos = [];
  }
  if (candidatos.length === 1) return candidatos[0]!;
  if (candidatos.length > 1) {
    throw new ErroSeuEditor(
      'projeto-ambiguo',
      `Há mais de um projeto chamado "${ref}": ${candidatos.map((c) => basename(c)).join(', ')}.`,
      {
        dica: 'Informe o nome completo da pasta do projeto (com a data) em --projeto.',
        detalhes: { candidatos },
      },
    );
  }
  return null;
}

/** Como `localizarProjeto`, mas lança `projeto-inexistente` se não achar. */
export function exigirProjeto(referencia: string, env: Ambiente = process.env): string {
  const pasta = localizarProjeto(referencia, env);
  if (!pasta) {
    throw new ErroSeuEditor('projeto-inexistente', `Não encontrei o projeto "${referencia}".`, {
      dica: 'Crie o projeto enviando os vídeos com `seueditor receber <arquivos...> --projeto <nome>`.',
      detalhes: { referencia, projetos: pastaProjetos(env) },
    });
  }
  return pasta;
}

/** Cria a pasta `projetos/<hoje>-<slug>/` com um `projeto.json` vazio. */
export function criarProjeto(nome: string, env: Ambiente = process.env, agora = new Date()): string {
  const slug = slugificar(nome);
  if (!slug) {
    throw new ErroSeuEditor('nome-invalido', `O nome de projeto "${nome}" não tem letras nem números.`, {
      dica: 'Use um nome curto com o tema do vídeo, por exemplo: --projeto "dicas de café".',
    });
  }
  const pastaNome = `${dataLocal(agora)}-${slug}`;
  const pasta = join(pastaProjetos(env), pastaNome);
  mkdirSync(join(pasta, PASTA_NORMALIZADOS), { recursive: true });
  const iso = agora.toISOString();
  const projeto: Projeto = {
    versao: VERSAO_PROJETO,
    nome: nome.trim(),
    slug,
    pasta: pastaNome,
    criadoEm: iso,
    atualizadoEm: iso,
    clipes: [],
  };
  salvarProjeto(pasta, projeto);
  return pasta;
}

export function lerProjeto(pasta: string): Projeto {
  const arquivo = join(pasta, ARQUIVO_PROJETO);
  try {
    const p = JSON.parse(readFileSync(arquivo, 'utf8')) as Projeto;
    if (!Array.isArray(p.clipes)) throw new Error('sem "clipes"');
    return p;
  } catch (erro) {
    throw new ErroSeuEditor('projeto-invalido', `Não consegui ler ${arquivo}.`, {
      dica: 'O arquivo do projeto pode ter sido editado à mão. Confira se é um JSON válido.',
      detalhes: { arquivo, motivo: erro instanceof Error ? erro.message : String(erro) },
      cause: erro,
    });
  }
}

/** Grava o `projeto.json` de forma atômica (arquivo temporário + rename). */
export function salvarProjeto(pasta: string, projeto: Projeto): void {
  projeto.atualizadoEm = new Date().toISOString();
  const arquivo = join(pasta, ARQUIVO_PROJETO);
  const temporario = `${arquivo}.tmp`;
  writeFileSync(temporario, JSON.stringify(projeto, null, 2) + '\n');
  renameSync(temporario, arquivo);
}

// Autoteste do Seu Editor (T21): um vídeo curto passa pelo pipeline inteiro
// numa pasta de trabalho temporária e cada passo é medido.
//
// Onde roda: `<pasta de trabalho>/.autoteste/<id>/`, que faz as vezes da pasta
// de trabalho (recebidos/, projetos/, prontos/) durante o teste. Os dados do
// usuário (perfil.md, aprendizado.md, estilos/, projetos de verdade) não são
// lidos nem tocados. No fim, a pasta é apagada (salvo com `manter`).
//
// O vídeo de teste (decisão provisória do T21):
//   - Se o pacote trouxer `autoteste/amostra.mp4` (vertical, alguns segundos de
//     fala com o rosto na câmera, gravado pelo dono do produto), ele é usado e
//     o autoteste exige palavras transcritas e rosto encontrado.
//   - Senão, o ffmpeg do motor gera um vídeo sintético (1080×1920, 6 s, padrão
//     de teste e rajadas de tom com pausas). Nenhum binário fora do motor, nada
//     baixado. Ele exercita cada passo de ponta a ponta, mas não prova a
//     qualidade da transcrição nem do rastreamento: o whisper pode devolver
//     zero palavras (ou uma alucinação curta) e o rastreamento não acha rosto.
//
// Pontos de extensão: `PASSOS_AUTOTESTE`. Um passo marcado com `pendente`
// aparece como ainda não disponível. O `mixar` foi ligado no T17 e o `qa` no T18.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Envelope, Mensagem } from './cli.ts';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario, pastaMotor } from './motor.ts';
import { pastaSeuEditor } from './pastas.ts';

// ------------------------------------------------------------ tipos

export type EstadoPasso = 'ok' | 'falhou' | 'pulado' | 'indisponivel';

export type PassoAutoteste = {
  nome: string;
  titulo: string;
  /** `true` passou, `false` falhou, `null` não rodou (pulado ou ainda não disponível). */
  ok: boolean | null;
  estado: EstadoPasso;
  tempoS: number;
  erro?: string;
  codigo?: string;
  dica?: string;
  detalhes?: Record<string, unknown>;
};

export type ResultadoAutoteste = {
  ok: boolean;
  versao: string | null;
  motor: string;
  /** Pasta temporária usada (apagada no fim, salvo com `manter`). */
  pasta: string;
  mantida: boolean;
  amostra: { origem: 'embutida' | 'sintetica'; duracaoS: number } | null;
  passos: PassoAutoteste[];
  tempoTotalS: number;
  /** Uma linha em PT-BR para o agente repetir ao usuário. */
  resumo: string;
};

/** Estado compartilhado entre os passos. */
export type ContextoAutoteste = {
  /** Pasta de trabalho temporária (vale como `SEUEDITOR_PASTA` durante o teste). */
  trabalho: string;
  /** Pasta do projeto do autoteste (depois do `receber`). */
  projeto: string | null;
  amostra: string | null;
  amostraEmbutida: boolean;
  /** Roda um subcomando da CLI no mesmo processo e devolve o envelope (`--json`). */
  cli: (argv: string[]) => Promise<Envelope<Record<string, unknown>>>;
  /** Dados devolvidos pelos passos anteriores, pelo nome do passo. */
  anteriores: Record<string, Record<string, unknown> | undefined>;
};

export type DefinicaoPasso = {
  nome: string;
  titulo: string;
  /** Dica padrão para o agente quando o passo falha sem dica própria. */
  dica: string;
  /** Ticket que vai ligar o passo; enquanto existir, o passo aparece como "ainda não disponível". */
  pendente?: string;
  /** Roda o passo; lança `ErroSeuEditor` (ou devolve um envelope com `ok: false`) para falhar. */
  executar?: (c: ContextoAutoteste) => Promise<Record<string, unknown> | void>;
};

// ------------------------------------------------------------ amostra

/** Amostra opcional embutida no pacote (no ZIP: `.motor/autoteste/amostra.mp4`). */
export const ARQUIVO_AMOSTRA = new URL('../autoteste/amostra.mp4', import.meta.url);
export const DURACAO_SINTETICA_S = 6;

/**
 * Vídeo sintético vertical: padrão de teste com relógio e rajadas de tom de
 * 0,9 s com pausas de 0,6 s (o `cortes` acha silêncios para cortar).
 */
export async function gerarAmostraSintetica(destino: string): Promise<void> {
  const d = DURACAO_SINTETICA_S;
  const r = await executarBinario(
    'ffmpeg',
    [
      '-nostdin', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', `testsrc2=size=1080x1920:rate=30:duration=${d}`,
      '-f', 'lavfi', '-i', `sine=frequency=220:sample_rate=48000:duration=${d}`,
      '-filter_complex', "[1:a]volume='if(lt(mod(t,1.5),0.9),1,0)':eval=frame,tremolo=f=5:d=0.7[a]",
      '-map', '0:v', '-map', '[a]',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-ac', '2', '-b:a', '128k',
      '-movflags', '+faststart',
      destino,
    ],
    { timeoutMs: 120_000 },
  );
  if (r.codigo !== 0 || !existsSync(destino)) {
    throw new ErroSeuEditor('amostra-falhou', 'O ffmpeg do motor não conseguiu gerar o vídeo de teste.', {
      dica: 'O ffmpeg do Seu Editor pode estar danificado. Retome a instalação do motor.',
      detalhes: { final: r.stderr.slice(-800) },
    });
  }
}

// ------------------------------------------------------------ passos

/** Falha o passo se o envelope não veio ok. */
function exigirOk(env: Envelope<Record<string, unknown>>, comando: string): Record<string, unknown> {
  if (env.ok) return env.dados ?? {};
  const e = env.erros[0];
  throw new ErroSeuEditor(e?.codigo ?? 'falha', e?.mensagem ?? `O comando \`seueditor ${comando}\` falhou.`, {
    dica: e?.dica,
    detalhes: { comando, ...(e?.detalhes ?? {}) },
  });
}

/** Plano mínimo da edição de teste: um bloco do catálogo e a legenda. */
function decupagemDeTeste(projeto: string, duracaoS: number): unknown {
  const fim = Math.min(2, Math.max(0.9, duracaoS - 0.2));
  return {
    versao: 1,
    projeto,
    estilo: 'dinamico-creator',
    resumo: 'Autoteste do Seu Editor.',
    legenda: { ativa: true },
    eventos: [
      { id: 'e1-teste', tipo_momento: 'enfase_palavra', inicio: 0.2, fim: Number(fim.toFixed(3)), bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'TESTE' } },
    ],
    extras: [],
  };
}

const DICA_MOTOR = 'Uma parte do motor está faltando ou danificada. Retome a instalação do motor (references/instalacao-e-retomada.md) e rode o autoteste de novo.';

export const PASSOS_AUTOTESTE: readonly DefinicaoPasso[] = [
  {
    nome: 'motor',
    titulo: 'Motor (Node, ffmpeg, whisper, Chrome, HyperFrames, MediaPipe)',
    dica: DICA_MOTOR,
    async executar(c) {
      const env = await c.cli(['motor', 'verificar']);
      if (!env.ok) {
        const faltando = ((env.dados?.componentes as { nome: string; ok: boolean }[] | undefined) ?? []).filter((x) => !x.ok).map((x) => x.nome);
        throw new ErroSeuEditor('motor-incompleto', `Falta ou está danificado no motor: ${faltando.join(', ') || 'algum componente'}.`, {
          dica: DICA_MOTOR,
          detalhes: { faltando },
        });
      }
      return { componentes: ((env.dados?.componentes as unknown[]) ?? []).length };
    },
  },
  {
    nome: 'amostra',
    titulo: 'Vídeo de teste',
    dica: 'O ffmpeg do Seu Editor não conseguiu criar o vídeo de teste. Retome a instalação do motor.',
    async executar(c) {
      const destino = join(c.trabalho, 'amostra.mp4');
      if (existsSync(ARQUIVO_AMOSTRA)) {
        copyFileSync(ARQUIVO_AMOSTRA, destino);
        c.amostraEmbutida = true;
      } else {
        await gerarAmostraSintetica(destino);
      }
      c.amostra = destino;
      return { origem: c.amostraEmbutida ? 'embutida' : 'sintetica', bytes: statSync(destino).size };
    },
  },
  {
    nome: 'receber',
    titulo: 'Receber o vídeo',
    dica: 'Confira se há espaço em disco e permissão de escrita na pasta Seu Editor.',
    async executar(c) {
      const d = exigirOk(await c.cli(['receber', c.amostra!, '--projeto', 'autoteste']), 'receber');
      c.projeto = String(d.pasta);
      const clipe = (d.recebidos as { duracaoS: number }[])[0];
      return { duracaoS: clipe?.duracaoS ?? null };
    },
  },
  {
    nome: 'normalizar',
    titulo: 'Preparar o vídeo (normalização)',
    dica: 'O ffmpeg do Seu Editor falhou ao converter o vídeo. Retome a instalação do motor.',
    async executar(c) {
      const d = exigirOk(await c.cli(['normalizar', '--projeto', c.projeto!]), 'normalizar');
      const clipes = d.clipes as { estado: string }[];
      if (!clipes.length || clipes.some((x) => x.estado === 'falhou')) throw new ErroSeuEditor('normalizar-falhou', 'A normalização não terminou.');
      return { clipes: clipes.length };
    },
  },
  {
    nome: 'transcrever',
    titulo: 'Transcrever a fala',
    dica: 'O whisper ou o modelo de transcrição não rodou. Retome a instalação do motor (o modelo tem ~550 MB).',
    async executar(c) {
      const d = exigirOk(await c.cli(['transcrever', '--projeto', c.projeto!]), 'transcrever');
      const clipe = (d.clipes as { palavras: number; idioma: string }[])[0]!;
      if (c.amostraEmbutida && !clipe.palavras) {
        throw new ErroSeuEditor('transcricao-vazia', 'O vídeo de teste tem fala, mas nenhuma palavra foi transcrita.', {
          dica: 'O modelo de transcrição pode estar danificado. Retome a instalação do motor.',
        });
      }
      return { palavras: clipe.palavras, idioma: clipe.idioma };
    },
  },
  {
    nome: 'cortes',
    titulo: 'Achar pausas e cortar',
    dica: 'Rode o autoteste com --manter e mande a pasta para o suporte.',
    async executar(c) {
      exigirOk(await c.cli(['cortes', 'sugerir', '--projeto', c.projeto!]), 'cortes sugerir');
      const d = exigirOk(await c.cli(['cortes', 'timeline', '--projeto', c.projeto!]), 'cortes timeline');
      return { duracaoOriginalS: d.duracaoOriginalS, duracaoS: d.duracaoS, trechos: d.trechos };
    },
  },
  {
    nome: 'rastrear',
    titulo: 'Rastrear o rosto (Chrome + MediaPipe)',
    dica: 'O Chrome ou o MediaPipe do Seu Editor não abriu. Retome a instalação do motor; se o Mac pedir permissão para o "chrome-headless-shell", permita.',
    async executar(c) {
      const d = exigirOk(await c.cli(['rastrear', '--projeto', c.projeto!]), 'rastrear');
      const clipe = (d.clipes as { fracaoComRosto: number }[])[0]!;
      if (c.amostraEmbutida && clipe.fracaoComRosto < 0.5) {
        throw new ErroSeuEditor('rosto-nao-encontrado', 'O vídeo de teste tem um rosto, mas o rastreamento não o encontrou.', {
          dica: 'Os modelos do MediaPipe podem estar danificados. Retome a instalação do motor.',
        });
      }
      return { fracaoComRosto: clipe.fracaoComRosto };
    },
  },
  {
    nome: 'compor',
    titulo: 'Montar a edição (HyperFrames)',
    dica: 'O HyperFrames ou as fontes do estilo não estão completos. Retome a instalação do motor e rode `seueditor estilo fontes dinamico-creator`.',
    async executar(c) {
      const tl = JSON.parse(readFileSync(join(c.projeto!, 'timeline.json'), 'utf8')) as { projeto: string; duracaoS: number };
      writeFileSync(join(c.projeto!, 'decupagem.json'), JSON.stringify(decupagemDeTeste(tl.projeto, tl.duracaoS), null, 2));
      const d = exigirOk(await c.cli(['compor', c.projeto!, '--sem-perfil']), 'compor');
      const lint = d.lint as { ok: boolean; erros: number } | null;
      if (lint && !lint.ok) throw new ErroSeuEditor('lint-falhou', `O HyperFrames achou ${lint.erros} erro(s) na composição de teste.`);
      return { quadros: d.quadros, instancias: (d.instancias as unknown[]).length };
    },
  },
  {
    nome: 'mixar',
    titulo: 'Mixar o áudio (voz, trilha e efeitos)',
    dica: 'Rode o autoteste com --manter e mande a pasta para o suporte.',
    // T17: mixa (com o catálogo de som do pacote; vazio até o acervo, o que dá
    // só a voz, com avisos) e recompõe para ligar o `audio-final.wav` na
    // composição: o `renderizar` passa a usá-lo e o `conferir` cobra o loudness.
    async executar(c) {
      const d = exigirOk(await c.cli(['mixar', c.projeto!]), 'mixar');
      if (!existsSync(join(c.projeto!, 'audio-final.wav'))) {
        throw new ErroSeuEditor('mixagem-ausente', 'A mixagem terminou sem gravar o audio-final.wav.');
      }
      const comp = exigirOk(await c.cli(['compor', c.projeto!, '--sem-perfil', '--sem-lint']), 'compor');
      const audio = comp.audio as { origem: string } | undefined;
      if (audio?.origem !== 'audio-final') throw new ErroSeuEditor('mixagem-nao-ligada', 'A composição não pegou o audio-final.wav.');
      return { loudness: d.loudness, trilha: d.trilha, sfx: d.sfx };
    },
  },
  {
    nome: 'renderizar',
    titulo: 'Renderizar o MP4',
    dica: 'O render não terminou. Confira o espaço em disco; se tiver, retome a instalação do motor.',
    async executar(c) {
      const d = exigirOk(await c.cli(['renderizar', c.projeto!]), 'renderizar');
      return { arquivo: d.arquivo, audio: d.audio, tempos: d.tempos, conformidade: d.conformidade };
    },
  },
  {
    nome: 'conferir',
    titulo: 'Conferir o MP4 final (D20)',
    dica: 'O MP4 saiu fora do padrão. Rode o autoteste com --manter e mande a pasta para o suporte.',
    async executar(c) {
      const r = c.anteriores.renderizar as { audio: string; conformidade: ConformidadeLida } | undefined;
      if (!r) throw new ErroSeuEditor('sem-render', 'Não há MP4 para conferir.');
      return conferirMp4(r.conformidade, r.audio === 'audio-final', c.amostraEmbutida);
    },
  },
  {
    nome: 'qa',
    titulo: 'Conferência automática (QA)',
    dica: 'Rode o autoteste com --manter e mande a pasta para o suporte.',
    // T18: o QA roda de ponta a ponta no MP4 final (Chrome, ffmpeg, ffprobe).
    // O vídeo de teste não é um vídeo editado de verdade (o tom sintético não
    // tem fala, o rastreamento pode não achar rosto, o plano é mínimo): falhas
    // de visual, ritmo e sincronia são do conteúdo e não contam. O que conta é
    // o QA terminar e o que ele mede do arquivo: MP4 (D20) e áudio. Como no
    // `conferir`, a taxa do AAC só é cobrada com a amostra embutida (o tom
    // sintético fica em ~160 kb/s).
    async executar(c) {
      const d = exigirOk(await c.cli(['qa', c.projeto!, '--final']), 'qa');
      type Item = { categoria: string; estado: string; regra: string; mensagem: string; medidas?: { problemas?: string[] } };
      const itens = (d.itens ?? []) as Item[];
      const soTaxa = (i: Item) => i.regra === 'd20' && !!i.medidas?.problemas?.length && i.medidas.problemas.every((x) => /kb\/s/.test(x));
      const graves = itens.filter(
        (i) => i.estado === 'falha' && (i.categoria === 'mp4' || i.categoria === 'audio') && !(soTaxa(i) && !c.amostraEmbutida),
      );
      if (graves.length) {
        throw new ErroSeuEditor('qa-reprovou', `O QA reprovou o MP4 de teste: ${graves.map((i) => i.mensagem).join(' ')}`, {
          detalhes: { falhas: graves.map((i) => i.regra) },
        });
      }
      return { resumo: d.resumo, folhas: ((d.folhas ?? []) as unknown[]).length };
    },
  },
];

type ConformidadeLida = {
  video: { codec: string; perfil: string; largura: number; altura: number; fps: string };
  audio: { codec: string; taxa: number; canais: number; kbps: number };
  loudness: { lufs: number; picoDbtp: number } | null;
  duracaoS: number;
  problemas: string[];
};

/**
 * Confere o MP4 contra a D20. Sem mixagem, o loudness e a taxa do áudio
 * dependem do áudio bruto do vídeo de teste e não são cobrados. Com a mixagem
 * (T17), o loudness é cobrado sempre; a taxa (192 kb/s) só com a amostra
 * embutida (fala de verdade): no tom sintético, o AAC do ffmpeg não precisa
 * de todos os bits e fica em ~160 kb/s.
 */
export function conferirMp4(c: ConformidadeLida, mixado: boolean, conteudoReal = true): Record<string, unknown> {
  const problemas: string[] = [];
  if (c.video.codec !== 'h264' || c.video.perfil !== 'High') problemas.push(`vídeo ${c.video.codec} ${c.video.perfil} (esperado H.264 High)`);
  if (c.video.largura !== 1080 || c.video.altura !== 1920) problemas.push(`resolução ${c.video.largura}×${c.video.altura} (esperado 1080×1920)`);
  if (c.video.fps !== '30/1') problemas.push(`fps ${c.video.fps} (esperado 30/1)`);
  if (c.audio.codec !== 'aac' || c.audio.taxa !== 48000 || c.audio.canais !== 2) problemas.push(`áudio ${c.audio.codec} ${c.audio.taxa} Hz ${c.audio.canais} canais (esperado AAC 48 kHz estéreo)`);
  const naoConferido: string[] = [];
  if (mixado) {
    if (!conteudoReal) naoConferido.push(`taxa do áudio (${c.audio.kbps} kb/s): o tom sintético não usa os 192 kb/s do AAC`);
    else if (Math.abs(c.audio.kbps - 192) > 12) problemas.push(`áudio a ${c.audio.kbps} kb/s (esperado 192)`);
    if (!c.loudness || Math.abs(c.loudness.lufs + 14) > 1) problemas.push(`loudness ${c.loudness?.lufs ?? '?'} LUFS (esperado -14)`);
    if (!c.loudness || !(c.loudness.picoDbtp < -1)) problemas.push(`pico ${c.loudness?.picoDbtp ?? '?'} dBTP (esperado abaixo de -1)`);
  } else {
    naoConferido.push('loudness (-14 LUFS, pico abaixo de -1 dBTP) e taxa do áudio: dependem da mixagem (T17)');
  }
  if (problemas.length) {
    throw new ErroSeuEditor('fora-da-d20', `O MP4 de teste saiu fora do padrão: ${problemas.join('; ')}.`, { detalhes: { problemas } });
  }
  return { video: c.video, audio: c.audio, loudness: c.loudness, duracaoS: c.duracaoS, naoConferido };
}

// ------------------------------------------------------------ execução

export type OpcoesAutoteste = {
  /** Não apaga a pasta temporária no fim (para mandar ao suporte). */
  manter?: boolean;
  /** Progresso legível (uma linha por passo). Padrão: stderr. */
  progresso?: (linha: string) => void;
  /** Só para testes: troca a lista de passos. */
  passos?: readonly DefinicaoPasso[];
};

const fmtS = (s: number) => s.toFixed(1).replace('.', ',');

function versaoInstalada(motor: string): string | null {
  for (const arq of [join(motor, 'instalado.json'), new URL('../versao.json', import.meta.url)]) {
    try {
      const v = (JSON.parse(readFileSync(arq, 'utf8')) as { versao?: unknown }).versao;
      if (typeof v === 'string') return v;
    } catch {
      // tenta o próximo
    }
  }
  return null;
}

/** Remove pastas de autotestes interrompidos (mais de 6 h). */
function limparAntigas(base: string): void {
  if (!existsSync(base)) return;
  const limite = Date.now() - 6 * 3600_000;
  for (const nome of readdirSync(base)) {
    const p = join(base, nome);
    try {
      if (statSync(p).mtimeMs < limite) rmSync(p, { recursive: true, force: true });
    } catch {
      // ignora
    }
  }
}

/** Roda o autoteste. Nunca lança: o resultado diz o que falhou. */
export async function rodarAutoteste(opcoes: OpcoesAutoteste = {}): Promise<{ resultado: ResultadoAutoteste; avisos: Mensagem[] }> {
  const t0 = performance.now();
  const progresso = opcoes.progresso ?? ((l: string) => process.stderr.write(`${l}\n`));
  const definicoes = opcoes.passos ?? PASSOS_AUTOTESTE;
  const motor = pastaMotor();
  const base = join(pastaSeuEditor(), '.autoteste');
  limparAntigas(base);
  const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
  const trabalho = join(base, `${id}-${process.pid}`);
  mkdirSync(trabalho, { recursive: true });

  // A CLI roda no mesmo processo, com a pasta temporária no lugar da pasta de
  // trabalho (o motor continua o mesmo).
  const envAntes = { pasta: process.env.SEUEDITOR_PASTA, motor: process.env.SEUEDITOR_MOTOR };
  process.env.SEUEDITOR_MOTOR = motor;
  process.env.SEUEDITOR_PASTA = trabalho;
  const { executarCli } = await import('./cli.ts');
  const { comandos } = await import('./comandos/index.ts');
  const ctx: ContextoAutoteste = {
    trabalho,
    projeto: null,
    amostra: null,
    amostraEmbutida: false,
    anteriores: {},
    async cli(argv) {
      let saida = '';
      await executarCli([...argv, '--json'], comandos, { stdout: (t) => (saida += t), stderr: () => {} });
      return JSON.parse(saida.trim().split('\n').at(-1)!) as Envelope<Record<string, unknown>>;
    },
  };

  const passos: PassoAutoteste[] = [];
  const avisos: Mensagem[] = [];
  let falhou = false;
  try {
    for (const [i, def] of definicoes.entries()) {
      const rotulo = `Autoteste [${i + 1}/${definicoes.length}] ${def.titulo}`;
      if (def.pendente || !def.executar) {
        passos.push({ nome: def.nome, titulo: def.titulo, ok: null, estado: 'indisponivel', tempoS: 0, detalhes: { ticket: def.pendente ?? null } });
        progresso(`${rotulo}: ainda não disponível nesta versão.`);
        continue;
      }
      if (falhou) {
        passos.push({ nome: def.nome, titulo: def.titulo, ok: null, estado: 'pulado', tempoS: 0 });
        continue;
      }
      progresso(`${rotulo}...`);
      const ti = performance.now();
      try {
        const detalhes = (await def.executar(ctx)) ?? undefined;
        ctx.anteriores[def.nome] = detalhes;
        const tempoS = Number(((performance.now() - ti) / 1000).toFixed(1));
        passos.push({ nome: def.nome, titulo: def.titulo, ok: true, estado: 'ok', tempoS, ...(detalhes ? { detalhes } : {}) });
        progresso(`${rotulo}: ok (${fmtS(tempoS)} s)`);
      } catch (erro) {
        falhou = true;
        const tempoS = Number(((performance.now() - ti) / 1000).toFixed(1));
        const e = erro instanceof ErroSeuEditor ? erro : null;
        const mensagem = erro instanceof Error ? erro.message : String(erro);
        passos.push({
          nome: def.nome,
          titulo: def.titulo,
          ok: false,
          estado: 'falhou',
          tempoS,
          erro: mensagem,
          codigo: e?.codigo ?? 'erro-inesperado',
          dica: e?.dica ?? def.dica,
          ...(e?.detalhes ? { detalhes: e.detalhes } : {}),
        });
        progresso(`${rotulo}: FALHOU (${mensagem})`);
      }
    }
  } finally {
    if (envAntes.pasta === undefined) delete process.env.SEUEDITOR_PASTA;
    else process.env.SEUEDITOR_PASTA = envAntes.pasta;
    if (envAntes.motor === undefined) delete process.env.SEUEDITOR_MOTOR;
    else process.env.SEUEDITOR_MOTOR = envAntes.motor;
    if (!opcoes.manter) {
      rmSync(trabalho, { recursive: true, force: true });
      try {
        if (!readdirSync(base).length) rmSync(base, { recursive: true, force: true });
      } catch {
        // ignora
      }
    }
  }

  const indisponiveis = passos.filter((p) => p.estado === 'indisponivel');
  if (indisponiveis.length) {
    avisos.push({
      codigo: 'passos-indisponiveis',
      mensagem: `Ainda não disponíveis nesta versão (não contam no resultado): ${indisponiveis.map((p) => p.titulo).join('; ')}.`,
    });
  }
  const amostraPasso = passos.find((p) => p.nome === 'amostra' && p.ok);
  const receber = passos.find((p) => p.nome === 'receber' && p.ok);
  const tempoTotalS = Number(((performance.now() - t0) / 1000).toFixed(1));
  const quebrado = passos.find((p) => p.estado === 'falhou');
  const resultado: ResultadoAutoteste = {
    ok: !quebrado,
    versao: versaoInstalada(motor),
    motor,
    pasta: trabalho,
    mantida: !!opcoes.manter,
    amostra: amostraPasso
      ? { origem: (amostraPasso.detalhes?.origem as 'embutida' | 'sintetica') ?? 'sintetica', duracaoS: Number(receber?.detalhes?.duracaoS ?? DURACAO_SINTETICA_S) }
      : null,
    passos,
    tempoTotalS,
    resumo: quebrado
      ? `O autoteste parou em "${quebrado.titulo}": ${quebrado.erro}`
      : `Autoteste verde: ${passos.filter((p) => p.ok).length} passos ok em ${fmtS(tempoTotalS)} s${indisponiveis.length ? ` (${indisponiveis.length} ainda não disponíveis nesta versão)` : ''}.`,
  };
  return { resultado, avisos };
}

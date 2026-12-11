// `seueditor motor verificar`: confere cada componente do runtime portátil
// (`.motor/runtime`) e informa versão e caminho de cada um.

import { statSync } from 'node:fs';
import type { Comando } from '../cli.ts';
import { ErroSeuEditor } from '../erros.ts';
import {
  ErroMotor,
  TAMANHO_MODELO,
  VERSOES_ESPERADAS,
  caminhoEsperado,
  caminhoRecurso,
  executarBinario,
  pastaMotor,
  pastaRuntime,
  resolverMediapipe,
  resolverRecurso,
  versaoHyperframes,
  versaoMediapipe,
  type Componente,
  type Recurso,
} from '../motor.ts';

export type EstadoComponente = {
  nome: Componente | Recurso;
  ok: boolean;
  versao: string | null;
  versaoEsperada: string;
  caminho: string;
  /** Motivo da falha, em PT-BR (só quando `ok` é `false`). */
  erro?: string;
};

export type ResultadoVerificacao = {
  ok: boolean;
  motor: string;
  runtime: string;
  componentes: EstadoComponente[];
};

const TIMEOUT_MS = 15_000;

/** Extrai a versão da saída de `--version` de cada binário. */
const LEITORES_VERSAO: Readonly<Record<Componente, { args: string[]; padrao: RegExp }>> = {
  node: { args: ['--version'], padrao: /^v(\d+\.\d+\.\d+)/m },
  ffmpeg: { args: ['-hide_banner', '-version'], padrao: /^ffmpeg version n?(\S+?)(?:-|\s)/m },
  ffprobe: { args: ['-hide_banner', '-version'], padrao: /^ffprobe version n?(\S+?)(?:-|\s)/m },
  'whisper-cli': { args: ['--version'], padrao: /whisper\.cpp version:\s*(\S+)/ },
  chrome: { args: ['--version'], padrao: /(\d+\.\d+\.\d+\.\d+)/ },
};

async function verificarBinario(nome: Componente): Promise<EstadoComponente> {
  const base = { nome, versaoEsperada: VERSOES_ESPERADAS[nome], caminho: caminhoEsperado(nome) };
  try {
    const leitor = LEITORES_VERSAO[nome];
    const r = await executarBinario(nome, leitor.args, { timeoutMs: TIMEOUT_MS });
    const versao = leitor.padrao.exec(`${r.stdout}\n${r.stderr}`)?.[1] ?? null;
    if (r.codigo !== 0) {
      return { ...base, ok: false, versao, erro: `"${nome} ${leitor.args.join(' ')}" saiu com código ${r.codigo ?? r.sinal}.` };
    }
    if (versao !== base.versaoEsperada) {
      return { ...base, ok: false, versao, erro: `Versão ${versao ?? 'desconhecida'}; esperada ${base.versaoEsperada}.` };
    }
    return { ...base, ok: true, versao };
  } catch (erro) {
    return { ...base, ok: false, versao: null, erro: mensagemDe(erro) };
  }
}

function verificarModelo(): EstadoComponente {
  const base = { nome: 'modelo' as const, versaoEsperada: VERSOES_ESPERADAS.modelo, caminho: caminhoRecurso('modelo') };
  try {
    const tamanho = statSync(resolverRecurso('modelo')).size;
    if (tamanho !== TAMANHO_MODELO) {
      return {
        ...base,
        ok: false,
        versao: null,
        erro: `O modelo tem ${tamanho} bytes; esperado ${TAMANHO_MODELO} (download incompleto ou arquivo trocado).`,
      };
    }
    return { ...base, ok: true, versao: VERSOES_ESPERADAS.modelo };
  } catch (erro) {
    return { ...base, ok: false, versao: null, erro: mensagemDe(erro) };
  }
}

function verificarHyperframes(): EstadoComponente {
  const base = {
    nome: 'hyperframes' as const,
    versaoEsperada: VERSOES_ESPERADAS.hyperframes,
    caminho: caminhoRecurso('hyperframes'),
  };
  try {
    resolverRecurso('hyperframes');
    const versao = versaoHyperframes();
    if (versao !== base.versaoEsperada) {
      return { ...base, ok: false, versao, erro: `Versão ${versao ?? 'desconhecida'}; esperada ${base.versaoEsperada}.` };
    }
    return { ...base, ok: true, versao };
  } catch (erro) {
    return { ...base, ok: false, versao: null, erro: mensagemDe(erro) };
  }
}

function verificarMediapipe(): EstadoComponente {
  const base = {
    nome: 'mediapipe' as const,
    versaoEsperada: VERSOES_ESPERADAS.mediapipe,
    caminho: caminhoRecurso('mediapipe'),
  };
  try {
    resolverMediapipe();
    const versao = versaoMediapipe();
    if (versao !== base.versaoEsperada) {
      return { ...base, ok: false, versao, erro: `Versão ${versao ?? 'desconhecida'}; esperada ${base.versaoEsperada}.` };
    }
    return { ...base, ok: true, versao };
  } catch (erro) {
    if (erro instanceof ErroMotor && erro.caminhoEsperado !== base.caminho) {
      return { ...base, ok: false, versao: null, erro: `Falta ou está incompleto: ${erro.caminhoEsperado}.` };
    }
    return { ...base, ok: false, versao: null, erro: mensagemDe(erro) };
  }
}

function mensagemDe(erro: unknown): string {
  if (erro instanceof ErroMotor && erro.motivo === 'ausente') return 'Não instalado.';
  if (erro instanceof ErroMotor) return 'Existe, mas não é executável.';
  return erro instanceof Error ? erro.message : String(erro);
}

export async function verificarMotor(): Promise<ResultadoVerificacao> {
  const binarios = await Promise.all(
    (['node', 'ffmpeg', 'ffprobe', 'whisper-cli'] as const).map((c) => verificarBinario(c)),
  );
  const componentes = [
    ...binarios,
    verificarModelo(),
    verificarHyperframes(),
    await verificarBinario('chrome'),
    verificarMediapipe(),
  ];
  return {
    ok: componentes.every((c) => c.ok),
    motor: pastaMotor(),
    runtime: pastaRuntime(),
    componentes,
  };
}

function texto(r: ResultadoVerificacao): string {
  const largura = Math.max(...r.componentes.map((c) => c.nome.length));
  const larguraVersao = Math.max(...r.componentes.map((c) => (c.versao ?? '').length));
  const linhas = [`Motor: ${r.motor}`, ''];
  for (const c of r.componentes) {
    const estado = c.ok ? 'OK   ' : 'FALHA';
    const detalhe = c.ok ? `${(c.versao ?? '').padEnd(larguraVersao)}  ${c.caminho}` : `${c.erro} (${c.caminho})`;
    linhas.push(`  ${estado}  ${c.nome.padEnd(largura)}  ${detalhe}`);
  }
  linhas.push('', r.ok ? 'Tudo certo com o motor.' : 'O motor está incompleto.');
  return linhas.join('\n');
}

const verificar: Comando = {
  nome: 'verificar',
  descricao: 'Confere os componentes do motor (node, ffmpeg, ffprobe, whisper-cli, modelo, hyperframes, chrome, mediapipe).',
  async executar(ctx) {
    const resultado = await verificarMotor();
    if (!resultado.ok) {
      const faltando = resultado.componentes.filter((c) => !c.ok).map((c) => c.nome);
      const resumo = `O motor está incompleto. Com problema: ${faltando.join(', ')}.`;
      throw new ErroSeuEditor(
        'motor-incompleto',
        ctx.json ? resumo : `${resumo}\n\n${texto(resultado)}`,
        {
          dica:
            process.platform === 'win32'
              ? 'Refaça a instalação do Seu Editor (skill `seueditor-instalar`), que roda `instalador/runtime.ps1`.'
              : 'Refaça a instalação do Seu Editor (skill `seueditor-instalar`), que roda `instalador/runtime.sh`.',
          detalhes: { componentes: faltando },
          dados: resultado,
        },
      );
    }
    return { dados: resultado, texto: texto(resultado) };
  },
};

export const motor: Comando = {
  nome: 'motor',
  descricao: 'Runtime portátil do Seu Editor (.motor/runtime).',
  subcomandos: [verificar],
};

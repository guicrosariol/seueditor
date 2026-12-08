// `seueditor perfil validar|salvar`: o perfil.md da marca (T21).
//
//   perfil validar [arquivo] [--estilo <id>]
//   perfil salvar [--perfil arquivo] [--nome ...] [--arroba ...] [--nicho ...] [--logo arquivo] [--estilo id]
//                 [--conselho CRM-SP] [--uf SP] [--registro 123456] [--especialidade ...] [--rqe ...]
//                 [--cor-acento #hex] [--cor-fundo #hex] ... [--fonte-display "Família (pesos)"] ...
//                 [--remover chave,chave]
//
// Sem arquivo, usa `<pasta de trabalho>/perfil.md`. `salvar` cria o arquivo ou
// atualiza só as chaves passadas (modo "atualizar marca"); o resto do perfil
// (notas) fica intacto.

import type { Comando, Contexto, DefinicaoOpcao } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { caminhoPerfil, CHAVES_CREDENCIAL, CORES_PERFIL, salvarPerfil, validarPerfil, type DadosMarca } from '../marca.ts';
import { PAPEIS_FONTE } from '../perfil.ts';

const opcaoCor = (c: string): DefinicaoOpcao => ({
  nome: `cor-${c.replace(/_/g, '-')}`,
  descricao: `Cor \`${c}\` em hexadecimal (#RRGGBB).`,
  tipo: 'texto',
});
const opcaoFonte = (p: string): DefinicaoOpcao => ({
  nome: `fonte-${p}`,
  descricao: `Fonte de ${p} do Google Fonts, ex.: "Poppins (800, 900)".`,
  tipo: 'texto',
});

const validar: Comando = {
  nome: 'validar',
  descricao: 'Confere o perfil.md: valores, logo, fontes no computador e o que ainda falta preencher.',
  uso: '[arquivo]',
  opcoes: [{ nome: 'estilo', descricao: 'Estilo em que a marca é aplicada. Padrão: dinamico-creator.', tipo: 'texto' }],
  executar(ctx) {
    if (ctx.args.length > 1) throw new ErroUso('argumentos-demais', 'Informe só um perfil.md.');
    const arquivo = ctx.args[0] ?? caminhoPerfil();
    const r = validarPerfil(arquivo, typeof ctx.opcoes.estilo === 'string' ? ctx.opcoes.estilo : undefined);
    const d = r.dados;
    return {
      dados: d,
      avisos: r.avisos,
      texto: [
        `Perfil válido: ${d.arquivo}`,
        `Marca: ${d.marca.nome ?? '(sem nome)'} ${d.marca.arroba ?? ''}`.trimEnd(),
        d.faltando.length ? `Ainda falta: ${d.faltando.join(', ')}.` : 'Tudo preenchido.',
      ].join('\n'),
    };
  },
};

function texto(ctx: Contexto, nome: string): string | undefined {
  const v = ctx.opcoes[nome];
  return typeof v === 'string' ? v : undefined;
}

const salvar: Comando = {
  nome: 'salvar',
  descricao: 'Cria ou atualiza a seção Marca do perfil.md (só as chaves passadas) e copia o logo para marca/.',
  opcoes: [
    { nome: 'perfil', descricao: 'Arquivo do perfil. Padrão: perfil.md da pasta de trabalho.', tipo: 'texto' },
    { nome: 'nome', descricao: 'Nome da marca (como aparece nos vídeos).', tipo: 'texto' },
    { nome: 'arroba', descricao: '@ da marca.', tipo: 'texto' },
    { nome: 'nicho', descricao: 'Nicho e público.', tipo: 'texto' },
    { nome: 'logo', descricao: 'Arquivo do logo (PNG, SVG, JPG ou WEBP); é copiado para marca/.', tipo: 'texto' },
    { nome: 'estilo', descricao: 'Estilo escolhido (id de `seueditor estilo listar`).', tipo: 'texto' },
    { nome: 'conselho', descricao: 'Conselho profissional com a UF, ex.: CRM-SP, OAB-RJ, CRO-MG, CREFITO-3, CNPI.', tipo: 'texto' },
    { nome: 'uf', descricao: 'UF do conselho, se não veio junto (ex.: SP).', tipo: 'texto' },
    { nome: 'registro', descricao: 'Número no conselho (ex.: 123456).', tipo: 'texto' },
    { nome: 'especialidade', descricao: 'Especialidade (ex.: Cardiologia; CPA-20 no Pregão).', tipo: 'texto' },
    { nome: 'rqe', descricao: 'RQE da especialidade, quando o conselho pede.', tipo: 'texto' },
    ...CORES_PERFIL.map(opcaoCor),
    ...PAPEIS_FONTE.map(opcaoFonte),
    { nome: 'remover', descricao: 'Chaves a apagar, separadas por vírgula (ex.: logo,cor_acento_2).', tipo: 'texto' },
  ],
  executar(ctx) {
    if (ctx.args.length) throw new ErroUso('argumento-inesperado', `Argumento inesperado: ${ctx.args.join(' ')}.`, { dica: 'Use --perfil <arquivo>.' });
    const dados: DadosMarca = { cores: {}, fontes: {} };
    for (const k of ['nome', 'arroba', 'nicho', 'logo', 'estilo', ...CHAVES_CREDENCIAL] as const) {
      const v = texto(ctx, k);
      if (v !== undefined) dados[k] = v;
    }
    for (const c of CORES_PERFIL) {
      const v = texto(ctx, `cor-${c.replace(/_/g, '-')}`);
      if (v !== undefined) dados.cores![c] = v;
    }
    for (const p of PAPEIS_FONTE) {
      const v = texto(ctx, `fonte-${p}`);
      if (v !== undefined) dados.fontes![p] = v;
    }
    const remover = texto(ctx, 'remover');
    for (const chave of remover ? remover.split(',').map((s) => s.trim()).filter(Boolean) : []) {
      if (['nome', 'arroba', 'nicho', 'logo', 'estilo', ...CHAVES_CREDENCIAL].includes(chave)) dados[chave as 'nome'] = null;
      else if (chave.startsWith('cor_')) dados.cores![chave.slice(4)] = null;
      else if (chave.startsWith('fonte_')) dados.fontes![chave.slice(6)] = null;
      else throw new ErroUso('chave-desconhecida', `Não sei remover "${chave}".`, { dica: 'Use nome, arroba, nicho, logo, estilo, conselho, uf, registro, especialidade, rqe, cor_<nome> ou fonte_<papel>.' });
    }
    const nada = Object.keys(dados).every((k) => {
      const v = dados[k as keyof DadosMarca];
      return v === undefined || (typeof v === 'object' && v !== null && !Object.keys(v).length);
    });
    if (nada) throw new ErroUso('nada-a-gravar', 'Nenhum dado da marca foi passado.', { dica: 'Rode `seueditor perfil salvar --help`.' });
    const r = salvarPerfil(texto(ctx, 'perfil') ?? caminhoPerfil(), dados);
    const { avisos, ...resto } = r;
    return {
      dados: resto,
      avisos,
      texto: `${r.criado ? 'Perfil criado' : 'Perfil atualizado'}: ${r.arquivo} (${r.alteradas.join(', ')}).`,
    };
  },
};

export const perfil: Comando = {
  nome: 'perfil',
  descricao: 'perfil.md da marca: validar e salvar.',
  subcomandos: [validar, salvar],
};

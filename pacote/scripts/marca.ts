// Marca do usuário (T21): gravar o `perfil.md` a partir da entrevista e gerar
// a prévia (um quadro PNG) de blocos com a marca aplicada.
//
// - `salvarPerfil()`: cria ou atualiza a seção `## Marca` do `perfil.md` sem
//   tocar no resto do arquivo (notas do usuário e do agente). O logo enviado
//   pelo usuário é copiado para `<pasta do perfil>/marca/logo.<ext>`. O texto
//   novo é validado (`analisarPerfil`) antes de ir para o disco: um valor
//   inválido não estraga o perfil que já existe.
// - `gerarPreviaMarca()`: monta uma composição mínima do HyperFrames com dois
//   blocos do catálogo (gancho cinético com o nome e CTA com logo e @) sobre um
//   fundo nas cores da marca, e tira um quadro com `hyperframes snapshot`.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type { Mensagem } from './cli.ts';
import { lerCatalogoMotion } from './catalogo.ts';
import { ErroSeuEditor, ErroUso } from './erros.ts';
import { ESTILO_PADRAO, listarEstilos } from './estilo.ts';
import { facesEmCache, fontesDoEstilo, pastaCacheFontes } from './fontes.ts';
import { arquivoDoBloco, escAttr, estiloParaComposicao, gravarAssetsEstilo, htmlComInstancia, valoresDaInstancia } from './montagem.ts';
import { executarHyperframes, pastaMotor } from './motor.ts';
import { pastaSeuEditor, type Ambiente } from './pastas.ts';
import { analisarPerfil, lerPerfil, PAPEIS_FONTE, type Marca } from './perfil.ts';

// ------------------------------------------------------------ perfil.md

/** `<pasta de trabalho>/perfil.md`. */
export function caminhoPerfil(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), 'perfil.md');
}

/** Nomes de cor aceitos pelo `perfil salvar` (os tokens de `tokens.cores` do estilo). */
export const CORES_PERFIL = ['fundo', 'superficie', 'texto', 'texto_suave', 'acento', 'acento_2', 'sobre_acento', 'contorno', 'sucesso', 'alerta'] as const;
export const EXTENSOES_LOGO = ['.png', '.svg', '.jpg', '.jpeg', '.webp'] as const;

/** O que a entrevista da marca coleta. `null` apaga a chave; `undefined` não mexe. */
export type DadosMarca = {
  nome?: string | null;
  arroba?: string | null;
  nicho?: string | null;
  /** Id do estilo escolhido (precisa existir: `seueditor estilo listar`). */
  estilo?: string | null;
  /** Caminho do arquivo enviado pelo usuário (é copiado para `marca/`). */
  logo?: string | null;
  cores?: Partial<Record<string, string | null>>;
  fontes?: Partial<Record<string, string | null>>;
  /**
   * Integração V21–V30: a credencial dos estilos regulados (Prontuário, Autos, Pregão...). Mesmas chaves
   * do perfil.md (`conselho: CRM-SP`, `uf`, `registro`, `especialidade`, `rqe`); o perfil.ts valida.
   */
  conselho?: string | null;
  uf?: string | null;
  registro?: string | null;
  especialidade?: string | null;
  rqe?: string | null;
};

/** As chaves da credencial que o `perfil salvar` grava (integração V21–V30). */
export const CHAVES_CREDENCIAL = ['conselho', 'uf', 'registro', 'especialidade', 'rqe'] as const;

const MODELO_PERFIL = `# Perfil

Este arquivo guarda os fatos da sua marca. O Seu Editor lê a seção **Marca** abaixo (uma lista \`- chave: valor\`); o resto do arquivo é livre, para você e o agente anotarem o que quiserem.

## Marca

## Como preencher

- \`logo\`: caminho do arquivo (PNG ou SVG com fundo transparente), relativo à pasta deste perfil.
- \`cor_<nome>\`: troca uma cor do estilo. Nomes: \`fundo\`, \`superficie\`, \`texto\`, \`texto_suave\`, \`acento\` (a cor principal), \`acento_2\` (a secundária), \`sobre_acento\`, \`contorno\`, \`sucesso\`, \`alerta\`. Use hexadecimal (\`#FF5A36\`).
- \`fonte_<papel>\`: troca uma fonte do estilo. Papéis: \`display\` (títulos e destaques), \`corpo\` (textos) e \`legenda\`. Só fontes do Google Fonts. Os pesos entre parênteses são opcionais.
- \`estilo\`: o estilo escolhido (id de \`seueditor estilo listar\`). Padrão: \`dinamico-creator\`.
- \`conselho\`, \`registro\`, \`especialidade\`, \`rqe\`: a credencial profissional (saúde, direito, finanças...), ex.: \`conselho: CRM-SP\`, \`registro: 123456\`. Aparece na assinatura dos estilos regulados.
- A marca troca só cores, fontes e logo. O ritmo, os movimentos, os cortes e o som continuam os do estilo.

## Notas
`;

/** Ordem das chaves na seção Marca. */
function ordemChave(chave: string): number {
  const fixas = ['nome', 'arroba', 'nicho', 'logo', 'estilo', ...CHAVES_CREDENCIAL];
  const i = fixas.indexOf(chave);
  if (i >= 0) return i;
  if (chave.startsWith('cor_')) {
    const j = (CORES_PERFIL as readonly string[]).indexOf(chave.slice(4));
    return 10 + (j >= 0 ? j : 50);
  }
  if (chave.startsWith('fonte_')) {
    const j = (PAPEIS_FONTE as readonly string[]).indexOf(chave.slice(6));
    return 100 + (j >= 0 ? j : 50);
  }
  return 200;
}

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[\s-]+/g, '_');

/** Localiza a seção Marca: [linha do título, primeira linha depois da seção). */
function secaoMarca(linhas: string[]): { titulo: number; fim: number; nivel: number } | null {
  for (let i = 0; i < linhas.length; i++) {
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(linhas[i]!);
    if (m && normalizar(m[2]!) === 'marca') {
      const nivel = m[1]!.length;
      let fim = linhas.length;
      for (let j = i + 1; j < linhas.length; j++) {
        const t = /^(#{1,6})\s/.exec(linhas[j]!);
        if (t && t[1]!.length <= nivel) {
          fim = j;
          break;
        }
      }
      return { titulo: i, fim, nivel };
    }
  }
  return null;
}

/** Aplica `dados` ao texto de um perfil (ou ao modelo, se não houver) e devolve o texto novo. */
export function montarTextoPerfil(atual: string | null, itens: Record<string, string | null>): string {
  const linhas = (atual ?? MODELO_PERFIL).split(/\r?\n/);
  let secao = secaoMarca(linhas);
  if (!secao) {
    // Perfil antigo sem a seção: acrescenta no fim.
    if (linhas.at(-1) !== '') linhas.push('');
    linhas.push('## Marca', '');
    secao = { titulo: linhas.length - 2, fim: linhas.length, nivel: 2 };
  }
  // Itens existentes (na ordem do arquivo) e o resto da seção (prosa), preservado.
  const existentes = new Map<string, string>();
  const prosa: string[] = [];
  for (let i = secao.titulo + 1; i < secao.fim; i++) {
    const linha = linhas[i]!;
    const item = /^\s*[-*+]\s+([^:]+?)\s*:\s*(.*)$/.exec(linha);
    if (item) existentes.set(normalizar(item[1]!.replace(/[`*]/g, '')), item[2]!.trim());
    else if (linha.trim()) prosa.push(linha);
  }
  for (const [chave, valor] of Object.entries(itens)) {
    if (valor === null) existentes.delete(chave);
    else existentes.set(chave, valor);
  }
  const ordenadas = [...existentes.entries()].sort((a, b) => ordemChave(a[0]) - ordemChave(b[0]));
  const corpo = ['', ...ordenadas.map(([k, v]) => `- ${k}: ${v}`)];
  if (prosa.length) corpo.push('', ...prosa);
  corpo.push('');
  const novas = [...linhas.slice(0, secao.titulo + 1), ...corpo, ...linhas.slice(secao.fim)];
  return novas.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
}

export type ResultadoSalvarPerfil = {
  arquivo: string;
  criado: boolean;
  alteradas: string[];
  logo: string | null;
  marca: Marca;
};

/**
 * Grava a marca no `perfil.md` (cria se não existir). Valida antes de gravar;
 * copia o logo para `<pasta do perfil>/marca/logo.<ext>`.
 */
export function salvarPerfil(arquivo: string, dados: DadosMarca): ResultadoSalvarPerfil & { avisos: Mensagem[] } {
  const destino = resolve(arquivo);
  const pasta = dirname(destino);
  const itens: Record<string, string | null> = {};
  const texto = (v: string | null | undefined) => (v === null ? null : v === undefined ? undefined : v.replace(/[\r\n]+/g, ' ').trim());
  for (const k of ['nome', 'nicho'] as const) {
    const v = texto(dados[k]);
    if (v !== undefined) itens[k] = v || null;
  }
  const estiloId = texto(dados.estilo);
  if (estiloId !== undefined) {
    if (estiloId && !listarEstilos().some((e) => e.id === estiloId)) {
      throw new ErroSeuEditor('estilo-inexistente', `O estilo "${estiloId}" não existe.`, {
        dica: `Estilos disponíveis: ${listarEstilos().map((e) => e.id).join(', ')}.`,
      });
    }
    itens.estilo = estiloId || null;
  }
  for (const k of CHAVES_CREDENCIAL) {
    const v = texto(dados[k]);
    if (v !== undefined) itens[k] = v || null;
  }
  const arroba = texto(dados.arroba);
  if (arroba !== undefined) itens.arroba = arroba ? (arroba.startsWith('@') ? arroba : `@${arroba}`).replace(/\s+/g, '') : null;
  for (const [nome, valor] of Object.entries(dados.cores ?? {})) {
    const n = normalizar(nome);
    if (!(CORES_PERFIL as readonly string[]).includes(n)) {
      throw new ErroUso('cor-desconhecida', `Cor "${nome}" não existe no estilo.`, { dica: `Use uma destas: ${CORES_PERFIL.join(', ')}.` });
    }
    const v = texto(valor);
    if (v !== undefined) itens[`cor_${n}`] = v ? v.toUpperCase() : null;
  }
  for (const [papel, valor] of Object.entries(dados.fontes ?? {})) {
    const n = normalizar(papel);
    if (!(PAPEIS_FONTE as readonly string[]).includes(n)) {
      throw new ErroUso('fonte-papel-desconhecido', `Papel de fonte "${papel}" não existe.`, { dica: `Use ${PAPEIS_FONTE.join(', ')}.` });
    }
    const v = texto(valor);
    if (v !== undefined) itens[`fonte_${n}`] = v || null;
  }

  // Logo: confere e prepara a cópia (só copia depois de validar o resto).
  let logoOrigem: string | null = null;
  let logoRel: string | null = null;
  if (dados.logo === null) itens.logo = null;
  else if (dados.logo !== undefined) {
    logoOrigem = resolve(dados.logo);
    const ext = extname(logoOrigem).toLowerCase();
    if (!existsSync(logoOrigem)) {
      throw new ErroSeuEditor('logo-inexistente', `Não encontrei o arquivo do logo: ${logoOrigem}.`, {
        dica: 'Peça para o usuário arrastar o arquivo do logo para a conversa e use o caminho que aparecer.',
      });
    }
    if (!(EXTENSOES_LOGO as readonly string[]).includes(ext)) {
      throw new ErroSeuEditor('logo-formato', `O logo precisa ser PNG, SVG, JPG ou WEBP (recebido: ${basename(logoOrigem)}).`, {
        dica: 'Peça o logo em PNG (de preferência com fundo transparente) ou SVG.',
      });
    }
    logoRel = `marca/logo${ext === '.jpeg' ? '.jpg' : ext}`;
    itens.logo = logoRel;
  }

  const criado = !existsSync(destino);
  const atual = criado ? null : readFileSync(destino, 'utf8');
  const novo = montarTextoPerfil(atual, itens);
  // Valida antes de gravar (o logo ainda não foi copiado: ignora o aviso de logo ausente).
  const lido = analisarPerfil(novo, { arquivo: destino, pastaBase: pasta });

  mkdirSync(pasta, { recursive: true });
  if (logoOrigem && logoRel) {
    const alvo = join(pasta, ...logoRel.split('/'));
    mkdirSync(dirname(alvo), { recursive: true });
    // Remove logos antigos com outra extensão.
    for (const f of existsSync(dirname(alvo)) ? readdirSync(dirname(alvo)) : []) {
      if (/^logo\.[a-z]+$/.test(f) && join(dirname(alvo), f) !== alvo && resolve(dirname(alvo), f) !== logoOrigem) rmSync(join(dirname(alvo), f), { force: true });
    }
    if (resolve(alvo) !== logoOrigem) copyFileSync(logoOrigem, alvo);
  }
  const tmp = `${destino}.tmp`;
  writeFileSync(tmp, novo);
  renameSync(tmp, destino);
  const final = analisarPerfil(novo, { arquivo: destino, pastaBase: pasta });
  return {
    arquivo: destino,
    criado,
    alteradas: Object.keys(itens),
    logo: logoRel ? join(pasta, ...logoRel.split('/')) : (final.marca.logo ?? null),
    marca: final.marca,
    avisos: final.avisos.length ? final.avisos : lido.avisos.filter((a) => a.codigo !== 'logo-ausente'),
  };
}

// ------------------------------------------------------------ validação

export type ResultadoValidarPerfil = {
  arquivo: string;
  valido: true;
  marca: Marca;
  /** O que a entrevista ainda não preencheu. */
  faltando: string[];
  fontes: { emCache: string[]; faltando: { familia: string; pesos: number[] }[] };
  estilo: string;
};

/** Lê o perfil, aplica no estilo e confere logo e fontes. Lança `perfil-inexistente`/`perfil-invalido`. */
export function validarPerfil(arquivo: string, estiloPedido?: string): { dados: ResultadoValidarPerfil; avisos: Mensagem[] } {
  const destino = resolve(arquivo);
  if (!existsSync(destino)) {
    throw new ErroSeuEditor('perfil-inexistente', `Ainda não existe um perfil em ${destino}.`, {
      dica: 'Faça a entrevista da marca (skill seueditor-instalar) e grave com `seueditor perfil salvar`.',
      detalhes: { caminho: destino },
    });
  }
  const estilo = estiloPedido ?? lerPerfil(destino).marca.estilo ?? ESTILO_PADRAO;
  const e = estiloParaComposicao(estilo, destino);
  const marca = e.marca!;
  const faltando: string[] = [];
  if (!marca.nome) faltando.push('nome');
  if (!marca.arroba) faltando.push('arroba');
  if (!marca.nicho) faltando.push('nicho');
  if (!marca.logo) faltando.push('logo');
  if (!Object.keys(marca.cores).length) faltando.push('cores');
  if (!Object.keys(marca.fontes).length) faltando.push('fontes');
  const { faces, faltando: fontesFaltando } = facesEmCache(fontesDoEstilo(e.estilo), pastaCacheFontes());
  const avisos = [...e.avisos];
  if (fontesFaltando.length) {
    avisos.push({
      codigo: 'fontes-fora-do-cache',
      mensagem: `Estas fontes ainda não estão no computador: ${fontesFaltando.map((f) => `${f.familia} (${f.pesos.join(', ')})`).join('; ')}.`,
      dica: `Rode \`seueditor estilo fontes ${estilo} --perfil "${destino}"\`.`,
    });
  }
  return {
    dados: {
      arquivo: destino,
      valido: true,
      marca,
      faltando,
      fontes: { emCache: [...new Set(faces.map((f) => f.familia))], faltando: fontesFaltando },
      estilo,
    },
    avisos,
  };
}

// ------------------------------------------------------------ prévia

export type ResultadoPreviaMarca = {
  arquivo: string;
  perfil: string | null;
  estilo: string;
  momentoS: number;
  blocos: string[];
  composicao: string;
  tempoS: number;
};

/** Pasta padrão das prévias da marca (cache do motor: não é dado do usuário). */
export function pastaPreviaMarca(env: Ambiente = process.env): string {
  return join(pastaMotor(env), 'cache', 'marca-previa');
}

const DURACAO_PREVIA = 3;
/** Instante do quadro: tudo já entrou (o botão do CTA afunda em 1,0 s) e nada começou a sair. */
export const MOMENTO_PREVIA_S = 1.8;

function textoGancho(marca: Marca | null): { texto: string; destaque: string } {
  const nome = marca?.nome?.trim();
  if (!nome) return { texto: 'ESTE É O SEU ESTILO', destaque: 'ESTILO' };
  const palavras = nome.toUpperCase().split(/\s+/).slice(0, 4);
  return { texto: palavras.join(' '), destaque: palavras.at(-1)! };
}

/**
 * Gera `saida` (PNG 1080×1920) com o gancho cinético e o CTA com a marca do
 * `perfil` (ou o estilo puro, sem perfil). Precisa das fontes no cache.
 */
export async function gerarPreviaMarca(opcoes: { perfil: string | null; estilo?: string; saida?: string; momentoS?: number }): Promise<{ dados: ResultadoPreviaMarca; avisos: Mensagem[] }> {
  const t0 = performance.now();
  const perfil = opcoes.perfil ? resolve(opcoes.perfil) : null;
  const estiloRef = opcoes.estilo ?? (perfil ? lerPerfil(perfil).marca.estilo : undefined) ?? ESTILO_PADRAO;
  const e = estiloParaComposicao(estiloRef, perfil);
  const momento = opcoes.momentoS ?? MOMENTO_PREVIA_S;
  if (!(momento > 0 && momento < DURACAO_PREVIA)) throw new ErroUso('momento-invalido', `O momento deve ficar entre 0 e ${DURACAO_PREVIA} s.`);
  const saida = resolve(opcoes.saida ?? join(pastaPreviaMarca(), 'previa.png'));
  const base = pastaPreviaMarca();
  const comp = join(base, 'composicao');
  rmSync(comp, { recursive: true, force: true });
  mkdirSync(join(comp, 'assets'), { recursive: true });
  gravarAssetsEstilo(e, join(comp, 'assets'), perfil);

  const catalogo = lerCatalogoMotion();
  const porId = new Map(catalogo.blocos.map((b) => [b.id, b]));
  const g = textoGancho(e.marca);
  const plano: { id: string; bloco: string; parametros: Record<string, unknown>; zona: string }[] = [
    { id: 'previa-gancho', bloco: 'gancho-cinetico', parametros: { texto: g.texto, destaque: g.destaque }, zona: 'terco-superior' },
    { id: 'previa-cta', bloco: 'cta-arroba', parametros: e.marca?.arroba ? { arroba: e.marca.arroba } : { arroba: '@seueditor' }, zona: 'acima-da-legenda' },
  ];
  const hosts: string[] = [];
  plano.forEach((p, i) => {
    const def = porId.get(p.bloco);
    if (!def) throw new ErroSeuEditor('bloco-inexistente', `O bloco ${p.bloco} não está no catálogo do motor.`, { dica: 'Reinstale o Seu Editor.' });
    const arq = join(comp, 'blocos', p.id, 'bloco.html');
    mkdirSync(dirname(arq), { recursive: true });
    writeFileSync(arq, htmlComInstancia(arquivoDoBloco(def), p.id));
    const valores = valoresDaInstancia(def, p.parametros, { duracao_s: DURACAO_PREVIA, inicio_s: 0, zona: p.zona });
    hosts.push(
      `      <div id="${p.id}" data-composition-id="${p.id}" data-composition-src="blocos/${p.id}/bloco.html" class="clip" style="z-index: ${30 + i}"` +
        ` data-start="0" data-duration="${DURACAO_PREVIA}" data-track-index="${10 + i}" data-width="1080" data-height="1920"\n` +
        `           data-variable-values='${escAttr(JSON.stringify(valores))}'></div>`,
    );
  });
  writeFileSync(join(comp, 'index.html'), indexPrevia(hosts, e.marca?.nome ?? 'Seu Editor'));

  const pastaSnap = join(base, 'quadros');
  rmSync(pastaSnap, { recursive: true, force: true });
  const r = await executarHyperframes(['snapshot', comp, '--at', String(momento), '--no-end', '-o', pastaSnap], { cwd: comp, timeoutMs: 180_000 });
  const png = existsSync(pastaSnap) ? readdirSync(pastaSnap).filter((f) => f.endsWith('.png')).sort()[0] : undefined;
  if (r.codigo !== 0 || !png) {
    throw new ErroSeuEditor('previa-falhou', 'Não consegui gerar a prévia da marca.', {
      dica: 'Rode `seueditor motor verificar` e, se o motor estiver completo, tente de novo.',
      detalhes: { codigo: r.codigo, final: (r.stderr || r.stdout).slice(-1500) },
    });
  }
  mkdirSync(dirname(saida), { recursive: true });
  copyFileSync(join(pastaSnap, png), saida);
  return {
    dados: {
      arquivo: saida,
      perfil,
      estilo: e.estilo.id,
      momentoS: momento,
      blocos: plano.map((p) => p.bloco),
      composicao: comp,
      tempoS: Number(((performance.now() - t0) / 1000).toFixed(1)),
    },
    avisos: e.avisos,
  };
}

function indexPrevia(hosts: string[], titulo: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>Prévia da marca: ${escAttr(titulo)}</title>
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto"></script>
    <style>
      html, body { margin: 0; background: #000; }
      #main { position: relative; width: 1080px; height: 1920px; overflow: hidden;
        background: radial-gradient(120% 75% at 50% 42%, var(--cor-superficie, #1A1A24) 0%, var(--cor-fundo, #0A0A0F) 72%); }
      /* Silhueta de uma pessoa, só para dar escala ao quadro. */
      .silhueta { position: absolute; left: 50%; transform: translateX(-50%); background: var(--cor-texto-suave, #C9CCD6); opacity: 0.16; }
      .cabeca { top: 1200px; width: 280px; height: 340px; border-radius: 50%; }
      .tronco { top: 1540px; width: 720px; height: 600px; border-radius: 360px 360px 0 0; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${DURACAO_PREVIA}" data-width="1080" data-height="1920" data-fps="30">
      <div class="silhueta cabeca"></div>
      <div class="silhueta tronco"></div>
${hosts.join('\n')}
    </div>
    <script>
      (function () {
        var tl = gsap.timeline({ paused: true });
        window.__timelines = window.__timelines || {};
        window.__timelines['main'] = tl;
      })();
    </script>
  </body>
</html>
`;
}

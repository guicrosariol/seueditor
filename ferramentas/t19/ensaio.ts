// Ensaio roteirizado do T19 (critérios 1 e 2 sem o host).
//
// Executa, pela CLI e na ordem, exatamente a sequência que a skill
// `pacote/skills/seueditor/SKILL.md` manda, num projeto NOVO a partir de
// `testes/corpus/IMG_8415.MOV`. Os pontos de julgamento do agente (revisar a
// transcrição, decidir os cortes semânticos, marcar o retake engolido pelo
// whisper, escrever o plano, corrigir o que o QA reprovar) estão roteirizados
// aqui, com o mesmo raciocínio que a skill ensina; o plano vem de um modelo
// coerente com a fala, ancorado nas palavras da timeline (como o agente faria
// lendo `timeline.json`).
//
// Critério 1: do envio à prévia com o QA verde, medindo o tempo de cada passo.
// Critério 2: o pedido "a música tá alta" gera a v2 refazendo só o áudio
// (prova por hashes e datas) e grava a preferência no aprendizado.md.
// O critério com o host real ("edita esse vídeo" no Claude) fica para o T24.
//
// SEGURANÇA: tudo vai para testes/saidas/t19/ (pasta de trabalho, HOME e
// evidências). Nada em ~/Documents nem nas pastas dos hosts. Sem downloads: a
// música é sintética (testes/sintese-musica.ts), como no T17.
//
// Uso (na raiz):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/t19/ensaio.ts [--manter]
//   (--manter reaproveita o projeto de uma execução anterior até onde ele estiver)

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SAIDA = join(RAIZ, 'testes', 'saidas', 't19');
const PASTA = join(SAIDA, 'trabalho');
const { values } = parseArgs({ options: { manter: { type: 'boolean', default: false } } });

// Ambiente isolado ANTES de carregar a CLI (as pastas são lidas do process.env).
if (!values.manter) rmSync(PASTA, { recursive: true, force: true });
mkdirSync(PASTA, { recursive: true });
mkdirSync(join(SAIDA, 'home'), { recursive: true });
process.env.SEUEDITOR_PASTA = PASTA;
process.env.HOME = join(SAIDA, 'home');
process.env.SEUEDITOR_MOTOR ||= join(RAIZ, 'testes', 'saidas', '.motor');

const { executarCli } = await import('../../pacote/scripts/cli.ts');
const { comandos } = await import('../../pacote/scripts/comandos/index.ts');
const { escreverWav, RECEITAS, sintetizar } = await import('../../testes/sintese-musica.ts');
const { nucleo } = await import('../../pacote/scripts/revisao-transcricao.ts');
type Envelope = { ok: boolean; dados: Record<string, any> | null; erros: { codigo: string; mensagem: string; dica?: string }[]; avisos: { codigo: string; mensagem: string }[] };

// ------------------------------------------------------------------ registro

type Passo = { etapa: string; comando: string; ok: boolean; tempoS: number; avisos: string[]; nota?: string };
const passos: Passo[] = [];
const decisoes: { etapa: string; decisao: string }[] = [];
const t0 = performance.now();

async function cli(etapa: string, argv: string[], nota?: string): Promise<Envelope> {
  let out = '';
  const ini = performance.now();
  await executarCli([...argv, '--json'], comandos, { stdout: (t) => (out += t), stderr: () => {} });
  const env = JSON.parse(out.trim().split('\n').at(-1)!) as Envelope;
  const tempoS = Math.round((performance.now() - ini) / 10) / 100;
  passos.push({ etapa, comando: `seueditor ${argv.join(' ')}`, ok: env.ok, tempoS, avisos: env.avisos.map((a) => a.codigo), ...(nota ? { nota } : {}) });
  process.stderr.write(`[${(tempoS).toFixed(1).padStart(6)} s] ${env.ok ? 'ok ' : 'ERRO'} ${etapa}: seueditor ${argv.join(' ')}${env.avisos.length ? `  (avisos: ${env.avisos.map((a) => a.codigo).join(', ')})` : ''}\n`);
  return env;
}
async function cliOk(etapa: string, argv: string[], nota?: string): Promise<Envelope> {
  const env = await cli(etapa, argv, nota);
  if (!env.ok) {
    gravarEvidencias(false);
    throw new Error(`${argv.join(' ')} falhou: ${JSON.stringify(env.erros)}`);
  }
  return env;
}
function decidir(etapa: string, decisao: string): void {
  decisoes.push({ etapa, decisao });
  process.stderr.write(`         agente (${etapa}): ${decisao}\n`);
}

// ------------------------------------------------------------------ 0. pré-condição: setup feito

const PROJETO_NOME = 'formato 2.0';
if (!existsSync(join(PASTA, 'perfil.md'))) {
  // O seueditor-instalar já rodou: perfil com nome e @ (fontes do estilo, que já estão no cache do motor).
  await cliOk('setup (pré-condição)', ['perfil', 'salvar', '--nome', 'Seu Editor', '--arroba', 'seueditor', '--nicho', 'edição de vídeo com IA', '--estilo', 'dinamico-creator']);
}

// ------------------------------------------------------------------ 1. receber e carregar marca/memória (B1)

await cliOk('B1 marca', ['perfil', 'validar']);
await cliOk('B1 memória', ['aprendizado', 'listar']);
const projetos = existsSync(join(PASTA, 'projetos')) ? readdirSync(join(PASTA, 'projetos')) : [];
let projeto = projetos.find((p) => p.endsWith('formato-2-0'));
if (!projeto) {
  const r = await cliOk('B1 receber', ['receber', join(RAIZ, 'testes', 'corpus', 'IMG_8415.MOV'), '--projeto', PROJETO_NOME]);
  projeto = r.dados!.projeto as string;
}
const P = join(PASTA, 'projetos', projeto);
await cliOk('B1 normalizar', ['normalizar', '--projeto', projeto]);

// ------------------------------------------------------------------ 2. transcrever e revisar (B2)

await cliOk('B2 transcrever', ['transcrever', '--projeto', projeto]);
const rev = await cliOk('B2 revisar transcrição', ['transcricao', 'revisar', '--projeto', projeto]);
const texto = (rev.dados!.clipes as { texto: string }[]).map((c) => c.texto).join(' ');
// Julgamento: termos do nicho que o whisper errou (o vídeo fala de IA, ChatGPT e Claude).
const correcoes = [
  { de: 'EA', para: 'IA', motivo: '"a EA faz" / "a EA editou": o assunto é inteligência artificial' },
  { de: 'JPT', para: 'GPT', motivo: '"o seu JPT": ChatGPT' },
  { de: 'Cloud', para: 'Claude', motivo: '"ou o Cloud": o assistente Claude' },
].filter((c) => new RegExp(`(^|\\s)${c.de}[\\s,.?!]`).test(texto));
decidir('B2', `corrigir ${correcoes.map((c) => `${c.de}→${c.para}`).join(', ') || 'nada'} (${correcoes.map((c) => c.motivo).join('; ')})`);
if (correcoes.length) {
  const arq = join(P, 'trabalho', 'correcoes.json');
  mkdirSync(join(P, 'trabalho'), { recursive: true });
  writeFileSync(arq, JSON.stringify(correcoes.map(({ de, para }) => ({ de, para })), null, 2));
  await cliOk('B2 corrigir transcrição', ['transcricao', 'corrigir', '--projeto', projeto, '--arquivo', arq]);
}

// ------------------------------------------------------------------ 3. cortes (B3–B4)

await cliOk('B3 cortes sugerir', ['cortes', 'sugerir', '--projeto', projeto]);
type Cand = { id: string; tipo: string; clipe: string; inicio: number; fim: number; texto: string; sugestao: string; semantico: boolean; decisao: unknown; origem?: string };
const cortes = JSON.parse(readFileSync(join(P, 'cortes.json'), 'utf8')) as { candidatos: Cand[] };
const pendentes = cortes.candidatos.filter((c) => c.semantico && !c.decisao);
const lista = pendentes.map((c) => {
  let acao = c.sugestao;
  let motivo = `segue a sugestão (${c.tipo})`;
  if (c.tipo === 'pausa-dramatica') motivo = 'pausa depois de pergunta/virada: fica (D14)';
  if (c.tipo === 'fala-nao-transcrita' && c.inicio < 9 && c.fim - c.inicio < 0.4) {
    acao = 'cortar';
    motivo = 'respiração curta e fraca entre "tela." e "Repare" (sem palavra nem na re-transcrição)';
  } else if (c.tipo === 'fala-nao-transcrita') motivo = 'pode ser fala que o whisper pôs no lugar errado: fica';
  return { candidato: c.id, acao, motivo };
});
for (const d of lista) decidir('B3', `${d.candidato}: ${d.acao} (${d.motivo})`);
if (lista.length) {
  const arq = join(P, 'trabalho', 'decisoes.json');
  writeFileSync(arq, JSON.stringify(lista, null, 2));
  await cliOk('B3 cortes decidir', ['cortes', 'decidir', '--projeto', projeto, '--arquivo', arq]);
}
await cliOk('B4 cortes timeline', ['cortes', 'timeline', '--projeto', projeto]);
const conf = await cliOk('B4 cortes conferir', ['cortes', 'conferir', '--projeto', projeto]);
const confJson = JSON.parse(readFileSync(join(P, 'trabalho', 'cortes', 'conferencia.json'), 'utf8')) as { retranscricao: { diferencas: { tipo: string; obtido?: string; t: number; original?: { clipe: string; t: number } }[] } };
const sobrando = confJson.retranscricao.diferencas.filter((d) => d.tipo === 'sobrando');
decidir('B4', `conferir: ${sobrando.length} palavra(s) sobrando (${sobrando.map((s) => `"${s.obtido}" em ${s.original?.clipe} ${s.original?.t.toFixed(2)} s`).join(', ') || 'nenhuma'})`);
const jaTemRetake = cortes.candidatos.some((c) => c.origem === 'agente');
const retake = sobrando.filter((s) => s.original && s.original.clipe === 'clipe-01' && s.original.t > 9.5 && s.original.t < 11.2);
if (retake.length && !jaTemRetake) {
  decidir('B4', 'retake engolido pelo whisper: "vai aparecendo," antes de "vai ser montada" → cortar 9,93–11,10 s do clipe-01, mantendo as palavras (fica a última tentativa)');
  await cliOk('B4 cortes adicionar', ['cortes', 'adicionar', '--projeto', projeto, '--clipe', 'clipe-01', '--inicio', '9.93', '--fim', '11.1', '--tipo', 'retake', '--manter-palavras', '--motivo', 'Retake apagado pelo whisper ("vai aparecendo,"); fica a última tentativa.']);
  await cliOk('B4 cortes timeline', ['cortes', 'timeline', '--projeto', projeto]);
  await cliOk('B4 cortes conferir (de novo)', ['cortes', 'conferir', '--projeto', projeto]);
}
void conf;
// As palavras TROCADAS do conferir são uma segunda opinião sobre termos (SKILL, passo 5).
const confFinal = JSON.parse(readFileSync(join(P, 'trabalho', 'cortes', 'conferencia.json'), 'utf8')) as { retranscricao: { diferencas: { tipo: string; esperado?: string; obtido?: string; t: number }[] } };
const TERMOS = new Map([['corrugador', 'o músculo corrugador (fala de botox)']]);
const termos = confFinal.retranscricao.diferencas.filter((d) => d.tipo === 'trocada' && d.esperado && d.obtido && TERMOS.has(nucleo(d.obtido)) && nucleo(d.esperado) !== nucleo(d.obtido));
decidir('B4', `conferir: ${confFinal.retranscricao.diferencas.filter((d) => d.tipo === 'trocada').length} palavra(s) trocada(s); ${termos.length ? termos.map((d) => `"${d.esperado}" → "${nucleo(d.obtido!)}" (${TERMOS.get(nucleo(d.obtido!))})`).join(', ') : 'nenhum termo a corrigir'}; o resto é variação do reconhecimento`);
for (const d of termos) await cliOk('B4 corrigir termo', ['transcricao', 'corrigir', '--projeto', projeto, '--de', nucleo(d.esperado!), '--para', nucleo(d.obtido!)]);
if (termos.length) await cliOk('B4 cortes timeline', ['cortes', 'timeline', '--projeto', projeto]);

// ------------------------------------------------------------------ 4. rastrear, extras e música (B5)

await cliOk('B5 rastrear', ['rastrear', '--projeto', projeto]);
// Música do usuário (sintética: o acervo do T12 ainda não foi aprovado).
const musica = join(SAIDA, 'musica-usuario-subida-120.wav');
if (!existsSync(musica)) escreverWav(musica, sintetizar(RECEITAS.find((r) => r.nome === 'subida-120')!));
await cliOk('B5 música do usuário', ['musica', 'receber', musica, '--projeto', projeto]);

// ------------------------------------------------------------------ 5. plano editorial (B5)

type Pal = { texto: string; inicio: number; fim: number };
const tl = JSON.parse(readFileSync(join(P, 'timeline.json'), 'utf8')) as { duracaoS: number; transcricao: { palavras: Pal[] }; juncoes: { t: number }[] };
const pal = tl.transcricao.palavras;
const r3 = (x: number) => Math.round(x * 30) / 30;
function achar(frase: string, depois = 0): { inicio: number; fim: number } {
  const alvo = frase.split(/\s+/).map(nucleo);
  for (let i = 0; i + alvo.length <= pal.length; i++) {
    if (pal[i]!.inicio + 1e-6 < depois) continue;
    if (alvo.every((a, k) => nucleo(pal[i + k]!.texto) === a)) return { inicio: pal[i]!.inicio, fim: pal[i + alvo.length - 1]!.fim };
  }
  throw new Error(`O plano não achou "${frase}" na timeline.`);
}
function janela(ini: number, fim: number, min: number, max: number): { inicio: number; fim: number } {
  const i = r3(Math.max(0.1, ini));
  let f = Math.max(fim, i + min);
  f = Math.min(f, i + max, tl.duracaoS - 0.05);
  return { inicio: i, fim: r3(f) };
}
const D = tl.duracaoS;
const gancho = achar('Esse novo formato');
const tela = achar('na sua tela');
const repare = achar('Repare que eu falo');
const montada = achar('montada em tempo real');
const tempoReal = achar('tempo real');
const porque = achar('Por quê');
const custava = achar('custava milhares');
const iaFaz = achar('E hoje a IA faz');
const quer = achar('Quer ver');
const andares = achar('18 andares subindo em pinheiros');
const ha4 = achar('Há 4 minutos');
const gourmet = achar('varandas gourmet');
const partir = achar('A partir de 1 milhão');
const botox = achar('Botox não preenche');
const ruga = achar('faz a ruga');
const testa = achar('Na testa');
const horizontal = achar('linha horizontal');
const onze = (() => {
  try {
    return achar('O corrugador faz o famoso 11');
  } catch {
    return achar('O conjugador faz o famoso 11');
  }
})();
const gravei = achar('Eu só gravei');
const tudo = achar('editou tudo');
const seVoce = achar('Se você quer transformar');
// Flash no corte que abre o fechamento ("Eu só gravei"): a junção mais perto antes da frase.
const juncaoFlash = [...tl.juncoes].filter((j) => j.t <= gravei.inicio + 0.05).at(-1)!.t;
const cta = janela(Math.max(seVoce.inicio, D - 5.8), D, 2, 6);

const plano = {
  $schema: '../../.motor/motion/decupagem.schema.json',
  versao: 1,
  projeto,
  estilo: 'dinamico-creator',
  resumo: 'O criador mostra o formato de vídeo montado em tempo real, com dois exemplos (corretor de imóveis e médico), e fecha com CTA.',
  legenda: { ativa: true },
  eventos: [
    { id: 'e01-gancho', tipo_momento: 'gancho', ...janela(gancho.inicio, tela.fim, 1.5, 3.2), bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'ESSE FORMATO VAI TOMAR SUA TELA', destaque: 'SUA TELA' }, fala: 'Esse novo formato de conteúdo 2.0 vai aparecer cada vez mais na sua tela.', nota: 'Promessa do vídeo no primeiro segundo.' },
    { id: 'e02-punch-suave', tipo_momento: 'enquadramento', ...janela(repare.inicio, montada.inicio, 0.8, 3), bloco: 'punch-in-olhos', nivel: 1, zona: null, parametros: { modo: 'suave', intensidade: 'estilo' }, fala: 'Repare que eu falo e a explicação vai ser montada' },
    { id: 'e03-tempo-real', tipo_momento: 'enfase_palavra', ...janela(tempoReal.inicio - 0.1, tempoReal.fim + 0.6, 1.2, 2), bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'TEMPO REAL', apoio: 'montado enquanto eu falo' }, fala: 'em tempo real' },
    { id: 'e04-punch-seco', tipo_momento: 'virada', ...janela(porque.inicio, custava.inicio - 0.2, 0.8, 1.6), bloco: 'punch-in-olhos', nivel: 1, zona: null, parametros: { modo: 'seco' }, fala: 'Por quê? Porque um minuto de animação' },
    { id: 'e05-custo', tipo_momento: 'numero_dado', ...janela(custava.inicio, custava.inicio + 2.8, 2, 3), bloco: 'card-numero', nivel: 1, zona: null, parametros: { valor: 10000, prefixo: 'R$', sufixo: '+', rotulo: 'por minuto de animação' }, fala: 'custava milhares de reais para um motion design' },
    { id: 'e06-ia-faz', tipo_momento: 'virada', ...janela(iaFaz.inicio, quer.fim, 1.2, 2.5), bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'A IA FAZ', apoio: 'e hoje' }, fala: 'E hoje, a IA faz. Quer ver?', nota: 'Virada. Não usa texto atrás da pessoa: com o rosto baixo no quadro, ele toma o espaço da legenda (T18).' },
    { id: 'e07-andares', tipo_momento: 'numero_dado', ...janela(andares.inicio, andares.fim, 2, 2.8), bloco: 'card-numero', nivel: 1, zona: null, parametros: { valor: 18, rotulo: 'andares em Pinheiros' }, fala: '18 andares subindo em Pinheiros' },
    { id: 'e08-aurora', tipo_momento: 'lista_passos', ...janela(ha4.inicio, gourmet.fim, 2.2, 6), bloco: 'lista-progressiva', nivel: 1, zona: null, parametros: { titulo: 'Residencial Aurora', itens: ['4 min a pé do metrô', '72 m² de suíte', 'Varanda gourmet'] }, fala: 'Há 4 minutos a pé do metrô. Por dentro, 72 metros quadrados...' },
    { id: 'e09-preco', tipo_momento: 'numero_dado', ...janela(partir.inicio, partir.fim + 1, 2, 2.8), bloco: 'card-numero', nivel: 1, zona: null, parametros: { valor: 1100000, prefixo: 'R$', rotulo: 'a partir de' }, fala: 'A partir de 1 milhão e 100' },
    { id: 'e10-botox', tipo_momento: 'comparacao', ...janela(botox.inicio, ruga.fim, 2, 4.4), bloco: 'antes-depois', nivel: 1, zona: null, parametros: { rotulo_antes: 'MITO', texto_antes: 'Botox preenche rugas', rotulo_depois: 'VERDADE', texto_depois: 'Relaxa o músculo' }, fala: 'Botox não preenche rugas. Ele relaxa o músculo que faz a ruga.' },
    { id: 'e11-frontal', tipo_momento: 'enfase_palavra', ...janela(testa.inicio, horizontal.fim, 1.2, 3.4), bloco: 'callout-rosto', nivel: 1, zona: null, parametros: { texto: 'MÚSCULO FRONTAL' }, fala: 'Na testa, o frontal faz a linha horizontal', nota: 'Callout preso ao rosto.' },
    { id: 'e12-onze', tipo_momento: 'overlay_ambiente', ...janela(onze.inicio, onze.fim, 1.5, 3), bloco: 'spotlight-rosto', nivel: 1, zona: null, parametros: { intensidade: 'media' }, fala: 'O corrugador faz o famoso 11' },
    { id: 'e13-flash', tipo_momento: 'transicao', inicio: r3(juncaoFlash), fim: r3(juncaoFlash + 0.5), bloco: 'flash-transicao', nivel: 1, zona: null, parametros: { tom: 'claro' }, nota: 'Flash no corte que abre o fechamento.' },
    { id: 'e14-selo', tipo_momento: 'prova_social', ...janela(gravei.inicio, tudo.fim, 1.2, 2.2), bloco: null, nivel: 3, cena: 'cenas/selo-editado.html', camada: 'sobreposto', zona: 'terco-superior', parametros: { texto: 'EDITADO POR IA', detalhe: 'sem abrir o editor' }, fala: 'Eu só gravei e a IA editou tudo.', nota: 'Cena sob medida (nível 3): um selo que carimba.' },
    { id: 'e15-cta', tipo_momento: 'cta', ...cta, bloco: 'cta-arroba', nivel: 1, zona: 'terco-superior', parametros: { chamada: 'Toque em Saiba Mais', botao: 'SAIBA MAIS' }, fala: 'Se você quer transformar o seu GPT ou o Claude numa máquina de edição, toque em Saiba Mais.', nota: 'No terço superior: o rosto fica baixo no quadro e a zona padrão cobriria os olhos.' },
  ],
  extras: [],
};
mkdirSync(join(P, 'cenas'), { recursive: true });
copyFileSync(join(RAIZ, 'ferramentas', 't16', 'cenas', 'selo-editado.html'), join(P, 'cenas', 'selo-editado.html'));
const arqPlano = join(P, 'decupagem.json');
writeFileSync(arqPlano, JSON.stringify(plano, null, 2) + '\n');
decidir('B5', `plano com ${plano.eventos.length} eventos (${plano.eventos.filter((e) => e.nivel === 3).length} de nível 3), ancorados nas palavras da timeline (${D.toFixed(2)} s)`);

// ------------------------------------------------------------------ 6. compor, mixar, compor (B6–B7)

const comp1 = await cliOk('B6 compor', ['compor', projeto]);
const avisosPlano = comp1.avisos.filter((a) => !['sem-trilha', 'sem-sfx'].includes(a.codigo));
if (avisosPlano.length) decidir('B6', `avisos do compor para olhar: ${avisosPlano.map((a) => a.codigo).join(', ')}`);
await cliOk('B7 mixar', ['mixar', projeto]);
await cliOk('B7 compor (liga o áudio)', ['compor', projeto]);

// ------------------------------------------------------------------ 7. QA com autocorreção (B8)

type ItemQa = { id: string; regra: string; estado: string; camada?: string; instancia?: string; inicio?: number; fim?: number; mensagem: string };
const tentativas = new Map<string, number>();
const autocorrecoes: { rodada: number; falhas: string[]; correcao: string }[] = [];
let qa = await cliOk('B8 qa (rápido)', ['qa', projeto, '--sem-folhas']);
for (let rodada = 1; !qa.dados!.aprovado && rodada <= 4; rodada++) {
  const falhas = (qa.dados!.itens as ItemQa[]).filter((i) => i.estado === 'falha');
  const p = JSON.parse(readFileSync(arqPlano, 'utf8')) as typeof plano;
  const feitas: string[] = [];
  for (const f of falhas) {
    const n = (tentativas.get(f.id) ?? 0) + 1;
    tentativas.set(f.id, n);
    if (n > 2) throw new Error(`A falha ${f.id} voltou depois de duas correções: pararia e falaria com o usuário (checklist, seção 6).`);
    const ev = p.eventos.find((e) => e.id === f.instancia) ?? p.eventos.find((e) => f.inicio !== undefined && e.inicio < (f.fim ?? f.inicio) && e.fim > f.inicio && e.bloco !== 'punch-in-olhos');
    if (!ev) continue;
    if (['safe-zone', 'rosto', 'rosto-coberto', 'colisao-legenda', 'contraste-legenda'].includes(f.regra) && ev.zona !== 'terco-superior') {
      feitas.push(`${f.regra} em ${ev.id}: zona ${ev.zona ?? 'padrão'} → terco-superior`);
      ev.zona = 'terco-superior';
    } else if (['disputa-atencao', 'colisao-blocos', 'motion-pesado'].includes(f.regra) || f.regra === 'contraste-legenda') {
      const novoFim = r3(ev.inicio + Math.max(1.2, (ev.fim - ev.inicio) * 0.6));
      feitas.push(`${f.regra} em ${ev.id}: encurtado de ${(ev.fim - ev.inicio).toFixed(2)} s para ${(novoFim - ev.inicio).toFixed(2)} s`);
      ev.fim = novoFim;
    }
  }
  autocorrecoes.push({ rodada, falhas: falhas.map((f) => `${f.regra}/${f.instancia ?? '-'}@${f.inicio ?? f.fim ?? ''}: ${f.mensagem}`), correcao: feitas.join('; ') || 'nenhuma correção automática aplicável' });
  decidir('B8', `QA reprovou (${falhas.length} falha(s)); autocorreção: ${feitas.join('; ') || 'nenhuma'}`);
  if (!feitas.length) break;
  writeFileSync(arqPlano, JSON.stringify(p, null, 2) + '\n');
  await cliOk('B8 compor (correção)', ['compor', projeto]);
  await cliOk('B8 mixar (o plano mudou)', ['mixar', projeto]);
  await cliOk('B8 compor', ['compor', projeto]);
  qa = await cliOk('B8 qa (rápido)', ['qa', projeto, '--sem-folhas']);
}
await cliOk('B8 rascunho (folhas)', ['previa', projeto, '--rascunho']);
qa = await cliOk('B8 qa com folhas', ['qa', projeto]);
copyFileSync(join(P, 'qa.json'), join(SAIDA, 'qa-previa.json'));
const folhasPrevia = (qa.dados!.folhas as { arquivo: string; grupo: string }[]).map((f) => f.arquivo);
mkdirSync(join(SAIDA, 'folhas-previa'), { recursive: true });
for (const f of folhasPrevia) copyFileSync(f, join(SAIDA, 'folhas-previa', f.split('/').at(-1)!));

// ------------------------------------------------------------------ 8. prévia (B9)

const previa = await cliOk('B9 prévia', ['previa', projeto]);
const urlPrevia = previa.dados!.url as string;
await cliOk('B9 prévia (estado)', ['previa', projeto, '--estado']);
const tempoAtePrevia = Math.round((performance.now() - t0) / 100) / 10;
const criterio1 = {
  criterio: 'Do envio à prévia, sem intervenção técnica, passando pelo QA (ensaio sem host)',
  aprovado: qa.dados!.aprovado === true,
  qa: qa.dados!.resumo,
  avisosQa: (qa.dados!.itens as ItemQa[]).filter((i) => i.estado === 'aviso').map((i) => `${i.regra}: ${i.mensagem}`),
  autocorrecoes,
  urlPrevia,
  rascunho: join(P, 'previa', 'rascunho.mp4'),
  tempoAtePreviaS: tempoAtePrevia,
  passos: passos.length,
};
await cliOk('B9 prévia (parar)', ['previa', projeto, '--parar'], 'o ensaio para o servidor; com o usuário, fica no ar até a aprovação');

// ------------------------------------------------------------------ 9. aprovado: render e QA final (B12–B13)

const prontos = join(PASTA, 'prontos');
const v1 = join(prontos, `${projeto}-v1.mp4`);
if (!existsSync(v1)) await cliOk('B12 renderizar v1', ['renderizar', projeto, '--versao', 'v1']);
const qaV1 = await cliOk('B13 qa final v1', ['qa', projeto, '--final', '--versao', 'v1']);

// ------------------------------------------------------------------ 10. ajuste "a música tá alta" (B11)

const sha = (arq: string) => createHash('sha256').update(readFileSync(arq)).digest('hex').slice(0, 16);
function retrato(): Record<string, { sha: string; mtimeMs: number }> {
  const arquivos = [
    'normalizados/clipe-01.mp4',
    'transcricoes/clipe-01.json',
    'cortes.json',
    'timeline.json',
    'rastreamento/clipe-01.rosto.json',
    'rastreamento/clipe-01.mascara.mp4',
    'decupagem.json',
    'composicao/assets/base.mp4',
    ...(existsSync(join(P, 'composicao', 'assets', 'pessoa')) ? readdirSync(join(P, 'composicao', 'assets', 'pessoa')).map((f) => `composicao/assets/pessoa/${f}`) : []),
    'audio-final.wav',
    'audio-final.json',
  ];
  return Object.fromEntries(arquivos.map((a) => [a, { sha: sha(join(P, a)), mtimeMs: statSync(join(P, a)).mtimeMs }]));
}
const antes = retrato();
const mixAntes = JSON.parse(readFileSync(join(P, 'audio-final.json'), 'utf8'));
const tAjuste = performance.now();
decidir('B11', '"a música tá alta" → camada ÁUDIO: baixar a trilha 4 dB na fala e nas pausas, gravar como preferência e refazer só mixar → compor → renderizar v2');
await cliOk('B11 aprendizado (fala)', ['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_fala_db', '--delta', '-4', '--motivo', 'pediu: "a música tá alta"']);
await cliOk('B11 aprendizado (pausas)', ['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_pausa_db', '--delta', '-4', '--motivo', 'pediu: "a música tá alta"']);
const mixV2 = await cliOk('B11 mixar', ['mixar', projeto]);
const compV2 = await cliOk('B11 compor', ['compor', projeto]);
const v2 = join(prontos, `${projeto}-v2.mp4`);
rmSync(v2, { force: true });
await cliOk('B11 renderizar v2', ['renderizar', projeto, '--versao', 'v2']);
const qaV2 = await cliOk('B11 qa final v2', ['qa', projeto, '--final', '--versao', 'v2']);
const tempoAjusteS = Math.round((performance.now() - tAjuste) / 100) / 10;
const depois = retrato();
const mixDepois = JSON.parse(readFileSync(join(P, 'audio-final.json'), 'utf8'));
const lista2 = await cliOk('B11 aprendizado listar', ['aprendizado', 'listar']);

const naoRefeitos = Object.keys(antes).filter((a) => !a.startsWith('audio-final'));
const criterio2 = {
  criterio: '"a música tá alta" gera a v2 refazendo só o áudio e grava a preferência',
  aprovado:
    naoRefeitos.every((a) => antes[a]!.sha === depois[a]!.sha && antes[a]!.mtimeMs === depois[a]!.mtimeMs) &&
    antes['audio-final.wav']!.sha !== depois['audio-final.wav']!.sha &&
    compV2.dados!.reaproveitados.base === true &&
    mixDepois.trilha.envoltoria.falaDb === mixAntes.trilha.envoltoria.falaDb - 4 &&
    existsSync(v1) && existsSync(v2) && qaV2.dados!.aprovado === true,
  naoRefeitos: Object.fromEntries(naoRefeitos.map((a) => [a, { igual: antes[a]!.sha === depois[a]!.sha, mesmaData: antes[a]!.mtimeMs === depois[a]!.mtimeMs, sha: depois[a]!.sha }])),
  refeitos: { 'audio-final.wav': { antes: antes['audio-final.wav']!.sha, depois: depois['audio-final.wav']!.sha } },
  composicao: { reaproveitados: compV2.dados!.reaproveitados },
  trilha: {
    antes: { falaDb: mixAntes.trilha.envoltoria.falaDb, pausaDb: mixAntes.trilha.envoltoria.pausaDb, duckingDiferencaDb: mixAntes.medicoes.ducking?.diferencaDb },
    depois: { falaDb: mixDepois.trilha.envoltoria.falaDb, pausaDb: mixDepois.trilha.envoltoria.pausaDb, duckingDiferencaDb: mixDepois.medicoes.ducking?.diferencaDb },
    aprendizadoAplicado: mixDepois.aprendizado,
  },
  loudness: { v1: qaV1.dados!.resumo, v2: qaV2.dados!.resumo, mixarV2: mixV2.dados!.loudness },
  versoes: [v1, v2],
  aprendizado: readFileSync(join(PASTA, 'aprendizado.md'), 'utf8'),
  itensAprendizado: lista2.dados!.itens,
  tempoAjusteS,
};

// ------------------------------------------------------------------ evidências

function gravarEvidencias(completo: boolean): void {
  mkdirSync(SAIDA, { recursive: true });
  writeFileSync(join(SAIDA, 'ensaio.json'), JSON.stringify({ completo, projeto, passos, decisoes, ...(completo ? { criterio1, criterio2 } : {}) }, null, 2) + '\n');
  const linhas = [
    `Ensaio T19 (${new Date().toISOString()}): ${projeto}`,
    '',
    'Passos (tempo de cada um):',
    ...passos.map((p) => `${p.tempoS.toFixed(1).padStart(7)} s  ${p.ok ? 'ok  ' : 'ERRO'}  ${p.etapa.padEnd(28)} ${p.comando.replace(RAIZ, '')}${p.avisos.length ? `  [${p.avisos.join(', ')}]` : ''}`),
    '',
    'Decisões do agente (roteirizadas):',
    ...decisoes.map((d) => `- ${d.etapa}: ${d.decisao}`),
  ];
  if (completo) {
    linhas.push(
      '',
      `Critério 1: ${criterio1.aprovado ? 'OK' : 'FALHOU'} (QA ${JSON.stringify(criterio1.qa)}), prévia em ${criterio1.tempoAtePreviaS} s, ${criterio1.autocorrecoes.length} rodada(s) de autocorreção`,
      `Critério 2: ${criterio2.aprovado ? 'OK' : 'FALHOU'}: trilha na fala ${criterio2.trilha.antes.falaDb} → ${criterio2.trilha.depois.falaDb} dB; ducking ${criterio2.trilha.antes.duckingDiferencaDb} → ${criterio2.trilha.depois.duckingDiferencaDb} dB; ajuste em ${criterio2.tempoAjusteS} s`,
      `  não refeitos (sha e data iguais): ${Object.entries(criterio2.naoRefeitos).filter(([, v]) => v.igual && v.mesmaData).length}/${Object.keys(criterio2.naoRefeitos).length}`,
    );
  }
  writeFileSync(join(SAIDA, 'ensaio.txt'), linhas.join('\n') + '\n');
}
gravarEvidencias(true);
process.stderr.write(`\nCritério 1: ${criterio1.aprovado ? 'OK' : 'FALHOU'} | Critério 2: ${criterio2.aprovado ? 'OK' : 'FALHOU'} | total ${Math.round((performance.now() - t0) / 1000)} s\nEvidências: ${SAIDA}\n`);
if (!criterio1.aprovado || !criterio2.aprovado) process.exitCode = 1;

// `seueditor qa <projeto> [--final] [--versao vN]` (T18): QA automático.
// Mede a composição no Chrome do motor (caixas quadro a quadro), o fundo da
// legenda, o ritmo do plano, a sincronia (cortes × transcrição, legenda × fala,
// SFX), o áudio (medido de novo no arquivo) e, com --final, o MP4. Gera folhas
// de quadros nos instantes de risco e grava `qa.json` no projeto.

import { analisarRegrasNicho } from '../regras-nicho.ts';
import { analisarEstudioNoir, ID_ESTUDIO_NOIR } from '../qa-estudio-noir.ts';
import { analisarProntuario } from '../qa-prontuario.ts';
import { analisarCotacoes, analisarNumerosDaFala, cotacoesDoIndex } from '../mercado.ts';
import { analisarFonteMinima, familiasMinimas } from '../qa-fontes.ts';
import { analisarLousa, BLOCOS_LOUSA } from '../lousa.ts';
import { analisarCadernoDeReceita, ID_CADERNO_DE_RECEITA } from '../qa-caderno-de-receita.ts';
import { analisarPlacar, ESTILO_PLACAR } from '../qa-placar.ts';
import { analisarPlantaBaixa, ID_PLANTA_BAIXA } from '../qa-planta-baixa.ts';
import { pastaSeuEditor } from '../pastas.ts';
import { lerPerfil, textoCredencial, type Credencial } from '../perfil.ts';
import { analisarSessao } from '../qa-sessao.ts';
import { BLOCOS_LENTOS_SESSAO, pausasPreservadas } from '../sessao.ts';
import { analisarCenasContinuas, ehCenaContinua, medirCenaContinua } from '../explicacao-continua.ts';
import { existsSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { lerCatalogoMotion } from '../catalogo.ts';
import { ARQUIVO_AUDIO_FINAL, lerTimeline, trechosFundoComposto } from '../composicao.ts';
import { ARQUIVO_CORTES, paraEditado, type Timeline } from '../cortes.ts';
import { analisarDensidade, analisarVariedade, camerasForaDaTelaCheia, eventosDensidade, eventosVariedade, metaDensidade } from '../densidade.ts';
import { ARQUIVO_DECUPAGEM, lerJsonDecupagem, validarDecupagem, type PlanoResolvido } from '../decupagem.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { carregarEstiloEfetivo } from '../aprendizado.ts';
import { ESTILO_PADRAO, type carregarEstilo } from '../estilo.ts';
import { gerarFolha, type PlanoFolha } from '../folha.ts';
import { palavrasDaTimeline, type PlanoLegenda } from '../legenda.ts';
import { pastaProntos } from '../pastas.ts';
import {
  analisarAudio,
  analisarAreaVazia,
  analisarEquilibrio,
  type AmostraEquilibrio,
  fracaoConteudo,
  type AmostraAreaVazia,
  analisarContraste,
  analisarContrasteBlocos,
  cinzaDeHex,
  corHex,
  luminanciaComVeu,
  luminanciaHex,
  percentilCinza,
  analisarCortesPalavra,
  analisarLegendaComposicao,
  analisarLegendaSincronia,
  analisarMp4,
  analisarRitmo,
  analisarSfx,
  analisarVisual,
  analisarTextoNaBorda,
  analisarEtapas,
  analisarLegendaNasTrocas,
  arred,
  instantesDeRisco,
  LIMIARES_QA,
  luminanciaFundo,
  medirPcm,
  resumir,
  safeEfetiva,
  zonaNaTela,
  type AmostraContraste,
  type AmostraContrasteBloco,
  type CaixaMedida,
  type BordaCorte,
  type EventoRitmo,
  REGRAS_DE_BLOCO,
  type ItemQa,
  type MedicaoVisual,
  type PalavraClipe,
  type ResumoQa,
} from '../qa.ts';
import { ALTURA_FUNDO, decodificarAudio, finaisDoProjeto, fotografarComposicao, FPS_QA, jsonDoIndex, LARGURA_FUNDO, medirComposicao, medirLoudness, medirTextos, quadrosCinza, sondarMp4 } from '../qa-medicao.ts';
import { analisarContrasteTexto, analisarLegendaSolta, analisarRostoCredencial, analisarSombrasEstilo, analisarTamanhoTexto, analisarTextoForaDaCaixa, analisarTextoNoTopo, type FundoVideo, type TextoMedido } from '../qa-acabamento.ts';
import { amostraEm, type ArquivoRosto, type Caixa } from '../rastreamento.ts';
import { alvosAreaLivre, cinzaComLayout, easingLayout, LAYOUT_DO_ESTILO, LAYOUTS_COM_AREA_LIVRE, MIN_ENQUADRAMENTO, quadroLayout, type PlanoLayout } from '../layout.ts';
import { avaliarLeitura, LIMIARES_LEITURA, type PlanoColagem } from '../colagem.ts';
import { conferirD20, exigirComposicao, lerVersao } from '../saida.ts';
import { pintarRetangulo, type Cor, type ImagemRgb } from '../texto-bitmap.ts';
import { gravarJson } from '../transcricao.ts';
import { pastaDoProjeto } from './compor.ts';
import { faixaHorizontal } from '../faixa.ts';
import { lerPadroes } from '../cenas.ts';
import { analisarAutos } from '../autos.ts';

export const ARQUIVO_QA = 'qa.json';
export const VERSAO_QA = 1;

export type FolhaRisco = {
  grupo: string;
  titulo: string;
  arquivo: string;
  video: string;
  instantes: { t: number; motivo: string; itens: string[]; x: number; y: number }[];
};

export type RelatorioQa = {
  versao: typeof VERSAO_QA;
  projeto: string;
  geradoEm: string;
  final: { arquivo: string; versao: string } | null;
  aprovado: boolean;
  resumo: ResumoQa;
  itens: ItemQa[];
  folhas: FolhaRisco[];
  amostragem: { quadros: number; passo: number; fps: number; tempoChromeS: number };
  limiares: typeof LIMIARES_QA & { safeEfetiva: ReturnType<typeof safeEfetiva> };
  fontes: { video: string | null; audio: string };
  tempos: { totalS: number };
};

const VERMELHO: Cor = [255, 40, 40];
const LARANJA: Cor = [255, 150, 0];
const CIANO: Cor = [0, 220, 255];
const MAGENTA: Cor = [255, 0, 220];

function contorno(img: ImagemRgb, x: number, y: number, w: number, h: number, cor: Cor, e = 2): void {
  pintarRetangulo(img, x, y, w, e, cor);
  pintarRetangulo(img, x, y + h - e, w, e, cor);
  pintarRetangulo(img, x, y, e, h, cor);
  pintarRetangulo(img, x + w - e, y, e, h, cor);
}

/** Versão final: a pedida (--versao) ou a última de `prontos/`. */
function escolherFinal(projeto: string, versao: string | null): { arquivo: string; versao: string } {
  const finais = finaisDoProjeto(pastaProntos(), projeto);
  if (versao) {
    const n = lerVersao(versao);
    const f = finais.find((x) => x.versao === n);
    if (!f) {
      throw new ErroSeuEditor('final-inexistente', `Não existe prontos/${projeto}-v${n}.mp4.`, {
        dica: finais.length ? `Versões existentes: ${finais.map((x) => `v${x.versao}`).join(', ')}.` : `Rode \`seueditor renderizar ${projeto}\` antes.`,
      });
    }
    return { arquivo: f.arquivo, versao: `v${n}` };
  }
  const u = finais.at(-1);
  if (!u) throw new ErroSeuEditor('final-ausente', `O projeto "${projeto}" ainda não tem MP4 final em prontos/.`, { dica: `Rode \`seueditor renderizar ${projeto}\` antes do QA com --final.` });
  return { arquivo: u.arquivo, versao: `v${u.versao}` };
}

const mtime = (f: string) => {
  try {
    return statSync(f).mtimeMs;
  } catch {
    return -1;
  }
};

export type OpcoesQa = { final: boolean; versao: string | null; folhas: boolean; aoProgresso?: (m: string) => void };

/** Roda o QA do projeto e grava `qa.json`. */
export async function rodarQa(pasta: string, opcoes: OpcoesQa): Promise<{ relatorio: RelatorioQa; avisos: Mensagem[] }> {
  const t0 = performance.now();
  const progresso = opcoes.aoProgresso ?? (() => {});
  const projeto = basename(pasta);
  const { comp, avisos } = exigirComposicao(pasta, projeto);
  const itens: ItemQa[] = [];
  for (const a of avisos) {
    itens.push({ id: a.codigo, regra: a.codigo, categoria: 'visual', estado: 'aviso', camada: 'composicao', mensagem: a.mensagem, ...(a.dica ? { dica: a.dica } : {}) });
  }
  const final = opcoes.final ? escolherFinal(projeto, opcoes.versao) : null;
  const tl: Timeline = lerTimeline(pasta, { pasta: projeto });
  const fps = FPS_QA;
  const quadros = Math.round(tl.duracaoS * fps);
  const arqDec = join(pasta, ARQUIVO_DECUPAGEM);
  const v = validarDecupagem(lerJsonDecupagem(arqDec), { catalogo: lerCatalogoMotion(), duracaoS: tl.duracaoS, pastaProjeto: pasta, palavras: tl.transcricao.palavras });
  if (!v.plano) throw new ErroSeuEditor('decupagem-invalida', `${ARQUIVO_DECUPAGEM} tem problemas; rode \`seueditor compor ${projeto}\` para ver quais.`);
  const plano: PlanoResolvido = v.plano;
  let estilo: ReturnType<typeof carregarEstilo>['estilo'] | null = null;
  try {
    estilo = carregarEstiloEfetivo(plano.estilo || ESTILO_PADRAO).estilo;
  } catch {
    estilo = null;
  }
  const index = readFileSync(join(comp, 'index.html'), 'utf8');
  const rosto = jsonDoIndex<ArquivoRosto>(index, 'seueditor-rosto');
  const legenda = jsonDoIndex<PlanoLegenda>(index, 'seueditor-legenda');
  const planoLayout = jsonDoIndex<PlanoLayout>(index, 'seueditor-layout');
  const colagens = jsonDoIndex<PlanoColagem[]>(index, 'seueditor-colagem') ?? [];
  const safe = safeEfetiva(estilo?.tokens.safe_area);

  // ---------------------------------------------------------------- visual
  progresso(`QA: medindo a composição no Chrome (${quadros} quadros)...`);
  const minimos = familiasMinimas(estilo);
  const medicao: MedicaoVisual = await medirComposicao(comp, join(pasta, 'trabalho', 'qa', 'pagina'), { quadros, fontesMinimas: minimos });
  const zonasEm = (t: number) => {
    if (!rosto) return null;
    const a = amostraEm(rosto, t);
    return a && a.detectado ? a.zonas : null;
  };
  const frases = legenda?.frases ?? [];
  const fraseEm = (t: number) => {
    const q = Math.round(t * fps);
    return frases.find((f) => q >= f.quadroInicio && q < f.quadroFim)?.id ?? null;
  };
  itens.push(...analisarVisual({ medicao, fps, zonasEm, safe, fraseEm, entradaMs: estilo?.movimento.duracoes_ms.entrada }));
  itens.push(...analisarTextoNaBorda(medicao.quadros, fps));
  itens.push(...analisarEtapas(medicao.etapas, fps));
  // Correção visual (QA de acabamento): credencial fora do rosto, texto no topo, tamanho efetivo,
  // palavra solta da legenda e sombras do estilo. O contraste real dos textos vem depois, com o vídeo.
  progresso('QA: medindo os textos (tamanho, posição e o que está atrás)...');
  const textos: TextoMedido[] = await medirTextos(comp, join(pasta, 'trabalho', 'qa', 'textos'), { quadros });
  // Quadros da troca de layout (o vídeo anda para o lugar ou volta à tela cheia): o bloco da área livre
  // entra ou sai enquanto o rosto passa por ela (V13). Credencial e contraste não contam ali.
  const emTrocaDeLayout = (q: number) =>
    !!planoLayout?.ativo && planoLayout.segmentos.some((x, i) => i > 0 && x.transicaoQ > 0 && q >= x.q0 && q < x.q0 + x.transicaoQ);
  itens.push(...analisarRostoCredencial(medicao, fps, zonasEm, undefined, emTrocaDeLayout));
  itens.push(...analisarTextoNoTopo(textos, fps, safe, new Set(lerCatalogoMotion().blocos.filter((b) => b.funcao === 'transicao').map((b) => b.id))));
  itens.push(...analisarTextoForaDaCaixa(textos, fps));
  itens.push(...analisarTamanhoTexto(textos, fps));
  itens.push(...analisarLegendaSolta(textos, fps));
  if (estilo) itens.push(...analisarSombrasEstilo(estilo));
  // V25: família com tamanho mínimo (a Doto do Pregão) nunca abaixo dele.
  itens.push(...analisarFonteMinima(medicao.fontes ?? [], fps, minimos));
  // V10: a legenda não atravessa a entrada nem a saída de uma tela cheia (cena de nível 3 ou colagem que cobre).
  itens.push(...analisarLegendaNasTrocas(frases, [
    ...plano.eventos.filter((e) => e.nivel === 3 && e.camadaFinal === 'tela_cheia').flatMap((e) => [{ q: e.quadros[0], instancia: e.id, lado: 'entrada' as const }, { q: e.quadros[1], instancia: e.id, lado: 'saida' as const }]),
    ...colagens.filter((c) => c.cobre).flatMap((c) => [{ q: Math.round(c.inicioS * fps), instancia: c.id, lado: 'entrada' as const }, { q: Math.round((c.inicioS + c.duracaoS) * fps), instancia: c.id, lado: 'saida' as const }]),
  ], fps));
  // Layout do vídeo (V05): a cabeça inteira dentro do recorte de cada trecho fora da tela cheia.
  if (planoLayout?.ativo) {
    const medidos = planoLayout.segmentos.filter((x) => x.enquadramento && x.enquadramento.amostras > 0);
    const ruins = medidos.filter((x) => x.enquadramento!.fracao < MIN_ENQUADRAMENTO);
    const pior = [...medidos].sort((a, b) => a.enquadramento!.fracao - b.enquadramento!.fracao)[0];
    itens.push({
      id: 'layout-enquadramento',
      regra: 'layout-enquadramento',
      categoria: 'visual',
      estado: ruins.length ? 'falha' : 'ok',
      camada: 'plano',
      ...(pior ? { inicio: pior.q0 / fps, fim: pior.q1 / fps, t: pior.q0 / fps } : {}),
      mensagem: ruins.length
        ? `Em ${ruins.length} trecho(s) com layout a cabeça sai do recorte (pior: ${pior!.estado.layout}, ${Math.round(pior!.enquadramento!.fracao * 100)}% dos quadros com a cabeça inteira).`
        : `A cabeça fica inteira no recorte em ${medidos.length} trecho(s) com layout (pior: ${pior ? Math.round(pior.enquadramento!.fracao * 100) : 100}% dos quadros).`,
      ...(ruins.length ? { dica: 'No decupagem.json, troque o layout desses trechos por janela ou tela-cheia, ou encurte-os, e componha de novo.' } : {}),
      medidas: { trechos: medidos.map((x) => ({ inicio: x.q0 / fps, fim: x.q1 / fps, layout: x.estado.layout, ...x.enquadramento })) },
    });
  }

  // V11: área livre vazia. Fotos da composição (sem a legenda, vídeos pretos) a cada 0,1 s nos
  // trechos de layout com área livre (com as transições, V13) e nas telas que tiram a pessoa (print,
  // colagem ou cena de nível 3 em tela cheia): só o fundo do estilo por mais de 0,3 s é falha.
  {
    const PASSO_VAZIA = 3;
    type Alvo = { q: number; trecho: string; tipo: AmostraAreaVazia['tipo']; layout?: string; caixa: Caixa };
    const alvos: Alvo[] = [];
    const cobreCol = new Map(colagens.map((c) => [c.id, c.cobre]));
    const semPessoa = [
      ...plano.extras.filter((x) => (x.tipo === 'print' && x.modo === 'tela_cheia') || cobreCol.get(x.id) === true).map((x) => ({ id: x.id, quadros: x.quadros })),
      ...plano.eventos.filter((e) => e.nivel === 3 && e.camadaFinal === 'tela_cheia').map((e) => ({ id: e.id, quadros: e.quadros })),
    ];
    const emSemPessoa = (q: number) => semPessoa.some((x) => q >= x.quadros[0] && q < x.quadros[1]);
    // V13: com as transições de abertura e de saída, e só a parte da área que o vídeo não cobre.
    for (const a of planoLayout?.ativo ? alvosAreaLivre(planoLayout, quadros, PASSO_VAZIA) : []) {
      // V24 (Autos): sob a `folha-passando` a tela é a própria folha de papel (da cor do fundo da janela grampeada).
      if (plano.eventos.some((e) => e.bloco === 'folha-passando' && a.q >= e.quadros[0] && a.q < e.quadros[1])) continue;
      if (!emSemPessoa(a.q)) alvos.push({ q: a.q, trecho: `${a.segmento.estado.layout}-${arred(a.segmento.q0 / fps, 2)}`, tipo: 'area-livre', layout: a.segmento.estado.layout, caixa: a.caixa });
    }
    for (const x of semPessoa) {
      for (let q = x.quadros[0]; q < Math.min(x.quadros[1], quadros); q += PASSO_VAZIA) alvos.push({ q, trecho: x.id, tipo: 'tela-sem-pessoa', caixa: { x: 0, y: 0, w: 1080, h: 1920 } });
    }
    const amostrasVazia: AmostraAreaVazia[] = [];
    if (alvos.length) {
      progresso(`QA: fotografando a área livre dos layouts e as telas sem a pessoa (${alvos.length} quadros)...`);
      const pastaFotos = join(pasta, 'trabalho', 'qa', 'area-livre');
      const fotos = await fotografarComposicao(comp, pastaFotos, alvos.map((a) => a.q));
      rmSync(pastaFotos, { recursive: true, force: true });
      const porQ = new Map(medicao.quadros.map((m) => [m.q, m]));
      const cruza = (a: Caixa, b: Caixa) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      for (const a of alvos) {
        const img = fotos.get(a.q);
        if (!img) continue;
        const fracao = fracaoConteudo(img, LARGURA_FUNDO, ALTURA_FUNDO, a.caixa);
        if (fracao === null) continue;
        // O vídeo da colagem sai preto na foto: a caixa medida dele conta como conteúdo.
        const caixa = (porQ.get(a.q)?.caixas ?? []).some((c) => c.papel === 'colagem' && c.opacidade >= 0.5 && cruza(c, a.caixa));
        amostrasVazia.push({ q: a.q, trecho: a.trecho, tipo: a.tipo, ...(a.layout ? { layout: a.layout } : {}), fracao, caixa });
      }
    }
    itens.push(...analisarAreaVazia(amostrasVazia, fps, PASSO_VAZIA));
  }

  // V11: equilíbrio horizontal. A caixa do conteúdo de cada bloco de zona fixa (e de cada cena de
  // nível 3) contra a zona dele: a área livre do layout, ou a faixa da safe zone.
  {
    const defs = new Map(lerCatalogoMotion().blocos.map((b) => [b.id, b]));
    const FORA = new Set(['legenda', 'overlay_ambiente', 'transicao', 'enquadramento']);
    const padroesLaterais = new Set(lerPadroes().filter((x) => x.lateral).map((x) => x.id));
    const porId = new Map(plano.eventos.map((e) => [e.id, e]));
    const amostras: AmostraEquilibrio[] = [];
    for (const c of medicao.conteudos ?? []) {
      const e = porId.get(c.instancia);
      if (!e) continue;
      const def = e.bloco ? defs.get(e.bloco) : null;
      if (e.nivel !== 3) {
        if (!def || e.camadaFinal !== 'sobreposto' || FORA.has(def.funcao) || def.lateral) continue;
        if (e.zonaFinal === 'ancorado-rosto' || e.zonaFinal === 'tela-cheia' || e.usaRastreamento === 'mascara') continue;
      } else if (e.zonaFinal === 'ancorado-rosto' || (e.padrao && padroesLaterais.has(e.padrao))) continue;
      // Lado escolhido no plano (pílula à esquerda, seta de um lado): é de propósito.
      if ([e.parametros.lado, e.parametros.alinhamento].some((v) => v === 'esquerda' || v === 'direita')) continue;
      const livre = planoLayout?.ativo && e.camadaFinal !== 'tela_cheia' ? planoLayout.segmentos.find((x) => c.q >= x.q0 && c.q < x.q1)?.estado.areaLivre ?? null : null;
      const fx = faixaHorizontal(safe.esquerda, safe.direita);
      const zona = livre ?? { x: fx.x, y: safe.topo, w: fx.w, h: 1920 - safe.topo - safe.base };
      amostras.push({ instancia: c.instancia, bloco: c.bloco, t: c.q / fps, conteudo: c.caixa, centroMassaX: c.centroMassaX, zona });
    }
    itens.push(...analisarEquilibrio(amostras));
  }

  // Colagem (V09): o texto dos prints e das gravações na tela, relativo ao tamanho da tela original.
  if (colagens.length) {
    const contam = colagens.filter((c) => c.leitura !== null);
    const ruins = contam.filter((c) => avaliarLeitura(c) === 'falha');
    const pequenas = contam.filter((c) => avaliarLeitura(c) === 'aviso');
    const pior = [...contam].sort((a, b) => a.leitura! - b.leitura!)[0];
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    itens.push({
      id: 'colagem-leitura',
      regra: 'colagem-leitura',
      categoria: 'visual',
      estado: ruins.length ? 'falha' : pequenas.length ? 'aviso' : 'ok',
      camada: 'plano',
      ...(pior ? { instancia: pior.id, inicio: pior.inicioS, fim: pior.inicioS + pior.duracaoS, t: pior.inicioS } : {}),
      mensagem: ruins.length
        ? `O texto de ${ruins.length} colagem(ns) fica pequeno demais para ler (pior: ${pior!.id}, ${pior!.modo}, ${pct(pior!.leitura!)} do tamanho original; mínimo ${pct(LIMIARES_LEITURA.falha)}).`
        : pequenas.length
          ? `O texto de ${pequenas.length} colagem(ns) fica pequeno (pior: ${pior!.id}, ${pior!.modo}, ${pct(pior!.leitura!)} do tamanho original; confortável a partir de ${pct(LIMIARES_LEITURA.aviso)}).`
          : `${colagens.length} colagem(ns) sem distorção e com o texto legível${pior ? ` (menor: ${pior.id}, ${pct(pior.leitura!)} do tamanho original)` : ' (só mural)'}.`,
      ...(ruins.length || pequenas.length ? { dica: 'No decupagem.json, use o zoom-em-detalhe no trecho que importa, menos mídias na pilha, ou a colagem em tela cheia (sem layout no trecho), e componha de novo.' } : {}),
      medidas: { colagens: colagens.map((c) => ({ id: c.id, modo: c.modo, cobre: c.cobre, leitura: c.leitura, itens: c.itens.map((i) => ({ src: i.src, encaixe: i.encaixe, leitura: i.leitura, proporcaoMidia: Math.round((i.largura / i.altura) * 1000) / 1000, proporcaoTela: Math.round((i.tela.w / i.tela.h) * 1000) / 1000 })) })) },
    });
  }

  // Contraste: fundo (vídeo base, B-roll em tela cheia, ou a imagem composta de um print ou
  // cena em tela cheia, fotografada sem a legenda) sob a caixa medida da frase.
  progresso('QA: medindo o contraste da legenda...');
  const brolls = plano.extras.filter((x) => x.tipo === 'broll' && x.modo === 'tela_cheia');
  const cobreColagem = new Map(colagens.map((c) => [c.id, c.cobre]));
  const compostos = trechosFundoComposto(plano, (id) => cobreColagem.get(id) !== false);
  const emComposto = (q: number) => compostos.some((x) => q >= x.quadros[0] && q < x.quadros[1]);
  const pedidosComposto: number[] = [];
  const pedidosBase: number[] = [];
  const pedidosBroll = new Map<string, number[]>();
  const amostrasFrase: { frase: string; inicio: number; fim: number; q: number; caixa: Caixa; fonte: string; qFonte: number }[] = [];
  const caixaLegendaEm = new Map<number, Caixa>();
  for (const q of medicao.quadros) {
    const c = q.caixas.find((x) => x.papel === 'legenda');
    if (c) caixaLegendaEm.set(q.q, c);
  }
  for (const f of frases) {
    const qs = [...new Set([f.quadroInicio + 2, Math.floor((f.quadroInicio + f.quadroFim) / 2), f.quadroFim - 3].map((q) => Math.min(f.quadroFim - 1, Math.max(f.quadroInicio, q))))];
    for (const q of qs) {
      const caixa = caixaLegendaEm.get(q) ?? f.caixa;
      const b = brolls.find((x) => q >= x.quadros[0] && q < x.quadros[1]);
      if (emComposto(q)) {
        pedidosComposto.push(q);
        amostrasFrase.push({ frase: f.id, inicio: f.inicio, fim: f.fim, q, caixa, fonte: 'composto', qFonte: q });
      } else if (b) {
        const qf = Math.round((q - b.quadros[0]) + (b.midia_inicio ?? 0) * fps);
        const lista = pedidosBroll.get(b.caminho) ?? [];
        lista.push(qf);
        pedidosBroll.set(b.caminho, lista);
        amostrasFrase.push({ frase: f.id, inicio: f.inicio, fim: f.fim, q, caixa, fonte: b.caminho, qFonte: qf });
      } else {
        pedidosBase.push(q);
        amostrasFrase.push({ frase: f.id, inicio: f.inicio, fim: f.fim, q, caixa, fonte: 'base', qFonte: q });
      }
    }
  }
  // Textos de bloco sem fundo próprio (data-qa-fundo): até 3 quadros por caixa, com o texto inteiro na tela.
  const amostrasBloco: { inst: string; bloco: string | null; papel: string; q: number; caixa: CaixaMedida; fonte: string; qFonte: number }[] = [];
  {
    const porCaixa = new Map<string, { q: number; c: CaixaMedida }[]>();
    for (const q of medicao.quadros) {
      const ordem = new Map<string, number>();
      for (const c of q.caixas) {
        if (c.fundo === undefined || !c.instancia) continue;
        // A ordem da caixa na instância (DOM) separa, por exemplo, a palavra e o apoio da ênfase.
        const n = ordem.get(c.instancia) ?? 0;
        ordem.set(c.instancia, n + 1);
        if (c.opacidade < 0.9) continue;
        const k = `${c.instancia}|${c.papel}|${n}`;
        const lista = porCaixa.get(k) ?? [];
        lista.push({ q: q.q, c });
        porCaixa.set(k, lista);
      }
    }
    for (const lista of porCaixa.values()) {
      const escolhidos = [...new Set([0, Math.floor(lista.length / 2), lista.length - 1])].map((i) => lista[i]!);
      for (const { q, c } of escolhidos) {
        const b = brolls.find((x) => q >= x.quadros[0] && q < x.quadros[1]);
        if (emComposto(q)) {
          pedidosComposto.push(q);
          amostrasBloco.push({ inst: c.instancia!, bloco: c.bloco, papel: c.papel, q, caixa: c, fonte: 'composto', qFonte: q });
        } else if (b) {
          const qf = Math.round((q - b.quadros[0]) + (b.midia_inicio ?? 0) * fps);
          const l = pedidosBroll.get(b.caminho) ?? [];
          l.push(qf);
          pedidosBroll.set(b.caminho, l);
          amostrasBloco.push({ inst: c.instancia!, bloco: c.bloco, papel: c.papel, q, caixa: c, fonte: b.caminho, qFonte: qf });
        } else {
          pedidosBase.push(q);
          amostrasBloco.push({ inst: c.instancia!, bloco: c.bloco, papel: c.papel, q, caixa: c, fonte: 'base', qFonte: q });
        }
      }
    }
  }
  // Textos sobre o vídeo base (QA de acabamento): o quadro do base sob cada um.
  const naBase = (q: number) => !emComposto(q) && !brolls.some((x) => q >= x.quadros[0] && q < x.quadros[1]);
  for (const t of textos) if (t.fundos.some((f) => f.tipo === 'video') && naBase(t.q)) pedidosBase.push(t.q);
  const base = join(comp, 'assets', 'base.mp4');
  const cinzas = new Map<string, Map<number, Uint8Array>>();
  if (pedidosBase.length && existsSync(base)) cinzas.set('base', await quadrosCinza(base, pedidosBase));
  for (const [arq, qs] of pedidosBroll) if (existsSync(arq)) cinzas.set(arq, await quadrosCinza(arq, qs));
  if (pedidosComposto.length) {
    progresso(`QA: fotografando o fundo dos prints e cenas em tela cheia (${new Set(pedidosComposto).size} quadros)...`);
    const pastaFotos = join(pasta, 'trabalho', 'qa', 'fundo-composto');
    cinzas.set('composto', await fotografarComposicao(comp, pastaFotos, pedidosComposto));
    rmSync(pastaFotos, { recursive: true, force: true });
  }
  // Layout (V05): sob a legenda e os blocos, a tela composta (fundo do estilo + cópias do vídeo base).
  const easeL = easingLayout(new Map(Object.entries(medicao.tokens)));
  const cinzaFundoLayout = cinzaDeHex(corHex(medicao.tokens['--cor-fundo']) ?? '#0A0A0F');
  const comLayout = (fonte: string, q: number, img: Uint8Array | undefined): Uint8Array | undefined => {
    if (!img || fonte !== 'base' || !planoLayout?.ativo) return img;
    const g = quadroLayout(planoLayout, q, easeL);
    return g ? cinzaComLayout(img, { largura: LARGURA_FUNDO, altura: ALTURA_FUNDO }, g, cinzaFundoLayout) : img;
  };
  {
    const fundoVideo: FundoVideo = (q, caixa) => {
      if (!naBase(q)) return null;
      const img = comLayout('base', q, cinzas.get('base')?.get(q));
      if (!img) return null;
      const p10 = percentilCinza(img, LARGURA_FUNDO, ALTURA_FUNDO, caixa, 0.1);
      const p90 = percentilCinza(img, LARGURA_FUNDO, ALTURA_FUNDO, caixa, 0.9);
      return p10 === null || p90 === null ? null : { p10, p90 };
    };
    itens.push(...analisarContrasteTexto(textos, fps, fundoVideo, emTrocaDeLayout));
  }
  const amostrasContraste: AmostraContraste[] = [];
  for (const a of amostrasFrase) {
    const img = comLayout(a.fonte, a.qFonte, cinzas.get(a.fonte)?.get(a.qFonte));
    if (!img) continue;
    const l = luminanciaFundo(img, LARGURA_FUNDO, ALTURA_FUNDO, a.caixa);
    if (l !== null) amostrasContraste.push({ frase: a.frase, inicio: a.inicio, fim: a.fim, t: a.q / fps, luminanciaFundo: l, caixa: a.caixa });
  }
  if (legenda) {
    const tk = medicao.tokens;
    // Legenda em caixa (V02): o tipo do plano (o compor resolve plano, aprendizado e estilo) ou o do estilo.
    const tipo = legenda.tipo ?? tk['--legenda-tipo'];
    const corCaixa = corHex(tk['--legenda-caixa-cor']);
    itens.push(
      ...analisarContraste(amostrasContraste, {
        texto: tk['--legenda-cor-inativa'] || tk['--cor-texto'] || '#FFFFFF',
        ativa: tk['--legenda-cor-ativa'] || tk['--cor-acento'] || '#FFE14D',
        contornoPx: parseFloat(tk['--legenda-contorno-largura'] || '0') || 0,
        caixa: tipo === 'caixa-progressiva' ? { cor: corCaixa ?? '#1A1A24', opacidade: Number.isFinite(parseFloat(tk['--legenda-caixa-opacidade'] ?? '')) ? parseFloat(tk['--legenda-caixa-opacidade']!) : 0.9 } : null,
      }),
    );
  }

  {
    const tk = medicao.tokens;
    const textoPadrao = corHex(tk['--cor-texto']) ?? '#FFFFFF';
    const cinzaVeu = cinzaDeHex(corHex(tk['--reforco-texto-cor']) ?? corHex(tk['--cor-fundo']) ?? '#0A0A0F');
    const amostras: AmostraContrasteBloco[] = [];
    for (const a of amostrasBloco) {
      const img = comLayout(a.fonte, a.qFonte, cinzas.get(a.fonte)?.get(a.qFonte));
      if (!img) continue;
      const v = percentilCinza(img, LARGURA_FUNDO, ALTURA_FUNDO, a.caixa);
      if (v === null) continue;
      const inst = medicao.instancias.find((i) => i.id === a.inst);
      const veu = a.caixa.fundo ?? 0;
      amostras.push({
        instancia: a.inst, bloco: a.bloco, papel: a.papel, inicio: inst?.inicio ?? a.q / fps, fim: inst?.fim ?? a.q / fps, t: a.q / fps,
        luminanciaFundo: luminanciaComVeu(v, veu, cinzaVeu), luminanciaTexto: luminanciaHex(corHex(a.caixa.cor) ?? textoPadrao), caixa: a.caixa, veu,
      });
    }
    itens.push(...analisarContrasteBlocos(amostras));
  }

  // ---------------------------------------------------------------- ritmo
  const catalogo = new Map(lerCatalogoMotion().blocos.map((b) => [b.id, b]));
  const LEVES = new Set(['legenda', 'overlay_ambiente', 'enquadramento']);
  const eventos: EventoRitmo[] = [
    ...plano.eventos.map((e) => {
      const funcao = e.bloco ? catalogo.get(e.bloco)?.funcao ?? 'cena' : 'cena';
      // V19: a explicação contínua que cumpre a regra (até 20 s, etapa com fala, mudança a cada 3 s) não é "motion pesado seguido".
      if (ehCenaContinua(e) && medirCenaContinua(e).cumpre) return { id: e.id, inicio: e.quadros[0] / fps, fim: e.quadros[1] / fps, pesado: false, tipo: 'explicacao-continua' };
      return { id: e.id, inicio: e.quadros[0] / fps, fim: e.quadros[1] / fps, pesado: e.camadaFinal !== 'camera' && !LEVES.has(funcao) && !(estilo?.id === 'sessao' && BLOCOS_LENTOS_SESSAO.has(e.bloco ?? '')), tipo: funcao };
    }),
    ...plano.extras.map((x) => ({ id: x.id, inicio: x.quadros[0] / fps, fim: x.quadros[1] / fps, pesado: true, tipo: `extra-${x.tipo}` })),
  ];
  const ritmoEstilo = estilo?.movimento.ritmo;
  itens.push(
    ...analisarRitmo({
      duracaoS: tl.duracaoS,
      juncoes: tl.juncoes.map((j) => j.t),
      eventos,
      maxMotionSeguidoS: ritmoEstilo?.max_motion_seguido_s ?? null,
      intervaloCorteMaxS: ritmoEstilo?.intervalo_corte_s?.[1] ?? null,
    }),
  );
  // V19: explicação contínua (teto de 20 s, 2 por ~60 s, respiro depois, etapa sem fala, parado dentro da cena).
  itens.push(
    ...analisarCenasContinuas(plano.eventos, [
      ...plano.eventos.map((e) => {
        const funcao = e.bloco ? catalogo.get(e.bloco)?.funcao ?? 'cena' : 'cena';
        return { id: e.id, inicio: e.quadros[0] / fps, fim: e.quadros[1] / fps, telaCheia: e.camadaFinal === 'tela_cheia' || e.zonaFinal === 'tela-cheia', leve: e.camadaFinal === 'camera' || LEVES.has(funcao) };
      }),
      ...plano.extras.map((x) => ({ id: x.id, inicio: x.quadros[0] / fps, fim: x.quadros[1] / fps, telaCheia: x.modo === 'tela_cheia', leve: false })),
    ]),
  );
  // Densidade (V11): eventos/min, trechos parados e poluídos, repetição, lugar, respiro e motivo.
  const layoutEstilo = LAYOUT_DO_ESTILO[estilo?.camera_e_legenda.layout_padrao ?? 'tela-cheia'] ?? null;
  const descartados = planoLayout?.ativo ? camerasForaDaTelaCheia(plano.eventos, planoLayout.segmentos) : undefined;
  itens.push(
    ...analisarDensidade(eventosDensidade(plano, { blocos: [...catalogo.values()] }, { layoutEstilo, descartados, brollPorFrase: estilo?.gravacao?.broll_por_frase === true, movimento: estilo?.movimento ?? null }), tl.duracaoS, metaDensidade(ritmoEstilo?.densidade ?? null, plano.ritmo), {
      // V30: as pausas que o corte manteve não são "parado" (só com `movimento.respiracao`).
      pausas: estilo ? pausasPreservadas(estilo.movimento, tl.transcricao.palavras, estilo.cortes.silencio_min_ms) : [],
    }).itens,
  );
  itens.push(...analisarVariedade(eventosVariedade(plano, { blocos: [...catalogo.values()] }, descartados), tl.duracaoS, estilo?.id ?? null));

  // ---------------------------------------------------------------- sincronia
  const bordas: BordaCorte[] = tl.juncoes.flatMap((j) => [
    { t: j.t, clipe: j.de.clipe, lado: 'saida' as const, tOriginal: j.de.t },
    { t: j.t, clipe: j.para.clipe, lado: 'entrada' as const, tOriginal: j.para.t },
  ]);
  const palavrasClipe: PalavraClipe[] = [];
  const arqCortes = join(pasta, ARQUIVO_CORTES);
  if (existsSync(arqCortes)) {
    const cortes = JSON.parse(readFileSync(arqCortes, 'utf8')) as {
      clipes: { clipe: string; palavrasAncoradas: [number, number][] }[];
      candidatos?: { id: string; clipe: string; corte?: { inicio: number; fim: number } }[];
    };
    // O candidato do cortes.json que gerou cada borda (para o agente desfazer o corte certo).
    for (const b of bordas) {
      const c = (cortes.candidatos ?? []).find((k) => k.clipe === b.clipe && k.corte && Math.abs((b.lado === 'saida' ? k.corte.inicio : k.corte.fim) - b.tOriginal) < 0.002);
      if (c) b.candidato = c.id;
    }
    for (const c of cortes.clipes) {
      let textos: string[] = [];
      try {
        textos = (JSON.parse(readFileSync(join(pasta, 'transcricoes', `${c.clipe}.json`), 'utf8')) as { palavras: { texto: string }[] }).palavras.map((p) => p.texto);
      } catch {
        textos = [];
      }
      c.palavrasAncoradas.forEach(([a, b], i) => palavrasClipe.push({ clipe: c.clipe, indice: i, texto: textos[i] ?? `#${i}`, inicio: a, fim: b }));
    }
  }
  const cortadas = tl.transcricao.cortadasNoMeio.map((c) => ({ clipe: c.clipe, indice: c.indice, texto: c.texto, tEditado: paraEditado(tl, c.clipe, (c.inicio + c.fim) / 2, { encaixar: 'proximo' }) }));
  itens.push(...analisarCortesPalavra(bordas, palavrasClipe, cortadas, bordasConfirmadas(pasta, tl)));
  if (legenda) {
    const planoPalavras = frases.flatMap((f) => f.palavras.map((p) => ({ frase: f.id, texto: p.texto, quadro: p.quadro, indice: p.indice })));
    itens.push(...analisarLegendaSincronia(planoPalavras, palavrasDaTimeline(tl), fps));
    itens.push(...analisarLegendaComposicao(legenda));
  }
  // O estilo é acabamento: os blocos desenhados para um estilo entram em qualquer outro. As regras de
  // conteúdo desses blocos (número da fala, fonte da lei, selo de ilustrativo...) valem onde o bloco
  // estiver; as de direção do estilo (vermelho escasso, looks, credencial do nicho) só no estilo dele.
  const origemDe = new Map([...catalogo.values()].map((b) => [b.id, b.estilo_origem]));
  const usaBlocosDe = (id: string) => plano.eventos.some((e) => !!e.bloco && origemDe.get(e.bloco) === id);
  const regrasDo = (id: string) => estilo?.id === id || usaBlocosDe(id);
  const doEstilo = (id: string, lista: ItemQa[]): ItemQa[] => (estilo?.id === id ? lista : lista.filter((i) => REGRAS_DE_BLOCO.has(i.regra)));
  // Regras de nicho (V20): termos que a norma do conselho desaconselha, credencial e aviso padrão. Só avisos.
  if (estilo?.regras_conteudo) {
    const arqPerfil = join(pastaSeuEditor(), 'perfil.md');
    let credencial: Credencial | undefined;
    try {
      credencial = existsSync(arqPerfil) ? lerPerfil(arqPerfil).marca.credencial : undefined;
    } catch {
      credencial = undefined;
    }
    itens.push(...analisarRegrasNicho({ regras: estilo.regras_conteudo, palavras: palavrasDaTimeline(tl), credencial, eventos: plano.eventos }));
    // V23: as regras do estilo Prontuário (qa-prontuario.ts).
    if (estilo.id === 'prontuario') itens.push(...analisarProntuario({ eventos: plano.eventos, looks: plano.looks, juncoes: tl.juncoes.map((j) => j.t), palavras: palavrasDaTimeline(tl), fps, credencial }));
  }
  if (estilo?.id !== 'prontuario' && usaBlocosDe('prontuario')) {
    itens.push(...doEstilo('prontuario', analisarProntuario({ eventos: plano.eventos, looks: plano.looks, juncoes: tl.juncoes.map((j) => j.t), palavras: palavrasDaTimeline(tl), fps, credencial: undefined })));
  }
  // V21: direção do Estúdio Noir (vermelho escasso, estúdio entre pranchetas). Só avisos.
  if (regrasDo(ID_ESTUDIO_NOIR)) itens.push(...doEstilo(ID_ESTUDIO_NOIR, analisarEstudioNoir({ legenda, eventos: plano.eventos, fps })));
  // Estilo Autos (V24): carimbos espaçados e texto de lei só com fonte.
  if (regrasDo('autos')) itens.push(...doEstilo('autos', analisarAutos(plano.eventos, fps)));
  // Faixa de cotações (V25): o que foi montado no index não tem número fora da fala e do plano.
  itens.push(...analisarCotacoes(cotacoesDoIndex(index, plano.eventos), tl.transcricao.palavras));
  itens.push(...analisarNumerosDaFala(plano.eventos, tl.transcricao.palavras));
  // Lousa (V29): sincronia da escrita a giz, conta conferida, banca/ano da questão.
  if (plano.eventos.some((e) => e.bloco && (BLOCOS_LOUSA as readonly string[]).includes(e.bloco))) itens.push(...analisarLousa(plano.eventos, palavrasDaTimeline(tl)));
  // V26: direção do Caderno de Receita (uma dica da vó, sem look frio na comida, tiques, nutrição). Só avisos.
  if (regrasDo(ID_CADERNO_DE_RECEITA)) {
    let marca: { nicho?: string; credencial?: Credencial } = {};
    try {
      const arqPerfil = join(pastaSeuEditor(), 'perfil.md');
      if (existsSync(arqPerfil)) marca = lerPerfil(arqPerfil).marca;
    } catch {
      marca = {};
    }
    itens.push(...doEstilo(ID_CADERNO_DE_RECEITA, analisarCadernoDeReceita({ eventos: plano.eventos, looks: plano.looks, palavras: palavrasDaTimeline(tl), regras: estilo?.id === ID_CADERNO_DE_RECEITA ? estilo.regras_conteudo : undefined, nicho: marca.nicho, credencial: marca.credencial, fps })));
  }
  // V27: regras do estilo Placar (carimbo único, sem look quente, cronômetro inteiro).
  if (regrasDo(ESTILO_PLACAR)) itens.push(...doEstilo(ESTILO_PLACAR, analisarPlacar({ eventos: plano.eventos, looks: plano.looks, fps })));
  // V28: direção do Planta Baixa (selo ilustrativo obrigatório, números da fala, carimbos em ordem).
  if (regrasDo(ID_PLANTA_BAIXA)) itens.push(...doEstilo(ID_PLANTA_BAIXA, analisarPlantaBaixa({ eventos: plano.eventos, palavras: palavrasDaTimeline(tl), fps })));
  const arqMix = join(pasta, 'audio-final.json');
  const mix = existsSync(arqMix)
    ? (JSON.parse(readFileSync(arqMix, 'utf8')) as { sfx?: { disparos?: { id: string; evento: string | null; t: number }[] }; medicoes?: { ducking?: { diferencaDb: number } | null } })
    : null;
  // V30: regras próprias do Sessão.
  if (regrasDo('sessao')) {
    let temCredencial = false;
    try {
      const arqPerfil = join(pastaSeuEditor(), 'perfil.md');
      temCredencial = existsSync(arqPerfil) && !!textoCredencial(lerPerfil(arqPerfil).marca.credencial);
    } catch {
      temCredencial = false;
    }
    itens.push(...doEstilo('sessao', analisarSessao({ fps, juncoes: tl.juncoes.map((j) => j.t), eventos: plano.eventos, looks: plano.looks ?? [], sfx: mix?.sfx?.disparos ?? [], intervaloSfxMs: estilo?.som.sfx.intervalo_min_ms ?? null, palavras: palavrasDaTimeline(tl), temCredencial })));
  }
  if (mix?.sfx?.disparos) {
    const ev = new Map([...plano.eventos, ...plano.extras].map((e) => [e.id, { inicio: e.quadros[0] / fps - 0.0005, fim: e.quadros[1] / fps }]));
    itens.push(...analisarSfx(mix.sfx.disparos, ev, fps));
  }

  // ---------------------------------------------------------------- áudio
  const wavFinal = join(comp, 'assets', ARQUIVO_AUDIO_FINAL);
  const fonteAudio = final ? final.arquivo : existsSync(wavFinal) ? wavFinal : join(comp, 'assets', 'audio-timeline.wav');
  progresso(`QA: medindo o áudio (${basename(fonteAudio)})...`);
  if (!final && !existsSync(wavFinal)) {
    itens.push({ id: 'audio-sem-mixagem', regra: 'audio-sem-mixagem', categoria: 'audio', estado: 'aviso', camada: 'mixagem', mensagem: 'A composição usa o áudio da timeline, sem mixagem.', dica: `Rode \`seueditor mixar ${projeto}\` e \`seueditor compor ${projeto}\`.` });
  }
  const pcm = await decodificarAudio(fonteAudio);
  const medidasAudio = medirPcm(pcm.amostras, pcm.taxa, pcm.canais, estilo?.som.loudness.pico_dbtp ?? LIMIARES_QA.picoMaxDbtp);
  const loud = await medirLoudness(fonteAudio);
  itens.push(
    ...analisarAudio({
      fonte: basename(fonteAudio),
      medidas: medidasAudio,
      loudness: loud,
      alvoLufs: estilo?.som.loudness.alvo_lufs,
      picoMaxDbtp: estilo?.som.loudness.pico_dbtp,
      ducking: mix?.medicoes?.ducking ?? null,
    }),
  );
  if (!final && Math.abs(medidasAudio.duracaoS - tl.duracaoS) > LIMIARES_QA.duracaoTolQuadros / fps + 1e-3) {
    itens.push({ id: 'audio-duracao', regra: 'audio-duracao', categoria: 'audio', estado: 'falha', camada: 'mixagem', mensagem: `O áudio tem ${medidasAudio.duracaoS.toFixed(3)} s e a timeline ${tl.duracaoS.toFixed(3)} s.`, dica: `Rode \`seueditor mixar ${projeto}\` e \`seueditor compor ${projeto}\`.` });
  }

  // ---------------------------------------------------------------- MP4
  if (final) {
    progresso(`QA: conferindo ${basename(final.arquivo)}...`);
    const sond = await sondarMp4(final.arquivo);
    const d20 = await conferirD20(final.arquivo);
    itens.push(...analisarMp4({ arquivo: final.arquivo, duracaoTimelineS: tl.duracaoS, fps, sondagem: sond, d20: { ok: d20.ok, problemas: d20.problemas } }));
    if (mtime(final.arquivo) + 1 < mtime(join(comp, 'index.html'))) {
      itens.push({ id: 'final-desatualizado', regra: 'final-desatualizado', categoria: 'mp4', estado: 'aviso', camada: 'render', mensagem: `${basename(final.arquivo)} é mais antigo que a composição: o QA visual mediu a composição atual, não esse MP4.`, dica: `Renderize uma nova versão (\`seueditor renderizar ${projeto}\`) e rode o QA de novo.` });
    }
  }

  // ---------------------------------------------------------------- folhas de risco
  const folhas: FolhaRisco[] = [];
  let videoFolhas: string | null = null;
  // Folhas de um QA anterior não valem mais (um grupo pode ter sumido).
  rmSync(join(pasta, 'trabalho', 'qa', 'folhas'), { recursive: true, force: true });
  if (opcoes.folhas) {
    const tIndex = mtime(join(comp, 'index.html'));
    const candidatos = [join(pasta, 'previa', 'rascunho.mp4'), ...finaisDoProjeto(pastaProntos(), projeto).map((f) => f.arquivo)].filter((f) => mtime(f) >= tIndex);
    videoFolhas = final ? final.arquivo : candidatos.sort((a, b) => mtime(b) - mtime(a))[0] ?? (existsSync(base) ? base : null);
    if (videoFolhas === base) {
      itens.push({ id: 'folhas-sem-render', regra: 'folhas-sem-render', categoria: 'visual', estado: 'aviso', camada: 'render', mensagem: 'Sem render atualizado: as folhas de risco usam o vídeo base (sem blocos nem legenda; as caixas medidas vão desenhadas).', dica: `Gere o rascunho (\`seueditor previa ${projeto} --rascunho\`) e rode o QA de novo para ver o render.` });
    }
    if (videoFolhas) {
      progresso('QA: gerando as folhas de risco...');
      const rastreamento = plano.eventos.filter((e) => e.usaRastreamento).map((e) => ({ id: e.id, bloco: e.bloco ?? 'cena', inicio: e.quadros[0] / fps, fim: e.quadros[1] / fps }));
      const transicoes = [
        ...plano.extras.map((x) => ({ t: x.quadros[0] / fps, motivo: `entrada ${x.id}` })),
        ...plano.eventos.filter((e) => e.camadaFinal === 'tela_cheia').map((e) => ({ t: e.quadros[0] / fps, motivo: `entrada ${e.id}` })),
      ];
      const grupos = instantesDeRisco({ itens, duracaoS: tl.duracaoS, fps, juncoes: tl.juncoes.map((j) => j.t), transicoes, rastreamento });
      const porId = new Map(itens.map((i) => [i.id, i]));
      const quadroMedido = new Map(medicao.quadros.map((q) => [q.q, q]));
      for (const g of grupos) {
        const saida = join(pasta, 'trabalho', 'qa', 'folhas', `${g.nome}.png`);
        const anotar = (img: ImagemRgb, p: PlanoFolha) => {
          const esc = p.celula.largura / 1080;
          for (const cel of p.quadros) {
            const r = (c: Caixa, cor: Cor, e = 2) => {
              const x = Math.round(cel.x + Math.max(0, c.x) * esc);
              const y = Math.round(cel.y + Math.max(0, c.y) * esc);
              const w = Math.max(e * 2, Math.round(Math.min(1080 - Math.max(0, c.x), c.w) * esc));
              const h = Math.max(e * 2, Math.round(Math.min(1920 - Math.max(0, c.y), c.h) * esc));
              contorno(img, x, y, Math.min(w, p.celula.largura - (x - cel.x)), Math.min(h, p.celula.altura - (y - cel.y)), cor, e);
            };
            // Safe area (ciano fino) em todas as células.
            r({ x: safe.esquerda, y: safe.topo, w: 1080 - safe.esquerda - safe.direita, h: 1920 - safe.topo - safe.base }, CIANO, 1);
            const inst = g.instantes.find((x) => Math.abs(x.t - cel.t) < 0.5 / fps);
            if (!inst) continue;
            // Zonas de olhos e boca (magenta) e caixas com problema (vermelho = falha, laranja = aviso).
            const qm = quadroMedido.get(Math.round(cel.t * fps));
            const z = zonasEm(cel.t);
            if (z) for (const zz of [z.olhos, z.boca]) {
              const c = zonaNaTela(zz, qm?.camera ?? null);
              if (c) r(c, MAGENTA, 1);
            }
            for (const id of inst.itens) {
              const it = porId.get(id);
              const m = it?.medidas ?? {};
              const cor = it?.estado === 'falha' ? VERMELHO : LARANJA;
              for (const k of ['caixa', 'caixaBloco', 'caixaLegenda', 'zonaPx']) {
                const c = m[k] as Caixa | undefined;
                if (c && typeof c.x === 'number') r(c, k === 'zonaPx' ? MAGENTA : cor, 3);
              }
            }
          }
        };
        const r = await gerarFolha(videoFolhas, saida, { instantes: g.instantes.map((x) => x.t), larguraCelula: 270, titulo: `${projeto} QA: ${g.titulo}`, anotar });
        folhas.push({
          grupo: g.nome,
          titulo: g.titulo,
          arquivo: r.arquivo,
          video: videoFolhas,
          instantes: r.quadros.map((qf) => {
            const inst = g.instantes.find((x) => Math.abs(x.t - qf.t) < 0.5 / fps);
            return { t: qf.t, motivo: inst?.motivo ?? '', itens: inst?.itens ?? [], x: qf.x, y: qf.y };
          }),
        });
      }
    }
  }

  const resumo = resumir(itens);
  const relatorio: RelatorioQa = {
    versao: VERSAO_QA,
    projeto,
    geradoEm: new Date().toISOString(),
    final,
    aprovado: resumo.aprovado,
    resumo,
    itens,
    folhas,
    amostragem: { quadros: medicao.quadros.length, passo: medicao.passo, fps, tempoChromeS: arred(medicao.tempoS, 2) },
    limiares: { ...LIMIARES_QA, safeEfetiva: safe },
    fontes: { video: videoFolhas, audio: fonteAudio },
    tempos: { totalS: arred((performance.now() - t0) / 1000, 1) },
  };
  gravarJson(join(pasta, ARQUIVO_QA), relatorio);
  const saidaAvisos: Mensagem[] = [];
  if (!resumo.aprovado) {
    saidaAvisos.push({
      codigo: 'qa-reprovado',
      mensagem: `O QA achou ${resumo.falhas} falha(s) e ${resumo.avisos} aviso(s).`,
      dica: 'Corrija cada falha na camada indicada (veja references/checklist-qa.md da skill), recomponha a partir dela e rode o QA de novo.',
      detalhes: { falhas: itens.filter((i) => i.estado === 'falha').map((i) => i.id) },
    });
  }
  return { relatorio, avisos: saidaAvisos };
}

export const qa: Comando = {
  nome: 'qa',
  descricao: 'QA automático: visual (safe zone, rosto, colisões, contraste), ritmo, sincronia, áudio e, com --final, o MP4. Grava qa.json e folhas de risco.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'final', descricao: 'Confere também o MP4 final (prontos/<projeto>-vN.mp4; padrão: a última versão).' },
    { nome: 'versao', descricao: 'Versão do MP4 a conferir com --final (v1, v2...).', tipo: 'texto' },
    { nome: 'sem-folhas', descricao: 'Não gera as folhas de risco.' },
  ],
  async executar(ctx) {
    const versao = typeof ctx.opcoes.versao === 'string' ? ctx.opcoes.versao : null;
    if (versao && !ctx.opcoes.final) {
      throw new ErroUso('opcoes-conflitantes', '--versao só vale com --final.', { dica: 'Exemplo: seueditor qa <projeto> --final --versao v2' });
    }
    if (versao) lerVersao(versao);
    const pasta = pastaDoProjeto(ctx);
    const { relatorio: r, avisos } = await rodarQa(pasta, {
      final: !!ctx.opcoes.final,
      versao,
      folhas: !ctx.opcoes['sem-folhas'],
      aoProgresso: (m) => process.stderr.write(`${m}\n`),
    });
    const linhas = [
      `QA de ${r.projeto}${r.final ? ` (${r.final.versao})` : ''}: ${r.aprovado ? 'APROVADO' : 'REPROVADO'} · ${r.resumo.ok} ok, ${r.resumo.falhas} falha(s), ${r.resumo.avisos} aviso(s)`,
      ...r.itens.filter((i) => i.estado !== 'ok').map((i) => `  [${i.estado}] ${i.categoria}/${i.regra}${i.camada ? ` (camada ${i.camada})` : ''}: ${i.mensagem}`),
      ...r.folhas.map((f) => `  folha: ${f.arquivo}`),
      `  relatório: ${join(pasta, ARQUIVO_QA)}`,
    ];
    return { dados: { ...r, arquivo: join(pasta, ARQUIVO_QA) }, avisos, texto: linhas.join('\n') };
  },
};

/**
 * As bordas que a conferência (`cortes conferir`) confirma: medidas em silêncio ou num vale quase silencioso
 * (até `bordaQuaseSilencioDb` acima do limiar do clipe), ou com a re-transcrição do áudio editado sem nenhuma
 * diferença a até 1 s. Só vale a conferência da timeline atual (mesma duração e gravada depois do
 * timeline.json); sem ela, nenhuma borda ganha folga.
 */
function bordasConfirmadas(pasta: string, tl: Timeline): ((b: BordaCorte) => boolean) | undefined {
  const arq = join(pasta, 'trabalho', 'cortes', 'conferencia.json');
  const arqTl = join(pasta, 'timeline.json');
  if (!existsSync(arq) || !existsSync(arqTl) || statSync(arq).mtimeMs < statSync(arqTl).mtimeMs) return undefined;
  try {
    const c = JSON.parse(readFileSync(arq, 'utf8')) as {
      duracaoTimelineS?: number;
      bordas?: { falhas?: { clipe: string; t: number; lado: string; nivelDb?: number }[] };
      retranscricao?: { obtidas?: number; diferencas?: { t: number }[] } | null;
    };
    if (typeof c.duracaoTimelineS !== 'number' || Math.abs(c.duracaoTimelineS - tl.duracaoS) > 0.002 || !Array.isArray(c.bordas?.falhas)) return undefined;
    const falhas = c.bordas.falhas;
    const limiar = new Map<string, number>();
    try {
      const k = JSON.parse(readFileSync(join(pasta, ARQUIVO_CORTES), 'utf8')) as { clipes: { clipe: string; limiarDb?: number }[] };
      for (const x of k.clipes) if (typeof x.limiarDb === 'number') limiar.set(x.clipe, x.limiarDb);
    } catch {
      // sem cortes.json: só o silêncio medido e a re-transcrição contam
    }
    const rt = c.retranscricao && (c.retranscricao.obtidas ?? 0) > 0 && Array.isArray(c.retranscricao.diferencas) ? c.retranscricao.diferencas : null;
    return (b) => {
      const f = falhas.find((x) => x.clipe === b.clipe && x.lado === b.lado && Math.abs(x.t - b.tOriginal) < 0.002);
      if (!f) return true;
      const l = limiar.get(b.clipe);
      if (l !== undefined && typeof f.nivelDb === 'number' && f.nivelDb <= l + LIMIARES_QA.bordaQuaseSilencioDb) return true;
      return rt !== null && !rt.some((d) => Math.abs(d.t - b.t) <= 1);
    };
  } catch {
    return undefined;
  }
}

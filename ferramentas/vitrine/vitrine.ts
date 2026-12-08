// Vitrine dos blocos de motion (T14; T15 acrescentou os blocos com rastreamento).
//
// Monta uma composição do HyperFrames por marca (Dinâmico/Creator e uma marca
// de teste), com os blocos do catálogo em sequência sobre um vídeo real do
// corpus, renderiza as duas, junta lado a lado num único vídeo (com marcadores
// sonoros sintéticos nos instantes de SFX declarados) e gera as folhas de
// quadros e a prova de que o pico visual de cada SFX cai no quadro declarado.
//
// Uso (na raiz do repositório, com o motor de desenvolvimento):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/vitrine/vitrine.ts [opções]
//
// Opções:
//   --saida <pasta>     Padrão: testes/saidas/t14
//   --rascunho          Render --quality draft (padrão: final, --crf 18)
//   --sem-render        Só monta as composições (para abrir no preview)
//   --marcas a,b        Padrão: creator,teste (há também editorial, do V02, tech-mono, do V03, e pop-cor, do V15; até 3 lado a lado, ou 4 em grade 2×2)
//   --reaproveitar      Não renderiza de novo os MP4 que já existem (só refaz folhas e provas)
//   --legenda           Monta também a legenda palavra-ativa com a fala do clipe-01 (V02)
//   --sem-provas        Não renderiza a versão sobre fundo liso nem as provas de SFX
//   --roteiro v04       Roteiro com os blocos do V04 (curadoria do registry) no lugar do T14/T15
//   --roteiro v08       Roteiro com as interfaces recriadas do V08 (com 4 marcas, a vitrine sai em grade 2×2)
//   --roteiro v16       Roteiro com os blocos do V16 (inspirados no Prompt Motion Pro)
//   --blocos a,b        Só as cenas desses blocos (para conferir um bloco de cada vez)
//   --roteiro v24       Roteiro com os blocos do V24 (estilo Autos)
//   --roteiro v29       Roteiro do estilo Lousa (V29) com os 7 blocos exclusivos
//   --roteiro v20       Roteiro neutro (vale em todos os estilos) com os blocos do V20 e a legenda
//   --roteiro v21       Blocos do Estúdio Noir (V21) e os que entram no estilo
//   --roteiro v23       Roteiro com os blocos do Prontuário (V23)
//   --roteiro v25       Roteiro do Pregão (V25): os 6 blocos exclusivos e os de número com a fonte de pontos
//   --roteiro v22       Diário de Cinema: a mesma frase nas 4 âncoras da legenda e os 4 blocos do V22
//   --roteiro v26       Blocos do Caderno de Receita (V26) e os que entram no estilo (valores de exemplo)
//   --roteiro v27       Blocos do Placar (V27), com valores de exemplo marcados como EXEMPLO, e os que entram no estilo
//   --roteiro v28       Roteiro com os 7 blocos do Planta Baixa (V28), com valores de exemplo
//   --roteiro v30       Blocos do Sessão (V30) com valores de exemplo do catálogo e os que entram no estilo
//   --estilos a,b,...   Vitrine comparativa (V20): qualquer lista de estilos (ids de `estilo listar`),
//                       em grupos de 4 (grade 2×2 em <saida>/grupo-N/), mais a folha de contato
//                       <saida>/estilos.png com um quadro-chave por estilo, na ordem da lista
//
// Saídas em <saida>/: comp-<marca>/ (composição), vitrine-<marca>.mp4,
// vitrine.mp4 (as duas lado a lado, com os marcadores de SFX no áudio),
// folhas/<bloco>.png, provas/<bloco>-sfxN.png, provas/sfx.json e vitrine.html.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { BlocoMotion, SfxBloco } from '../../pacote/scripts/catalogo.ts';
import { executarBinario, executarHyperframes } from '../../pacote/scripts/motor.ts';
import { amostraEm, lerRosto, type ArquivoRosto } from '../../pacote/scripts/rastreamento.ts';
import { ALTURA_FORA_DO_ROSTO, OCULTAM_LEGENDA, BLOCOS_COR_NO_CENARIO, BLOCOS_TEXTO_ACENTO, caixaDoTextoNoCenario, corNoCenario, decidirReforco, minimoReforco, rostoNoTrecho, zonaForaDoRosto, zonaPx } from '../../pacote/scripts/composicao.ts';
import { lerCantos } from '../../pacote/scripts/plano-cenario.ts';
import { cinzaDeHex, corHex, luminanciaHex } from '../../pacote/scripts/qa.ts';
import { ALTURA_FUNDO, FPS_QA, LARGURA_FUNDO, quadrosCinza } from '../../pacote/scripts/qa-medicao.ts';
import { carregarEstilo, listarEstilos, luminancia, variaveisCss } from '../../pacote/scripts/estilo.ts';
import { configDoEstilo, planejarLegenda, type BlocoAtivo, type PalavraLegenda, type PlanoLegenda } from '../../pacote/scripts/legenda.ts';
import { sfxExtrasCaderno } from '../../pacote/scripts/caderno-de-receita.ts';
import { BLOCOS_PAGINA_CADERNO } from '../../pacote/scripts/qa-caderno-de-receita.ts';
import { LEGENDA_OCULTA_POR_PADRAO } from '../../pacote/scripts/sessao.ts';
import { catalogo, estiloDaMarca, gerarPessoa, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo, type Marca } from './montagem.ts';

const FPS = 30;
const Q = 1 / FPS;
// O projeto do T14 (corpus IMG_8415) pode ter sido limpo: vale o primeiro projeto do mesmo vídeo
// que ainda tiver o clipe normalizado (com rosto, máscara e fala).
const PROJETO = [
  join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06'),
  join(RAIZ, 'testes', 'saidas', 'v09', 'se', 'projetos', '2026-12-06-img-8415'),
  join(RAIZ, 'testes', 'saidas', 'v18', 'se', 'projetos', '2026-12-07-img-8415'),
].find((p) => existsSync(join(p, 'normalizados', 'clipe-01.mp4'))) ?? join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06');
const VIDEO = join(PROJETO, 'normalizados', 'clipe-01.mp4');
const ROSTO = join(PROJETO, 'rastreamento', 'clipe-01.rosto.json');
const MASCARA = join(PROJETO, 'rastreamento', 'clipe-01.mascara.mp4');
const TRANSCRICAO = join(PROJETO, 'transcricoes', 'clipe-01.json');

/** Roteiro da vitrine: cada cena é uma instância de bloco com os parâmetros de exemplo do catálogo. */
type Cena = { bloco: string; duracao: number; extra?: Record<string, unknown>; nota?: string };
const ROTEIRO: Cena[] = [
  { bloco: 'gancho-cinetico', duracao: 2.4 },
  { bloco: 'enfase-palavra', duracao: 1.6 },
  { bloco: 'card-numero', duracao: 2.8 },
  { bloco: 'lista-progressiva', duracao: 3.0 },
  { bloco: 'antes-depois', duracao: 3.0 },
  { bloco: 'punch-in-olhos', duracao: 2.4, extra: { modo: 'seco' }, nota: 'modo seco' },
  { bloco: 'punch-in-olhos', duracao: 2.4, extra: { modo: 'suave' }, nota: 'modo suave' },
  { bloco: 'flash-transicao', duracao: 0.5, nota: 'no corte' },
  { bloco: 'barra-progresso', duracao: 4.0 },
  // O rosto deste vídeo fica baixo no quadro: a zona padrão do CTA (acima da legenda) cobriria os olhos.
  { bloco: 'cta-arroba', duracao: 3.0, extra: { zona: 'terco-superior' }, nota: 'no terço superior' },
  // Blocos com rastreamento (T15): rosto e máscara do clipe-01 no 2º trecho.
  { bloco: 'texto-atras-pessoa', duracao: 2.4 },
  { bloco: 'callout-rosto', duracao: 2.8 },
  { bloco: 'spotlight-rosto', duracao: 2.4, nota: 'na virada' },
];
/**
 * Roteiro do V04 (curadoria do registry): os blocos novos e as variantes do card de número. O
 * corte do vídeo base cai na 1ª transição (o glitch), como o flash no roteiro do T14.
 */
const ROTEIRO_V04: Cena[] = [
  { bloco: 'gancho-cartaz', duracao: 2.4 },
  { bloco: 'rotulo-pilula', duracao: 2.0 },
  { bloco: 'rotulo-pilula', duracao: 2.0, extra: { forma: 'etiqueta', cor: 'superficie', texto: 'Mais pedido da semana' }, nota: 'etiqueta' },
  { bloco: 'palavra-riscada', duracao: 2.2 },
  { bloco: 'glitch-rgb', duracao: 0.5, nota: 'no corte' },
  { bloco: 'titulo-impacto', duracao: 1.8 },
  { bloco: 'texto-glitch', duracao: 1.8 },
  { bloco: 'texto-neon', duracao: 2.0 },
  { bloco: 'frase-desfoque', duracao: 2.4 },
  { bloco: 'palavra-roleta', duracao: 2.2 },
  { bloco: 'card-numero', duracao: 2.8, extra: { valor: 68, prefixo: 'R$', sufixo: 'mil', rotulo: 'de faturamento no mês' }, nota: 'contador, começa de 20%' },
  { bloco: 'card-numero', duracao: 2.8, extra: { variante: 'flip', valor: 2026, prefixo: '', rotulo: 'o ano da virada' }, nota: 'flip' },
  { bloco: 'card-numero', duracao: 2.8, extra: { variante: 'timecode', valor: 872, prefixo: '', rotulo: 'de vídeo bruto' }, nota: 'timecode' },
  { bloco: 'numero-pontos', duracao: 2.8 },
  { bloco: 'seta-desenhada', duracao: 2.2 },
  { bloco: 'circulo-desenhado', duracao: 2.2 },
  { bloco: 'sublinhado-desenhado', duracao: 2.4 },
  { bloco: 'sublinhado-desenhado', duracao: 2.4, extra: { traco: 'marca-texto' }, nota: 'marca-texto' },
  { bloco: 'moldura-tracejada', duracao: 2.4 },
  { bloco: 'texto-espalhado', duracao: 2.4 },
  { bloco: 'texto-espalhado', duracao: 2.4, extra: { variante: 'eco' }, nota: 'eco' },
  { bloco: 'borrao-movimento', duracao: 0.6 },
  { bloco: 'zoom-impacto', duracao: 0.6 },
  { bloco: 'rasgo-papel', duracao: 0.9 },
  { bloco: 'grao-filme', duracao: 2.4 },
  { bloco: 'scanlines', duracao: 2.4 },
  { bloco: 'vinheta', duracao: 2.4 },
];
/**
 * Roteiro do V08 (interfaces recriadas): os 7 blocos novos e as variantes dos blocos que já
 * existiam (lista de checagem, perfil com botão seguir). Sem transição: o vídeo base é um trecho só.
 */
const ROTEIRO_V08: Cena[] = [
  { bloco: 'prompt-digitando', duracao: 3.6 },
  { bloco: 'comentario-cta', duracao: 3.2 },
  { bloco: 'notificacao', duracao: 2.6 },
  { bloco: 'notificacao', duracao: 2.6, extra: { variante: 'mensagem', titulo: 'Ana', texto: 'Vi seu vídeo e testei, funcionou demais!' }, nota: 'mensagem' },
  { bloco: 'card-app', duracao: 2.4, extra: { selo: 'Grátis', descricao: 'Corta, legenda e anima' } },
  { bloco: 'card-app', duracao: 2.4, extra: { risco: 'riscar-e-tirar', nome: 'App de edição', descricao: 'Horas cortando na mão', icone: 'edicao', selo: '' }, nota: 'ícone riscado' },
  { bloco: 'timeline-editor', duracao: 3.0 },
  { bloco: 'cursor-clique', duracao: 2.0 },
  { bloco: 'cursor-clique', duracao: 2.0, extra: { botao: 'Instalar', botao_depois: 'Instalado' }, nota: 'troca o texto' },
  { bloco: 'menu-lateral', duracao: 2.4 },
  { bloco: 'lista-progressiva', duracao: 3.0, extra: { marcador: 'check', titulo: 'Antes de postar', itens: 'Gancho em 3 s\nLegenda revisada\nCTA no fim' }, nota: 'lista de checagem' },
  { bloco: 'cta-arroba', duracao: 2.4, extra: { zona: 'terco-superior', botao_depois: 'SEGUINDO' }, nota: 'perfil + seguir' },
];
/**
 * Roteiro do V16 (blocos inspirados no Prompt Motion Pro): os 11 blocos novos com os parâmetros
 * de exemplo do catálogo. A janela vazada abre o roteiro sobre o 1º trecho do vídeo.
 */
const ROTEIRO_V16: Cena[] = [
  { bloco: 'palavra-janela', duracao: 2.4 },
  { bloco: 'palavra-por-batida', duracao: 2.0 },
  { bloco: 'palavra-pendulo', duracao: 2.4 },
  { bloco: 'palavra-rolante', duracao: 2.4 },
  { bloco: 'texto-decodifica', duracao: 2.0 },
  { bloco: 'frase-reorganiza', duracao: 3.0 },
  { bloco: 'numero-gigante', duracao: 2.6 },
  { bloco: 'card-vidro', duracao: 2.6 },
  { bloco: 'card-vidro', duracao: 2.6, extra: { variante: 'info' }, nota: 'informação' },
  { bloco: 'pilula-morph', duracao: 3.2 },
  { bloco: 'fitas-cruzadas', duracao: 2.4 },
  { bloco: 'logo-revelacao', duracao: 2.4 },
];
/**
 * V20: roteiro neutro para comparar estilos (só blocos que valem nos 14) e os blocos novos da
 * fundação: a assinatura profissional (nos dois modos) e o texto no cenário (na parede, atrás da pessoa).
 */
const ROTEIRO_V20: Cena[] = [
  { bloco: 'gancho-cinetico', duracao: 2.4 },
  { bloco: 'enfase-palavra', duracao: 1.6 },
  { bloco: 'card-numero', duracao: 2.8 },
  { bloco: 'lista-progressiva', duracao: 3.0 },
  { bloco: 'assinatura-profissional', duracao: 2.6 },
  { bloco: 'assinatura-profissional', duracao: 2.6, extra: { modo: 'aviso' }, nota: 'aviso padrão' },
  { bloco: 'texto-no-cenario', duracao: 3.0, extra: { cantos: '10 14, 90 13, 90 26, 10 27', frase: 'O plano' }, nota: 'na parede' },
];
/**
 * V23: os blocos do Prontuário (saúde): carimbo, laudo, faixa de referência, mito-fato, régua e a
 * linha-ecg (sublinhado e plana; a transição vai na prova, que tem corte de verdade).
 */
const ROTEIRO_V23: Cena[] = [
  { bloco: 'carimbo-medico', duracao: 2.6 },
  { bloco: 'laudo', duracao: 3.4 },
  { bloco: 'faixa-referencia', duracao: 3.0 },
  { bloco: 'linha-ecg', duracao: 2.4, extra: { modo: 'sublinhado', texto: '72 bpm' }, nota: 'sublinhado' },
  { bloco: 'mito-fato', duracao: 3.4 },
  { bloco: 'regua-medida', duracao: 2.4 },
  { bloco: 'linha-ecg', duracao: 1.6, extra: { modo: 'plana', texto: 'zerou' }, nota: 'linha plana' },
  { bloco: 'carimbo-medico', duracao: 2.6, extra: { tamanho: 'grande', zona: 'terco-superior' }, nota: 'grande, no fim' },
  { bloco: 'assinatura-profissional', duracao: 2.4, extra: { modo: 'aviso' }, nota: 'aviso padrão' },
];

/**
 * V21 (Estúdio Noir): os 4 blocos exclusivos (prancheta, com a variante troca e com um extra do usuário;
 * arco desenhado; valor com brilho; quadro emoldurado) e os blocos que entram no estilo.
 */
// A imagem do usuário vai para a pasta da composição (o `compor` faz o mesmo: assets/imagens/).
const FOTO_V21_ORIGEM = join(RAIZ, 'testes', 'corpus', 'v13', '1-tres-coisas', 'print-insights-publico.webp');
const FOTO_V21 = 'assets/imagens/v21-foto.webp';
const ROTEIRO_V21: Cena[] = [
  { bloco: 'gancho-cinetico', duracao: 2.2, extra: { texto: 'Eu larguei tudo', destaque: 'tudo' }, nota: 'gancho' },
  { bloco: 'valor-brilho', duracao: 2.2 },
  { bloco: 'prancheta', duracao: 3.0, extra: { titulo: 'Vendendo produto', complemento: '*digital*', troca: '' }, nota: '3 ícones' },
  { bloco: 'enfase-palavra', duracao: 1.6 },
  { bloco: 'prancheta', duracao: 3.4, extra: { titulo: 'Eu trabalhava', objetos: 'maleta', troca: 'relogio', troca_s: 1.6, complemento: 'no escritório', complemento_troca: '12 horas *por dia*' }, nota: 'troca' },
  { bloco: 'frase-desfoque', duracao: 2.2 },
  { bloco: 'quadro-emoldurado', duracao: 3.0, extra: { imagem: FOTO_V21, titulo: 'O meu primeiro', legenda: '*relatório*' }, nota: 'extra do usuário' },
  { bloco: 'numero-gigante', duracao: 2.6 },
  { bloco: 'prancheta', duracao: 2.6, extra: { titulo: 'O print', imagem: FOTO_V21, arco: false, troca: '', complemento: 'que mudou *tudo*' }, nota: 'imagem' },
  { bloco: 'texto-atras-pessoa', duracao: 2.2 },
  { bloco: 'sublinhado-desenhado', duracao: 2.0 },
  { bloco: 'card-numero', duracao: 2.6 },
  { bloco: 'lista-progressiva', duracao: 3.0 },
  { bloco: 'cta-arroba', duracao: 2.4 },
];

/**
 * V24 (Autos): os blocos exclusivos do estilo com valores de EXEMPLO (um roteiro de direito de
 * arrependimento que ninguém gravou), com o gancho e a ênfase no marca-texto e a assinatura com o
 * aviso padrão. O artigo 49, o prazo no calendário e os quesitos só aparecem aqui: a prova usa a fala
 * do corpus e não diz nada disso (V11: tudo na tela sai da fala).
 */
const ROTEIRO_V24: Cena[] = [
  { bloco: 'gancho-cinetico', duracao: 2.4, extra: { texto: 'Comprou online e se arrependeu?', destaque: 'se arrependeu' }, nota: 'exemplo' },
  { bloco: 'folha-passando', duracao: 0.6, extra: { folha: 2, titulo: 'O prazo' }, nota: 'no corte' },
  { bloco: 'artigo-de-lei', duracao: 5.0, extra: { marca_s: 3.0 }, nota: 'exemplo: texto do roteiro' },
  { bloco: 'artigo-de-lei', duracao: 3.0, extra: { texto: '', texto_fonte: 'nenhum', resumo: 'Sete dias para desistir da compra feita fora da loja.', trecho: 'Sete dias' }, nota: 'exemplo sem fonte: resumo' },
  { bloco: 'prazo-calendario', duracao: 3.4, nota: 'exemplo: 7 dias' },
  { bloco: 'enfase-palavra', duracao: 1.6, extra: { palavra: 'sem motivo' } },
  { bloco: 'quesitos', duracao: 3.2, nota: 'exemplo' },
  { bloco: 'carimbo-decisao', duracao: 1.8, extra: { texto: 'DEFERIDO' }, nota: 'exemplo' },
  { bloco: 'carimbo-decisao', duracao: 1.8, extra: { texto: 'GOLPE', papel: true }, nota: 'exemplo: vermelho, com papel' },
  { bloco: 'folha-dos-autos', duracao: 3.0, extra: { folha_inicial: 3, trocas: '1.5' }, nota: 'troca em 1,5 s' },
  { bloco: 'assinatura-oab', duracao: 3.0, extra: { nome: 'Ana Ribeiro', credencial: 'OAB/SP 123.456', rubrica: 'Ana Ribeiro' } },
];

/** V25 (Pregão): os 6 blocos exclusivos, o card de número com a fonte `numeros` e a assinatura no modo aviso. */
const ROTEIRO_V25: Cena[] = [
  { bloco: 'letreiro-led', duracao: 2.2 },
  { bloco: 'faixa-cotacoes', duracao: 3.4 },
  { bloco: 'juros-compostos', duracao: 4.0 },
  { bloco: 'candle-grafico', duracao: 3.2 },
  { bloco: 'placa-partida', duracao: 3.0, extra: { texto_final: 'DEPENDE' }, nota: 'com veredito' },
  { bloco: 'extrato', duracao: 3.6 },
  { bloco: 'card-numero', duracao: 2.8 },
  { bloco: 'assinatura-profissional', duracao: 2.6, extra: { modo: 'aviso' }, nota: 'aviso padrão' },
];

/** V29: roteiro do estilo Lousa (os 7 blocos exclusivos e alguns neutros). */
const ROTEIRO_V29: Cena[] = [
  { bloco: 'escrita-giz', duracao: 3.0 },
  { bloco: 'esquema-giz', duracao: 3.6 },
  { bloco: 'questao-prova', duracao: 4.2 },
  { bloco: 'selo-cai-na-prova', duracao: 2.2 },
  { bloco: 'conta-armada', duracao: 3.6 },
  { bloco: 'macete', duracao: 2.8 },
  { bloco: 'apagador', duracao: 1.2 },
  { bloco: 'enfase-palavra', duracao: 1.6 },
  { bloco: 'lista-progressiva', duracao: 3.0 },
];

/**
 * V22 (Diário de Cinema): a mesma frase da legenda nas 4 âncoras (peito, arco sobre a cabeça, projetada
 * no teto e no topo), sobre cenas sem texto (vinheta e grão), e os 4 blocos exclusivos do estilo.
 */
const ROTEIRO_V22: Cena[] = [
  { bloco: 'vinheta', duracao: 2.8, nota: 'legenda no peito' },
  { bloco: 'grao-filme', duracao: 2.8, nota: 'legenda em arco' },
  { bloco: 'vinheta', duracao: 2.8, nota: 'legenda no cenário (teto)' },
  { bloco: 'grao-filme', duracao: 2.8, nota: 'legenda no topo' },
  { bloco: 'texto-no-plano', duracao: 3.0, extra: { cantos: '6 10, 94 10, 80 27, 20 27', frase: 'Os cursos estão indo bem', chave: 'cursos' }, nota: 'no teto' },
  { bloco: 'texto-em-arco', duracao: 2.4 },
  { bloco: 'palavras-na-parede', duracao: 2.6, extra: { regiao: '8 12 84 24' } },
  { bloco: 'cartela-capitulo', duracao: 1.4 },
];
/** V22: a frase da vitrine nas 4 âncoras, com os papéis da composição. */
const FRASE_V22 = ['a', 'jornada', 'é', 'longa', 'mas', 'vale', 'muito'];
const ANCORAS_V22 = ['peito', 'arco-cabeca', 'cenario', 'topo'] as const;
const CANTOS_V22 = '4 10, 96 10, 82 27, 18 27';
let roteiroAtual = '';

/**
 * V26 (Caderno de Receita): os 7 blocos exclusivos (a lista ticando e no resumo, o timer e o forno, a
 * medida, as fotos com fita, o rótulo na bancada, a página virando e a dica da vó) e os que entram no
 * estilo. Valores de exemplo (é a vitrine); as fotos são quadros do vídeo base.
 */
const FOTOS_V26 = [MIDIA_V26(0), MIDIA_V26(1), MIDIA_V26(2)];
function MIDIA_V26(k: number): { t: number; arquivo: string } {
  return { t: 20 + k * 6, arquivo: `assets/fotos/v26-${k + 1}.jpg` };
}
const ROTEIRO_V26: Cena[] = [
  { bloco: 'lista-ingredientes', duracao: 4.0, extra: { itens: 'Farinha\nOvos\nLeite\nChocolate', quantidades: '2 xícaras\n3\n1 xícara\n4 colheres', marcas: '0.6\n1.3\n2.0\n2.7' }, nota: 'ticando' },
  { bloco: 'timer-cozinha', duracao: 2.8, extra: { valor: 40, rotulo: 'no forno' }, nota: 'timer' },
  { bloco: 'medida-caseira', duracao: 2.4, extra: { utensilio: 'xicara', fracao: '1/2', quantidade: 'meia xícara', gramas: '60 g' } },
  { bloco: 'pagina-virando', duracao: 1.6, extra: { numero: 2, rotulo: 'Passo', titulo: 'a calda' } },
  { bloco: 'foto-fita', duracao: 3.0, extra: { imagens: FOTOS_V26.map((f) => f.arquivo).join('\n'), legendas: 'a massa\nno forno\nponto certo!' }, nota: '3 fotos' },
  { bloco: 'rotulo-bancada', duracao: 2.6, extra: { texto: 'manteiga gelada!', cantos: '14 16, 86 16, 97 28, 3 28', seta: 'direita' }, nota: 'na bancada' },
  { bloco: 'dica-da-vo', duracao: 3.0, extra: { texto: 'peneire a farinha' } },
  { bloco: 'timer-cozinha', duracao: 2.8, extra: { valor: 180, variante: 'forno', rotulo: 'pré-aquecido' }, nota: 'forno' },
  { bloco: 'palavra-riscada', duracao: 2.4 },
  { bloco: 'sublinhado-desenhado', duracao: 2.0 },
  { bloco: 'card-numero', duracao: 2.6 },
  { bloco: 'lista-ingredientes', duracao: 2.6, extra: { titulo: 'Resumo', itens: 'Farinha\nOvos\nLeite\nChocolate', quantidades: '2 xícaras\n3\n1 xícara\n4 colheres', modo: 'resumo' }, nota: 'resumo' },
  { bloco: 'cta-arroba', duracao: 2.4 },
];

/**
 * V27 (Placar): os 6 blocos exclusivos com valores de exemplo (fora da prova, que só mostra o que a
 * fala diz: o rótulo de cada um avisa "EXEMPLO") e os blocos que entram no estilo.
 */
const ROTEIRO_V27: Cena[] = [
  { bloco: 'gancho-cartaz', duracao: 2.4 },
  { bloco: 'cronometro-intervalo', duracao: 5.0, extra: { trabalho_s: 3, descanso_s: 2, rotulo_trabalho: 'EXEMPLO' }, nota: 'exemplo: 3 s + 2 s' },
  { bloco: 'series-reps', duracao: 3.2, extra: { series: 4, reps: 12, titulo: 'EXEMPLO', carga: '20 kg' }, nota: 'exemplo' },
  { bloco: 'barra-esforco', duracao: 2.6, extra: { valor: 9, rotulo: 'EXEMPLO · RPE' }, nota: 'exemplo' },
  { bloco: 'zoom-impacto', duracao: 1.2 },
  { bloco: 'pace-placar', duracao: 3.0, extra: { pace: '5:30', distancia: '10 km', tempo: '55:00', rotulo: 'EXEMPLO /KM' }, nota: 'exemplo' },
  { bloco: 'execucao-certa-errada', duracao: 3.6, extra: { errado_s: 1, linhas_errado: '30 40, 50 62, 42 85', linhas_certo: '40 40, 50 62, 50 85', rotulo_errado: 'EXEMPLO ✗', rotulo_certo: 'EXEMPLO ✓' }, nota: 'exemplo (sem o compor, as janelas mostram o vídeo de fundo)' },
  { bloco: 'card-numero', duracao: 2.6, extra: { valor: 12, prefixo: '', sufixo: 'kg', rotulo: 'EXEMPLO' }, nota: 'stencil' },
  { bloco: 'carimbo-pr', duracao: 2.0, extra: { texto: 'PR', rotulo: 'EXEMPLO' }, nota: 'exemplo' },
  { bloco: 'lista-progressiva', duracao: 3.0 },
  { bloco: 'palavra-por-batida', duracao: 2.0 },
  { bloco: 'seta-desenhada', duracao: 1.8 },
  { bloco: 'cta-arroba', duracao: 2.4 },
];

/**
 * V28: os 7 blocos do Planta Baixa. Os valores são de exemplo (não saem de uma fala): metragem,
 * orientação, ficha e materiais só para mostrar o bloco. A prova (fala real) está em testes/saidas/v28.
 */
const ROTEIRO_V28: Cena[] = [
  { bloco: 'planta-desenhando', duracao: 7.0, extra: { etapas: ['0.2 cota 42 m²', '3.6 rotulo 1 Sala|18 m²', '4.2 rotulo 2 Cozinha', '4.8 demolir', '5.6 remover', '6.2 luz'].join('\n') }, nota: 'exemplo: etapas' },
  { bloco: 'cota', duracao: 2.4, nota: 'exemplo' },
  { bloco: 'rosa-dos-ventos', duracao: 3.0, nota: 'exemplo' },
  { bloco: 'traco-lapiseira', duracao: 1.0 },
  { bloco: 'carimbo-prancha', duracao: 2.6, extra: { projeto: 'Apartamento', prancha: 2, total: 4, escala: '1:50' }, nota: 'exemplo' },
  { bloco: 'ficha-imovel', duracao: 3.6, nota: 'exemplo' },
  { bloco: 'moodboard', duracao: 3.2, extra: { itens: ['Porcelanato|porcelanato', 'Freijó|madeira', 'Linho|linho', 'Sálvia|verde'].join('\n') }, nota: 'exemplo' },
  { bloco: 'planta-desenhando', duracao: 4.4, extra: { variante: 'reforma', titulo: 'Reforma' }, nota: 'variante reforma (exemplo)' },
];

/**
 * V30 (Sessão): os 6 blocos exclusivos com os valores de exemplo do catálogo (marcados "exemplo": não
 * saem de uma fala) e os blocos que entram no estilo.
 */
const ROTEIRO_V30: Cena[] = [
  { bloco: 'formas-respirando', duracao: 4.0, nota: 'bordas (exemplo)' },
  { bloco: 'linha-calma', duracao: 3.2, nota: 'exemplo' },
  { bloco: 'nomeando-emocao', duracao: 3.6, nota: 'com vizinhas (exemplo)' },
  { bloco: 'pergunta-para-voce', duracao: 4.5, nota: 'exemplo' },
  { bloco: 'exercicio-passos', duracao: 7.5, nota: '3 passos com tempo (exemplo)' },
  { bloco: 'linha-calma', duracao: 2.4, extra: { frase: '', zona: 'centro' }, nota: 'só a linha, separador' },
  { bloco: 'respire-comigo', duracao: 11.4, nota: '1 ciclo (exemplo)' },
  { bloco: 'frase-desfoque', duracao: 2.4 },
  { bloco: 'formas-respirando', duracao: 3.0, extra: { posicao: 'fundo' }, nota: 'fundo de linho (exemplo)' },
  { bloco: 'lista-progressiva', duracao: 3.4 },
  { bloco: 'card-vidro', duracao: 2.6 },
  { bloco: 'cta-arroba', duracao: 2.4 },
];

const INTERVALO = 0.6; // só vídeo entre as cenas
/** Trechos do vídeo base: o 2º começa no flash (corte), noutro ponto do clipe. */
const MIDIA_1 = 8.0;
const MIDIA_2_COM_CORTE = 41.0;
/** Sem transição no roteiro (corte 0) o vídeo é um trecho só: começa em MIDIA_1, senão o clipe acaba antes do roteiro. */
const midia2 = (corte: number) => (corte > 0 ? MIDIA_2_COM_CORTE : MIDIA_1);

/**
 * Os hosts começam meio milissegundo antes do quadro (decisão provisória para o T15): o
 * HyperFrames posiciona a cena em quadro/30 e, com a divisão em ponto flutuante, o tempo local
 * do 1º quadro pode sair −1e−15 e o evento em t = 0 (ou em qualquer instante exato) só aparecer
 * no quadro seguinte. Com o adianto, o quadro N mostra os eventos marcados para o instante N/30.
 */
const ADIANTO = 0.0005;
const arred = (t: number) => Math.round(t * FPS) / FPS;
const fmt = (t: number, casas = 3) => t.toFixed(casas).replace('.', ',');

type Instancia = {
  id: string;
  cena: Cena;
  bloco: BlocoMotion;
  inicio: number;
  duracao: number;
  valores: Record<string, unknown>;
  sfx: { j: number; t: number; tComp: number; quadro: number; familia: string; ganho_db: number }[];
};

function planejar(roteiro: Cena[] = ROTEIRO): { instancias: Instancia[]; total: number; corte: number } {
  const cat = catalogo();
  const porId = new Map(cat.blocos.map((b) => [b.id, b]));
  const instancias: Instancia[] = [];
  let t = INTERVALO;
  let corte = 0;
  roteiro.forEach((cena, i) => {
    const bloco = porId.get(cena.bloco);
    if (!bloco) throw new Error(`Bloco "${cena.bloco}" não está no catálogo.`);
    const inicio = arred(t);
    const duracao = arred(cena.duracao);
    const id = `b${String(i + 1).padStart(2, '0')}-${bloco.id}`;
    const valores = valoresExemplo(bloco, { duracao_s: duracao, inicio_s: inicio, zona: bloco.zona_padrao, ...cena.extra });
    // V26: os SFX que dependem dos parâmetros (o tique de cada ingrediente, cada foto a mais).
    const sfx = ([...bloco.sfx, ...sfxExtrasCaderno(bloco.id, valores, duracao)] as SfxBloco[]).map((x, j) => {
      const tLocal = x.ancora === 'fim' ? duracao - x.t : x.t;
      const tComp = arred(inicio + tLocal);
      return { j, t: tLocal, tComp, quadro: Math.round(tComp * FPS), familia: x.familia, ganho_db: x.ganho_db };
    });
    if (!corte && bloco.funcao === 'transicao') corte = inicio;
    instancias.push({ id, cena, bloco, inicio, duracao, valores, sfx });
    t = inicio + duracao + INTERVALO;
  });
  return { instancias, total: arred(t), corte };
}

/** Rosto da composição (contrato 2.5): o do clipe, levado ao tempo da composição pelos dois trechos. */
function rostoDaComposicao(total: number, corte: number): ArquivoRosto {
  const r = lerRosto(ROSTO);
  const amostras = [];
  for (let k = 0; k * 0.1 <= total + 1e-9; k++) {
    const t = Number((k * 0.1).toFixed(3));
    const tClipe = t < corte ? MIDIA_1 + t : midia2(corte) + (t - corte);
    const a = amostraEm(r, tClipe);
    if (a) amostras.push({ ...a, t });
  }
  return {
    ...r,
    clipe: null,
    duracao_s: total,
    quadros: Math.round(total * FPS),
    // Recorte da pessoa (assets/pessoa.webm) no 2º trecho, para o texto atrás da pessoa (T15).
    mascara: { arquivo: 'pessoa.webm', fps: FPS, largura: 1080, altura: 1920 },
    origem: [
      { clipe: 'clipe-01', inicio_s: 0, fim_s: corte, deslocamento_s: MIDIA_1 },
      { clipe: 'clipe-01', inicio_s: corte, fim_s: total, deslocamento_s: midia2(corte) - corte },
    ],
    amostras,
  } as unknown as ArquivoRosto;
}

/**
 * Legenda da vitrine (V02): a fala do clipe-01 levada ao tempo da composição pelos dois
 * trechos, planejada como o compor faz (zonas do rosto, quebra no corte e os blocos como
 * obstáculos, na zona de cada um).
 */
function planoDaLegenda(marca: Marca, plano: ReturnType<typeof planejar>, corCenario?: string): PlanoLegenda {
  const { instancias, total, corte } = plano;
  const { estilo } = estiloDaMarca(marca);
  const tk = new Map(variaveisCss(estilo).map((x) => [x.nome, x.valor]));
  const lidas = (JSON.parse(readFileSync(TRANSCRICAO, 'utf8')) as { palavras: { texto: string; inicio: number; fim: number }[] }).palavras;
  const palavras: PalavraLegenda[] = [];
  const trechos = [
    { de: 0, ate: corte, midia: MIDIA_1 },
    { de: corte, ate: total, midia: midia2(corte) },
  ];
  for (const tr of trechos) {
    for (const p of lidas) {
      const ini = p.inicio - tr.midia + tr.de;
      if (ini < tr.de || ini >= tr.ate - 0.05) continue;
      const fim = Math.min(p.fim - tr.midia + tr.de, tr.ate);
      // Sob as páginas do caderno (V26) a legenda some, como o `legenda: "ocultar"` do plano.
      // Idem sob a prancheta e o quadro emoldurado (V21) e o respire-comigo (V30): a mesma regra do compor.
      const ocultaLegenda = (id: string) => BLOCOS_PAGINA_CADERNO.has(id) || OCULTAM_LEGENDA.has(id) || LEGENDA_OCULTA_POR_PADRAO.has(id);
      if (instancias.some((i) => ocultaLegenda(i.bloco.id) && ini < i.inicio + i.duracao && fim > i.inicio)) continue;
      palavras.push({ texto: p.texto, inicio: Number(ini.toFixed(3)), fim: Number(fim.toFixed(3)) });
    }
  }
  const rosto = rostoDaComposicao(total, corte);
  // V22: a mesma frase nas 4 primeiras cenas, cada uma numa âncora (trechos da legenda).
  if (roteiroAtual === 'v22') {
    const cenas = instancias.slice(0, 4);
    const sint: PalavraLegenda[] = [];
    for (const c of cenas) {
      FRASE_V22.forEach((w, k) => {
        const ini = c.inicio + 0.1 + k * 0.28;
        sint.push({ texto: w, inicio: Number(ini.toFixed(3)), fim: Number((ini + 0.26).toFixed(3)) });
      });
    }
    const config = configDoEstilo(estilo, FPS);
    config.trechosAncora = cenas.map((c, k) => ({ q0: Math.round(c.inicio * FPS), q1: Math.round((c.inicio + c.duracao) * FPS), ancora: ANCORAS_V22[k]!, ...(ANCORAS_V22[k] === 'cenario' ? { cantos: CANTOS_V22, ...(corCenario ? { cor: corCenario } : {}) } : {}) }));
    return planejarLegenda({
      palavras: sint,
      duracaoS: total,
      config,
      zonasEm: (t) => {
        const a = amostraEm(rosto, t);
        return a && a.detectado ? a.zonas : null;
      },
      quebras: [corte],
      // Os mesmos papéis em cada cena (`inicio` desempata a palavra repetida).
      papeis: cenas.flatMap((c) =>
        ([['jornada', 'chave'], ['longa', 'emocao'], ['vale', 'virada']] as const).map(([palavra, papel]) => ({
          palavra,
          papel,
          inicio: Number((c.inicio + 0.1 + FRASE_V22.indexOf(palavra) * 0.28).toFixed(3)),
        })),
      ),
    });
  }
  const blocos: BlocoAtivo[] = [];
  for (const i of instancias) {
    if (i.bloco.camada !== 'sobreposto' || i.bloco.id === 'spotlight-rosto') continue;
    // Texto atrás da pessoa e callout ficam acima da cabeça: a legenda foge da metade de cima inteira.
    const z = i.bloco.usa_rastreamento ? zonaPx('terco-superior', tk) : zonaPx(String(i.valores.zona ?? i.bloco.zona_padrao), tk);
    const alt = ALTURA_FORA_DO_ROSTO[i.bloco.id];
    // Credencial, aviso e carimbo saem do rosto (mesma conta do bloco).
    const caixa = z && i.bloco.usa_rastreamento ? { ...z, h: 2 * z.h } : z && alt ? zonaForaDoRosto(z, rostoNoTrecho(rosto, i.inicio, i.inicio + i.duracao), tk, alt) : z;
    if (caixa) blocos.push({ id: i.id, inicio: i.inicio, fim: i.inicio + i.duracao, caixa });
  }
  return planejarLegenda({
    palavras,
    duracaoS: total,
    config: configDoEstilo(estilo, FPS),
    zonasEm: (t) => {
      const a = amostraEm(rosto, t);
      return a && a.detectado ? a.zonas : null;
    },
    blocos,
    quebras: [corte],
  });
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Correção visual: o que o compor decide medindo o vídeo, a vitrine também decide medindo o vídeo
 * base: o reforço `fundo: "auto"` (tarja ou nenhum, com o mínimo do estilo, `minimoReforco`) e a cor
 * do texto no cenário sem `cor` (`corNoCenario`). Antes a vitrine ligava a placa só no texto escuro.
 */
async function decisoesDaVitrine(marca: Marca, plano: ReturnType<typeof planejar>): Promise<Map<string, Record<string, unknown>>> {
  const { estilo } = estiloDaMarca(marca);
  const tk = new Map(variaveisCss(estilo).map((x) => [x.nome, x.valor]));
  const rosto = rostoDaComposicao(plano.total, plano.corte);
  const quadroMidia = (t: number) => Math.round((t < plano.corte ? MIDIA_1 + t : midia2(plano.corte) + (t - plano.corte)) * FPS_QA);
  const tempos = (i: Instancia) => Array.from({ length: Math.max(2, Math.ceil(i.duracao / 0.2)) }, (_, k) => i.inicio + Math.min(i.duracao - 0.05, k * 0.2));
  const alvo = plano.instancias.filter((i) => i.valores.fundo === 'auto' || (BLOCOS_COR_NO_CENARIO.has(i.bloco.id) && i.cena.extra?.cor === undefined));
  // V22: a cena da legenda projetada no cenário (âncora `cenario`) também mede a cor da frase.
  const kCenario = ANCORAS_V22.indexOf('cenario');
  const cenaCenario = roteiroAtual === 'v22' ? plano.instancias[kCenario] : undefined;
  const imgs = await quadrosCinza(VIDEO, [...alvo, ...(cenaCenario ? [cenaCenario] : [])].flatMap((i) => tempos(i).map(quadroMidia)));
  const dims = { largura: LARGURA_FUNDO, altura: ALTURA_FUNDO };
  const out = new Map<string, Record<string, unknown>>();
  if (cenaCenario) {
    const caixa = caixaDoTextoNoCenario('texto-no-cenario', { cantos: CANTOS_V22 }, null, tk);
    const imagens = tempos(cenaCenario).map((t) => imgs.get(quadroMidia(t))).filter((x): x is Uint8Array => !!x);
    const cor = caixa ? corNoCenario(imagens, dims, caixa, tk) : 'texto';
    if (cor !== 'texto') out.set('__legenda-cenario', { cor: `var(--cor-${cor})` });
  }
  for (const i of alvo) {
    const imagens = tempos(i).map((t) => imgs.get(quadroMidia(t))).filter((x): x is Uint8Array => !!x);
    if (BLOCOS_COR_NO_CENARIO.has(i.bloco.id)) {
      const caixa = caixaDoTextoNoCenario(i.bloco.id, i.valores, rostoNoTrecho(rosto, i.inicio, i.inicio + i.duracao), tk);
      if (caixa) out.set(i.id, { cor: corNoCenario(imagens, dims, caixa, tk) });
      continue;
    }
    if (estilo.tokens.reforco_texto?.modo === 'sempre') {
      out.set(i.id, { fundo: 'tarja' });
      continue;
    }
    const z = zonaPx(String(i.valores.zona ?? i.bloco.zona_padrao), tk);
    const alt = ALTURA_FORA_DO_ROSTO[i.bloco.id];
    const caixa = z && alt ? zonaForaDoRosto(z, rostoNoTrecho(rosto, i.inicio, i.inicio + i.duracao), tk, alt) : z;
    if (!caixa) continue;
    const cores = ['--cor-texto'];
    if (tk.get('--destaque-estilo') === 'italico' && (i.bloco.id === 'enfase-palavra' || i.bloco.id === 'gancho-cinetico')) cores.push('--cor-acento');
    if (BLOCOS_TEXTO_ACENTO.has(i.bloco.id)) cores.push('--cor-acento');
    let fundo: 'tarja' | 'nenhum' = 'nenhum';
    for (const cor of cores) {
      const d = decidirReforco(imagens, dims, caixa, {
        luminanciaTexto: luminanciaHex(corHex(tk.get(cor) ?? '') ?? '#FFFFFF'),
        veu: 0,
        cinzaVeu: cinzaDeHex(corHex(tk.get('--reforco-texto-cor') ?? '') ?? corHex(tk.get('--cor-fundo') ?? '') ?? '#0A0A0F'),
        minimo: minimoReforco(estilo.tokens, i.bloco.id, i.valores),
      });
      if (d.fundo === 'tarja') fundo = 'tarja';
    }
    out.set(i.id, { fundo });
  }
  return out;
}

function num(tk: Map<string, string>, nome: string, padrao: number): number {
  const n = parseFloat(tk.get(nome) ?? '');
  return Number.isFinite(n) ? n : padrao;
}

/** `fundo: 'liso'` monta sem o vídeo (cinza liso), para medir o movimento só dos blocos. */
function montar(marca: Marca, pasta: string, plano: ReturnType<typeof planejar>, fundo: 'video' | 'liso' = 'video', comLegenda = false, decisoes: Map<string, Record<string, unknown>> = new Map()): void {
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(join(pasta, 'assets'), { recursive: true });
  gravarAssets(marca, join(pasta, 'assets'));
  if (fundo === 'video') symlinkSync(VIDEO, join(pasta, 'assets', 'base.mp4'));
  const { instancias, total, corte } = plano;

  const hosts: string[] = [];
  const rotulos: string[] = [];
  // Reforço de legibilidade e cor do texto no cenário: decididos medindo o vídeo, como no compor
  // (`decisoesDaVitrine`; sem decisão, no fundo liso, fica o valor do catálogo).
  for (const [i, original] of instancias.entries()) {
    const d = decisoes.get(original.id);
    const inst = d ? { ...original, valores: { ...original.valores, ...d } } : original;
    const dir = join(pasta, 'blocos', inst.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'bloco.html'), htmlDoBloco(inst.bloco, inst.id));
    hosts.push(
      `      <div id="${inst.id}" data-composition-id="${inst.id}" data-composition-src="blocos/${inst.id}/bloco.html" class="clip" style="z-index: ${inst.bloco.camada === 'camera' ? 5 : 30}"` +
        ` data-start="${(inst.inicio - ADIANTO).toFixed(4)}" data-duration="${(inst.duracao + ADIANTO).toFixed(4)}" data-track-index="${2 + (i % 2)}" data-width="1080" data-height="1920"\n` +
        `           data-variable-values='${attr(JSON.stringify(inst.valores))}'></div>`,
    );
    if (inst.bloco.usa_rastreamento === 'mascara' && fundo === 'video') {
      // Recorte da pessoa logo acima do bloco, no mesmo intervalo (contrato 2.6 e 2.13). O
      // pessoa.webm começa no corte (2º trecho do vídeo base).
      if (inst.inicio < corte) throw new Error('A vitrine só tem recorte da pessoa no 2º trecho (depois do flash).');
      hosts.push(
        `      <video id="${inst.id}-pessoa" class="clip base" data-seueditor-pessoa="${inst.id}" data-seueditor-camera src="assets/pessoa.webm" muted playsinline style="z-index: 31"` +
          ` data-start="${(inst.inicio - ADIANTO).toFixed(4)}" data-duration="${(inst.duracao + ADIANTO).toFixed(4)}" data-media-start="${(inst.inicio - corte).toFixed(4)}" data-track-index="8"></video>`,
      );
    }
    const nome = `${inst.bloco.nome}${inst.cena.nota ? ` (${inst.cena.nota})` : ''}`;
    rotulos.push(
      `      <div id="rot-${i}" class="clip rotulo-cena" style="z-index: 100" data-start="${(inst.inicio - ADIANTO).toFixed(4)}" data-duration="${(inst.duracao + ADIANTO).toFixed(4)}" data-track-index="9">` +
        `<b>${html(nome)}</b> <span>${inst.bloco.id}</span></div>`,
    );
  }

  // Legenda palavra-ativa (V02), acima dos blocos e do recorte da pessoa (z-index 40).
  let legenda = '';
  if (comLegenda) {
    const bloco = catalogo().blocos.find((b) => b.id === 'legenda-palavra-ativa')!;
    mkdirSync(join(pasta, 'blocos', 'legenda'), { recursive: true });
    writeFileSync(join(pasta, 'blocos', 'legenda', 'bloco.html'), htmlDoBloco(bloco, 'legenda'));
    const pl = planoDaLegenda(marca, plano, decisoes?.get('__legenda-cenario')?.cor as string | undefined);
    legenda =
      `    <script type="application/json" id="seueditor-legenda">${JSON.stringify(pl).replace(/</g, '\\u003c')}</script>\n`;
    hosts.push(
      `      <div id="legenda" data-composition-id="legenda" data-composition-src="blocos/legenda/bloco.html" class="clip" style="z-index: 40"` +
        ` data-start="0" data-duration="${plano.total.toFixed(4)}" data-track-index="7" data-width="1080" data-height="1920"\n` +
        `           data-variable-values='${attr(JSON.stringify({ duracao_s: plano.total, inicio_s: 0, zona: 'terco-inferior' }))}'></div>`,
    );
  }

  // Linha do tempo da página: código de tempo quadro a quadro e marcador de SFX no quadro declarado.
  const sets: string[] = [];
  const quadros = Math.round(total * FPS);
  for (let q = 0; q < quadros; q++) {
    const t = q / FPS;
    const ativa = instancias.find((x) => t >= x.inicio - 1e-6 && t < x.inicio + x.duracao - 1e-6);
    const local = ativa ? ` · bloco ${fmt(t - ativa.inicio)} s` : '';
    sets.push(`tl.set(tc, { textContent: ${JSON.stringify(`q ${q} · ${fmt(t)} s${local}`)} }, ${Math.max(0, t - ADIANTO).toFixed(5)});`);
  }
  for (const inst of instancias) {
    for (const x of inst.sfx) {
      const texto = `♪ ${x.familia} · bloco ${fmt(x.t, 2)} s · q ${x.quadro}`;
      sets.push(`tl.set(sfx, { textContent: ${JSON.stringify(texto)}, opacity: 1 }, ${(x.tComp - ADIANTO).toFixed(5)});`);
      sets.push(`tl.set(sfx, { opacity: 0 }, ${(x.tComp + 4 * Q - ADIANTO).toFixed(5)});`);
    }
  }

  const videos = `      <video id="base-1" class="clip base" data-seueditor-camera src="assets/base.mp4" data-start="0" data-duration="${(corte - ADIANTO).toFixed(4)}" data-media-start="${MIDIA_1}" data-track-index="0" muted playsinline></video>
      <video id="base-2" class="clip base" data-seueditor-camera src="assets/base.mp4" data-start="${(corte - ADIANTO).toFixed(4)}" data-duration="${(total - corte + ADIANTO).toFixed(4)}" data-media-start="${midia2(corte)}" data-track-index="1" muted playsinline></video>`;
  const rosto = JSON.stringify(rostoDaComposicao(total, corte)).replace(/</g, '\\u003c');
  const indice = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto">${rosto}</script>
${legenda}    <style>
      html, body { margin: 0; background: #000; }
      #main { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: ${fundo === 'liso' ? '#4A4A52' : '#000'}; }
      .base { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; object-fit: cover; z-index: 1; }
      /* Moldura da vitrine: só na faixa de cima (safe area da interface do app), fora da área dos blocos. */
      #faixa { position: absolute; left: 0; top: 0; width: 1080px; height: 200px; z-index: 90;
        background: linear-gradient(rgba(0, 0, 0, 0.82), rgba(0, 0, 0, 0.55)); }
      .vitrine { position: absolute; z-index: 100; font-family: "Inter", sans-serif; color: #FFFFFF; white-space: nowrap; }
      #marca { left: 32px; top: 20px; font-size: 30px; font-weight: 800; letter-spacing: 0.02em; }
      #tc { left: 32px; top: 138px; font-size: 28px; font-weight: 500; color: #C9CCD6; font-variant-numeric: tabular-nums; }
      #sfx { right: 32px; top: 132px; font-size: 30px; font-weight: 800; color: #0A0A0F; background: #FF3B30; padding: 4px 14px; border-radius: 10px; opacity: 0; }
      .rotulo-cena { position: absolute; left: 32px; top: 70px; z-index: 100; font-family: "Inter", sans-serif; font-size: 40px; color: #FFFFFF; white-space: nowrap; }
      .rotulo-cena span { font-size: 26px; font-weight: 500; color: #C9CCD6; margin-left: 12px; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${total.toFixed(4)}" data-width="1080" data-height="1920" data-fps="30">
${fundo === 'video' ? videos : ''}
      <div id="faixa"></div>
      <div id="marca" class="vitrine">SEU EDITOR · VITRINE · ${html(marca.nome)}</div>
      <div id="tc" class="vitrine"></div>
      <div id="sfx" class="vitrine"></div>
${rotulos.join('\n')}
${hosts.join('\n')}
    </div>
    <script>
      (function () {
        var tc = document.getElementById('tc');
        var sfx = document.getElementById('sfx');
        var tl = gsap.timeline({ paused: true });
        ${sets.join('\n        ')}
        window.__timelines = window.__timelines || {};
        window.__timelines['main'] = tl;
      })();
    </script>
  </body>
</html>
`;
  writeFileSync(join(pasta, 'index.html'), indice);
}

// ------------------------------------------------------------ ffmpeg

/** ffmpeg do motor, sem ler o stdin. */
async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ')}):\n${r.stderr}`);
}

/** Quadros (pelo número) de um vídeo, lado a lado, cada um em largura × altura. */
async function folha(video: string, quadros: number[], destino: string, largura = 270, colunas = quadros.length): Promise<void> {
  const sel = quadros.map((q) => `eq(n\\,${q})`).join('+');
  const linhas = Math.ceil(quadros.length / colunas);
  await ffmpeg([
    '-i', video,
    '-vf', `select='${sel}',scale=${largura}:-2,tile=${colunas}x${linhas}:padding=6:color=0x202020`,
    '-fps_mode', 'passthrough', '-frames:v', '1', destino,
  ]);
}

/** Diferença média (0–255) entre quadros vizinhos, fora da faixa da moldura, para q-6..q+6. */
async function diferencas(video: string, quadro: number, temp: string): Promise<{ q: number; d: number }[]> {
  const ini = Math.max(0, quadro - 7);
  const fim = quadro + 6;
  const w = 216;
  const h = 340;
  const raw = join(temp, `dif-${quadro}.gray`);
  await ffmpeg([
    '-i', video,
    '-vf', `select='between(n\\,${ini}\\,${fim})',crop=1080:1700:0:220,scale=${w}:${h},format=gray`,
    '-fps_mode', 'passthrough', '-f', 'rawvideo', raw,
  ]);
  const buf = readFileSync(raw);
  rmSync(raw);
  const tam = w * h;
  const n = Math.floor(buf.length / tam);
  const out: { q: number; d: number }[] = [];
  for (let k = 1; k < n; k++) {
    let soma = 0;
    for (let p = 0; p < tam; p++) soma += Math.abs(buf[k * tam + p]! - buf[(k - 1) * tam + p]!);
    out.push({ q: ini + k, d: Number((soma / tam).toFixed(3)) });
  }
  return out;
}

// ------------------------------------------------------------ marcadores sonoros sintéticos

/** WAV mono 48 kHz com um som curto sintético por SFX declarado, com o pico no instante do SFX. */
function wavMarcadores(eventos: { t: number; familia: string; ganho_db: number }[], total: number, destino: string): void {
  const sr = 48000;
  const n = Math.ceil(total * sr);
  const amostras = new Float32Array(n);
  let semente = 12345;
  const ruido = () => {
    semente = (semente * 1103515245 + 12345) & 0x7fffffff;
    return (semente / 0x7fffffff) * 2 - 1;
  };
  for (const e of eventos) {
    const ganho = Math.pow(10, (e.ganho_db + 10) / 20);
    const i0 = Math.round(e.t * sr);
    const dur = { 'pop-seco': 0.07, 'whoosh-curto': 0.2, 'impacto-grave': 0.3, 'tick-sutil': 0.03 }[e.familia] ?? 0.08;
    for (let k = 0; k < dur * sr && i0 + k < n; k++) {
      const s = k / sr;
      let v: number;
      switch (e.familia) {
        case 'pop-seco': v = Math.sin(2 * Math.PI * 1300 * s) * Math.exp(-s * 60); break;
        case 'whoosh-curto': v = ruido() * Math.exp(-s * 18) * 0.7; break;
        case 'impacto-grave': v = (Math.sin(2 * Math.PI * 62 * s) + 0.3 * ruido() * Math.exp(-s * 80)) * Math.exp(-s * 12); break;
        case 'tick-sutil': v = Math.sin(2 * Math.PI * 3600 * s) * Math.exp(-s * 150); break;
        default: v = Math.sin(2 * Math.PI * 900 * s) * Math.exp(-s * 40);
      }
      amostras[i0 + k]! += v * ganho;
    }
  }
  const dados = Buffer.alloc(44 + n * 2);
  dados.write('RIFF', 0);
  dados.writeUInt32LE(36 + n * 2, 4);
  dados.write('WAVEfmt ', 8);
  dados.writeUInt32LE(16, 16);
  dados.writeUInt16LE(1, 20);
  dados.writeUInt16LE(1, 22);
  dados.writeUInt32LE(sr, 24);
  dados.writeUInt32LE(sr * 2, 28);
  dados.writeUInt16LE(2, 32);
  dados.writeUInt16LE(16, 34);
  dados.write('data', 36);
  dados.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, amostras[i]!)) * 32000), 44 + i * 2);
  writeFileSync(destino, dados);
}

// ------------------------------------------------------------ principal

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 't14') },
      rascunho: { type: 'boolean', default: false },
      'sem-render': { type: 'boolean', default: false },
      marcas: { type: 'string', default: 'creator,teste' },
      reaproveitar: { type: 'boolean', default: false },
      legenda: { type: 'boolean', default: false },
      'sem-provas': { type: 'boolean', default: false },
      roteiro: { type: 'string', default: 'padrao' },
      blocos: { type: 'string', default: '' },
      estilos: { type: 'string', default: '' },
    },
  });
  values.saida = resolve(values.saida!);
  if (!values.estilos) {
    await executar(values, MARCAS.filter((m) => values.marcas!.split(',').includes(m.id)), values.saida!);
    return;
  }
  // V20: vitrine comparativa. Cada estilo vira uma "marca" sem perfil; grupos de 4 em grade 2×2.
  const disponiveis = new Map(listarEstilos().map((e) => [e.id, e]));
  const marcas: Marca[] = values.estilos.split(',').map((id) => {
    const e = disponiveis.get(id.trim());
    if (!e) throw new Error(`Estilo "${id}" não existe. Disponíveis: ${[...disponiveis.keys()].join(', ')}.`);
    return id.trim() === 'dinamico-creator' ? MARCAS[0]! : { id: e.id, nome: carregarEstilo(e.id).estilo.nome, perfil: null, estilo: e.id };
  });
  const quadrosChave: { marca: Marca; video: string; quadro: number }[] = [];
  for (let g = 0; g * 4 < marcas.length; g++) {
    const grupo = marcas.slice(g * 4, g * 4 + 4);
    const pasta = join(values.saida!, `grupo-${g + 1}`);
    console.log(`Grupo ${g + 1}: ${grupo.map((m) => m.nome).join(', ')}`);
    const r = await executar(values, grupo, pasta);
    if (!r) continue;
    for (const m of grupo) if (r.videos[m.id]) quadrosChave.push({ marca: m, video: r.videos[m.id]!, quadro: r.quadroChave });
  }
  if (!quadrosChave.length) return;
  // Folha de contato: um quadro-chave por estilo (o meio da 1ª cena, com bloco e legenda), na ordem da lista.
  const partes: string[] = [];
  for (const [k, q] of quadrosChave.entries()) {
    const arq = join(values.saida!, `.estilo-${k}.png`);
    await folha(q.video, [q.quadro], arq, 270);
    partes.push(arq);
  }
  const destino = join(values.saida!, 'estilos.png');
  if (partes.length >= 2) await ffmpeg([...partes.flatMap((l) => ['-i', l]), '-filter_complex', `hstack=inputs=${partes.length}`, destino]);
  else await ffmpeg(['-i', partes[0]!, destino]);
  for (const p of partes) rmSync(p);
  writeFileSync(join(values.saida!, 'estilos.json'), JSON.stringify(quadrosChave.map((q) => ({ estilo: q.marca.estilo ?? 'dinamico-creator', nome: q.marca.nome, video: relative(values.saida!, q.video), quadro: q.quadro })), null, 2) + '\n');
  console.log(`Folha de contato: ${relative(RAIZ, destino)} (${quadrosChave.map((q) => q.marca.nome).join(' · ')})`);
}

type OpcoesVitrine = { rascunho?: boolean; 'sem-render'?: boolean; reaproveitar?: boolean; legenda?: boolean; 'sem-provas'?: boolean; roteiro?: string; blocos?: string };

/** Uma vitrine (até 4 marcas) em `saida`. Devolve os vídeos e o quadro-chave (null com `--sem-render`). */
async function executar(values: OpcoesVitrine, marcas: readonly Marca[], pastaSaida: string): Promise<{ videos: Record<string, string>; quadroChave: number } | null> {
  // O render roda com cwd = saida: o caminho precisa ser absoluto.
  const saida = resolve(pastaSaida);
  const semProvas = values['sem-provas']!;
  mkdirSync(saida, { recursive: true });
  // V04: `--roteiro v04` mostra os blocos novos; `--blocos a,b` restringe a cenas desses blocos.
  // Integração V21–V30: um roteiro por chave (cada estilo de nicho acrescenta o seu aqui).
  const ROTEIROS: Record<string, Cena[]> = { v04: ROTEIRO_V04, v08: ROTEIRO_V08, v16: ROTEIRO_V16, v20: ROTEIRO_V20, v21: ROTEIRO_V21, v22: ROTEIRO_V22, v23: ROTEIRO_V23, v24: ROTEIRO_V24, v25: ROTEIRO_V25, v26: ROTEIRO_V26, v27: ROTEIRO_V27, v28: ROTEIRO_V28, v29: ROTEIRO_V29, v30: ROTEIRO_V30 };
  let roteiro = (values.roteiro && ROTEIROS[values.roteiro]) || ROTEIRO;
  roteiroAtual = values.roteiro ?? '';
  if (values.blocos) roteiro = roteiro.filter((c) => values.blocos!.split(',').includes(c.bloco));
  const plano = planejar(roteiro);
  console.log(`Roteiro: ${plano.instancias.length} cenas, ${fmt(plano.total, 2)} s, corte em ${fmt(plano.corte, 2)} s.`);

  const videos: Record<string, string> = {};
  const lisos: Record<string, string> = {};
  const renderizar = async (comp: string, destino: string, nome: string, qualidade: string[]) => {
    if (values.reaproveitar && existsSync(destino)) return;
    const inicio = Date.now();
    const r = await executarHyperframes(['render', comp, '-o', destino, ...qualidade], { cwd: saida });
    writeFileSync(join(saida, `render-${nome}.log`), r.stdout + '\n' + r.stderr);
    if (r.codigo !== 0) throw new Error(`Render ${nome} falhou: veja render-${nome}.log`);
    console.log(`Render ${nome}: ${relative(RAIZ, destino)} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
  };
  for (const marca of marcas) {
    const comp = join(saida, `comp-${marca.id}`);
    montar(marca, comp, plano, 'video', values.legenda, await decisoesDaVitrine(marca, plano));
    if (values.roteiro === 'v21' && existsSync(FOTO_V21_ORIGEM)) {
      mkdirSync(join(comp, 'assets', 'imagens'), { recursive: true });
      copyFileSync(FOTO_V21_ORIGEM, join(comp, FOTO_V21));
    }
    // V26: as fotos da foto-fita são quadros do vídeo base (o `compor` faz o mesmo com o base.mp4).
    if (values.roteiro === 'v26') {
      mkdirSync(join(comp, 'assets', 'fotos'), { recursive: true });
      for (const f of FOTOS_V26) if (!existsSync(join(comp, f.arquivo))) await ffmpeg(['-ss', String(f.t), '-i', VIDEO, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '3', join(comp, f.arquivo)]);
    }
    if (plano.instancias.some((i) => i.bloco.usa_rastreamento === 'mascara')) {
      await gerarPessoa(VIDEO, MASCARA, midia2(plano.corte), plano.total - plano.corte, join(comp, 'assets', 'pessoa.webm'));
    }
    console.log(`Composição: ${relative(RAIZ, comp)}/index.html`);
    if (values['sem-render']) continue;
    videos[marca.id] = join(saida, `vitrine-${marca.id}.mp4`);
    await renderizar(comp, videos[marca.id]!, marca.id, values.rascunho ? ['--quality', 'draft'] : ['--crf', '18']);
    // Mesma composição sobre fundo liso, só para medir o movimento dos blocos (prova do SFX).
    if (semProvas) continue;
    const compLiso = join(saida, 'medicao', `comp-${marca.id}`);
    if (!(values.reaproveitar && existsSync(join(saida, 'medicao', `liso-${marca.id}.mp4`)))) montar(marca, compLiso, plano, 'liso');
    lisos[marca.id] = join(saida, 'medicao', `liso-${marca.id}.mp4`);
    await renderizar(compLiso, lisos[marca.id]!, `liso-${marca.id}`, ['--crf', '18']);
  }
  if (values['sem-render']) return null;

  // Marcadores sonoros e vídeo lado a lado.
  const eventos = plano.instancias.flatMap((i) => i.sfx.map((x) => ({ t: x.tComp, familia: x.familia, ganho_db: x.ganho_db })));
  const wav = join(saida, 'marcadores-sfx.wav');
  wavMarcadores(eventos, plano.total, wav);
  const ids = Object.keys(videos);
  if (ids.length >= 2) {
    // AAC no bitrate padrão: com `-b:a 192k`, o ffmpeg 9.1 do motor fica preso a 100% de CPU ao
    // codificar este WAV mono (quase todo em silêncio), sem progresso e sem responder ao SIGTERM.
    // Duas marcas: 810×1440 cada (como no V02); três (V03): 720×1280 cada; quatro (V08): grade
    // 2×2 de 540×960, que dá um vídeo 1080×1920 (assiste no celular).
    const [w, h] = ids.length === 2 ? [810, 1440] : ids.length === 3 ? [720, 1280] : [540, 960];
    const escalas = ids.map((_, k) => `[${k}:v]scale=${w}:${h}[v${k}]`).join(';');
    const juntar = ids.length === 4 ? `xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0` : `hstack=inputs=${ids.length}`;
    await ffmpeg([
      ...ids.flatMap((id) => ['-i', videos[id]!]), '-i', wav,
      '-filter_complex', `${escalas};${ids.map((_, k) => `[v${k}]`).join('')}${juntar}[v]`,
      '-map', '[v]', '-map', `${ids.length}:a`, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
      '-movflags', '+faststart', '-shortest', join(saida, 'vitrine.mp4'),
    ]);
    console.log(`Vitrine lado a lado: ${relative(RAIZ, join(saida, 'vitrine.mp4'))}`);
  }

  // Folhas de quadros: por bloco, uma linha por marca.
  const pastaFolhas = join(saida, 'folhas');
  const pastaProvas = join(saida, 'provas');
  mkdirSync(pastaFolhas, { recursive: true });
  mkdirSync(pastaProvas, { recursive: true });
  for (const inst of plano.instancias) {
    const q0 = Math.round(inst.inicio * FPS);
    const n = Math.round(inst.duracao * FPS);
    const marcos = [0, 0.04, 0.1, 0.2, 0.35, 0.5, 0.7, 0.85, 1].map((f) => q0 + Math.min(n - 1, Math.round(f * (n - 1))));
    const unicos = [...new Set(marcos)];
    const linhas: string[] = [];
    for (const id of ids) {
      const arq = join(pastaFolhas, `.${inst.id}-${id}.png`);
      await folha(videos[id]!, unicos, arq, 240);
      linhas.push(arq);
    }
    const destino = join(pastaFolhas, `${inst.id}.png`);
    if (linhas.length >= 2) await ffmpeg([...linhas.flatMap((l) => ['-i', l]), '-filter_complex', `vstack=inputs=${linhas.length}`, destino]);
    else await ffmpeg(['-i', linhas[0]!, destino]);
    for (const l of linhas) rmSync(l);
  }

  // Prova do SFX: quadro anterior × quadro do pico, e diferença entre quadros vizinhos ao redor.
  const relatorio: unknown[] = [];
  for (const inst of semProvas ? [] : plano.instancias) {
    for (const x of inst.sfx) {
      const partes: string[] = [];
      const medidas: Record<string, unknown> = {};
      for (const id of ids) {
        const arq = join(pastaProvas, `.${inst.id}-${x.j}-${id}.png`);
        await folha(videos[id]!, [x.quadro - 1, x.quadro], arq, 540);
        partes.push(arq);
        const dif = await diferencas(lisos[id]!, x.quadro, saida);
        const max = dif.reduce((a, b) => (b.d > a.d ? b : a));
        const noPico = dif.find((d) => d.q === x.quadro)?.d ?? 0;
        const antes = dif.find((d) => d.q === x.quadro - 1)?.d ?? 0;
        // Ataque no quadro declarado: a mudança começa nele (≥ 2× a do quadro anterior) e é
        // grande na janela (≥ 25% da maior mudança de q−6 a q+6). O SFX é percussivo: o
        // pico_s do som (o ataque) cai no quadro em que o movimento bate.
        const ataque = noPico >= 0.3 && noPico >= 2 * antes && noPico >= 0.25 * max.d;
        medidas[id] = { ataqueNoQuadro: ataque, mudancaNoQuadro: noPico, mudancaNoQuadroAnterior: antes, quadroMaiorMudanca: max.q, maiorMudanca: max.d, janela: dif };
      }
      const destino = join(pastaProvas, `${inst.id}-sfx${x.j}.png`);
      if (partes.length >= 2) await ffmpeg([...partes.flatMap((l) => ['-i', l]), '-filter_complex', `vstack=inputs=${partes.length}`, destino]);
      else await ffmpeg(['-i', partes[0]!, destino]);
      for (const p of partes) rmSync(p);
      const ok = Object.values(medidas).every((m) => (m as { ataqueNoQuadro: boolean }).ataqueNoQuadro);
      relatorio.push({ instancia: inst.id, bloco: inst.bloco.id, sfx: x.j, familia: x.familia, t_bloco: x.t, t_composicao: x.tComp, quadro: x.quadro, picoNoQuadro: ok, medidas });
      const resumo = Object.entries(medidas).map(([k, m]) => {
        const y = m as { mudancaNoQuadroAnterior: number; mudancaNoQuadro: number; quadroMaiorMudanca: number };
        return `${k}: ${y.mudancaNoQuadroAnterior.toFixed(1)} → ${y.mudancaNoQuadro.toFixed(1)} (maior em q ${y.quadroMaiorMudanca})`;
      });
      console.log(`SFX ${inst.id} #${x.j} (${x.familia}, q ${x.quadro}): ${ok ? 'ataque no quadro' : 'FORA'} · ${resumo.join(' · ')}`);
    }
  }
  writeFileSync(join(pastaProvas, 'sfx.json'), JSON.stringify(relatorio, null, 2) + '\n');
  writeFileSync(join(saida, 'vitrine.html'), paginaVitrine(plano, relatorio as Relatorio[], marcas));
  console.log(`Página: ${relative(RAIZ, join(saida, 'vitrine.html'))}`);
  const primeira = plano.instancias[0]!;
  return { videos, quadroChave: Math.round((primeira.inicio + primeira.duracao * 0.6) * FPS) };
}

type Relatorio = { instancia: string; sfx: number; familia: string; t_bloco: number; quadro: number; picoNoQuadro: boolean };

function paginaVitrine(plano: ReturnType<typeof planejar>, rel: Relatorio[], marcas: readonly Marca[]): string {
  const v04 = plano.instancias.some((i) => i.bloco.id === 'gancho-cartaz');
  const v08 = plano.instancias.some((i) => i.bloco.id === 'prompt-digitando');
  const linhas = plano.instancias
    .map((inst) => {
      const sfx = inst.sfx.length
        ? inst.sfx
            .map((x) => {
              const r = rel.find((y) => y.instancia === inst.id && y.sfx === x.j);
              return `<li>${x.familia} em ${fmt(x.t, 2)} s (q ${x.quadro}) ${r?.picoNoQuadro ? '✓ ataque no quadro' : '✗'} · <a href="provas/${inst.id}-sfx${x.j}.png">prova</a></li>`;
            })
            .join('')
        : '<li>sem SFX (ambiente)</li>';
      const params = Object.entries(inst.valores)
        .filter(([k]) => !['inicio_s'].includes(k))
        .map(([k, v]) => `<code>${html(k)}</code>: ${html(String(v)).replace(/\n/g, ' ⏎ ')}`)
        .join('<br>');
      return `<section><h2>${html(inst.bloco.nome)}${inst.cena.nota ? ` <small>(${html(inst.cena.nota)})</small>` : ''} <small><code>${inst.bloco.id}</code> · ${fmt(inst.inicio, 2)}–${fmt(inst.inicio + inst.duracao, 2)} s</small></h2>
<p>${html(inst.bloco.descricao)}</p>
<div class="grade"><div><h3>Parâmetros</h3><p>${params}</p><h3>SFX declarados</h3><ul>${sfx}</ul></div>
<a href="folhas/${inst.id}.png"><img src="folhas/${inst.id}.png" alt="Folha de quadros de ${html(inst.bloco.id)}"></a></div></section>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Seu Editor · vitrine dos blocos (T14, T15)</title>
<style>
body { font-family: -apple-system, "Helvetica Neue", sans-serif; background: #111; color: #eee; margin: 0 auto; max-width: 1400px; padding: 24px; }
video { width: 100%; max-width: 1100px; display: block; margin: 0 auto 16px; background: #000; }
section { border-top: 1px solid #333; padding: 12px 0; }
.grade { display: grid; grid-template-columns: 320px 1fr; gap: 16px; align-items: start; }
.grade img { width: 100%; }
code { color: #ffe14d; } small { color: #999; font-weight: 400; } a { color: #8ab4ff; }
</style></head><body>
<h1>Vitrine dos blocos (T14: blocos 2 a 10 · T15: blocos 11 a 13, com rastreamento)</h1>
<p>${marcas.map((m, i) => `${(marcas.length === 4 ? ['Em cima à esquerda', 'Em cima à direita', 'Embaixo à esquerda', 'Embaixo à direita'] : marcas.length === 3 ? ['Esquerda', 'Centro', 'Direita'] : ['Esquerda', 'Direita'])[i] ?? 'Depois'}: ${html(m.nome)}`).join('. ')}. A marca de teste (<code>ferramentas/vitrine/marca-teste/perfil.md</code>) troca só cores, fonte de display e logo; o Editorial (V02) troca também o movimento (mais lento, entradas com desfoque) e o destaque (serifa itálica); o Tech/Mono (V03) troca para texto grafite em placas brancas, acento laranja, legenda em etiqueta mono e movimento curto; o Pop/Cor (V15) troca para grotesca extra pesada, cards pretos com sombra dura verde-limão, destaque em tarja verde-limão, legenda em etiqueta preta com texto verde-limão e entradas rápidas que crescem e assentam.${v08 ? ' Roteiro do V08: as interfaces recriadas (blocos escritos do zero, com os tokens do estilo, sem marca nem tela de app real) e as variantes de blocos que já existiam (lista de checagem, perfil com botão seguir).' : v04 ? ' Roteiro do V04: os blocos novos (curadoria do registry do HyperFrames e blocos escritos do zero), um por cena; as transições começam num corte do vídeo base e as texturas (grão, scanlines, vinheta) cobrem a tela inteira.' : ' Os 3 últimos blocos (T15) usam o rosto e a máscara do clipe-01: o texto atrás da pessoa tem o recorte da pessoa (<code>assets/pessoa.webm</code>) montado por cima.'} O áudio tem <b>marcadores sintéticos</b> (não são os SFX do acervo, que ainda não existe) nos instantes declarados no catálogo; o selo vermelho no topo mostra o SFX no quadro declarado.</p>
<video src="vitrine.mp4" controls playsinline></video>
<p>Vídeos separados em 1080×1920: ${marcas.map((m) => `<a href="vitrine-${m.id}.mp4">${html(m.nome)}</a>`).join(' · ')}. Folhas: uma linha por marca. Prova do SFX: quadro anterior e quadro do pico (código de tempo no topo de cada quadro), Creator em cima e marca de teste embaixo. As medidas em <a href="provas/sfx.json">provas/sfx.json</a> vêm de um render igual sobre fundo liso (sem o vídeo, que também se mexe): diferença média entre quadros vizinhos; ✓ = o movimento bate no quadro declarado (a mudança nele é ≥ 2× a do quadro anterior e ≥ 25% da maior da janela).</p>
${linhas}
</body></html>
`;
}

await principal();

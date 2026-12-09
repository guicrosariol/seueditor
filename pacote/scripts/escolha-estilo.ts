// Escolha do estilo (V20): com 13 estilos, o agente precisa de um ponto de partida que não dependa
// de memória. `sugerirEstilo` casa o nicho do perfil.md e as palavras do roteiro com os `nichos` de
// cada estilo (e um vocabulário em PT-BR por nicho) e devolve UM estilo, no máximo uma alternativa,
// e o motivo em uma linha. O agente confirma com a árvore de `references/sistema-de-estilos.md`
// (tom e material disponível) e pergunta ao criador na dúvida.

import { normalizarPalavra } from './legenda.ts';

export type EstiloCandidato = { id: string; nome: string; nichos: readonly string[] };
export type Sugestao = { id: string; nome: string; pontos: number; motivo: string };

/** Palavras do roteiro que puxam cada nicho (sem acento; prefixos de 5+ letras casam variações). */
const VOCABULARIO: Readonly<Record<string, readonly string[]>> = {
  saude: ['medico', 'medica', 'exame', 'paciente', 'consulta', 'doenca', 'sintoma', 'saude', 'remedio', 'diagnostico', 'pressao', 'colesterol', 'cardio', 'hospital', 'tratamento', 'laudo'],
  odontologia: ['dente', 'dentes', 'dentista', 'gengiva', 'canal', 'aparelho', 'clareamento', 'sorriso'],
  direito: ['advogado', 'advogada', 'lei', 'leis', 'processo', 'direito', 'direitos', 'justica', 'contrato', 'juiz', 'tribunal', 'trabalhista', 'indenizacao', 'clt', 'oab', 'artigo'],
  financas: ['investimento', 'investir', 'acoes', 'bolsa', 'dinheiro', 'renda', 'juros', 'dividendos', 'carteira', 'tesouro', 'cdb', 'inflacao', 'selic', 'cripto', 'patrimonio'],
  culinaria: ['receita', 'cozinha', 'forno', 'ingrediente', 'ingredientes', 'prato', 'massa', 'bolo', 'tempero', 'panela', 'assar', 'farinha', 'manteiga'],
  fitness: ['treino', 'academia', 'musculacao', 'serie', 'series', 'exercicio', 'agachamento', 'cardio', 'hipertrofia', 'repeticoes', 'carga', 'shape'],
  esporte: ['jogo', 'time', 'gol', 'placar', 'partida', 'campeonato', 'atleta', 'corrida', 'maratona'],
  imoveis: ['imovel', 'imoveis', 'apartamento', 'casa', 'corretor', 'aluguel', 'planta', 'metragem', 'reforma', 'obra', 'arquiteto', 'decoracao', 'ambiente'],
  arquitetura: ['planta', 'projeto', 'arquiteto', 'arquitetura', 'reforma', 'obra', 'metragem', 'ambiente', 'iluminacao', 'marcenaria'],
  educacao: ['aula', 'professor', 'professora', 'prova', 'vestibular', 'enem', 'materia', 'estudar', 'estudo', 'formula', 'exercicio', 'concurso'],
  psicologia: ['ansiedade', 'terapia', 'emocao', 'emocoes', 'psicologo', 'psicologa', 'sentimento', 'autoestima', 'trauma', 'luto', 'relacionamento', 'depressao'],
  'historia-pessoal': ['historia', 'decidi', 'larguei', 'mudei', 'lembro', 'infancia', 'sonho', 'vida', 'saudade', 'jornada'],
  negocios: ['empresa', 'negocio', 'vendas', 'cliente', 'clientes', 'lucro', 'faturamento', 'empreender', 'gestao', 'lideranca', 'carreira'],
  tecnologia: ['app', 'aplicativo', 'software', 'ferramenta', 'codigo', 'programar', 'computador', 'site', 'automacao', 'prompt', 'chatgpt'],
  ia: ['ia', 'inteligencia', 'artificial', 'chatgpt', 'gpt', 'claude', 'gemini', 'prompt', 'agente', 'automacao'],
  tutorial: ['passo', 'tutorial', 'clique', 'configurar', 'instalar', 'abra', 'botao'],
  humor: ['piada', 'engracado', 'zoeira', 'meme', 'risada', 'react', 'desafio', 'trollagem'],
  beleza: ['maquiagem', 'pele', 'skincare', 'cabelo', 'batom', 'base', 'unha'],
  moda: ['look', 'roupa', 'tendencia', 'estilo', 'outfit', 'tecido'],
  games: ['game', 'jogo', 'fase', 'boss', 'gameplay', 'console'],
  vlog: ['vlog', 'rotina', 'hoje', 'acordei', 'viagem', 'dia'],
  viagem: ['viagem', 'viajar', 'mala', 'aeroporto', 'cidade', 'praia', 'trilha'],
  motivacao: ['motivacao', 'desistir', 'sonho', 'coragem', 'conquista', 'superar'],
  mentalidade: ['mentalidade', 'disciplina', 'foco', 'habito', 'habitos', 'decisao', 'consistencia'],
  carreira: ['carreira', 'emprego', 'chefe', 'promocao', 'curriculo', 'entrevista', 'salario', 'demissao'],
  decoracao: ['decoracao', 'sofa', 'parede', 'tapete', 'luminaria', 'quarto', 'sala'],
  obra: ['obra', 'pedreiro', 'cimento', 'piso', 'reforma', 'orcamento'],
  investimentos: ['investimento', 'investir', 'acoes', 'fundo', 'fii', 'rendimento', 'dividendos', 'carteira'],
  economia: ['economia', 'inflacao', 'juros', 'selic', 'dolar', 'pib', 'mercado'],
  confeitaria: ['bolo', 'doce', 'brigadeiro', 'confeitaria', 'chocolate', 'acucar', 'cobertura'],
  nutricao: ['nutricao', 'dieta', 'proteina', 'caloria', 'calorias', 'carboidrato', 'alimentacao'],
  gastronomia: ['restaurante', 'chef', 'prato', 'gastronomia', 'degustacao', 'sabor'],
  corrida: ['corrida', 'correr', 'pace', 'maratona', 'quilometros', 'km'],
  lutas: ['luta', 'lutas', 'jiu', 'boxe', 'muay', 'tatame', 'faixa'],
  concursos: ['concurso', 'edital', 'banca', 'aprovado', 'aprovacao', 'questoes'],
  idiomas: ['ingles', 'espanhol', 'idioma', 'pronuncia', 'vocabulario', 'fluencia'],
  vestibular: ['vestibular', 'enem', 'redacao', 'faculdade', 'nota'],
  'bem-estar': ['bem', 'estar', 'autocuidado', 'sono', 'descanso', 'respirar', 'calma'],
  relacionamentos: ['relacionamento', 'namoro', 'casamento', 'parceiro', 'parceira', 'termino', 'ciume'],
  meditacao: ['meditacao', 'meditar', 'respiracao', 'presente', 'mindfulness'],
  contabilidade: ['imposto', 'impostos', 'mei', 'cnpj', 'nota', 'contador', 'declaracao', 'receita', 'irpf'],
  consumidor: ['consumidor', 'procon', 'reembolso', 'garantia', 'compra', 'cobranca', 'abusiva'],
  trabalho: ['trabalhista', 'clt', 'ferias', 'rescisao', 'fgts', 'demissao', 'patrao', 'carteira'],
  previdencia: ['aposentadoria', 'inss', 'previdencia', 'beneficio', 'contribuicao'],
  fisioterapia: ['fisioterapia', 'postura', 'coluna', 'dor', 'lombar', 'alongamento', 'lesao'],
  'nutricao-clinica': ['nutricionista', 'dieta', 'diabetes', 'glicemia', 'intestino', 'exame'],
  criadores: ['criador', 'criadores', 'conteudo', 'seguidores', 'viralizar', 'edicao', 'reels'],
};

/**
 * Flexões aceitas: a palavra do vocabulário sem a vogal final (e o "s"), mais um final de plural,
 * gênero, verbo ou derivado comum. "investir" casa "investindo"; "partida" não casa "partir"; "correr"
 * não casa "corretor". Palavras com menos de 4 letras só casam exatas.
 */
const SUFIXOS = new Set(['', 'a', 'o', 'e', 's', 'as', 'os', 'es', 'ar', 'er', 'ir', 'ando', 'endo', 'indo', 'ado', 'ada', 'ados', 'adas', 'ido', 'ida', 'idos', 'idas', 'ou', 'ei', 'amos', 'em', 'am', 'cao', 'coes', 'mente', 'inho', 'inha', 'zinho', 'zinha']);
function raiz(k: string): string | null {
  if (k.length < 4) return null;
  const r = k.replace(/(es|s)$/, '').replace(/[aeiou]$/, '').replace(/(ar|er|ir)$/, '');
  return r.length >= 4 ? r : null;
}

/** Palavras do nicho: o vocabulário dele, mais as partes do próprio slug ("moda-de-rua" → moda, rua). */
function palavrasDoNicho(nicho: string): string[] {
  return [...(VOCABULARIO[nicho] ?? []), ...nicho.split('-').filter((p) => p.length >= 3)];
}

/**
 * Ranking dos estilos para o texto (nicho do perfil + roteiro). Cada palavra do roteiro que pertence
 * a um nicho do estilo vale o número de vezes que aparece (até 3); o nicho do perfil, se bater com um nicho do estilo,
 * vale 5. Empate e nada casado: o `padrao` (Dinâmico/Creator). Devolve no máximo `max` sugestões.
 */
export function sugerirEstilo(e: { roteiro: string; nichoPerfil?: string | null; estilos: readonly EstiloCandidato[]; padrao?: string; max?: number }): Sugestao[] {
  const padrao = e.padrao ?? 'dinamico-creator';
  // Quantas vezes cada palavra aparece (até 3): o assunto que volta pesa mais que uma menção solta.
  const contagem = new Map<string, number>();
  for (const w of e.roteiro.split(/\s+/).map(normalizarPalavra).filter(Boolean)) contagem.set(w, Math.min(3, (contagem.get(w) ?? 0) + 1));
  const palavras = [...contagem.keys()];
  const perfil = e.nichoPerfil ? normalizarPalavra(e.nichoPerfil.replace(/\s+/g, '-')) : '';
  const casa = (w: string, k: string) => {
    if (w === k) return true;
    const r = raiz(k);
    return r !== null && w.startsWith(r) && SUFIXOS.has(w.slice(r.length));
  };
  const ranking = e.estilos.map((s) => {
    let pontos = 0;
    const achados: string[] = [];
    const nichosAchados = new Set<string>();
    for (const n of s.nichos) {
      const vocab = palavrasDoNicho(n).map(normalizarPalavra);
      if (perfil && (perfil === normalizarPalavra(n) || vocab.includes(perfil))) {
        pontos += 5;
        nichosAchados.add(n);
      }
      for (const w of palavras) {
        if (vocab.some((k) => casa(w, k)) && !achados.includes(w)) {
          achados.push(w);
          nichosAchados.add(n);
          pontos += contagem.get(w)!;
        }
      }
    }
    const motivo = pontos
      ? `nicho ${[...nichosAchados].join(', ')}${achados.length ? ` (o roteiro fala de ${achados.slice(0, 4).join(', ')})` : ' (pelo perfil)'}`
      : 'nenhum nicho do roteiro bate com um estilo: o padrão, de energia alta e público amplo';
    return { id: s.id, nome: s.nome, pontos, motivo };
  });
  ranking.sort((a, b) => b.pontos - a.pontos || (a.id === padrao ? -1 : b.id === padrao ? 1 : 0));
  if (!ranking.length) return [];
  if (ranking[0]!.pontos === 0) {
    const p = ranking.find((r) => r.id === padrao) ?? ranking[0]!;
    return [{ ...p, motivo: 'nenhum nicho do roteiro bate com um estilo: o padrão, de energia alta e público amplo' }];
  }
  // A alternativa só entra se tiver pelo menos metade dos pontos da primeira.
  const max = e.max ?? 2;
  return ranking.filter((r, i) => i === 0 || (r.pontos > 0 && r.pontos * 2 >= ranking[0]!.pontos)).slice(0, max);
}

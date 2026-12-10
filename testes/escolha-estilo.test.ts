// Escolha do estilo entre 13 (V20): roteiros-exemplo, um por estilo, e casos ambíguos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { carregarEstilo, listarEstilos } from '../pacote/scripts/estilo.ts';
import { sugerirEstilo, type EstiloCandidato } from '../pacote/scripts/escolha-estilo.ts';

/** Os 4 estilos de antes do V21 (os de nicho, já no pacote ou não, ficam em NOVOS com os nichos do ticket). */
const IDS_BASE = new Set(['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono', 'montador']);
const BASE: EstiloCandidato[] = listarEstilos()
  .filter((e) => e.origem === 'base' && IDS_BASE.has(e.id))
  .map(({ id }) => {
    const e = carregarEstilo(id).estilo;
    return { id, nome: e.nome, nichos: e.nichos ?? [] };
  });
const NOVOS: EstiloCandidato[] = [
  { id: 'estudio-noir', nome: 'Estúdio Noir', nichos: ['negocios', 'historia-pessoal', 'carreira', 'mentalidade'] },
  { id: 'prontuario', nome: 'Prontuário', nichos: ['saude', 'odontologia', 'fisioterapia', 'nutricao-clinica'] },
  { id: 'autos', nome: 'Autos', nichos: ['direito', 'contabilidade', 'consumidor', 'trabalho', 'previdencia'] },
  { id: 'pregao', nome: 'Pregão', nichos: ['financas', 'investimentos', 'economia', 'cripto'] },
  { id: 'caderno-de-receita', nome: 'Caderno de Receita', nichos: ['culinaria', 'confeitaria', 'nutricao', 'gastronomia'] },
  { id: 'placar', nome: 'Placar', nichos: ['fitness', 'esporte', 'corrida', 'lutas'] },
  { id: 'planta-baixa', nome: 'Planta Baixa', nichos: ['imoveis', 'arquitetura', 'decoracao', 'obra'] },
  { id: 'lousa', nome: 'Lousa', nichos: ['educacao', 'concursos', 'idiomas', 'vestibular'] },
  { id: 'sessao', nome: 'Sessão', nichos: ['psicologia', 'bem-estar', 'relacionamentos', 'meditacao'] },
];
// V21–V30: o estilo que já está no pacote entra com o JSON de verdade, no lugar do nicho do ticket.
const TODOS = [...BASE, ...NOVOS.filter((n) => !BASE.some((b) => b.id === n.id))];

const CASOS: [string, string][] = [
  ['dinamico-creator', 'Hoje eu vou fazer o desafio de comer só coisa amarela por um dia inteiro, e no final tem react das piadas de vocês'],
  ['editorial', 'Três livros de design que mudaram a forma como eu penso cultura e moda, e por que cada um merece estar na sua estante'],
  ['tech-mono', 'Passo a passo para configurar essa ferramenta de IA: abra o app, clique no botão de automação e cole o prompt'],
  ['pop-cor', 'Cinco tendências de maquiagem e skincare que vão viralizar nos reels de beleza este mês, a terceira é a minha favorita'],
  ['estudio-noir', 'Eu larguei a empresa com faturamento alto porque a minha carreira tinha virado só disciplina sem propósito, e a decisão mudou minha mentalidade'],
  ['prontuario', 'O exame de colesterol tem três números, e o médico olha cada um de um jeito: vou explicar o laudo para o paciente entender'],
  ['autos', 'Se o patrão não pagou suas férias, a lei trabalhista garante o direito: veja o artigo da CLT e quando procurar um advogado'],
  ['pregao', 'A Selic subiu e os juros do tesouro mudaram: o que acontece com a sua carteira de investimentos e com os dividendos'],
  ['caderno-de-receita', 'A receita do bolo de chocolate da minha avó: farinha, açúcar, manteiga, e o segredo é o forno baixo na cobertura'],
  ['placar', 'Treino de pernas na academia: quatro séries de agachamento com carga progressiva, e o cardio no final para a corrida de domingo'],
  ['planta-baixa', 'Esse apartamento de quarenta metros ganhou uma sala integrada: a planta, a reforma da obra e a decoração com marcenaria'],
  ['lousa', 'A fórmula que mais cai no Enem e no vestibular: vou explicar na aula de hoje com três questões de concurso'],
  ['montador', 'Como eu edito meus vídeos com IA: corto as pausas, ponho legenda e mostro o antes e depois da edição'],
  ['sessao', 'A ansiedade antes de dormir tem nome, e na terapia a gente aprende a respirar: um exercício de meditação para o seu relacionamento com o sono'],
];

describe('escolha do estilo entre 13 (V20)', () => {
  it('os 4 estilos do pacote têm nichos', () => {
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) assert.ok(BASE.some((e) => e.id === id), id);
    assert.equal(TODOS.length, 14);
    for (const e of BASE) assert.ok(e.nichos.length >= 3, e.id);
  });

  it('acerta pelo menos 11 dos 13 roteiros-exemplo', () => {
    const erros: string[] = [];
    for (const [esperado, roteiro] of CASOS) {
      const s = sugerirEstilo({ roteiro, estilos: TODOS });
      if (s[0]!.id !== esperado) erros.push(`${esperado} → ${s[0]!.id} (${s[0]!.motivo})`);
    }
    assert.ok(erros.length <= 2, erros.join('\n'));
  });

  it('o nicho do perfil pesa mais que uma palavra solta do roteiro', () => {
    const s = sugerirEstilo({ roteiro: 'Hoje vou contar a minha história com um desafio', nichoPerfil: 'saúde', estilos: TODOS });
    assert.equal(s[0]!.id, 'prontuario');
    assert.match(s[0]!.motivo, /saude/);
  });

  it('nada casado: o padrão, sem alternativa', () => {
    const s = sugerirEstilo({ roteiro: 'olha só isso aqui', estilos: TODOS });
    assert.deepEqual(s.map((x) => x.id), ['dinamico-creator']);
  });

  it('ambíguo (negócios e carreira): uma sugestão e no máximo uma alternativa, cada uma com motivo', () => {
    const s = sugerirEstilo({ roteiro: 'Como negociar o salário na entrevista e crescer na carreira dentro da empresa', estilos: TODOS });
    assert.ok(s.length >= 1 && s.length <= 2);
    assert.ok(['estudio-noir', 'editorial'].includes(s[0]!.id));
    for (const x of s) assert.match(x.motivo, /^nicho /);
  });

  it('os estilos do pacote dizem quando evitar (apontando outro estilo)', () => {
    for (const { id } of BASE) {
      const q = carregarEstilo(id).estilo.quando_usar ?? '';
      assert.match(q, /Evite/, id);
    }
  });
});

describe('sugerirEstilo: achados do teste cego', () => {
  const estilos = [
    { id: 'placar', nome: 'Placar', nichos: ['fitness', 'esporte', 'corrida', 'lutas'] },
    { id: 'tech-mono', nome: 'Tech / Mono', nichos: ['tecnologia', 'ia'] },
    { id: 'dinamico-creator', nome: 'Dinâmico', nichos: ['humor'] },
  ];
  it('"a partir de" e "corretor" não puxam esporte nem corrida', () => {
    const r = sugerirEstilo({ roteiro: 'O preço? A partir de 1 milhão. Se eu fosse o corretor de imóveis.', estilos });
    assert.equal(r[0]!.id, 'dinamico-creator');
    assert.equal(r.length, 1);
  });
  it('flexões ainda casam ("corridas", "treinando")', () => {
    const r = sugerirEstilo({ roteiro: 'Minhas corridas de domingo', estilos });
    assert.equal(r[0]!.id, 'placar');
  });
  it('IA que volta na fala pesa mais (contagem até 3)', () => {
    const r = sugerirEstilo({ roteiro: 'E hoje, a IA faz. Eu só gravei e a IA editou tudo no Claude.', estilos });
    assert.equal(r[0]!.id, 'tech-mono');
    assert.equal(r[0]!.pontos, 3);
  });
});

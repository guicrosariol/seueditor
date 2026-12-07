// Lista de tomadas (V14): esqueleto determinístico, a partir do roteiro ou da
// ideia do criador, do que gravar e separar ANTES da gravação. O agente
// completa (onde, enquadramento fino, o que mostrar em cada tela) e repassa
// ao criador; o guia está em `skills/seueditor/references/gravacao.md`.
//
// Cada frase do roteiro é marcada como a decupagem faz (gancho, número,
// lista, comparação, virada, nome de app/marca, print ou tela, CTA). As
// marcas viram efeitos do banco de referências (ids de técnica de
// docs/v2/referencias/README.md) e as tomadas saem de regras fixas:
//   T01 a fala inteira no plano principal;
//   uma tomada extra da frase em outro plano para cada virada/comparação
//     (troca de plano, a técnica de gravação mais usada nas referências);
//   o gancho andando ou em outro lugar;
//   detalhe das mãos + gravação de tela para cada app ou print citado;
//   uma tomada de cima (opcional), para o CTA ou para a lista.

/** Ritmo de fala depois dos cortes, medido no corpus do T24 (2,6 a 3,2 palavras/s). */
export const PALAVRAS_POR_SEGUNDO = 2.8;
/** Respiro entre frases, na estimativa de duração. */
export const PAUSA_ENTRE_FRASES_S = 0.3;
/** Máximo de tomadas extras de fala (trocas de plano), para a lista caber numa gravação. */
export const MAX_TROCAS_DE_PLANO = 3;

export type MarcaFrase = 'gancho' | 'numero' | 'lista' | 'comparacao' | 'virada' | 'marca' | 'tela' | 'cta';

export type EfeitoTomada = {
  /** Id da técnica no banco de referências (docs/v2/referencias/README.md). */
  tecnica: string;
  /** Bloco do produto que realiza a técnica, quando já existe. */
  bloco: string | null;
  /** O que a tomada destrava, em palavras simples. */
  por: string;
};

export type FraseRoteiro = {
  n: number;
  texto: string;
  palavras: number;
  inicioS: number;
  fimS: number;
  marcas: MarcaFrase[];
  /** Nomes próprios citados (app, marca ou pessoa): o agente confirma qual é qual. */
  nomes: string[];
  efeitos: EfeitoTomada[];
};

export type Tomada = {
  id: string;
  tipo: 'fala' | 'apoio' | 'tela';
  /** Frases do roteiro que a tomada cobre (vazio = sem fala). */
  frases: number[];
  descricao: string;
  onde: string;
  enquadramento: string;
  duracaoS: number;
  efeitos: EfeitoTomada[];
  /** Prints e gravações de tela a separar para esta tomada. */
  material: string[];
  opcional: boolean;
  /** O que o agente ainda precisa completar com o criador. */
  completar: string[];
};

export type ListaTomadas = {
  palavras: number;
  duracaoEstimadaS: number;
  frases: FraseRoteiro[];
  tomadas: Tomada[];
  /** Todos os prints e gravações de tela, sem repetição, na ordem do roteiro. */
  material: string[];
  /** Ids de técnica cobertos por alguma tomada. */
  tecnicas: string[];
};

// ------------------------------------------------------------ frases e marcas

/** Minúsculas sem acento, para as regras. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Divide o roteiro em frases (fim de frase ou quebra de linha). */
export function dividirFrases(roteiro: string): string[] {
  return roteiro
    .replace(/\r/g, '')
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((f) => f.trim())
    .filter((f) => /[\p{L}\p{N}]/u.test(f));
}

const NUMERO_EXTENSO = 'dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|quarenta|cinquenta|cem|cento|mil|milhao|milhoes|bilhao|metade|dobro|triplo';
const RE_NUMERO = new RegExp(`\\d|%|r\\$|\\bpor cento\\b|\\b(${NUMERO_EXTENSO})\\b`);
const RE_LISTA_INICIO = /^(primeiro|segundo|terceiro|quarto|quinto|em primeiro lugar|por ultimo|por fim|e por fim|\d+[ºo.)])[\s,:]/;
const RE_LISTA_CONTAGEM = new RegExp(`\\b(\\d+|${NUMERO_EXTENSO})\\s+(dicas?|passos?|motivos?|erros?|coisas|formas|jeitos|maneiras|apps?|aplicativos|ferramentas|regras|segredos|habitos|truques|etapas|sinais|razoes)\\b`);
const RE_COMPARACAO = /\bantes\b.*\bdepois\b|\b(versus|vs\.?|em vez de|ao inves de|comparad[oa]|diferenca entre|melhor (do )?que|pior (do )?que|mito|errado|o certo)\b|\bmais\b.+\bdo que\b|\bmenos\b.+\bdo que\b/;
const RE_VIRADA = /^(mas|so que|porem|entretanto|no entanto|acontece que|e hoje|so que)\b|\b(o segredo|o problema|o erro|a verdade|o pulo do gato)\b/;
const RE_TELA = /\b(print|prints|captura de tela|gravacao de tela|olha (aqui|so|isso)|na tela|essa tela|esse site|nesse site|planilha)\b/;
const RE_CTA = /\b(comenta|comente|segue|siga|me segue|salva|salve|compartilha|compartilhe|manda pra|link na bio|se inscreve|inscreva)\b/;
/** Apps e marcas comuns que podem vir em minúscula no roteiro. */
const APPS_CONHECIDOS = ['chatgpt', 'whatsapp', 'instagram', 'tiktok', 'youtube', 'canva', 'capcut', 'notion', 'excel', 'trello', 'spotify', 'claude', 'gemini', 'google'];

/** Nomes próprios (palavras com maiúscula fora do início da frase, juntando as seguidas) e apps conhecidos. */
export function nomesCitados(frase: string): string[] {
  const nomes: string[] = [];
  const palavras = frase.split(/\s+/);
  let atual: string[] = [];
  const fechar = () => {
    if (atual.length) nomes.push(atual.join(' '));
    atual = [];
  };
  palavras.forEach((bruta, i) => {
    const p = bruta.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const maiuscula = /^\p{Lu}\p{Ll}/u.test(p);
    if (i > 0 && maiuscula) atual.push(p);
    else fechar();
    if (/[,.;:!?]$/.test(bruta)) fechar();
  });
  fechar();
  const norm = normalizar(frase);
  for (const app of APPS_CONHECIDOS) {
    if (new RegExp(`\\b${app}\\b`).test(norm) && !nomes.some((n) => normalizar(n).includes(app))) nomes.push(app);
  }
  return nomes;
}

export function marcarFrase(frase: string, indice: number, total: number): { marcas: MarcaFrase[]; nomes: string[] } {
  const t = normalizar(frase);
  const marcas: MarcaFrase[] = [];
  if (indice === 0) marcas.push('gancho');
  if (RE_NUMERO.test(t)) marcas.push('numero');
  if (RE_LISTA_INICIO.test(t) || RE_LISTA_CONTAGEM.test(t)) marcas.push('lista');
  if (RE_COMPARACAO.test(t)) marcas.push('comparacao');
  if (indice > 0 && RE_VIRADA.test(t)) marcas.push('virada');
  const nomes = nomesCitados(frase);
  if (nomes.length) marcas.push('marca');
  if (RE_TELA.test(t)) marcas.push('tela');
  if (RE_CTA.test(t) && indice >= total - 2) marcas.push('cta');
  return { marcas, nomes };
}

/** Efeitos que cada marca pede, com os ids do banco de referências. */
export const EFEITOS_POR_MARCA: Readonly<Record<MarcaFrase, readonly EfeitoTomada[]>> = {
  gancho: [
    { tecnica: 'gancho-tipografico', bloco: 'gancho-cinetico', por: 'frase do gancho em letras grandes' },
    { tecnica: 'texto-atras', bloco: 'texto-atras-pessoa', por: 'palavra atrás da cabeça (pede espaço acima da cabeça e fundo liso)' },
  ],
  numero: [{ tecnica: 'numero-destaque', bloco: 'card-numero', por: 'número contando na tela' }],
  lista: [{ tecnica: 'lista-marcando', bloco: 'lista-progressiva', por: 'itens aparecendo um a um' }],
  comparacao: [
    { tecnica: 'antes-depois', bloco: 'antes-depois', por: 'comparação lado a lado' },
    { tecnica: 'troca-plano', bloco: null, por: 'cada lado da comparação num plano diferente' },
  ],
  virada: [
    { tecnica: 'troca-plano', bloco: null, por: 'corte seco para outro plano na virada' },
    { tecnica: 'palavra-enfase', bloco: 'enfase-palavra', por: 'palavra da virada em destaque' },
  ],
  marca: [
    { tecnica: 'print-janela', bloco: null, por: 'tela do app numa janela ou celular' },
    { tecnica: 'prompt-digitando', bloco: null, por: 'interface recriada digitando (V08)' },
  ],
  tela: [{ tecnica: 'print-janela', bloco: null, por: 'o print ou a gravação de tela entra na edição' }],
  cta: [{ tecnica: 'cta-comente', bloco: 'cta-arroba', por: 'chamada final com a palavra para comentar' }],
};

function efeitosDe(marcas: readonly MarcaFrase[]): EfeitoTomada[] {
  const vistos = new Set<string>();
  const lista: EfeitoTomada[] = [];
  for (const m of marcas) {
    for (const e of EFEITOS_POR_MARCA[m]) {
      if (vistos.has(e.tecnica)) continue;
      vistos.add(e.tecnica);
      lista.push(e);
    }
  }
  return lista;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function analisarRoteiro(roteiro: string): FraseRoteiro[] {
  const textos = dividirFrases(roteiro);
  let t = 0;
  return textos.map((texto, i) => {
    const palavras = texto.split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
    const dur = palavras / PALAVRAS_POR_SEGUNDO;
    const { marcas, nomes } = marcarFrase(texto, i, textos.length);
    const f: FraseRoteiro = { n: i + 1, texto, palavras, inicioS: r1(t), fimS: r1(t + dur), marcas, nomes, efeitos: efeitosDe(marcas) };
    t += dur + PAUSA_ENTRE_FRASES_S;
    return f;
  });
}

// ------------------------------------------------------------ tomadas

const ENQ_PRINCIPAL =
  'Celular em pé, na altura dos olhos, a um braço de distância; plano médio (do peito para cima), olhos no terço de cima e um palmo de espaço acima da cabeça.';
const ONDE_PRINCIPAL = 'Lugar principal: de frente para a janela ou com luz na frente do rosto; parede lisa atrás, de cor diferente da pele e da roupa.';

/** Monta a lista de tomadas a partir das frases (determinístico). */
export function montarTomadas(frases: readonly FraseRoteiro[]): ListaTomadas {
  const tomadas: Tomada[] = [];
  const id = () => `T${String(tomadas.length + 1).padStart(2, '0')}`;
  const total = frases.length ? frases.at(-1)!.fimS : 0;
  const efeitosFala = efeitosDe(frases.flatMap((f) => f.marcas).filter((m) => m !== 'marca' && m !== 'tela'));
  tomadas.push({
    id: id(),
    tipo: 'fala',
    frases: frases.map((f) => f.n),
    descricao: 'O roteiro inteiro, de uma vez (pode repetir a frase que errar: a edição fica com a última).',
    onde: ONDE_PRINCIPAL,
    enquadramento: ENQ_PRINCIPAL,
    duracaoS: r1(total),
    efeitos: [
      { tecnica: 'legenda-continua', bloco: 'legenda-palavra-ativa', por: 'legenda da fala inteira' },
      ...efeitosFala.filter((e) => e.tecnica !== 'troca-plano'),
    ],
    material: [],
    opcional: false,
    completar: ['confirmar o lugar principal com o criador'],
  });

  const gancho = frases[0];
  if (gancho) {
    tomadas.push({
      id: id(),
      tipo: 'fala',
      frases: [gancho.n],
      descricao: `O gancho de novo, andando em direção à câmera ou em outro canto: "${gancho.texto}"`,
      onde: 'Outro canto da casa ou na rua (outra locação).',
      enquadramento: 'Celular em pé; comece com o corpo inteiro e termine no plano médio, olhando para a câmera.',
      duracaoS: r1(gancho.fimS - gancho.inicioS + 1.5),
      efeitos: [
        { tecnica: 'troca-plano', bloco: null, por: 'abrir com uma locação diferente da principal' },
        { tecnica: 'borrao-movimento', bloco: null, por: 'transição com a pessoa passando pela câmera' },
      ],
      material: [],
      opcional: true,
      completar: ['escolher a segunda locação'],
    });
  }

  const trocas = frases.filter((f) => f.marcas.includes('virada') || f.marcas.includes('comparacao')).slice(0, MAX_TROCAS_DE_PLANO);
  trocas.forEach((f, k) => {
    const virada = f.marcas.includes('virada');
    tomadas.push({
      id: id(),
      tipo: 'fala',
      frases: [f.n],
      descricao: `Frase ${f.n} de novo, em outro plano: "${f.texto}"`,
      onde: virada ? 'O mesmo lugar principal.' : 'O mesmo lugar ou outro canto (um plano para cada lado da comparação).',
      enquadramento:
        virada || k % 2 === 0
          ? 'Close: celular mais perto, só o rosto e os ombros, olhos no terço de cima.'
          : 'Plano aberto: um passo para trás, corpo até a cintura, de lado para a câmera.',
      duracaoS: r1(f.fimS - f.inicioS + 1),
      efeitos: f.efeitos.filter((e) => e.tecnica === 'troca-plano' || e.tecnica === 'antes-depois' || e.tecnica === 'palavra-enfase'),
      material: [],
      opcional: false,
      completar: [],
    });
  });

  const comTela = frases.filter((f) => f.marcas.includes('marca') || f.marcas.includes('tela'));
  const vistos = new Set<string>();
  for (const f of comTela) {
    const nomes = f.nomes.filter((n) => !vistos.has(normalizar(n)));
    nomes.forEach((n) => vistos.add(normalizar(n)));
    if (!nomes.length && !f.marcas.includes('tela')) continue;
    const assunto = nomes.length ? nomes.join(' e ') : 'o que a frase mostra';
    const material = nomes.length
      ? nomes.flatMap((n) => [`Print da tela principal do ${n} (celular em pé, sem notificações)`, `Gravação de tela de 5 a 10 s usando o ${n}`])
      : [`Print ou gravação de tela do que a frase ${f.n} mostra: "${f.texto}"`];
    tomadas.push({
      id: id(),
      tipo: 'tela',
      frases: [f.n],
      descricao: `Telas da frase ${f.n} (${assunto}).`,
      onde: 'No próprio celular ou computador.',
      enquadramento: 'Gravação de tela em pé; aumente a letra e esconda dados pessoais e notificações.',
      duracaoS: 10,
      efeitos: [{ tecnica: 'print-janela', bloco: null, por: 'a tela numa janela ou celular sobre o vídeo' }, ...(nomes.length ? [EFEITOS_POR_MARCA.marca[1]!] : [])],
      material,
      opcional: false,
      completar: nomes.length ? ['confirmar se cada nome é um app (pessoa e lugar não pedem tela)', 'o que mostrar em cada tela'] : ['o que mostrar na tela'],
    });
    if (nomes.length) {
      tomadas.push({
        id: id(),
        tipo: 'apoio',
        frases: [f.n],
        descricao: `Detalhe das mãos usando ${assunto} no celular, sem falar.`,
        onde: 'Mesa perto da janela.',
        enquadramento: 'Celular de outro aparelho filmando de cima ou de lado, só mãos e tela; 3 a 5 s parado em cada ação.',
        duracaoS: 5,
        efeitos: [{ tecnica: 'troca-plano', bloco: null, por: 'plano de detalhe (B-roll) cobrindo a fala' }],
        material: [],
        opcional: true,
        completar: [],
      });
    }
  }

  const cta = frases.find((f) => f.marcas.includes('cta'));
  const lista = frases.find((f) => f.marcas.includes('lista'));
  const alvo = cta ?? lista;
  if (alvo) {
    tomadas.push({
      id: id(),
      tipo: 'fala',
      frases: [alvo.n],
      descricao: `Câmera de cima na frase ${alvo.n}: "${alvo.texto}"`,
      onde: 'Deitado no chão ou no sofá, ou sentado à mesa.',
      enquadramento: 'Celular preso acima, apontando para baixo; o rosto no terço de cima da tela.',
      duracaoS: r1(alvo.fimS - alvo.inicioS + 1),
      efeitos: [
        { tecnica: 'camera-de-cima', bloco: null, por: 'quebra de ângulo (Recorte cinemático)' },
        ...(cta ? [EFEITOS_POR_MARCA.cta[0]!] : [EFEITOS_POR_MARCA.lista[0]!]),
      ],
      material: [],
      opcional: true,
      completar: [],
    });
  }

  const material = [...new Set(tomadas.flatMap((t) => t.material))];
  const tecnicas = [...new Set(tomadas.flatMap((t) => t.efeitos.map((e) => e.tecnica)))];
  return {
    palavras: frases.reduce((s, f) => s + f.palavras, 0),
    duracaoEstimadaS: r1(total),
    frases: [...frases],
    tomadas,
    material,
    tecnicas,
  };
}

/** Tabela em Markdown no formato fixo da skill (references/gravacao.md). */
export function tabelaTomadas(l: ListaTomadas): string {
  const celula = (s: string) => s.replace(/\|/g, '/').replace(/\n/g, ' ');
  const linhas = [
    '| Tomada | Onde | Enquadramento | Duração | Para qual efeito | Prints e telas a separar |',
    '| --- | --- | --- | --- | --- | --- |',
    ...l.tomadas.map((t) =>
      `| ${t.id}${t.opcional ? ' (opcional)' : ''}: ${celula(t.descricao)} | ${celula(t.onde)} | ${celula(t.enquadramento)} | ~${Math.round(t.duracaoS)} s | ${celula(t.efeitos.map((e) => e.por).join('; '))} | ${celula(t.material.join('; ') || '—')} |`,
    ),
  ];
  return linhas.join('\n');
}

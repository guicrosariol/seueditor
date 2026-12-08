// Texturas de fundo dos estilos (V03 `grade-sutil`; V20: nove novas).
//
// Cada textura é só CSS (gradientes e, para o grão, um SVG `feTurbulence` com semente fixa em data
// URI): determinística, sem imagem externa e sem rede. Sai no estilo.css em três variáveis, que
// quem pinta um fundo de tela cheia usa junto com a cor de fundo:
//
//   background-color: var(--cor-fundo);
//   background-image: var(--textura-fundo);
//   background-size: var(--textura-tamanho);
//   background-position: var(--textura-posicao);
//
// As cores entram como `var(--cor-*)` (a marca do perfil.md muda a textura junto) ou, no grão, como
// preto/branco com opacidade. `nenhuma` e `grao-sutil` não pintam nada no fundo (o grão do Creator
// e do Editorial é o bloco `grao-filme`), e o layout, a colagem e as cenas pintam a textura só
// quando ela não é uma dessas (veja `pintaTextura`): os estilos de antes do V20 não mudam.

import type { Estilo } from './estilo.ts';

export const TEXTURAS = [
  'nenhuma',
  'grao-sutil',
  'grade-sutil',
  'prancheta',
  'papel-ecg',
  'papel-oficio',
  'led-escuro',
  'papel-pautado',
  'piso-emborrachado',
  'papel-manteiga',
  'quadro-giz',
  'linho',
] as const;
export type Textura = (typeof TEXTURAS)[number];

/** Texturas do V20 (as que a cena em tela cheia também pinta; ver `SeuEditor.cenaCheia`). */
export const TEXTURAS_V20: readonly Textura[] = TEXTURAS.slice(3);

export type CssTextura = { fundo: string; tamanho: string; posicao: string };

const NADA: CssTextura = { fundo: 'none', tamanho: 'auto', posicao: '0 0' };

/** A textura pinta o fundo de tela cheia (layout, colagem, cena)? `nenhuma` e `grao-sutil` não. */
export function pintaTextura(t: string | undefined | null): boolean {
  return !!t && t !== 'nenhuma' && t !== 'grao-sutil' && (TEXTURAS as readonly string[]).includes(t);
}

const mix = (cor: string, pct: number) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;
const cor = (nome: string, reserva: string) => `var(--cor-${nome.replace(/_/g, '-')}, ${reserva})`;

/**
 * Grão em SVG (ruído fractal com semente fixa), num ladrilho de `lado` px. `tom`: preto ou branco;
 * `alfa`: opacidade máxima do grão; `pontos`: grão esparso (pó de giz, borracha do piso) em vez de contínuo.
 */
export function svgGrao(o: { semente: number; frequencia: number; alfa: number; tom: 'preto' | 'branco'; lado?: number; pontos?: boolean }): string {
  const lado = o.lado ?? 320;
  const c = o.tom === 'branco' ? 1 : 0;
  // Alfa a partir do canal R do ruído; com `pontos`, só os picos (limiar) viram pontos.
  const alfa = o.pontos ? `0 0 0 0 0` : `${(o.alfa * 1.6).toFixed(3)} 0 0 0 ${(-o.alfa * 0.55).toFixed(3)}`;
  const filtro =
    `<filter id='g' x='0' y='0' width='100%' height='100%'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${o.frequencia}' numOctaves='2' seed='${o.semente}' stitchTiles='stitch'/>` +
    (o.pontos
      ? `<feColorMatrix type='matrix' values='0 0 0 0 ${c} 0 0 0 0 ${c} 0 0 0 0 ${c} 1 0 0 0 0'/>` +
        `<feComponentTransfer><feFuncA type='discrete' tableValues='0 0 0 0 0 0 0 ${o.alfa}'/></feComponentTransfer>`
      : `<feColorMatrix type='matrix' values='0 0 0 0 ${c} 0 0 0 0 ${c} 0 0 0 0 ${c} ${alfa}'/>`) +
    `</filter>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${lado}' height='${lado}'>${filtro}<rect width='100%' height='100%' filter='url(#g)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")`;
}

/** Camadas de uma textura (a primeira fica por cima). */
type Camada = { img: string; tam?: string; pos?: string };

function juntar(camadas: Camada[]): CssTextura {
  return {
    fundo: camadas.map((c) => c.img).join(', '),
    tamanho: camadas.map((c) => c.tam ?? 'auto').join(', '),
    posicao: camadas.map((c) => c.pos ?? '0 0').join(', '),
  };
}

/** A textura do estilo em CSS (`--textura-fundo`, `--textura-tamanho`, `--textura-posicao`). */
export function cssTextura(estilo: Pick<Estilo, 'tokens'>): CssTextura {
  const t = estilo.tokens.textura ?? 'nenhuma';
  const cores = estilo.tokens.cores;
  const extra = (nome: string, reserva: string) => (cores[nome] ? cor(nome, cores[nome]!) : reserva);
  const texto = cor('texto', '#16161A');
  switch (t) {
    case 'nenhuma':
    case 'grao-sutil':
      return NADA;
    case 'grade-sutil':
      // A mesma grade do V03 (layout.ts e colagem.ts a desenhavam com estes valores).
      return juntar([
        { img: `linear-gradient(${mix('var(--cor-texto, #16161A)', 7)} 1px, transparent 1px)`, tam: '54px 54px', pos: '-1px -1px' },
        { img: `linear-gradient(90deg, ${mix('var(--cor-texto, #16161A)', 7)} 1px, transparent 1px)`, tam: '54px 54px', pos: '-1px -1px' },
      ]);
    case 'prancheta':
      // Cinza-claro com a luz de uma janela: faixas diagonais suaves de sombra (persiana) e um clarão no alto.
      return juntar([
        { img: svgGrao({ semente: 11, frequencia: 0.9, alfa: 0.05, tom: 'preto' }) },
        { img: `radial-gradient(120% 60% at 18% 4%, rgba(255, 255, 255, 0.32), transparent 62%)` },
        {
          img: `repeating-linear-gradient(122deg, transparent 0px, transparent 150px, rgba(0, 0, 0, 0.055) 230px, rgba(0, 0, 0, 0.075) 290px, rgba(0, 0, 0, 0.055) 340px, transparent 420px, transparent 520px)`,
        },
      ]);
    case 'papel-ecg': {
      // Papel milimetrado de eletrocardiograma: quadrado grande de 5 mm (60 px) e pequeno de 1 mm (12 px).
      const grossa = extra('grade_ecg', mix(cor('alerta', '#D64545'), 34));
      const fina = cores.grade_ecg ? mix(cor('grade_ecg', cores.grade_ecg), 45) : mix(cor('alerta', '#D64545'), 15);
      return juntar([
        { img: `linear-gradient(${grossa} 2px, transparent 2px)`, tam: '60px 60px', pos: '-1px -1px' },
        { img: `linear-gradient(90deg, ${grossa} 2px, transparent 2px)`, tam: '60px 60px', pos: '-1px -1px' },
        { img: `linear-gradient(${fina} 1px, transparent 1px)`, tam: '12px 12px', pos: '-1px -1px' },
        { img: `linear-gradient(90deg, ${fina} 1px, transparent 1px)`, tam: '12px 12px', pos: '-1px -1px' },
      ]);
    }
    case 'papel-oficio':
      // Papel de processo: fibra, um leve amarelado nas bordas e os dois furos de grampo à esquerda.
      return juntar([
        { img: svgGrao({ semente: 23, frequencia: 0.55, alfa: 0.06, tom: 'preto' }) },
        { img: `radial-gradient(circle at 74px 240px, rgba(0, 0, 0, 0.22) 0 9px, rgba(0, 0, 0, 0.06) 11px, transparent 13px)` },
        { img: `radial-gradient(circle at 74px 400px, rgba(0, 0, 0, 0.22) 0 9px, rgba(0, 0, 0, 0.06) 11px, transparent 13px)` },
        { img: `radial-gradient(140% 90% at 50% 45%, transparent 55%, rgba(120, 90, 30, 0.10) 100%)` },
      ]);
    case 'led-escuro':
      // Painel de LED apagado: grade de pontos na cor de acento, bem fraca, e as bordas mais escuras.
      return juntar([
        { img: `radial-gradient(130% 80% at 50% 50%, transparent 50%, rgba(0, 0, 0, 0.5) 100%)` },
        { img: `radial-gradient(circle, ${mix(cor('acento', '#FFB000'), 10)} 0 2.4px, transparent 3px)`, tam: '12px 12px', pos: '0 0' },
      ]);
    case 'papel-pautado': {
      // Caderno: pauta a cada 48 px, margem vermelha à esquerda, uma mancha suave (molho, café) e fibra.
      const pauta = extra('pauta', mix(cor('acento_2', '#4F7942'), 26));
      const margem = extra('margem', mix(cor('alerta', '#C0392B'), 45));
      const mancha = extra('manteiga', mix(cor('acento', '#E4572E'), 30));
      return juntar([
        { img: svgGrao({ semente: 31, frequencia: 0.7, alfa: 0.05, tom: 'preto' }) },
        { img: `radial-gradient(22% 9% at 84% 13%, ${mix(mancha, 26)}, transparent 70%)` },
        { img: `linear-gradient(90deg, transparent 56px, ${margem} 56px, ${margem} 59px, transparent 59px)` },
        { img: `repeating-linear-gradient(180deg, transparent 0px, transparent 46px, ${pauta} 46px, ${pauta} 48px)`, pos: '0 30px' },
      ]);
    }
    case 'piso-emborrachado':
      // Piso de academia: grânulos claros esparsos sobre o preto e um leve degradê vertical.
      return juntar([
        { img: svgGrao({ semente: 41, frequencia: 1.4, alfa: 0.35, tom: 'branco', pontos: true, lado: 256 }) },
        { img: svgGrao({ semente: 43, frequencia: 0.6, alfa: 0.08, tom: 'branco', lado: 256 }) },
        { img: `linear-gradient(180deg, rgba(255, 255, 255, 0.04), transparent 40%, rgba(0, 0, 0, 0.25))` },
      ]);
    case 'papel-manteiga':
      // Papel vegetal sobre a prancha: grade de construção apagada, duas linhas guia e fibra.
      return juntar([
        { img: svgGrao({ semente: 53, frequencia: 0.6, alfa: 0.04, tom: 'preto' }) },
        { img: `linear-gradient(33deg, transparent calc(50% - 1px), ${mix(texto, 7)} 50%, transparent calc(50% + 1px))` },
        { img: `linear-gradient(${mix(texto, 5)} 1px, transparent 1px)`, tam: '96px 96px', pos: '-1px -1px' },
        { img: `linear-gradient(90deg, ${mix(texto, 5)} 1px, transparent 1px)`, tam: '96px 96px', pos: '-1px -1px' },
        { img: `radial-gradient(120% 70% at 50% 30%, rgba(255, 255, 255, 0.28), transparent 70%)` },
      ]);
    case 'quadro-giz':
      // Lousa: pó de giz, marcas de apagador (manchas claras alongadas) e as bordas mais escuras.
      return juntar([
        { img: svgGrao({ semente: 61, frequencia: 1.2, alfa: 0.18, tom: 'branco', pontos: true, lado: 288 }) },
        { img: svgGrao({ semente: 67, frequencia: 0.35, alfa: 0.06, tom: 'branco', lado: 288 }) },
        { img: `radial-gradient(38% 6% at 30% 28%, ${mix(cor('texto', '#F2F0E6'), 7)}, transparent 75%)` },
        { img: `radial-gradient(42% 7% at 66% 52%, ${mix(cor('texto', '#F2F0E6'), 6)}, transparent 75%)` },
        { img: `radial-gradient(34% 5% at 40% 74%, ${mix(cor('texto', '#F2F0E6'), 5)}, transparent 75%)` },
        { img: `radial-gradient(140% 90% at 50% 50%, transparent 55%, rgba(0, 0, 0, 0.32) 100%)` },
      ]);
    case 'linho':
      // Trama de tecido cru: fios finos nas duas direções, com variação leve.
      return juntar([
        { img: svgGrao({ semente: 71, frequencia: 0.5, alfa: 0.035, tom: 'preto' }) },
        { img: `repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.028) 0px, rgba(0, 0, 0, 0.028) 1px, transparent 1px, transparent 4px)` },
        { img: `repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.07) 0px, rgba(255, 255, 255, 0.07) 1px, transparent 1px, transparent 5px)` },
      ]);
  }
}

/** Declaração CSS para pintar a textura num elemento de tela cheia (vazia se a textura não pinta). */
export function declaracaoTextura(textura: string | undefined | null): string {
  if (!pintaTextura(textura)) return '';
  return ' background-image: var(--textura-fundo, none); background-size: var(--textura-tamanho, auto); background-position: var(--textura-posicao, 0 0);';
}

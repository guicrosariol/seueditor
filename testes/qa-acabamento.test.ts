// Correção visual dos 14 estilos: as regras do QA de acabamento (qa-acabamento.ts) em casos
// sintéticos (o que a vitrine mostrou ao dono) e as sombras de todos os estilos da base. A conta da
// faixa livre do rosto (composicao.ts) e o equilíbrio das linhas da legenda (legenda.ts) também.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ALTURA_FORA_DO_ROSTO, minimoReforco, zonaForaDoRosto, zonaPx } from '../pacote/scripts/composicao.ts';
import { carregarEstilo, listarEstilos } from '../pacote/scripts/estilo.ts';
import { equilibrarLinhas } from '../pacote/scripts/legenda.ts';
import {
  analisarContrasteTexto,
  analisarLegendaSolta,
  analisarRostoCredencial,
  analisarSombrasEstilo,
  analisarTamanhoTexto,
  analisarTextoForaDaCaixa,
  analisarTextoNoTopo,
  camadasSombra,
  type TextoMedido,
} from '../pacote/scripts/qa-acabamento.ts';
import type { MedicaoVisual, Safe } from '../pacote/scripts/qa.ts';
import type { Zonas } from '../pacote/scripts/rastreamento.ts';

const FPS = 30;
const SAFE: Safe = { topo: 240, base: 440, esquerda: 64, direita: 150 };

function texto(p: Partial<TextoMedido> & { q: number }): TextoMedido {
  return {
    instancia: 'b01',
    bloco: 'gancho-cinetico',
    texto: 'TEXTO',
    x: 200,
    y: 400,
    w: 300,
    h: 100,
    px: 80,
    cor: '#ffffff',
    contornoPx: 0,
    corContorno: null,
    sombra: null,
    opacidade: 1,
    fundos: [{ tipo: 'cor', cor: '#000000' }],
    ...p,
  };
}
const quadros = (n: number, f: (q: number) => Partial<TextoMedido>) => Array.from({ length: n }, (_, q) => texto({ q, ...f(q) }));
const falhas = <T extends { estado: string }>(itens: T[]) => itens.filter((i) => i.estado === 'falha');

// Rosto na metade de baixo do quadro (como no vídeo da vitrine): zona do rosto de 776 a 1569 px.
const ZONAS: Zonas = {
  rosto: { x: 0.19, y: 0.404, w: 0.5, h: 0.413 },
  olhos: { x: 0.26, y: 0.54, w: 0.35, h: 0.08 },
  boca: { x: 0.36, y: 0.67, w: 0.21, h: 0.085 },
};

describe('QA de acabamento: credencial no rosto', () => {
  const medicao = (y: number): MedicaoVisual => ({
    quadros: [0, 3, 6].map((q) => ({ q, camera: null, caixas: [{ instancia: 'b05', bloco: 'assinatura-profissional', papel: 'card', x: 150, y, w: 500, h: 110, opacidade: 1 }] })),
    passo: 3,
    instancias: [],
    avisosBlocos: [],
    tokens: {},
    erros: [],
    tempoS: 0,
  });
  it('o aviso na testa falha (a regra `rosto` só via olhos e boca)', () => {
    // Na testa: acima dos olhos (1037 px), dentro da zona do rosto.
    const r = falhas(analisarRostoCredencial(medicao(860), FPS, () => ZONAS));
    assert.equal(r.length, 1);
    assert.equal(r[0]!.regra, 'rosto-credencial');
  });
  it('a credencial no topo da safe area passa', () => {
    assert.equal(falhas(analisarRostoCredencial(medicao(300), FPS, () => ZONAS)).length, 0);
  });
  it('na troca de layout (o rosto passa pela área livre enquanto o bloco entra) não conta', () => {
    assert.equal(falhas(analisarRostoCredencial(medicao(860), FPS, () => ZONAS, undefined, () => true)).length, 0);
    assert.equal(falhas(analisarRostoCredencial(medicao(860), FPS, () => ZONAS, undefined, (q) => q < 3)).length, 1);
  });
});

describe('Faixa livre do rosto (credencial, aviso e carimbo)', () => {
  const tk = new Map<string, string>();
  const zona = zonaPx('acima-da-legenda', tk)!;
  it('a zona que cruza o rosto vai para o topo da safe area quando não cabe abaixo do queixo', () => {
    const rosto = { x: 205, y: 776, w: 540, h: 793 };
    const z = zonaForaDoRosto(zona, rosto, tk, ALTURA_FORA_DO_ROSTO['assinatura-profissional']!);
    assert.equal(z.y, 240);
    assert.ok(z.y + z.h <= rosto.y - 24, 'fica acima da cabeça, com folga');
  });
  it('com espaço abaixo do queixo, o bloco vai para o pé da safe area', () => {
    const rosto = { x: 300, y: 400, w: 400, h: 500 };
    const z = zonaForaDoRosto({ x: 100, y: 600, w: 700, h: 300 }, rosto, tk, 150);
    assert.equal(z.y + z.h, 1920 - 440);
    assert.ok(z.y >= rosto.y + rosto.h + 24);
  });
  it('a zona que não cruza o rosto fica como está; sem rosto também', () => {
    const longe = { x: 100, y: 1300, w: 300, h: 100 };
    assert.deepEqual(zonaForaDoRosto(longe, { x: 500, y: 300, w: 200, h: 300 }, tk, 150), longe);
    assert.deepEqual(zonaForaDoRosto(longe, null, tk, 150), longe);
  });
});

describe('QA de acabamento: texto no topo', () => {
  it('a sobra da animação acima da safe conta (amostra de vários quadros)', () => {
    const t = quadros(6, (q) => ({ y: q < 3 ? 180 : 260 }));
    const r = falhas(analisarTextoNoTopo(t, FPS, SAFE));
    assert.equal(r.length, 1);
    assert.match(r[0]!.mensagem, /60 px acima/);
  });
  it('mede a tinta das letras, não a ascendente da fonte', () => {
    const t = quadros(6, () => ({ y: 228, yTinta: 252 }));
    assert.equal(falhas(analisarTextoNoTopo(t, FPS, SAFE)).length, 0);
  });
  it('dentro da safe passa', () => {
    assert.equal(falhas(analisarTextoNoTopo(quadros(6, () => ({ y: 300 })), FPS, SAFE)).length, 0);
  });
});

describe('QA de acabamento: texto fora da própria caixa (correção visual 2)', () => {
  const card = { papel: 'card', x: 150, y: 600, w: 500, h: 300 };
  it('o número que passa da borda do card falha (o "R$ 12.000" de antes)', () => {
    const t = quadros(3, () => ({ texto: 'R$ 12.000', bloco: 'card-numero', x: 190, y: 700, w: 473, caixaPai: card }));
    const r = falhas(analisarTextoForaDaCaixa(t, FPS));
    assert.equal(r.length, 1);
    assert.equal(r[0]!.regra, 'texto-fora-da-caixa');
    assert.match(r[0]!.mensagem, /13 px da própria caixa \(card, lado direita\)/);
  });
  it('dentro do card (ou até 2 px de tinta na borda) passa', () => {
    assert.equal(falhas(analisarTextoForaDaCaixa(quadros(3, () => ({ x: 200, y: 700, w: 400, caixaPai: card })), FPS)).length, 0);
    assert.equal(falhas(analisarTextoForaDaCaixa(quadros(3, () => ({ x: 200, y: 700, w: 452, caixaPai: card })), FPS)).length, 0);
  });
  it('mede a tinta embaixo (descendente), e o texto sem caixa própria não conta', () => {
    assert.equal(falhas(analisarTextoForaDaCaixa(quadros(3, () => ({ y: 780, h: 140, yTintaFim: 890, caixaPai: card })), FPS)).length, 0);
    assert.equal(falhas(analisarTextoForaDaCaixa(quadros(3, () => ({ x: 900, w: 400 })), FPS)).length, 0);
  });
});

describe('QA de acabamento: texto no topo numa transição (correção visual 2)', () => {
  const transicoes = new Set(['folha-passando']);
  it('o texto que atravessa a borda enquanto a camada passa não conta; parado acima da safe, conta', () => {
    const subindo = quadros(6, (q) => ({ bloco: 'folha-passando', y: 400 - q * 80 }));
    assert.equal(falhas(analisarTextoNoTopo(subindo, FPS, SAFE, transicoes)).length, 0);
    assert.equal(falhas(analisarTextoNoTopo(subindo, FPS, SAFE)).length, 1);
    const parado = quadros(6, () => ({ bloco: 'folha-passando', y: 150 }));
    assert.equal(falhas(analisarTextoNoTopo(parado, FPS, SAFE, transicoes)).length, 1);
  });
});

describe('QA de acabamento: tamanho efetivo', () => {
  it('linha de credencial a 26 px falha; a legenda precisa de 36 px', () => {
    const cred = quadros(4, () => ({ bloco: 'assinatura-profissional', instancia: 'b05', texto: 'CRM-SP 123456', px: 26 }));
    const leg = quadros(4, () => ({ bloco: 'legenda-palavra-ativa', instancia: 'legenda', texto: 'o', px: 32, frase: 'f001', linha: 0 }));
    const r = falhas(analisarTamanhoTexto([...cred, ...leg], FPS));
    assert.deepEqual(r.map((i) => i.instancia).sort(), ['b05', 'legenda']);
  });
  it('no tamanho mínimo passa', () => {
    assert.equal(falhas(analisarTamanhoTexto(quadros(4, () => ({ px: 30 })), FPS)).length, 0);
  });
});

describe('QA de acabamento: contraste sem sombra', () => {
  it('amarelo sobre creme (o número do card dos Autos) falha mesmo com sombra', () => {
    const t = quadros(4, () => ({ bloco: 'card-numero', texto: '68', cor: '#ffe45c', sombra: '0 1px 0 white', fundos: [{ tipo: 'cor', cor: '#f3eee2' }] }));
    const r = falhas(analisarContrasteTexto(t, FPS, null));
    assert.equal(r.length, 1);
    assert.ok(Number(r[0]!.medidas!.contraste) < 1.3);
  });
  it('na troca de layout o contraste não conta (o vídeo ainda anda para o lugar)', () => {
    const t = quadros(4, () => ({ bloco: 'card-numero', texto: '68', cor: '#ffe45c', fundos: [{ tipo: 'cor', cor: '#f3eee2' }] }));
    assert.equal(falhas(analisarContrasteTexto(t, FPS, null, () => true)).length, 0);
  });
  it('branco sobre parede clara do vídeo falha; sobre o vídeo escuro passa', () => {
    const claro = quadros(4, () => ({ fundos: [{ tipo: 'video' }] }));
    assert.equal(falhas(analisarContrasteTexto(claro, FPS, () => ({ p10: 170, p90: 215 }))).length, 1);
    assert.equal(falhas(analisarContrasteTexto(claro, FPS, () => ({ p10: 20, p90: 60 }))).length, 0);
  });
  it('a tarja escura translúcida conta como véu', () => {
    const t = quadros(4, () => ({ fundos: [{ tipo: 'video', veu: { cor: '#000000', a: 0.8 } }] }));
    assert.equal(falhas(analisarContrasteTexto(t, FPS, () => ({ p10: 170, p90: 215 }))).length, 0);
  });
  it('contorno grosso só ajuda se ele também se separa do fundo', () => {
    const base = { cor: '#ffffff', contornoPx: 6, fundos: [{ tipo: 'video' as const }] };
    const preto = quadros(4, () => ({ ...base, corContorno: '#000000' }));
    assert.equal(falhas(analisarContrasteTexto(preto, FPS, () => ({ p10: 170, p90: 215 }))).length, 0);
    // Contorno creme numa parede bege: não segura a letra marrom-clara.
    const creme = quadros(4, () => ({ ...base, cor: '#9a8a7a', corContorno: '#fff8ec' }));
    assert.equal(falhas(analisarContrasteTexto(creme, FPS, () => ({ p10: 200, p90: 230 }))).length, 1);
  });
});

describe('QA de acabamento: palavra solta da legenda', () => {
  const palavra = (q: number, texto: string, x: number, w: number, linha: number) =>
    texto === '' ? [] : [{ ...texto0, q, texto, x, w, linha, y: 900 + linha * 70 }];
  const texto0 = texto({ q: 0, bloco: 'legenda-palavra-ativa', instancia: 'legenda', frase: 'f001', px: 58, h: 66 });
  it('a escada que joga "fosse" para a borda (na mão) falha', () => {
    const t = [0, 1, 2].flatMap((q) => [...palavra(q, 'E', 120, 40, 0), ...palavra(q, 'se', 170, 60, 0), ...palavra(q, 'eu', 240, 60, 0), ...palavra(q, 'fosse', 760, 150, 1)]);
    const r = falhas(analisarLegendaSolta(t, FPS));
    assert.equal(r.length, 1);
    assert.equal(r[0]!.regra, 'legenda-palavra-solta');
  });
  it('a frase ainda se escrevendo (menos palavras que o máximo visível) não conta (correção visual 2)', () => {
    // Quadros 0-2: a datilografia ainda está em "E se eu" (sozinha na 1ª linha); no quadro 3 a frase inteira, junta.
    const t = [
      ...[0, 1, 2].flatMap((q) => [...palavra(q, 'E', 120, 40, 0), ...palavra(q, 'se', 170, 60, 0), ...palavra(q, 'eu', 240, 60, 0)]),
      ...[3].flatMap((q) => [...palavra(q, 'E', 420, 40, 0), ...palavra(q, 'se', 475, 60, 0), ...palavra(q, 'eu', 440, 60, 1), ...palavra(q, 'fosse', 515, 150, 1)]),
    ];
    assert.equal(falhas(analisarLegendaSolta(t, FPS)).length, 0);
  });
  it('as linhas juntas e centradas passam', () => {
    const t = [0, 1, 2].flatMap((q) => [...palavra(q, 'E', 420, 40, 0), ...palavra(q, 'se', 475, 60, 0), ...palavra(q, 'eu', 440, 60, 1), ...palavra(q, 'fosse', 515, 150, 1)]);
    assert.equal(falhas(analisarLegendaSolta(t, FPS)).length, 0);
  });
  it('a frase alinhada à esquerda (datilografia do Autos) é um bloco só, mesmo com linhas de larguras diferentes', () => {
    // "metros quadrados" (larga) e "e" (curta) começam no mesmo x: o centro difere muito, a margem não.
    const t = [0, 1, 2].flatMap((q) => [...palavra(q, 'metros', 120, 220, 0), ...palavra(q, 'quadrados', 360, 330, 0), ...palavra(q, 'e', 120, 40, 1)]);
    assert.equal(falhas(analisarLegendaSolta(t, FPS)).length, 0);
  });
});

describe('Equilíbrio das linhas da legenda', () => {
  const larg = (l: number[]) => l.length * 4;
  it('"E se eu / fosse" vira "E se / eu fosse"', () => {
    const f = equilibrarLinhas({ indices: [0, 1, 2, 3], linhas: [[0, 1, 2], [3]] }, larg, { maxCharsLinha: 16, maxPalavrasLinha: 3 });
    assert.deepEqual(f.linhas, [[0, 1], [2, 3]]);
  });
  it('linha de cima curta ou frase de uma linha não mudam', () => {
    assert.deepEqual(equilibrarLinhas({ indices: [0, 1, 2], linhas: [[0, 1], [2]] }, larg, { maxCharsLinha: 16, maxPalavrasLinha: 3 }).linhas, [[0, 1], [2]]);
    assert.deepEqual(equilibrarLinhas({ indices: [0, 1], linhas: [[0, 1]] }, larg, { maxCharsLinha: 16, maxPalavrasLinha: 3 }).linhas, [[0, 1]]);
  });
});

describe('Sombras dos estilos', () => {
  it('camadasSombra lê deslocamento, desfoque e alfa', () => {
    assert.deepEqual(camadasSombra('0 4px 0 rgba(0, 0, 0, 0.9), 0 8px 24px rgba(0, 0, 0, 0.55)'), [
      { x: 0, y: 4, blur: 0, alfa: 0.9 },
      { x: 0, y: 8, blur: 24, alfa: 0.55 },
    ]);
    assert.equal(camadasSombra('0 0 8px color-mix(in srgb, var(--cor-acento) 45%, transparent)')[0]!.alfa, 0.45);
  });
  it('o halo largo no texto falha', () => {
    const e = carregarEstilo('sessao').estilo;
    const r = falhas(analisarSombrasEstilo({ ...e, tokens: { ...e.tokens, sombras: { ...e.tokens.sombras, texto: '0 2px 4px rgba(0,0,0,.4), 0 8px 26px rgba(70, 40, 20, 0.5)' } } }));
    assert.equal(r.length, 1);
  });
  for (const { id } of listarEstilos().filter((x) => x.origem === 'base')) {
    it(`${id}: sombras curtas e nítidas`, () => {
      assert.deepEqual(falhas(analisarSombrasEstilo(carregarEstilo(id).estilo)), []);
    });
  }
});

describe('Reforço automático: mínimo por bloco', () => {
  it('só a palavra da ênfase sem apoio, com contorno, fica no mínimo antigo', () => {
    const creator = carregarEstilo('dinamico-creator').estilo.tokens;
    const sessao = carregarEstilo('sessao').estilo.tokens;
    assert.equal(minimoReforco(creator, 'enfase-palavra', { palavra: 'GRÁTIS' }), 1.5);
    assert.equal(minimoReforco(creator, 'enfase-palavra', { palavra: 'GRÁTIS', apoio: 'e quase ninguém usa' }), 3);
    assert.equal(minimoReforco(creator, 'gancho-cinetico', {}), 3);
    assert.equal(minimoReforco({ ...sessao, tipografia: { ...sessao.tipografia, contorno_titulo_px: 0 } }, 'enfase-palavra', {}), 3);
  });
});

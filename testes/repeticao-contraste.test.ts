// Correções do T24 (segunda rodada): (1) a legenda some enquanto um bloco de texto
// repete a fala; (2) contraste dos blocos de texto sem fundo próprio (reforço
// automático no compor e a regra `contraste-blocos` do QA). Tudo puro, com fundos sintéticos.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { blocosTextoDoPlano, decidirReforco, TEXTO_DO_BLOCO } from '../pacote/scripts/composicao.ts';
import { carregarEstilo, variaveisCss } from '../pacote/scripts/estilo.ts';
import { blocosQueRepetem, configDoEstilo, normalizarPalavra, palavrasSignificativas, planejarLegenda, type PalavraLegenda } from '../pacote/scripts/legenda.ts';
import { analisarContrasteBlocos, cinzaDeHex, corHex, LIMIARES_QA, luminanciaComVeu, luminanciaHex, percentilCinza, type AmostraContrasteBloco } from '../pacote/scripts/qa.ts';

const cfg = configDoEstilo(carregarEstilo('dinamico-creator').estilo);

/** Palavras faladas em sequência a partir de `t0`, 0,3 s cada, sem pausa. */
function fala(texto: string, t0 = 0, dur = 0.3): PalavraLegenda[] {
  return texto.split(' ').map((w, i) => ({ texto: w, inicio: +(t0 + i * dur).toFixed(3), fim: +(t0 + (i + 1) * dur).toFixed(3) }));
}

describe('legenda: bloco de texto que repete a fala', () => {
  it('normaliza acento, caixa e pontuação, e ignora palavras vazias', () => {
    assert.equal(normalizarPalavra('Apê,'), 'ape');
    assert.equal(normalizarPalavra('2.0'), '20');
    assert.equal(normalizarPalavra('M²'), 'm2');
    assert.deepEqual(palavrasSignificativas('A PAREDE'), ['parede']);
    assert.deepEqual(palavrasSignificativas('O CONTEÚDO 2.0 VAI TOMAR SUA TELA'), ['conteudo', '20', 'tomar', 'tela']);
  });

  it('"SKILLS" na tela com "algumas skills que te ajudam" na fala: repete', () => {
    const p = fala('Hoje eu vou mostrar algumas skills que te ajudam a editar.', 4);
    const r = blocosQueRepetem(p, [{ id: 'e02', inicio: 5.2, fim: 7.4, texto: 'SKILLS' }]);
    assert.equal(r.length, 1);
    assert.equal(r[0]!.modo, 'janela');
    assert.deepEqual(r[0]!.palavras, ['skills']);
  });

  it('bloco que não repete (texto fora da fala) não esconde; "manter" nunca esconde; "ocultar" esconde', () => {
    const p = fala('a obra toda saiu por sessenta e oito mil reais', 10);
    assert.equal(blocosQueRepetem(p, [{ id: 'card', inicio: 10, fim: 12, texto: null }]).length, 0);
    assert.equal(blocosQueRepetem(p, [{ id: 'x', inicio: 10, fim: 12, texto: 'DE GRAÇA' }]).length, 0);
    assert.equal(blocosQueRepetem(p, [{ id: 'x', inicio: 10, fim: 12, texto: 'OBRA', modo: 'manter' }]).length, 0);
    const r = blocosQueRepetem(p, [{ id: 'card', inicio: 10, fim: 12, texto: null, modo: 'ocultar' }]);
    assert.equal(r.length, 1);
    assert.equal(r[0]!.motivo, 'plano');
  });

  it('a palavra repetida fora do tempo do bloco não conta', () => {
    const p = [...fala('luz natural na cozinha', 0), ...fala('e depois veio o piso', 6)];
    assert.equal(blocosQueRepetem(p, [{ id: 'e', inicio: 6, fim: 8, texto: 'LUZ NATURAL' }]).length, 0);
  });

  it('planejarLegenda: as frases do trecho do bloco somem e a legenda volta quando ele sai', () => {
    const palavras = [
      ...fala('Só isso já trouxe', 9),
      ...fala('luz natural para a cozinha.', 10.4),
      ...fala('Que antes não tinha nenhuma janela.', 12.3),
      ...fala('Aí vieram três decisões.', 15),
    ];
    const sem = planejarLegenda({ palavras, duracaoS: 18, config: cfg });
    const com = planejarLegenda({ palavras, duracaoS: 18, config: cfg, blocosTexto: [{ id: 'e04-luz', inicio: 10.4, fim: 12.6, texto: 'LUZ NATURAL' }] });
    const textos = (pl: typeof sem) => pl.frases.map((f) => f.palavras.map((w) => w.exibido).join(' ').toLowerCase());
    assert.ok(textos(sem).some((t) => t.includes('natural')));
    assert.ok(!textos(com).some((t) => t.includes('luz') || t.includes('natural')), textos(com).join(' | '));
    // Nenhuma frase visível dentro do bloco e a legenda volta depois.
    for (const f of com.frases) assert.ok(f.quadroFim <= Math.round(10.4 * 30) || f.quadroInicio >= Math.round(12.6 * 30), `${f.id} ${f.inicio}-${f.fim}`);
    assert.ok(com.frases.some((f) => f.inicio >= 12.6));
    assert.equal(com.ocultas?.[0]?.evento, 'e04-luz');
    assert.ok((com.ocultas?.[0]?.frases ?? 0) >= 1);
    // Os índices das palavras visíveis continuam os da transcrição (a sincronia do QA usa).
    for (const f of com.frases) for (const w of f.palavras) assert.equal(palavras[w.indice]!.texto, w.texto);
  });

  it('a frase que atravessa o bloco volta com o resto das palavras quando ele sai', () => {
    // "O conteúdo 2.0 vai aparecer cada vez mais" com o gancho de 0 a 1,2 s.
    const palavras = fala('O conteúdo 2.0 vai aparecer cada vez mais', 0);
    const pl = planejarLegenda({ palavras, duracaoS: 4, config: cfg, blocosTexto: [{ id: 'g', inicio: 0, fim: 1.2, texto: 'O CONTEÚDO 2.0 VAI TOMAR SUA TELA' }] });
    const visiveis = pl.frases.flatMap((f) => f.palavras.map((w) => w.texto));
    assert.deepEqual(visiveis, ['aparecer', 'cada', 'vez', 'mais']);
    assert.equal(pl.frases[0]!.quadroInicio, 36);
  });

  it('sobra curta antes do bloco não pisca na tela', () => {
    // "algumas" (5,0–5,3 s) sobraria sozinha por 0,2 s antes de "SKILLS" (5,2 s).
    const palavras = [...fala('por isso você tem que usar', 2, 0.4), { texto: 'algumas', inicio: 5.0, fim: 5.3 }, { texto: 'skills', inicio: 5.3, fim: 5.9 }, ...fala('que te ajudam', 5.9)];
    const pl = planejarLegenda({ palavras, duracaoS: 9, config: cfg, blocosTexto: [{ id: 's', inicio: 5.2, fim: 7.4, texto: 'SKILLS' }] });
    const visiveis = pl.frases.flatMap((f) => f.palavras.map((w) => w.texto));
    assert.ok(!visiveis.includes('algumas'), visiveis.join(' '));
    assert.ok(!visiveis.includes('skills'));
    for (const f of pl.frases) assert.ok(f.quadroFim - f.quadroInicio >= 21 || f.quadroFim === pl.quadros, `${f.id}`);
  });

  it('bloco bem mais longo que a palavra: somem só as frases com as palavras repetidas', () => {
    const palavras = [...fala('Hoje vou falar de tempo.', 0), ...fala('Isso muda tudo no seu dia a dia.', 2), ...fala('E ninguém fala disso.', 4.5)];
    const r = blocosQueRepetem(palavras, [{ id: 'g', inicio: 1, fim: 5, texto: 'TEMPO' }]);
    assert.equal(r[0]!.modo, 'frases');
    const pl = planejarLegenda({ palavras, duracaoS: 7, config: cfg, blocosTexto: [{ id: 'g', inicio: 1, fim: 5, texto: 'TEMPO' }] });
    const textos = pl.frases.map((f) => f.palavras.map((w) => w.exibido).join(' ').toLowerCase());
    assert.ok(!textos.some((t) => t.includes('tempo')));
    assert.ok(textos.some((t) => t.includes('muda')), textos.join(' | '));
  });

  it('blocosTextoDoPlano: só os blocos de texto (e os eventos com legenda forçada)', () => {
    const ev = (id: string, bloco: string, parametros: Record<string, unknown>, legenda?: 'auto' | 'manter' | 'ocultar') => ({ id, bloco, quadros: [30, 90] as [number, number], parametros, ...(legenda ? { legenda } : {}) });
    const b = blocosTextoDoPlano([
      ev('a', 'enfase-palavra', { palavra: 'A PAREDE' }),
      ev('b', 'card-numero', { valor: 68 }),
      ev('c', 'lista-progressiva', { titulo: 'X' }, 'ocultar'),
      ev('d', 'gancho-cinetico', { texto: 'OI' }, 'manter'),
    ]);
    assert.deepEqual(b.map((x) => [x.id, x.texto, x.modo]), [['a', 'A PAREDE', 'auto'], ['c', null, 'ocultar'], ['d', 'OI', 'manter']]);
    assert.deepEqual(Object.keys(TEXTO_DO_BLOCO).sort(), ['enfase-palavra', 'gancho-cinetico', 'texto-atras-pessoa']);
  });
});

describe('contraste dos blocos de texto sem fundo próprio', () => {
  const W = 270;
  const H = 480;
  const fundo = (v: number) => new Uint8Array(W * H).fill(v);
  const caixa = { x: 100, y: 1100, w: 800, h: 300 };
  const branco = luminanciaHex('#FFFFFF');
  const veuCinza = cinzaDeHex('#0A0A0F');

  it('auxiliares: cor do CSS, cinza da cor, véu', () => {
    assert.equal(corHex('rgb(255, 225, 77)'), '#ffe14d');
    assert.equal(corHex('#FFF'), '#FFFFFF');
    assert.ok(veuCinza < 20);
    assert.equal(percentilCinza(fundo(240), W, H, caixa), 240);
    assert.ok(luminanciaComVeu(240, 0.62, veuCinza) < luminanciaComVeu(240, 0, veuCinza) / 3);
  });

  it('decidirReforco: camiseta branca liga a tarja; fundo escuro não', () => {
    const claro = decidirReforco([fundo(245)], { largura: W, altura: H }, caixa, { luminanciaTexto: branco, veu: 0, cinzaVeu: veuCinza });
    assert.equal(claro.fundo, 'tarja');
    assert.ok(claro.contraste! < LIMIARES_QA.contrasteMinBlocoTexto);
    const escuro = decidirReforco([fundo(60)], { largura: W, altura: H }, caixa, { luminanciaTexto: branco, veu: 0, cinzaVeu: veuCinza });
    assert.equal(escuro.fundo, 'nenhum');
    // O véu próprio do texto atrás da pessoa já basta numa parede clara.
    const comVeu = decidirReforco([fundo(230)], { largura: W, altura: H }, caixa, { luminanciaTexto: branco, veu: 0.435, cinzaVeu: veuCinza });
    assert.equal(comVeu.fundo, 'nenhum');
  });

  const amostra = (v: number, veu: number, instancia = 'e02-parede'): AmostraContrasteBloco => ({
    instancia, bloco: 'enfase-palavra', papel: 'texto', inicio: 4.3, fim: 6.8, t: 5, caixa, veu,
    luminanciaFundo: luminanciaComVeu(v, veu, veuCinza), luminanciaTexto: branco,
  });

  it('QA reprova texto branco sem reforço sobre fundo branco (negativo)', () => {
    const itens = analisarContrasteBlocos([amostra(245, 0), amostra(120, 0)]);
    assert.equal(itens.length, 1);
    const f = itens[0]!;
    assert.equal(f.regra, 'contraste-blocos');
    assert.equal(f.estado, 'falha');
    assert.equal(f.camada, 'plano');
    assert.equal(f.instancia, 'e02-parede');
    assert.ok(Number(f.medidas?.contraste) < LIMIARES_QA.contrasteMinBlocoTexto);
    assert.match(f.dica ?? '', /fundo/);
  });

  it('QA aprova o mesmo fundo com a tarja do estilo (0,7) e quando não há bloco', () => {
    const op = Number(variaveisCss(carregarEstilo('dinamico-creator').estilo).find((x) => x.nome === '--reforco-texto-opacidade')!.valor);
    assert.equal(op, 0.7);
    const ok = analisarContrasteBlocos([amostra(245, op)]);
    assert.equal(ok.length, 1);
    assert.equal(ok[0]!.estado, 'ok');
    assert.equal(analisarContrasteBlocos([])[0]!.estado, 'ok');
  });

  it('catálogo: os 3 blocos de texto têm o parâmetro fundo (auto por padrão)', () => {
    const cat = lerCatalogoMotion();
    for (const id of Object.keys(TEXTO_DO_BLOCO)) {
      const p = cat.blocos.find((b) => b.id === id)!.parametros.fundo!;
      assert.equal(p.padrao, 'auto');
      assert.deepEqual(p.opcoes, ['auto', 'nenhum', 'tarja']);
    }
  });
});

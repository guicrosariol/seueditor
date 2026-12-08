// V22 — Estilo Diário de Cinema: o que dá para testar sem render (tokens, legenda, campos do contrato
// que o estilo liga, QA, tomadas e catálogo). Os blocos no Chrome estão em blocos.test.ts.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { carregarEstilo, listarEstilos, validarEstilo } from '../pacote/scripts/estilo.ts';
import { LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { configDoEstilo, papeisComposicao, planejarLegenda, type PalavraLegenda } from '../pacote/scripts/legenda.ts';
import { ARCO_BAIXO_DB, ganhoArcoDb, looksDoArco, viradaDoArco, type TrechoArcoResolvido } from '../pacote/scripts/arco.ts';
import { animDeriva, escalaFinalDeriva, planosDaEdicao } from '../pacote/scripts/deriva.ts';
import { ganhoAmbienciaDb, pedidosAmbiencia, rampasAmbiencia, rmsDbfs } from '../pacote/scripts/ambiencia-broll.ts';
import { analisarDiarioDeCinema, palavraCortada } from '../pacote/scripts/qa-diario-de-cinema.ts';
import { brollPorFrase, duracaoBroll, tabelaBroll } from '../pacote/scripts/tomadas-broll.ts';
import { analisarRoteiro } from '../pacote/scripts/tomadas.ts';
import { sugerirEstilo } from '../pacote/scripts/escolha-estilo.ts';
import { analisarDensidade, eventosDensidade, metaDensidade } from '../pacote/scripts/densidade.ts';

const ID = 'diario-de-cinema';
const ESTILOS_BASE = ['editorial', 'tech-mono', 'pop-cor', 'dinamico-creator'];
const { estilo } = carregarEstilo(ID);

describe('V22: diario-de-cinema.json', () => {
  it('valida, com Nunito, Great Vibes e Barlow Condensed (OFL) e as cores do ticket', () => {
    assert.deepEqual(validarEstilo(estilo), []);
    assert.equal(estilo.tokens.fontes.display.familia, 'Nunito');
    assert.equal(estilo.tokens.fontes.manuscrita?.familia, 'Great Vibes');
    assert.equal(estilo.tokens.fontes.extra?.familia, 'Barlow Condensed');
    for (const f of ['Nunito', 'Great Vibes', 'Barlow Condensed']) assert.equal(LICENCAS_CONHECIDAS[f], 'OFL-1.1', f);
    assert.equal(estilo.tokens.cores.texto, '#FFFFFF');
    assert.equal(estilo.tokens.cores.acento, '#FFFFFF');
    assert.equal(estilo.tokens.cores.acento_2, '#C9B8FF');
    assert.equal(estilo.tokens.textura, 'grao-sutil');
    assert.equal(estilo.camera_e_legenda.layout_padrao, 'tela-cheia');
    assert.deepEqual(estilo.camera_e_legenda.looks?.sugeridos, ['moody', 'frio', 'pb']);
    assert.deepEqual(estilo.movimento.punch_in, { escala: 1.04, duracao_ms: 6000, modo: 'deriva' });
    assert.deepEqual(estilo.movimento.ritmo.intervalo_corte_s, [1.2, 3.5]);
    assert.equal(estilo.som.sfx.intensidade, 'sutil');
    assert.equal(estilo.gravacao?.broll_por_frase, true);
  });
  it('legenda composicao (correção visual): ligação 47 px (0,55 da chave), normal 52, chave 86, emoção 83 (manuscrita), virada 83 (condensada, caixa alta)', () => {
    const p = papeisComposicao(estilo);
    const px = (k: keyof typeof p) => Math.round((52 * p[k].tamanhoPct) / 100);
    assert.deepEqual([px('ligacao'), px('normal'), px('chave'), px('emocao'), px('virada')], [47, 52, 86, 83, 83]);
    assert.equal(p.emocao.fonte, 'var(--fonte-manuscrita)');
    assert.equal(p.virada.fonte, 'var(--fonte-extra)');
    assert.equal(p.virada.caixa, 'alta');
    const cfg = configDoEstilo(estilo, 30);
    assert.equal(cfg.tipo, 'composicao');
    assert.equal(cfg.entrada, 'acender');
    assert.equal(cfg.ancora, 'peito');
    assert.equal(cfg.saidaMs, 120);
  });
  it('os 4 estilos-base não ganham fade de saída, deriva nem âncora por trecho', () => {
    for (const id of ESTILOS_BASE) {
      const e = carregarEstilo(id).estilo;
      const cfg = configDoEstilo(e, 30);
      assert.equal(cfg.saidaMs, undefined, id);
      assert.equal(cfg.trechosAncora, undefined, id);
      assert.notEqual(e.movimento.punch_in.modo, 'deriva', id);
    }
  });
  it('sugerido para jornada pessoal e vlog', () => {
    const estilos = listarEstilos().map(({ id }) => { const e = carregarEstilo(id).estilo; return { id, nome: e.nome, nichos: e.nichos ?? [] }; });
    const r = sugerirEstilo({ roteiro: 'um dia na vida: minha jornada de mudança de carreira, bastidores e superação', nichoPerfil: 'vlog', estilos });
    assert.equal(r[0]?.id, ID, JSON.stringify(r));
  });
});

describe('V22: âncora da legenda por trecho (peito, arco, cenário, topo)', () => {
  const palavras: PalavraLegenda[] = [];
  for (const base of [0, 3, 6, 9]) ['a', 'jornada', 'é', 'longa'].forEach((w, k) => palavras.push({ texto: w, inicio: base + 0.1 + k * 0.3, fim: base + 0.35 + k * 0.3 }));
  const cfg = configDoEstilo(estilo, 30);
  cfg.trechosAncora = [
    { q0: 0, q1: 90, ancora: 'peito' },
    { q0: 90, q1: 180, ancora: 'arco-cabeca' },
    { q0: 180, q1: 270, ancora: 'cenario', cantos: '8 8, 92 6, 92 24, 8 26' },
    { q0: 270, q1: 360, ancora: 'topo' },
  ];
  const plano = planejarLegenda({ palavras, duracaoS: 12, config: cfg });
  it('cada frase leva a âncora do trecho em que começa, e a do cenário leva os cantos', () => {
    assert.deepEqual(plano.frases.map((f) => f.ancora), ['peito', 'arco-cabeca', 'cenario', 'topo']);
    assert.equal(plano.frases[2]!.cantos, '8 8, 92 6, 92 24, 8 26');
    assert.equal(plano.frases[0]!.cantos, undefined);
    assert.equal(plano.saidaMs, 120);
  });
  it('a frase do cenário fica sobre a superfície e a do topo no alto da safe area', () => {
    const cen = plano.frases[2]!.caixa;
    assert.ok(cen.y + cen.h / 2 < 0.3 * 1920, JSON.stringify(cen));
    assert.ok(plano.frases[3]!.caixa.y <= 240 + 60, JSON.stringify(plano.frases[3]!.caixa));
  });
  it('a borda de um trecho quebra a frase', () => {
    const corrida: PalavraLegenda[] = ['uma', 'frase', 'que', 'cruza'].map((w, k) => ({ texto: w, inicio: 2.4 + k * 0.25, fim: 2.6 + k * 0.25 }));
    const p = planejarLegenda({ palavras: corrida, duracaoS: 12, config: cfg });
    assert.ok(p.frases.length >= 2);
    assert.ok(p.frases.every((f) => f.quadroInicio >= 90 || f.quadroFim <= 90));
  });
});

describe('V22: plano (decupagem.json) — legenda.trechos, arco e ambiência ligados', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-v22-'));
  after(() => rmSync(tmp, { recursive: true, force: true }));
  mkdirSync(join(tmp, 'extras'), { recursive: true });
  writeFileSync(join(tmp, 'extras', 'v1.mp4'), '');
  const catalogo = lerCatalogoMotion();
  const validar = (plano: Record<string, unknown>, duracaoS = 60) =>
    validarDecupagem({ versao: 1, estilo: ID, eventos: [], ...plano } as unknown as Decupagem, { catalogo, duracaoS, pastaProjeto: tmp });
  it('legenda.trechos: cenário exige 4 cantos convexos; cantos só no cenário; sem sobreposição', () => {
    const ok = validar({ legenda: { trechos: [{ inicio: 1, fim: 4, ancora: 'cenario', cantos: '10 60, 90 60, 98 80, 2 80' }, { inicio: 4, fim: 6, ancora: 'topo' }] } });
    assert.deepEqual(ok.problemas, []);
    assert.deepEqual(ok.plano!.legendaTrechos, [{ quadros: [30, 120], ancora: 'cenario', cantos: '10 60, 90 60, 98 80, 2 80' }, { quadros: [120, 180], ancora: 'topo' }]);
    assert.match(validar({ legenda: { trechos: [{ inicio: 1, fim: 4, ancora: 'cenario' }] } }).problemas.map((p) => p.mensagem).join(' '), /4 cantos/);
    assert.match(validar({ legenda: { trechos: [{ inicio: 1, fim: 4, ancora: 'cenario', cantos: '10 60, 98 80, 90 60, 2 80' }] } }).problemas.map((p) => p.mensagem).join(' '), /4 cantos/);
    assert.match(validar({ legenda: { trechos: [{ inicio: 1, fim: 4, ancora: 'topo', cantos: '10 60, 90 60, 98 80, 2 80' }] } }).problemas.map((p) => p.mensagem).join(' '), /só vale com a âncora/);
    assert.match(validar({ legenda: { trechos: [{ inicio: 1, fim: 4, ancora: 'topo' }, { inicio: 3, fim: 6, ancora: 'peito' }] } }).problemas.map((p) => p.mensagem).join(' '), /se sobrepõem/);
  });
  it('arco: frio no baixo mais longo, quente no último alto, sem cobrir look do plano e dentro do teto (aviso arco-looks-teto)', () => {
    const r = validar({ arco: [{ inicio: 0, fim: 5, tom: 'neutro' }, { inicio: 5, fim: 12, tom: 'baixo' }, { inicio: 12, fim: 15, tom: 'baixo' }, { inicio: 15, fim: 20, tom: 'alto' }, { inicio: 50, fim: 58, tom: 'alto' }] });
    assert.deepEqual(r.problemas, []);
    assert.deepEqual(r.plano!.looks!.map((l) => [l.look, l.inicio]), [['frio', 5], ['quente', 50]]);
    assert.ok(r.avisos.some((a) => a.codigo === 'arco-looks-teto'));
    assert.equal(r.plano!.arco!.length, 5);
    // Um look do plano no trecho baixo: o arco não cobre e usa a vaga que sobra.
    const c = validar({ arco: [{ inicio: 5, fim: 12, tom: 'baixo' }, { inicio: 15, fim: 20, tom: 'alto' }], looks: { trechos: [{ inicio: 6, fim: 8, look: 'pb', fala: 'x', nota: 'y' }] } });
    assert.deepEqual(c.plano!.looks!.map((l) => l.look), ['pb', 'quente']);
  });
  it('plano sem arco: nenhum look inventado', () => {
    assert.deepEqual(validar({}).plano!.looks, []);
  });
  it('ambiência do B-roll: sem aviso recurso-ainda-sem-efeito', () => {
    const r = validar({ extras: [{ id: 'x1', tipo: 'broll', arquivo: 'extras/v1.mp4', inicio: 2, fim: 5, modo: 'tela_cheia', manter_ambiencia_db: -28 }] });
    assert.deepEqual(r.problemas, []);
    assert.ok(!r.avisos.some((a) => a.codigo === 'recurso-ainda-sem-efeito'));
  });
  it('densidade: com B-roll por frase, planos diferentes não contam como repetição; o mesmo arquivo conta', () => {
    writeFileSync(join(tmp, 'extras', 'v2.mp4'), '');
    const xs = (a: string, b: string) => [
      { id: 'x1', tipo: 'broll', arquivo: a, inicio: 2, fim: 5, modo: 'tela_cheia' },
      { id: 'x2', tipo: 'broll', arquivo: b, inicio: 8, fim: 11, modo: 'tela_cheia' },
    ];
    const rep = (arqB: string, brollPorFrase: boolean) => {
      const plano = validar({ extras: xs('extras/v1.mp4', arqB) }, 30).plano!;
      return analisarDensidade(eventosDensidade(plano, catalogo, { brollPorFrase }), 30, metaDensidade('padrao')).itens.filter((i) => i.regra === 'densidade-repeticao' && i.estado !== 'ok').length;
    };
    assert.equal(rep('extras/v2.mp4', true), 0);
    assert.equal(rep('extras/v1.mp4', true), 1);
    // Sem o campo do estilo (os 4 de antes): tela cheia seguida é repetição, como sempre.
    assert.equal(rep('extras/v2.mp4', false), 1);
  });
});

describe('V22: arco na trilha', () => {
  const arco = [{ inicio: 2, fim: 6, tom: 'baixo' as const }, { inicio: 6, fim: 9, tom: 'alto' as const }, { inicio: 10, fim: 12, tom: 'alto' as const }];
  it('a trilha desce 4 dB no baixo, com rampa, e nada fora dele', () => {
    assert.equal(ganhoArcoDb(arco, 1), 0);
    assert.equal(ganhoArcoDb(arco, 4), ARCO_BAIXO_DB);
    assert.ok(ganhoArcoDb(arco, 2.2) > ARCO_BAIXO_DB && ganhoArcoDb(arco, 2.2) < 0);
    assert.equal(ganhoArcoDb(arco, 7), 0);
  });
  it('a virada é o começo do último trecho alto', () => {
    assert.equal(viradaDoArco(arco), 10);
    assert.equal(viradaDoArco([{ inicio: 0, tom: 'baixo' }]), null);
  });
  it('looksDoArco sem vagas: nada entra, tudo fica de fora', () => {
    const t: TrechoArcoResolvido[] = [{ inicio: 0, fim: 4, tom: 'baixo', quadros: [0, 120] }];
    const r = looksDoArco(t, [{ quadros: [200, 260], look: 'pb' }, { quadros: [300, 360], look: 'moody' }], 2);
    assert.deepEqual(r.looks, []);
    assert.equal(r.fora.length, 1);
  });
});

describe('V22: deriva da câmera', () => {
  it('um plano por junção, com zoom linear até a escala em 6 s', () => {
    assert.deepEqual(planosDaEdicao([{ t: 2 }, { t: 5 }, { t: 5 }], 12), [[0, 2], [2, 5], [5, 12]]);
    assert.equal(escalaFinalDeriva(3, 1.04, 6), 1.02);
    assert.equal(escalaFinalDeriva(9, 1.04, 6), 1.04);
    const linhas = animDeriva([[0, 2], [2, 8]], '[data-seueditor-camera]', 1.04, 6, 0.0005);
    assert.equal(linhas.length, 2);
    assert.match(linhas[0]!, /scale: 1\.01333/);
    assert.doesNotMatch(linhas[0]!, /immediateRender/);
    assert.match(linhas[1]!, /immediateRender: false/);
    assert.deepEqual(animDeriva([[0, 2]], '#x', 1, 6), []);
  });
  it('a deriva nunca passa da escala do punch-in do estilo (≤ 1,04), nem num plano longo: os olhos ficam no quadro', () => {
    const pi = carregarEstilo(ID).estilo.movimento.punch_in;
    assert.equal(pi.modo, 'deriva');
    assert.ok(pi.escala <= 1.04, String(pi.escala));
    for (const d of [0.5, 6, 30, 600]) assert.ok(escalaFinalDeriva(d, pi.escala, pi.duracao_ms / 1000) <= pi.escala + 1e-9);
    for (const l of animDeriva([[0, 60]], '#x', pi.escala, pi.duracao_ms / 1000)) assert.ok(Number(/scale: ([\d.]+) }?,/.exec(l)?.[1] ?? /scale: ([\d.]+)/.exec(l.split('{ scale: 1 }')[1]!)![1]) <= pi.escala + 1e-9);
  });
});

describe('V22: ambiência do B-roll', () => {
  it('o som vem do original em recebidos/ (a cópia de trabalho é muda) e fica −28 dB abaixo da voz', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'seueditor-amb-'));
    try {
      mkdirSync(join(tmp, 'recebidos'));
      writeFileSync(join(tmp, 'recebidos', 'praia.mov'), '');
      const extras = [
        { id: 'x1', tipo: 'broll' as const, arquivo: 'extras/broll-01.mp4', caminho: join(tmp, 'extras/broll-01.mp4'), quadros: [60, 150] as [number, number], midia_inicio: 1, manter_ambiencia_db: -28 },
        { id: 'x2', tipo: 'broll' as const, arquivo: 'extras/broll-02.mp4', caminho: join(tmp, 'extras/broll-02.mp4'), quadros: [200, 260] as [number, number] },
      ];
      const reg = { extras: [{ arquivo: 'extras/broll-01.mp4', origem: { recebido: 'recebidos/praia.mov' } }] } as never;
      const p = pedidosAmbiencia(extras, reg, tmp, 30);
      assert.equal(p.length, 1);
      assert.equal(p[0]!.arquivo, join(tmp, 'recebidos', 'praia.mov'));
      assert.deepEqual([p[0]!.inicioS, p[0]!.duracaoS, p[0]!.midiaInicioS, p[0]!.nivelDb], [2, 3, 1, -28]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    assert.equal(ganhoAmbienciaDb(-40, -16, -28), -4);
    assert.equal(ganhoAmbienciaDb(-75, -16, -28), null);
    const pcm = new Float32Array(48000 * 2).fill(0.5);
    assert.ok(Math.abs(rmsDbfs(pcm) - 20 * Math.log10(0.5)) < 1e-6);
    rampasAmbiencia(pcm, 48000);
    assert.equal(pcm[0], 0);
    assert.equal(pcm[48000], 0.5);
  });
});

describe('V22: QA do estilo', () => {
  const frase = (id: string, papeis: (string | undefined)[]) => ({
    id, inicio: 1, fim: 2, quadroInicio: 30, quadroFim: 60, linhas: ['x'], caixa: { x: 0, y: 0, w: 1, h: 1 }, motivo: 'preferida', sobreRosto: 0,
    palavras: papeis.map((papel, k) => ({ texto: `p${k}`, exibido: `p${k}`, indice: k, inicio: 1, fim: 1.1, quadro: 30 + k, quadroFim: 31 + k, linha: 0, ...(papel ? { papel } : {}) })),
  });
  const legenda = (frases: unknown[]) => ({ frases }) as never;
  const palavras = [{ texto: 'jornada', inicio: 1.0, fim: 1.5 }, { texto: 'longa', inicio: 1.6, fim: 2.0 }];
  it('composicao-hierarquia: duas chaves numa composição; frase longa sem destaque', () => {
    const r = analisarDiarioDeCinema({ legenda: legenda([frase('f001', ['chave', 'chave', 'normal']), frase('f002', ['normal', 'normal', 'normal', 'normal', 'normal']), frase('f003', ['ligacao', 'chave'])]), extras: [{ id: 'x', tipo: 'broll', quadros: [30, 90] }], palavras, fps: 30 });
    const hier = r.filter((i) => i.regra === 'composicao-hierarquia');
    assert.deepEqual(hier.map((i) => i.instancia), ['f001', 'f002']);
    assert.ok(hier.every((i) => i.estado === 'aviso'));
  });
  it('broll-meio-palavra: entrar no meio de "jornada" avisa; na fronteira, não', () => {
    assert.equal(palavraCortada(palavras, 1.25)?.texto, 'jornada');
    assert.equal(palavraCortada(palavras, 1.55), null);
    const r = analisarDiarioDeCinema({ legenda: null, extras: [{ id: 'x1', tipo: 'broll', quadros: [38, 48] }], palavras, fps: 30 });
    assert.deepEqual(r.filter((i) => i.regra === 'broll-meio-palavra').map((i) => i.id), ['broll-meio-palavra/x1/entra']);
  });
  it('diario-sem-broll quando não há B-roll; tudo certo vira um item ok', () => {
    assert.ok(analisarDiarioDeCinema({ legenda: null, extras: [], palavras, fps: 30 }).some((i) => i.regra === 'diario-sem-broll'));
    const ok = analisarDiarioDeCinema({ legenda: legenda([frase('f001', ['ligacao', 'chave'])]), extras: [{ id: 'x', tipo: 'broll', quadros: [30, 45] }], palavras, fps: 30 });
    assert.deepEqual(ok.map((i) => [i.regra, i.estado]), [['diario-de-cinema', 'ok']]);
  });
});

describe('V22: tomadas (B-roll de história por frase)', () => {
  const frases = analisarRoteiro('Editar vídeo é uma jornada maluca.\nMas por um bom motivo.\nOs cursos estão indo bem.\nTem dias ruins.\nUm dia tudo isso vai valer a pena.');
  const lista = brollPorFrase(frases, estilo.gravacao!.planos_extra!);
  it('um plano por frase, 3–5 s, e o último é o mais aberto (paisagem ou céu)', () => {
    assert.equal(lista.length, frases.length);
    assert.ok(lista.every((b) => b.duracaoS >= 3 && b.duracaoS <= 5));
    assert.match(lista.at(-1)!.plano, /paisagem|céu/);
    assert.match(lista.at(-1)!.enquadramento, /aberto/);
    for (let i = 1; i < lista.length; i++) assert.notEqual(lista[i]!.plano, lista[i - 1]!.plano, `frases ${i} e ${i + 1}`);
    assert.match(tabelaBroll(lista), /\| 1 \| /);
    assert.equal(duracaoBroll(30), 5);
    assert.equal(duracaoBroll(2), 3);
  });
  it('sem broll_por_frase (os outros estilos), nada muda', () => {
    for (const id of ESTILOS_BASE) assert.notEqual(carregarEstilo(id).estilo.gravacao?.broll_por_frase, true, id);
  });
});

describe('V22: catálogo', () => {
  const cat = lerCatalogoMotion();
  const porId = new Map(cat.blocos.map((b) => [b.id, b]));
  it('os 4 blocos exclusivos são só do Diário de Cinema e ficam no fim do catálogo', () => {
    const novos = ['texto-no-plano', 'texto-em-arco', 'cartela-capitulo', 'palavras-na-parede'];
    // Juntos, depois dos blocos de antes (integração: os de outros estilos de nicho podem vir depois).
    const pos = cat.blocos.findIndex((b) => b.id === novos[0]);
    assert.deepEqual(cat.blocos.slice(pos, pos + novos.length).map((b) => b.id), novos);
    assert.ok(pos > cat.blocos.findIndex((b) => b.id === 'assinatura-profissional'));
    for (const id of novos) assert.deepEqual(porId.get(id)!.estilos, [ID], id);
    assert.equal(porId.get('texto-em-arco')!.usa_rastreamento, 'rosto');
    assert.equal(porId.get('cartela-capitulo')!.camada, 'tela_cheia');
  });
  it('afinidade: entram grão e os blocos sem lista; glitch, neon e fitas ficam fora', () => {
    const vale = (id: string) => { const e = porId.get(id)!.estilos; return !e || e.includes(ID); };
    for (const id of ['texto-atras-pessoa', 'texto-contorno', 'fundo-trocado', 'frase-desfoque', 'vinheta', 'grao-filme', 'borrao-movimento', 'enfase-palavra', 'cta-arroba']) assert.ok(vale(id), id);
    for (const id of ['glitch-rgb', 'texto-neon', 'fitas-cruzadas']) assert.ok(!vale(id), id);
  });
});

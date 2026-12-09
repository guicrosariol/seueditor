// Estilo Autos (V24, direito): o JSON e os tokens, as regras de nicho (OAB) num roteiro de teste,
// as regras do estilo (texto de lei só com fonte, credencial "OAB/UF", tecla da legenda, carimbos
// espaçados), os 7 blocos exclusivos no catálogo, a folha presa (grampo e clipe) na colagem, a foto
// grampeada no layout, a legenda datilografada (config e, no Chrome do motor, a última letra no fim
// da palavra com erro ≤ 1 quadro) e as ilustrações `balanca` e `documento`.
// A parte no Chrome é pulada sem o motor de desenvolvimento ou sem as fontes do Autos no cache.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { analisarAutos, BLOCOS_AUTOS, preencherPausasFolhas, CARIMBO_INTERVALO_MIN_S, conferirArtigosDeLei, conferirTextosNaFala, credencialOab, disparosTeclaLegenda, LIMITES_TECLA, teclasDaLegenda, teclasDentroDoLimite } from '../pacote/scripts/autos.ts';
import { FAMILIAS_SFX, lerCatalogoMotion, PASTA_MOTION, validarCatalogo } from '../pacote/scripts/catalogo.ts';
import { cssColagem, htmlColagem, planejarColagem, type EntradaColagem } from '../pacote/scripts/colagem.ts';
import { validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { luminancia, PASTA_ESTILOS_BASE, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { facesEmCache, fontesDoEstilo } from '../pacote/scripts/fontes.ts';
import { lerIlustracoes } from '../pacote/scripts/ilustracoes.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda, type PlanoLegenda } from '../pacote/scripts/legenda.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { verificarRegras } from '../pacote/scripts/regras-nicho.ts';
import { caminhoGsap, gravarAssets, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const autos = (): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, 'autos.json'), 'utf8')) as Estilo;
const falar = (texto: string, inicio = 0.5, passo = 0.4): PalavraLegenda[] =>
  texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.8 }));

// ---------------------------------------------------------------- estilo

describe('estilo Autos (V24): JSON e tokens', () => {
  it('valida no schema e nas regras entre campos, com "quando usar" e nichos do direito', () => {
    const e = autos();
    assert.deepEqual(validarEstilo(e), []);
    assert.equal(e.id, 'autos');
    assert.ok((e.quando_usar ?? '').length > 40);
  });

  it('paleta do ticket: marinho, papel ofício, tinta, marca-texto amarelo e azul-caneta', () => {
    const c = autos().tokens.cores;
    assert.equal(c.fundo, '#0F1B2D');
    assert.equal(c.superficie, '#F3EEE2');
    assert.equal(c.texto, '#1A1A1A');
    assert.equal(c.acento, '#FFE45C');
    assert.equal(c.acento_2, '#1F3A93');
    assert.equal(c.alerta, '#B3261E');
    assert.ok(luminancia(c.superficie) > 0.8 && luminancia(c.texto) < 0.02, 'tinta escura no papel claro');
  });

  it('fontes: Caslon (display), Courier Prime (corpo, legenda, números), Mrs Saint Delafield (manuscrita)', () => {
    const f = autos().tokens.fontes;
    assert.equal(f.display.familia, 'Libre Caslon Text');
    assert.equal(f.corpo.familia, 'Courier Prime');
    assert.equal(f.legenda?.familia, 'Courier Prime');
    assert.equal(f.numeros?.familia, 'Courier Prime');
    assert.equal(f.manuscrita?.familia, 'Mrs Saint Delafield');
  });

  it('campos do V20 ligados: papel ofício, carimbo, marca-texto, datilografia, foto grampeada, só o look pb', () => {
    const e = autos();
    assert.equal(e.tokens.textura, 'papel-oficio');
    assert.equal(e.tokens.ornamento, 'carimbo');
    assert.equal(e.tokens.tipografia?.marca_texto, true);
    assert.equal(e.tokens.tipografia?.destaque, 'tarja');
    assert.equal(e.camera_e_legenda.legenda.entrada_palavra, 'datilografia');
    assert.equal(e.camera_e_legenda.layout_padrao, 'janela-fundo-claro');
    assert.equal(e.camera_e_legenda.moldura_janela, 'grampo');
    assert.deepEqual(e.camera_e_legenda.looks?.sugeridos, ['pb']);
    const v = new Map(variaveisCss(e).map((x) => [x.nome, x.valor]));
    assert.equal(v.get('--marca-texto'), '1');
    assert.notEqual(v.get('--textura-fundo') ?? 'none', 'none');
  });

  it('movimento seco (200 ms), punch-in 1,10 seco, ritmo padrão de 2 a 4 s em corte seco', () => {
    const m = autos().movimento;
    assert.equal(m.personalidade, 'seco');
    assert.equal(m.duracoes_ms.entrada, 200);
    assert.equal(m.ritmo.densidade, 'padrao');
    assert.deepEqual(m.ritmo.intervalo_corte_s, [2, 4]);
    assert.equal(m.ritmo.transicao_padrao, 'corte-seco');
  });
});

// ---------------------------------------------------------------- regras de nicho (OAB)

describe('Autos: regras de nicho da OAB', () => {
  const rc = autos().regras_conteudo!;
  it('credencial e aviso exigidos, aviso padrão do ticket', () => {
    assert.deepEqual([...(rc.exigidos ?? [])].sort(), ['aviso', 'credencial']);
    assert.equal(rc.aviso_padrao, 'Conteúdo informativo. Cada caso precisa ser analisado por um advogado.');
    assert.match(rc.norma ?? '', /205\/2021/);
  });
  it('disparam num roteiro de teste (promessa, captação, sigilo)', () => {
    const roteiro = 'Comprou online e se arrependeu? Causa ganha, 100% de sucesso. Consulta grátis, me chama que eu resolvo. Meu cliente recuperou tudo.';
    const o = verificarRegras(rc, falar(roteiro));
    const regras = new Set(o.map((x) => x.regra));
    for (const r of ['promessa', 'captacao', 'sigilo']) assert.ok(regras.has(r), `${r}: ${JSON.stringify(o.map((x) => x.termo))}`);
    assert.ok(o.every((x) => typeof x.inicio === 'number'), 'cada aviso aponta o instante');
  });
  it('não disparam no roteiro da prova (direito de arrependimento)', () => {
    const roteiro = 'Comprou pela internet e se arrependeu? Você tem sete dias para desistir, sem dar motivo. É o artigo 49 do Código de Defesa do Consumidor. Conta a partir do recebimento do produto e a loja devolve tudo, inclusive o frete.';
    assert.deepEqual(verificarRegras(rc, falar(roteiro)).map((x) => x.termo), []);
  });
});

// ---------------------------------------------------------------- regras do estilo

describe('Autos: texto de lei, credencial, teclas e carimbos', () => {
  it('artigo-de-lei: texto sem fonte é recusado (fica a referência e o resumo); com fonte, passa', () => {
    const ev = [
      { id: 'a1', bloco: 'artigo-de-lei', parametros: { norma: 'CDC', artigo: 'Art. 49', texto: 'O consumidor pode desistir…', resumo: 'Sete dias para desistir.' } as Record<string, unknown> },
      { id: 'a2', bloco: 'artigo-de-lei', parametros: { artigo: 'Art. 49', texto: 'O consumidor pode desistir…', texto_fonte: 'roteiro' } as Record<string, unknown> },
      { id: 'a3', bloco: 'artigo-de-lei', parametros: { artigo: 'Art. 49' } as Record<string, unknown> },
    ];
    const av = conferirArtigosDeLei(ev);
    assert.deepEqual(av.map((a) => `${a.codigo}:${(a.detalhes as { evento: string }).evento}`), ['texto-de-lei-sem-fonte:a1', 'artigo-sem-texto:a3']);
    assert.equal(ev[0]!.parametros.texto, '', 'o texto sem fonte sai do evento');
    assert.equal(ev[0]!.parametros.resumo, 'Sete dias para desistir.');
    assert.equal(ev[1]!.parametros.texto, 'O consumidor pode desistir…');
  });

  it('texto fora da fala: os blocos do Autos só escrevem o que a pessoa disse (V11)', () => {
    const palavras = 'A obra toda saiu por 68 mil reais em 45 dias. Aí vieram três decisões: piso único, marcenaria até o teto e iluminação indireta.'
      .split(' ').map((texto) => ({ texto }));
    const ev = [
      { id: 'ok1', bloco: 'carimbo-decisao', parametros: { texto: '45 DIAS' } as Record<string, unknown> },
      { id: 'ok2', bloco: 'quesitos', parametros: { titulo: 'Três decisões', itens: ['Piso único', 'Marcenaria até o teto', 'Iluminação indireta'] } as Record<string, unknown> },
      { id: 'fora1', bloco: 'carimbo-decisao', parametros: { texto: 'DEFERIDO' } as Record<string, unknown> },
      { id: 'fora2', bloco: 'prazo-calendario', parametros: { dias: 7, rotulo: 'para desistir' } as Record<string, unknown> },
      { id: 'fora3', bloco: 'artigo-de-lei', parametros: { norma: 'Código de Defesa do Consumidor', artigo: 'Art. 49', texto: 'O consumidor pode desistir', texto_fonte: 'roteiro' } as Record<string, unknown> },
      { id: 'livre', bloco: 'gancho-cinetico', parametros: { texto: 'Qualquer coisa' } as Record<string, unknown> },
    ];
    const av = conferirTextosNaFala(ev, palavras);
    assert.deepEqual(av.map((a) => `${a.codigo}:${(a.detalhes as { evento: string }).evento}`), ['texto-fora-da-fala:fora1', 'texto-fora-da-fala:fora2', 'texto-fora-da-fala:fora3']);
  });

  it('credencial no formato da OAB', () => {
    assert.equal(credencialOab({ conselho: 'OAB', uf: 'SP', registro: '123456' }), 'OAB/SP 123.456');
    assert.equal(credencialOab({ conselho: 'OAB/RJ', registro: '98.765' }), 'OAB/RJ 98.765');
    assert.equal(credencialOab({ conselho: 'CRM', uf: 'SP', registro: '1234' }), 'CRM-SP 1234');
    assert.equal(credencialOab(undefined), '');
  });

  it('tecla da legenda: no máximo uma por palavra, a −30 dB, no quadro da palavra', () => {
    const palavras = falar('um dois três quatro cinco seis', 0.5, 0.1);
    const k = teclasDaLegenda(palavras, 10);
    assert.ok(k.length > 0 && k.length <= palavras.length);
    assert.ok(teclasDentroDoLimite(k));
    assert.ok(k.every((x) => x.nivelDb === LIMITES_TECLA.nivelDb && Math.abs(x.t * 30 - Math.round(x.t * 30)) < 1e-6));
    for (let i = 1; i < k.length; i++) assert.ok(k[i]!.t - k[i - 1]!.t >= LIMITES_TECLA.intervaloMinS - 1e-9);
    assert.equal(teclasDentroDoLimite([{ palavra: 0, nivelDb: -30 }, { palavra: 0, nivelDb: -30 }]), false);
    assert.equal(teclasDentroDoLimite([{ palavra: 0, nivelDb: -20 }]), false);
  });

  it('mixagem: as teclas só entram com a legenda datilografada e a família tecla-ui no estilo', () => {
    const cat = [{ id: 'tecla-ui-01', familia: 'tecla-ui', arquivo: 'sfx/tecla-ui-01.wav', pico_s: 0.012 }];
    const leg = { entrada: 'datilografia', fps: 30, frases: [{ palavras: [{ quadro: 15 }, { quadro: 30 }, { quadro: 33 }] }] };
    const d = disparosTeclaLegenda(leg, ['papel', 'tecla-ui'], cat, 10);
    assert.deepEqual(d.map((x) => x.t), [0.5, 1]);
    assert.ok(d.every((x) => x.nivelDb === -30 && x.familia === 'tecla-ui' && x.evento === 'legenda'));
    assert.deepEqual(disparosTeclaLegenda({ ...leg, entrada: 'seca' }, ['tecla-ui'], cat, 10), []);
    assert.deepEqual(disparosTeclaLegenda(leg, ['papel'], cat, 10), []);
  });

  it('folha-dos-autos: o canto some enquanto um card ocupa o alto (pausas preenchidas pelo compor)', () => {
    const defs = new Map(lerCatalogoMotion().blocos.map((b) => [b.id, b]));
    const ev = [
      { id: 'f', bloco: 'folha-dos-autos', quadros: [0, 900] as const, parametros: {} as Record<string, unknown> },
      { id: 'a', bloco: 'artigo-de-lei', quadros: [90, 240] as const, parametros: {} as Record<string, unknown> },
      { id: 't', bloco: 'folha-passando', quadros: [300, 318] as const, parametros: {} as Record<string, unknown> },
    ];
    assert.equal(preencherPausasFolhas(ev, [{ quadros: [600, 690] }], defs), 1);
    assert.equal(ev[0]!.parametros.pausas, '3.00-8.00 20.00-23.00');
    // Pausas escritas no plano ficam.
    ev[0]!.parametros = { pausas: '1-2' };
    assert.equal(preencherPausasFolhas(ev, [], defs), 0);
  });

  it('QA do estilo: carimbos a menos de 8 s avisam; espaçados, ok', () => {
    const c = (id: string, s: number) => ({ id, bloco: 'carimbo-decisao', parametros: {}, quadros: [s * 30, s * 30 + 45] as const });
    assert.equal(analisarAutos([c('c1', 2), c('c2', 2 + CARIMBO_INTERVALO_MIN_S + 1)])[0]!.estado, 'ok');
    const r = analisarAutos([c('c1', 2), c('c2', 6)]);
    assert.deepEqual(r.map((x) => x.regra), ['autos-carimbos-seguidos']);
    assert.equal(r[0]!.estado, 'aviso');
  });
});

// ---------------------------------------------------------------- catálogo

describe('Autos: os 7 blocos exclusivos no catálogo', () => {
  const cat = lerCatalogoMotion();
  it('catálogo válido; os blocos do Autos estão no fim, com afinidade só com o Autos e SFX de famílias conhecidas', () => {
    assert.deepEqual(validarCatalogo('motion', JSON.parse(readFileSync(join(PASTA_MOTION, 'catalogo.json'), 'utf8'))), []);
    for (const id of BLOCOS_AUTOS) {
      const b = cat.blocos.find((x) => x.id === id);
      assert.ok(b, id);
      assert.equal(b!.estilo_origem, 'autos', id);
      assert.ok(existsSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html')), id);
      for (const s of b!.sfx ?? []) assert.ok((FAMILIAS_SFX as readonly string[]).includes(s.familia), `${id}: ${s.familia}`);
    }
  });
  it('blocos que ficam fora do Autos não o listam na afinidade', () => {
    for (const id of ['glitch-rgb', 'texto-neon', 'texto-glitch', 'scanlines', 'clones-pessoa', 'texto-espalhado', 'fitas-cruzadas', 'hud-rastreamento']) {
      const b = cat.blocos.find((x) => x.id === id)!;
      assert.ok(b.estilos && !b.estilos.includes('autos'), id);
    }
  });
  it('artigo-de-lei: o bloco recusa texto sem fonte (aviso no próprio bloco) e tem "em resumo:"', () => {
    const h = readFileSync(join(PASTA_MOTION, 'blocos', 'artigo-de-lei', 'bloco.html'), 'utf8');
    assert.match(h, /texto-de-lei-sem-fonte/);
    assert.match(h, /em resumo:/);
    assert.match(h, /"id":"texto_fonte"/);
  });
});

// ---------------------------------------------------------------- colagem e layout

describe('Autos: folha presa (grampo e clipe) e foto grampeada', () => {
  const tk = new Map<string, string>([
    ['--safe-topo', '240px'], ['--safe-base', '440px'], ['--safe-esquerda', '64px'], ['--safe-direita', '150px'],
    ['--espaco-md', '32px'], ['--legenda-max-linhas', '2'], ['--legenda-tamanho', '50px'], ['--duracao-entrada', '200ms'], ['--raio-grande', '8px'],
  ]);
  const entrada = (moldura: EntradaColagem['moldura']): EntradaColagem => ({
    id: 'x1', modo: 'janela', quadros: [60, 180], itens: [{ src: 'assets/extras/p.png', tipo: 'print', largura: 1170, altura: 2532 }],
    caixa: { x: 150, y: 260, w: 780, h: 1100 }, cobre: true, moldura, regiao: 'C5:F6',
  });

  it('grampo e clipe: a mídia fica dentro da borda de papel, a folha gira um pouco e o destaque vira marca-texto', () => {
    for (const m of ['grampo', 'clipe'] as const) {
      const p = planejarColagem(entrada(m), tk);
      const it0 = p.itens[0]!;
      assert.equal(it0.papel?.prendedor, m);
      assert.ok(it0.tela.x > it0.quadro.x && it0.tela.y > it0.quadro.y, `${m}: borda de papel`);
      assert.ok(it0.tela.x + it0.tela.w < it0.quadro.x + it0.quadro.w, `${m}: borda à direita`);
      const h = htmlColagem(p, { z: 30, trilha: 20, adiantoS: 0.0005 });
      assert.match(h.html, /colagem-papel/);
      assert.match(h.html, m === 'grampo' ? /colagem-grampo/ : /colagem-clipe/);
      assert.match(h.html, /colagem-marca/);
    }
    assert.match(cssColagem(tk), /\.colagem-papel/);
  });

  it('sem moldura de papel, a janela fica como antes', () => {
    const p = planejarColagem(entrada(undefined), tk);
    assert.equal(p.itens[0]!.papel, undefined);
    assert.doesNotMatch(htmlColagem(p, { z: 30, trilha: 20, adiantoS: 0.0005 }).html, /colagem-papel/);
  });

  it('plano: grampo e clipe só na janela, sem o aviso de recurso sem efeito', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'seueditor-autos-plano-'));
    try {
      mkdirSync(join(tmp, 'extras'), { recursive: true });
      writeFileSync(join(tmp, 'extras', 'p1.png'), '');
      const validar = (modo: string, moldura: string) =>
        validarDecupagem({ versao: 1, eventos: [], extras: [{ id: 'x1', tipo: 'print', arquivo: 'extras/p1.png', inicio: 2, fim: 5, modo, moldura }] } as unknown as Decupagem, { catalogo: lerCatalogoMotion(), duracaoS: 30, pastaProjeto: tmp });
      for (const m of ['grampo', 'clipe']) {
        const ok = validar('janela', m);
        assert.deepEqual(ok.problemas, [], m);
        assert.ok(!ok.avisos.some((a) => a.codigo === 'recurso-ainda-sem-efeito'), m);
        assert.equal(ok.plano!.extras[0]!.moldura, m);
        assert.match(validar('dispositivo', m).problemas.map((p) => p.mensagem).join(' '), /só vale no modo "janela"/, m);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------- legenda (config)

describe('Autos: legenda datilografada com marca-texto', () => {
  const cfg = configDoEstilo(autos(), 30);
  it('config: caixa progressiva, entrada datilografia, marca-texto', () => {
    assert.equal(cfg.entrada, 'datilografia');
    assert.equal(cfg.marcaTexto, true);
  });
  it('plano: a palavra-chave marcada ganha `marca`; as outras não', () => {
    const plano = planejarLegenda({ palavras: falar('Você tem sete dias para desistir da compra'), duracaoS: 6, config: cfg, papeis: [{ palavra: 'sete', papel: 'chave' }] });
    const todas = plano.frases.flatMap((f) => f.palavras);
    assert.deepEqual(todas.filter((p) => p.marca).map((p) => p.texto), ['sete']);
    assert.equal(plano.entrada, 'datilografia');
  });
});

// ---------------------------------------------------------------- ilustrações

describe('Autos: ilustrações balança e documento', () => {
  it('estão na biblioteca, com partes nomeadas e sem filtro por estilo', () => {
    const il = lerIlustracoes();
    const b = il.find((i) => i.id === 'balanca')!;
    const d = il.find((i) => i.id === 'documento')!;
    assert.deepEqual(b.partes, ['prato[esquerdo]', 'prato[direito]', 'fiel', 'haste', 'base', 'peso']);
    assert.deepEqual(d.partes, ['documento', 'clausula[n]', 'assinatura', 'carimbo']);
    assert.equal(b.estilos, undefined); // vale em todos os estilos
    assert.equal(d.estilos, undefined);
  });
});

// ---------------------------------------------------------------- Chrome: sincronia da datilografia

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return `sem HyperFrames (GSAP) em ${pastaMotor()}/runtime`;
  }
  const cache = join(pastaMotor(), 'cache', 'fontes');
  if (!existsSync(join(cache, 'manifesto.json')) || facesEmCache(fontesDoEstilo(autos()), cache).faltando.length) return 'sem as fontes do Autos no cache do motor';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#888}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, plano) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorLegenda = plano;
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.letra = function (inst, id, t) {
  window.__timelines[inst].seek(t, false);
  var e = document.querySelector('#' + id + ' .e');
  var cs = getComputedStyle(e);
  return { op: parseFloat(cs.opacity), clip: cs.clipPath, familia: cs.fontFamily };
};
</script></body></html>`;

describe('Autos no Chrome (V24): datilografia sincronizada com a fala', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const cfg = configDoEstilo(autos(), 30);
  // Durações variadas (palavra curta, longa, pausa antes da próxima).
  const palavras: PalavraLegenda[] = [
    { texto: 'Comprou', inicio: 0.5, fim: 0.93 },
    { texto: 'pela', inicio: 0.97, fim: 1.12 },
    { texto: 'internet', inicio: 1.15, fim: 1.71 },
    { texto: 'e', inicio: 1.74, fim: 1.8 },
    { texto: 'se', inicio: 1.83, fim: 1.95 },
    { texto: 'arrependeu?', inicio: 1.98, fim: 2.77 },
    { texto: 'Você', inicio: 3.4, fim: 3.62 },
    { texto: 'tem', inicio: 3.65, fim: 3.82 },
    { texto: 'sete', inicio: 3.86, fim: 4.2 },
    { texto: 'dias.', inicio: 4.24, fim: 4.71 },
  ];
  const plano: PlanoLegenda = planejarLegenda({ palavras, duracaoS: 6, config: cfg });
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-autos-chrome-'));
    gravarAssets({ id: 'autos', nome: 'Autos', perfil: null, estilo: 'autos' }, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.setViewport({ width: 1080, height: 1920 });
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
    const bloco = readFileSync(join(PASTA_MOTION, 'blocos', 'legenda-palavra-ativa', 'bloco.html'), 'utf8');
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(bloco)}, 'b', ${JSON.stringify({ duracao_s: 6, inicio_s: 0, zona: 'terco-inferior' })}, ${JSON.stringify(plano)})`);
    assert.ok(ok);
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  it('1ª letra no quadro da palavra; última no fim falado (erro ≤ 1 quadro); Courier Prime', async () => {
    const erros: string[] = [];
    for (const f of plano.frases) {
      for (let n = 0; n < f.palavras.length; n++) {
        const p = f.palavras[n]!;
        const id = `b-${f.id}-p${n}`;
        const fimQ = Math.max(p.quadro + 1, Math.min(p.quadroFim, Math.round(p.fim * 30)));
        const antes = await pagina.evaluate<{ op: number }>(`window.letra('b', '${id}', ${(p.quadro - 1) / 30 + 0.001})`);
        const primeira = await pagina.evaluate<{ op: number; clip: string; familia: string }>(`window.letra('b', '${id}', ${p.quadro / 30 + 0.001})`);
        const ultima = await pagina.evaluate<{ op: number; clip: string }>(`window.letra('b', '${id}', ${(fimQ - 1) / 30 + 0.001})`);
        if (antes.op > 0.01 && p.quadro > f.quadroInicio) erros.push(`${p.texto}: visível antes do quadro dela`);
        if (primeira.op < 0.99) erros.push(`${p.texto}: a 1ª letra não apareceu no quadro da palavra`);
        if (!/Courier Prime/.test(primeira.familia)) erros.push(`${p.texto}: fonte ${primeira.familia}`);
        if (ultima.clip !== 'none') erros.push(`${p.texto}: a última letra não bateu até o fim falado (${ultima.clip})`);
        const letras = [...p.exibido].length;
        if (letras > 1 && fimQ - p.quadro >= 2) {
          const pen = await pagina.evaluate<{ clip: string }>(`window.letra('b', '${id}', ${(fimQ - 2) / 30 + 0.001})`);
          if (pen.clip === 'none') erros.push(`${p.texto}: completa antes do fim falado (mais de 1 quadro adiantada)`);
        }
        if (Math.abs((fimQ - 1) - Math.round(p.fim * 30)) > 1 && Math.round(p.fim * 30) <= p.quadroFim && Math.round(p.fim * 30) > p.quadro) erros.push(`${p.texto}: erro de mais de 1 quadro`);
      }
    }
    assert.deepEqual(erros, []);
  });
});

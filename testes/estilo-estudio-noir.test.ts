// V21: estilo Estúdio Noir. Tokens, fontes, legenda (brilho e linha própria), blocos no catálogo,
// render pb-sombra das ilustrações, legenda escondida na prancheta, regras de QA, contraste e o corte
// de ambiência da trilha.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { blocosTextoDoPlano, OCULTAM_LEGENDA } from '../pacote/scripts/composicao.ts';
import { carregarEstilo, validarEstilo } from '../pacote/scripts/estilo.ts';
import { fontesDoEstilo, LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { arquivoRender, codigoIlustracao, lerIlustracoes } from '../pacote/scripts/ilustracoes.ts';
import { papeisComposicao, separarLinhasProprias, type PlanoLegenda } from '../pacote/scripts/legenda.ts';
import { analisarEstudioNoir, LIMIARES_NOIR, vermelhosDoVideo } from '../pacote/scripts/qa-estudio-noir.ts';
import { AMBIENCIA_NOIR, passaAltaNosTrechos, trechosAmbiencia } from '../pacote/scripts/ambiencia-noir.ts';

const FPS = 30;
const noir = carregarEstilo('estudio-noir').estilo;

function luz(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
}
const contraste = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);
/** Mistura `cor` com preto na opacidade `alfa` (a sombra de janela sobre a prancheta). */
function escurecer(hex: string, alfa: number): string {
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - alfa)).toString(16).padStart(2, '0')).join('');
}

describe('estudio-noir.json', () => {
  it('valida no schema e é o estilo do pacote', () => {
    const bruto = JSON.parse(readFileSync(new URL('../pacote/estilos/estudio-noir.json', import.meta.url), 'utf8'));
    assert.deepEqual(validarEstilo(bruto), []);
    assert.equal(noir.id, 'estudio-noir');
    assert.equal(noir.tokens.cores.acento, '#FF2A2A');
    assert.equal(noir.tokens.ilustracoes?.render, 'pb-sombra');
    assert.equal(noir.gravacao?.fundo_max_luminancia, 0.35);
  });
  it('pede Urbanist e Kaushan Script, as duas com licença OFL conhecida', () => {
    const familias = fontesDoEstilo(noir).map((f) => f.familia);
    assert.ok(familias.includes('Urbanist'));
    assert.ok(familias.includes('Kaushan Script'));
    assert.equal(LICENCAS_CONHECIDAS['Urbanist'], 'OFL-1.1');
    assert.equal(LICENCAS_CONHECIDAS['Kaushan Script'], 'OFL-1.1');
  });
  it('contraste: vermelho sobre o preto, grafite sobre a prancheta (inclusive na sombra de janela)', () => {
    const c = noir.tokens.cores;
    assert.ok(contraste(c.acento, c.fundo) >= 4.5, 'vermelho sobre o fundo');
    assert.ok(contraste(c.texto, c.fundo) >= 7);
    assert.ok(contraste(c.texto_suave, c.superficie) >= 4.5, 'grafite sobre a prancheta');
    // Pior caso: a sombra de janela mais escura da textura (~12% de preto) sob o grafite.
    assert.ok(contraste(c.texto_suave, escurecer(c.superficie, 0.12)) >= 3, 'grafite sobre a sombra');
  });
});

describe('legenda do Noir', () => {
  // Decisão do dono (2026-12-08): legenda padrão, linear, com borda preta. Sem a composição em
  // escada, sem a palavra de emoção vermelha em manuscrita.
  it('é a legenda padrão linear com borda preta', () => {
    const l = noir.camera_e_legenda.legenda as unknown as Record<string, unknown>;
    assert.equal(l.tipo, undefined);
    assert.equal(l.disposicao, undefined);
    assert.equal(l.ancora, undefined);
    assert.deepEqual(l.contorno, { cor: 'contorno', largura_px: 6 });
    assert.equal(noir.tokens.cores.contorno, '#000000');
    assert.equal(l.max_linhas, 2);
  });
  it('nenhum papel ganha brilho nem linha própria (nem nos estilos de antes)', () => {
    for (const id of ['estudio-noir', 'dinamico-creator', 'editorial', 'pop-cor', 'tech-mono']) {
      const p = papeisComposicao(carregarEstilo(id).estilo);
      for (const papel of Object.values(p)) {
        assert.equal(papel.brilho, undefined, id);
        assert.equal(papel.linhaPropria, undefined, id);
      }
    }
  });
  it('separarLinhasProprias põe a palavra de emoção numa linha só dela (quando o papel pede)', () => {
    const base = papeisComposicao(noir);
    const papeis = { ...base, emocao: { ...base.emocao, linhaPropria: true as const } };
    const de = (k: number): 'emocao' | 'normal' => (k === 2 ? 'emocao' : 'normal');
    assert.deepEqual(separarLinhasProprias([[0, 1, 2, 3], [4]], de, papeis), [[0, 1], [2], [3], [4]]);
    assert.deepEqual(separarLinhasProprias([[0, 1]], () => 'normal', papeis), [[0, 1]]);
  });
});

describe('blocos do Noir', () => {
  const cat = lerCatalogoMotion();
  const porId = new Map(cat.blocos.map((b) => [b.id, b]));
  it('os 4 exclusivos estão no catálogo, só para o estilo, e no fim', () => {
    const ids = ['prancheta', 'arco-desenhado', 'valor-brilho', 'quadro-emoldurado'];
    for (const id of ids) {
      assert.deepEqual(porId.get(id)?.estilos, ['estudio-noir'], id);
      assert.ok(readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8').includes(`data-seueditor-bloco="${id}"`));
    }
    // No fim do catálogo de antes (depois dos blocos do V20); os outros estilos de nicho vêm depois (integração).
    const pos = cat.blocos.findIndex((b) => b.id === ids[0]);
    assert.deepEqual(cat.blocos.slice(pos, pos + ids.length).map((b) => b.id), ids);
    assert.ok(pos > cat.blocos.findIndex((b) => b.id === 'assinatura-profissional'));
    assert.equal(porId.get('prancheta')?.camada, 'tela_cheia');
    assert.equal(porId.get('quadro-emoldurado')?.camada, 'tela_cheia');
  });
  it('prancheta e quadro escondem a legenda, mesmo sem texto', () => {
    assert.ok(OCULTAM_LEGENDA.has('prancheta') && OCULTAM_LEGENDA.has('quadro-emoldurado'));
    const b = blocosTextoDoPlano([
      { id: 'p', bloco: 'prancheta', quadros: [30, 90], parametros: { objetos: ['relogio'] }, legenda: undefined },
      { id: 'q', bloco: 'quadro-emoldurado', quadros: [120, 180], parametros: {}, legenda: 'manter' },
    ] as never);
    assert.equal(b.find((x) => x.id === 'p')?.modo, 'ocultar');
    assert.equal(b.find((x) => x.id === 'q')?.modo, 'manter');
  });
});

describe('ilustrações pb-sombra', () => {
  it('o render tem arquivo próprio, colado depois do cena.js; chapado não cola nada', () => {
    assert.equal(arquivoRender('pb-sombra'), 'render-pb-sombra.js');
    assert.equal(arquivoRender('chapado'), null);
    assert.equal(arquivoRender(null), null);
    assert.equal(arquivoRender('nao-existe'), null);
    const com = codigoIlustracao('predio', 'pb-sombra');
    assert.ok(com.includes("B.registrarRender('pb-sombra'") && com.includes('B.usarRender("pb-sombra")'));
    const sem = codigoIlustracao('predio');
    assert.equal(sem, codigoIlustracao('predio', 'chapado'));
    assert.ok(!sem.includes('B.usarRender("') && !sem.includes('render-pb-sombra'));
  });
  it('grafico-objeto, produto e predio valem no Noir', () => {
    const doNoir = lerIlustracoes().filter((i) => (i as { estilos?: string[] }).estilos?.includes('estudio-noir')).map((i) => i.id).sort();
    assert.deepEqual(doNoir, ['grafico-objeto', 'predio', 'produto']);
  });
});

describe('QA do Noir', () => {
  const legenda = (palavras: { t: number; papel: string; texto: string }[]): PlanoLegenda =>
    ({
      composicao: papeisComposicao(noir),
      frases: palavras.map((p, i) => ({ id: `f${i}`, quadroInicio: Math.round(p.t * FPS), quadroFim: Math.round((p.t + 1.5) * FPS), palavras: [{ papel: p.papel, quadro: Math.round(p.t * FPS), exibido: p.texto }] })),
    }) as unknown as PlanoLegenda;

  // A legenda do Noir agora é branca (sem palavra vermelha): o vermelho vem só dos blocos no acento.
  const valor = (id: string, t: number) => ({ id, bloco: 'valor-brilho', quadros: [Math.round(t * FPS), Math.round((t + 1.5) * FPS)] as [number, number], parametros: { valor: id } });
  it('a legenda não tem vermelho; os blocos no acento sim', () => {
    const v = vermelhosDoVideo(legenda([{ t: 4, papel: 'emocao', texto: 'alcance' }, { t: 8, papel: 'normal', texto: 'x' }]), [{ id: 'e1', bloco: 'valor-brilho', quadros: [880, 920], parametros: { valor: '55%' } }], FPS);
    assert.deepEqual(v.map((x) => x.texto), ['55%']);
  });
  it('vermelho a menos de 6 s vira aviso; espaçado fica ok', () => {
    const perto = analisarEstudioNoir({ legenda: null, eventos: [valor('a', 4), valor('b', 7)], fps: FPS });
    assert.equal(perto[0]!.regra, 'noir-vermelho-excesso');
    assert.equal(perto[0]!.estado, 'aviso');
    const longe = analisarEstudioNoir({ legenda: null, eventos: [valor('a', 4), valor('b', 4 + LIMIARES_NOIR.vermelhoIntervaloS + 2)], fps: FPS });
    assert.deepEqual(longe.map((i) => [i.regra, i.estado]), [['estudio-noir', 'ok']]);
  });
  it('pranchetas coladas e prancheta sem objeto viram aviso', () => {
    const itens = analisarEstudioNoir({
      legenda: null,
      fps: FPS,
      eventos: [
        { id: 'p1', bloco: 'prancheta', quadros: [0, 60], parametros: { objetos: ['relogio'] } },
        { id: 'p2', bloco: 'prancheta', quadros: [90, 150], parametros: { objetos: [] } },
      ],
    });
    assert.deepEqual(itens.map((i) => i.regra).sort(), ['noir-prancheta-sem-objeto', 'noir-pranchetas-seguidas']);
  });
});

describe('corte de ambiência', () => {
  it('trechos: o primeiro segundo de cada prancheta', () => {
    const t = trechosAmbiencia([{ bloco: 'prancheta', quadros: [150, 240] }, { bloco: 'card-numero', quadros: [0, 30] }, { bloco: 'quadro-emoldurado', quadros: [300, 315] }], FPS);
    assert.deepEqual(t, [[5, 5 + AMBIENCIA_NOIR.duracaoS], [10, 10.5]]);
  });
  it('tira os graves só dentro do trecho', () => {
    const taxa = 8000, n = taxa * 3;
    const pcm = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) pcm[i * 2] = pcm[i * 2 + 1] = Math.sin((2 * Math.PI * 60 * i) / taxa);
    const antes = Float32Array.from(pcm);
    passaAltaNosTrechos(pcm, [[1, 2]], taxa);
    const rms = (a: Float32Array, s: number, e: number) => Math.sqrt(a.slice(s * 2, e * 2).reduce((x, y) => x + y * y, 0) / ((e - s) * 2));
    assert.ok(rms(pcm, Math.round(1.3 * taxa), Math.round(1.8 * taxa)) < 0.2 * rms(antes, Math.round(1.3 * taxa), Math.round(1.8 * taxa)));
    assert.equal(rms(pcm, 0, Math.round(0.5 * taxa)), rms(antes, 0, Math.round(0.5 * taxa)));
    assert.equal(rms(pcm, Math.round(2.5 * taxa), n), rms(antes, Math.round(2.5 * taxa), n));
  });
});

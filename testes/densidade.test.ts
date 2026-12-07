// V11: ritmo denso. Meta por nível (estilo e plano), exigência de fala/nota em
// looks e layouts (em layout.test.ts e looks.test.ts), camadas dos eventos do
// plano e as regras do QA de densidade (eventos/min, parado, poluído,
// repetição, mesmo lugar, respiro, sem motivo). Sem motor.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import {
  analisarDensidade,
  camerasForaDaTelaCheia,
  eventosDensidade,
  faixaImagem,
  faixaTexto,
  metaDensidade,
  METAS_DENSIDADE,
  type EventoDensidade,
  type MetaDensidade,
} from '../pacote/scripts/densidade.ts';
import { lerEstilo, validarEstilo } from '../pacote/scripts/estilo.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ESTILOS = join(RAIZ, 'pacote', 'estilos');

/** Evento sintético (gráfico de texto por padrão, com fala e nota). */
function ev(id: string, inicio: number, fim: number, mais: Partial<EventoDensidade> = {}): EventoDensidade {
  return { id, origem: 'evento', camada: 'texto', chave: `bloco:${id}`, inicio, fim, lugar: 'terco-superior', grafico: true, virada: false, fala: 'uma frase', nota: 'um motivo', ...mais };
}
const intenso = (): MetaDensidade => metaDensidade('intenso');
const itens = (r: ReturnType<typeof analisarDensidade>, regra: string) => r.itens.filter((i) => i.regra === regra);
const problemas = (r: ReturnType<typeof analisarDensidade>, regra: string) => itens(r, regra).filter((i) => i.estado !== 'ok');

/** Um evento a cada `passo` s, alternando camadas, lugares e chaves (nenhuma regra quebrada). */
function ritmoLimpo(duracaoS: number, passo: number): EventoDensidade[] {
  const camadas = ['texto', 'camera', 'cor', 'ui-cena'] as const;
  const lugares = ['terco-superior', 'centro', 'acima-da-legenda'];
  const out: EventoDensidade[] = [];
  for (let k = 0, t = 0.1; t < duracaoS - 0.2; k++, t += passo) {
    const camada = camadas[k % 4]!;
    out.push(ev(`e${k}`, t, Math.min(duracaoS, t + passo * 0.8), { camada, chave: `c:${k}`, grafico: camada === 'texto' || camada === 'ui-cena', lugar: lugares[k % 3]! }));
  }
  return out;
}

describe('meta de densidade (V11)', () => {
  it('metas provisórias: intenso 25–60/min (rodada 3: looks não contam), 3 s parado, 8 s de repetição', () => {
    assert.deepEqual(METAS_DENSIDADE.intenso.eventosPorMin, [25, 60]);
    assert.equal(METAS_DENSIDADE.intenso.paradoMaxS, 3);
    assert.equal(METAS_DENSIDADE.intenso.repeticaoMinS, 8);
    assert.ok(METAS_DENSIDADE.calmo.eventosPorMin[1] <= METAS_DENSIDADE.padrao.eventosPorMin[0]);
    assert.ok(METAS_DENSIDADE.padrao.eventosPorMin[0] < METAS_DENSIDADE.intenso.eventosPorMin[0]);
  });

  it('o plano vence o estilo; sem os dois, padrao', () => {
    assert.deepEqual([metaDensidade(null).nivel, metaDensidade(null).origem], ['padrao', 'padrao']);
    assert.deepEqual([metaDensidade('calmo').nivel, metaDensidade('calmo').origem], ['calmo', 'estilo']);
    const m = metaDensidade('padrao', { densidade: 'intenso' });
    assert.deepEqual([m.nivel, m.origem, m.eventosPorMin], ['intenso', 'plano', [25, 60]]);
    assert.deepEqual(metaDensidade('intenso', { eventos_por_min: [40, 50] }).eventosPorMin, [40, 50]);
  });

  it('os 4 estilos declaram ritmo.densidade padrao; o schema recusa outro valor', () => {
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
      const e = lerEstilo(join(ESTILOS, `${id}.json`));
      assert.equal(e.movimento.ritmo.densidade, 'padrao', id);
    }
    const e = JSON.parse(readFileSync(join(ESTILOS, 'dinamico-creator.json'), 'utf8'));
    e.movimento.ritmo.densidade = 'frenetico';
    assert.ok(validarEstilo(e).some((p) => p.caminho === 'movimento.ritmo.densidade'));
    delete e.movimento.ritmo.densidade;
    assert.deepEqual(validarEstilo(e), [], 'sem o campo vale o padrão');
  });

  it('o plano aceita ritmo.densidade e a meta; recusa nível desconhecido e meta invertida', () => {
    const catalogo = lerCatalogoMotion();
    const validar = (ritmo: unknown) => validarDecupagem({ versao: 1, eventos: [], ritmo } as unknown as Decupagem, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });
    const ok = validar({ densidade: 'intenso', eventos_por_min: [35, 55] });
    assert.deepEqual(ok.problemas, []);
    assert.deepEqual(ok.plano!.ritmo, { densidade: 'intenso', eventos_por_min: [35, 55] });
    assert.ok(validar({ densidade: 'turbo' }).problemas.length);
    assert.ok(validar({ eventos_por_min: [50, 30] }).problemas.some((p) => /mínimo, máximo/.test(p.mensagem)));
  });

  it('`seueditor densidade` está registrado', () => {
    assert.ok(comandos.some((c) => c.nome === 'densidade'));
  });
});

describe('eventos visuais do plano por camada (V11)', () => {
  it('texto, câmera (punch-in e layout), cor (look) e UI/cena', () => {
    const catalogo = lerCatalogoMotion();
    const fala = 'frase';
    const dec = {
      versao: 1,
      eventos: [
        { id: 'e1', tipo_momento: 'gancho', inicio: 0.1, fim: 2, bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'OI' }, fala, nota: 'n' },
        { id: 'e2', tipo_momento: 'virada', inicio: 2.1, fim: 3, bloco: 'punch-in-olhos', nivel: 1, zona: null, parametros: { modo: 'seco' }, fala, nota: 'n' },
        { id: 'e3', tipo_momento: 'ui_mockup', inicio: 3.2, fim: 5, bloco: 'notificacao', nivel: 1, zona: null, parametros: { titulo: 'Oi', texto: 'Tudo bem?' }, fala, nota: 'n' },
        { id: 'e4', tipo_momento: 'transicao', inicio: 5, fim: 5.4, bloco: 'flash-transicao', nivel: 1, zona: null, parametros: {}, fala, nota: 'n' },
        { id: 'e5', tipo_momento: 'overlay_ambiente', inicio: 6, fim: 8, bloco: 'vinheta', nivel: 1, zona: null, parametros: {}, fala, nota: 'n' },
      ],
      layout: { trechos: [{ inicio: 6, fim: 8, layout: 'metade-inferior', fala, nota: 'n' }] },
      looks: { trechos: [{ inicio: 8, fim: 9.5, look: 'pb', fala, nota: 'n' }] },
    };
    const v = validarDecupagem(dec, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });
    assert.deepEqual(v.problemas, []);
    const evs = eventosDensidade(v.plano!, catalogo);
    const por = Object.fromEntries(evs.map((e) => [e.id, e]));
    assert.equal(por.e1!.camada, 'texto');
    assert.equal(por.e2!.camada, 'camera');
    assert.ok(por.e2!.virada && !por.e2!.grafico);
    assert.equal(por.e3!.camada, 'ui-cena');
    assert.ok(por.e3!.grafico);
    assert.equal(por.e4!.camada, 'camera');
    assert.ok(por.e4!.virada);
    assert.equal(por.e5!.camada, 'cor');
    const layout = evs.find((e) => e.origem === 'layout')!;
    assert.deepEqual([layout.camada, layout.chave], ['camera', 'layout:metade-inferior']);
    const look = evs.find((e) => e.origem === 'look')!;
    assert.deepEqual([look.camada, look.chave, look.inicio], ['cor', 'look:pb', 8]);
    assert.deepEqual(evs.map((e) => e.inicio), [...evs.map((e) => e.inicio)].sort((a, b) => a - b));
  });
  it('lugar: zona de terço vira área livre no layout do estilo; lado conta; descartados não entram', () => {
    const catalogo = lerCatalogoMotion();
    const dec = {
      versao: 1,
      eventos: [
        { id: 'e1', tipo_momento: 'enfase_palavra', inicio: 0.5, fim: 2, bloco: 'enfase-palavra', nivel: 1, zona: 'terco-superior', parametros: { palavra: 'OI' }, fala: 'frase', nota: 'n' },
        { id: 'e2', tipo_momento: 'enquadramento', inicio: 3, fim: 4, bloco: 'punch-in-olhos', nivel: 1, zona: null, parametros: { modo: 'suave' }, fala: 'frase', nota: 'n' },
      ],
    };
    const v = validarDecupagem(dec, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });
    assert.deepEqual(v.problemas, []);
    const semLayout = eventosDensidade(v.plano!, catalogo);
    assert.equal(semLayout.find((e) => e.id === 'e1')!.lugar, 'terco-superior');
    const janela = eventosDensidade(v.plano!, catalogo, { layoutEstilo: 'janela', descartados: new Set(['e2']) });
    assert.equal(janela.find((e) => e.id === 'e1')!.lugar, 'area-livre');
    assert.equal(janela.find((e) => e.id === 'e2'), undefined);
  });

  it('punch-in fora da tela cheia (num layout ou na transição de volta) é descartado, como no compor', () => {
    const evs = [
      { id: 'p1', camadaFinal: 'camera', quadros: [30, 60] as [number, number] },
      { id: 'p2', camadaFinal: 'camera', quadros: [100, 130] as [number, number] },
      { id: 'p3', camadaFinal: 'camera', quadros: [150, 170] as [number, number] },
      { id: 't1', camadaFinal: 'sobreposto', quadros: [100, 130] as [number, number] },
    ];
    const segs = [
      { q0: 0, q1: 90, transicaoQ: 0, estado: { layout: 'tela-cheia' as const } },
      { q0: 90, q1: 140, transicaoQ: 15, estado: { layout: 'metade-inferior' as const } },
      { q0: 140, q1: 300, transicaoQ: 15, estado: { layout: 'tela-cheia' as const } },
    ];
    assert.deepEqual([...camerasForaDaTelaCheia(evs, segs)].sort(), ['p2', 'p3']);
    // V11: transições que mexem na imagem (zoom, borrão) também saem fora da tela cheia; o flash fica.
    const trans = [
      { id: 'z1', camadaFinal: 'tela_cheia', bloco: 'zoom-impacto', quadros: [100, 112] as [number, number] },
      { id: 'f1', camadaFinal: 'tela_cheia', bloco: 'flash-transicao', quadros: [100, 112] as [number, number] },
      { id: 'z2', camadaFinal: 'tela_cheia', bloco: 'zoom-impacto', quadros: [200, 212] as [number, number] },
    ];
    assert.deepEqual([...camerasForaDaTelaCheia(trans, segs)], ['z1']);
    assert.equal(camerasForaDaTelaCheia(evs, null).size, 0);
  });
});

describe('QA de densidade (V11)', () => {
  it('ritmo limpo no intenso: tudo ok, com eventos/min e camadas no resumo', () => {
    const r = analisarDensidade(ritmoLimpo(30, 1.5), 30, intenso());
    assert.deepEqual(r.itens.filter((i) => i.estado !== 'ok'), []);
    assert.equal(r.resumo.eventos, 20);
    assert.equal(r.resumo.eventosPorMin, 40);
    assert.deepEqual(r.resumo.porCamada, { texto: 5, camera: 5, cor: 5, 'ui-cena': 5 });
    assert.equal(r.resumo.fracaoCamada.texto, 0.25);
  });

  it('eventos/min: abaixo da meta é aviso; mais de 20% abaixo é falha; acima, o mesmo', () => {
    const quase = analisarDensidade(ritmoLimpo(60, 2.2), 60, metaDensidade('intenso', { eventos_por_min: [30, 60] }));
    assert.equal(problemas(quase, 'densidade-eventos')[0]?.estado, 'aviso'); // 28/min
    const pouco = analisarDensidade(ritmoLimpo(60, 3.5), 60, intenso()); // 17/min, mais de 20% abaixo de 25
    assert.equal(problemas(pouco, 'densidade-eventos')[0]?.estado, 'falha');
    assert.match(problemas(pouco, 'densidade-eventos')[0]!.mensagem, /eventos visuais por minuto/);
    assert.match(problemas(pouco, 'densidade-eventos')[0]!.dica!, /Não espalhe efeitos sem motivo/);
    const demais = analisarDensidade(ritmoLimpo(60, 0.9), 60, metaDensidade('padrao'));
    assert.equal(problemas(demais, 'densidade-eventos')[0]?.estado, 'falha');
  });

  it('parado: mais de 3 s sem evento novo no intenso (aviso), mais de 6 s (falha)', () => {
    const base = ritmoLimpo(30, 1.5).filter((e) => e.inicio < 10 || e.inicio > 14.5);
    const r = analisarDensidade(base, 30, intenso());
    const p = problemas(r, 'densidade-parado');
    assert.equal(p.length, 1);
    assert.equal(p[0]!.estado, 'aviso');
    // A saída do último evento antes do buraco também é uma mudança na tela.
    assert.ok(p[0]!.inicio! < 10.5 && p[0]!.fim! > 14.5);
    assert.match(p[0]!.mensagem, /Trecho parado/);
    const longo = analisarDensidade(ritmoLimpo(30, 1.5).filter((e) => e.inicio < 10 || e.inicio > 17), 30, intenso());
    assert.equal(problemas(longo, 'densidade-parado')[0]?.estado, 'falha');
    // O começo e o fim do vídeo também contam.
    const fim = analisarDensidade(ritmoLimpo(30, 1.5).filter((e) => e.inicio < 25), 30, intenso());
    assert.ok(problemas(fim, 'densidade-parado').some((i) => i.fim === 30));
  });

  it('parado: as marcas de uma cena de nível 3 contam como movimento', () => {
    const base = [ev('a', 0.1, 1), ev('cena', 1.5, 9, { camada: 'ui-cena', chave: 'cena:fluxo-passos' }), ev('b', 9.5, 10)];
    assert.equal(problemas(analisarDensidade(base, 10, intenso()), 'densidade-parado').length > 0, true);
    const comBatidas = base.map((e) => (e.id === 'cena' ? { ...e, batidas: [3.5, 5.5, 7.5] } : e));
    assert.deepEqual(problemas(analisarDensidade(comBatidas, 10, intenso()), 'densidade-parado'), []);
  });

  it('repetição: o mesmo bloco antes de 8 s é aviso; antes de 4 s, falha', () => {
    const evs = ritmoLimpo(30, 1.5);
    evs[2] = { ...evs[2]!, chave: 'bloco:enfase-palavra' }; // 3,1 s
    evs[7] = { ...evs[7]!, chave: 'bloco:enfase-palavra' }; // 10,6 s → 7,5 s depois
    let r = analisarDensidade(evs, 30, intenso());
    let p = problemas(r, 'densidade-repeticao');
    assert.equal(p.length, 1);
    assert.equal(p[0]!.estado, 'aviso');
    assert.match(p[0]!.mensagem, /"enfase-palavra" se repete em 7,5 s/);
    evs[4] = { ...evs[4]!, chave: 'bloco:enfase-palavra' }; // 6,1 s → 3 s depois do primeiro
    r = analisarDensidade(evs, 30, intenso());
    p = problemas(r, 'densidade-repeticao');
    assert.ok(p.some((i) => i.estado === 'falha'));
    assert.equal(r.resumo.menorRepeticaoS, 3);
    // No ritmo padrao, 12 s.
    const e2 = ritmoLimpo(30, 1.5);
    e2[2] = { ...e2[2]!, chave: 'look:pb' };
    e2[9] = { ...e2[9]!, chave: 'look:pb' }; // 10,5 s depois
    assert.equal(problemas(analisarDensidade(e2, 30, intenso()), 'densidade-repeticao').length, 0);
    assert.equal(problemas(analisarDensidade(e2, 30, metaDensidade('padrao')), 'densidade-repeticao').length, 1);
  });

  it('poluído: 3 gráficos juntos é falha; 2 por mais de 1 s, aviso; 4 entradas em 1 s, aviso', () => {
    const base = [ev('a', 0.1, 3), ev('b', 0.8, 3, { lugar: 'centro' }), ev('c', 2, 2.8, { lugar: 'acima-da-legenda' })];
    const r = analisarDensidade(base, 3, intenso());
    const p = problemas(r, 'densidade-poluido');
    assert.ok(p.some((i) => i.estado === 'falha' && /3 gráficos ao mesmo tempo/.test(i.mensagem)));
    assert.ok(p.some((i) => i.estado === 'aviso' && /2 gráficos/.test(i.mensagem)));
    assert.equal(r.resumo.maxGraficosJuntos, 3);
    // Câmera e cor não poluem.
    const limpo = analisarDensidade([ev('a', 0.1, 2.5), ev('k', 0.5, 2.5, { camada: 'camera', grafico: false, lugar: null }), ev('l', 1, 2.5, { camada: 'cor', grafico: false, lugar: null })], 3, intenso());
    assert.equal(problemas(limpo, 'densidade-poluido').length, 0);
    const entradas = analisarDensidade(
      [0.1, 0.3, 0.5, 0.8].map((t, k) => ev(`x${k}`, t, t + 0.15, { chave: `c${k}`, lugar: ['centro', 'terco-superior'][k % 2]! })),
      3,
      intenso(),
    );
    assert.ok(problemas(entradas, 'densidade-poluido').some((i) => /4 eventos começam/.test(i.mensagem)));
  });

  it('mesmo lugar: 3 gráficos seguidos na mesma zona viram aviso', () => {
    const evs = [ev('a', 0.1, 1), ev('b', 1.5, 2.5), ev('c', 3, 4)];
    const p = problemas(analisarDensidade(evs, 5, intenso()), 'densidade-mesmo-lugar');
    assert.equal(p.length, 1);
    assert.match(p[0]!.dica!, /Alterne o lado/);
    evs[1] = { ...evs[1]!, lugar: 'centro' };
    assert.equal(problemas(analisarDensidade(evs, 5, intenso()), 'densidade-mesmo-lugar').length, 0);
  });

  it('respiro: gráfico logo depois de uma virada é aviso; junto com ela, não', () => {
    const virada = ev('v', 2, 3, { camada: 'camera', grafico: false, lugar: null, virada: true });
    const cedo = analisarDensidade([virada, ev('g', 3.2, 4)], 5, intenso());
    assert.equal(problemas(cedo, 'densidade-respiro').length, 1);
    const junto = analisarDensidade([virada, ev('g', 2.05, 3)], 5, intenso());
    assert.equal(problemas(junto, 'densidade-respiro').length, 0);
    const depois = analisarDensidade([virada, ev('g', 3.6, 4.5)], 5, intenso());
    assert.equal(problemas(depois, 'densidade-respiro').length, 0);
  });

  it('sem motivo: evento sem fala ou nota é aviso de enfeite', () => {
    const r = analisarDensidade([ev('a', 0.1, 1, { nota: null }), ev('b', 1.2, 2, { fala: null, nota: null, lugar: 'centro' })], 3, intenso());
    const p = problemas(r, 'densidade-sem-motivo');
    assert.deepEqual(p.map((i) => i.instancia), ['a', 'b']);
    assert.match(p[0]!.mensagem, /enfeite/);
    assert.deepEqual(r.resumo.semMotivo, ['a', 'b']);
  });

  it('faixa: uma linha por camada e um caractere por segundo; imagem do tamanho da duração', () => {
    const evs = [ev('a', 0.1, 2.5), ev('k', 1.2, 1.8, { camada: 'camera', grafico: false, lugar: null }), ev('l', 1.5, 1.9, { camada: 'camera', grafico: false, lugar: null })];
    const t = faixaTexto(evs, 4).split('\n');
    assert.equal(t.length, 5);
    assert.equal(t[1], 'texto   |T==.|');
    assert.equal(t[2], 'camera  |.2..|');
    const img = faixaImagem(evs, 4, 'teste', 36);
    assert.equal(img.largura, Math.ceil(150 + 4 * 36 + 20));
    assert.ok(img.dados.some((v) => v === 255));
  });
});

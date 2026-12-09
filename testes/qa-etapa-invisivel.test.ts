// Regra `etapa-invisivel` (alvos `data-qa-etapa`): cada etapa de um bloco tem de aparecer, dentro
// do card, no quadro dela. Parte pura e parte no Chrome do motor, com HTML sintético mínimo.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { binarioDisponivel, pastaMotor } from '../pacote/scripts/motor.ts';
import { medirComposicao } from '../pacote/scripts/qa-medicao.ts';
import { analisarEtapas, type EtapaMedida } from '../pacote/scripts/qa.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

describe('etapa-invisivel (regra pura)', () => {
  const card = { x: 100, y: 600, w: 800, h: 400 };
  const alvo = (troca: Partial<EtapaMedida> = {}): EtapaMedida => ({
    instancia: 'e01', bloco: 'planta-desenhando', t: 1.2, acao: 'rotulo', q: 90, opacidade: 1, caixa: { x: 200, y: 700, w: 120, h: 40 }, card, ...troca,
  });
  it('alvo visível dentro do card passa; sem alvos também', () => {
    assert.equal(analisarEtapas([alvo()], 30)[0]!.estado, 'ok');
    assert.equal(analisarEtapas(undefined, 30)[0]!.estado, 'ok');
    // Tolerância de 2 px na borda do card.
    assert.equal(analisarEtapas([alvo({ caixa: { x: 98.5, y: 700, w: 120, h: 40 } })], 30)[0]!.estado, 'ok');
  });
  it('reprova opacidade, área zero, fora do quadro e fora do card, com a mensagem da etapa', () => {
    const casos: [Partial<EtapaMedida>, RegExp][] = [
      [{ opacidade: 0 }, /opacidade 0,00/],
      [{ caixa: { x: 200, y: 700, w: 0, h: 0 } }, /área zero/],
      [{ caixa: { x: 200, y: -344, w: 120, h: 40 }, card: null }, /fora do quadro/],
      [{ caixa: { x: -30, y: 700, w: 120, h: 40 } }, /fora do quadro/],
      [{ caixa: { x: 30, y: 700, w: 120, h: 40 } }, /fora do card/],
    ];
    for (const [troca, motivo] of casos) {
      const r = analisarEtapas([alvo(troca)], 30);
      assert.equal(r.length, 1);
      assert.equal(r[0]!.estado, 'falha', JSON.stringify(troca));
      assert.equal(r[0]!.regra, 'etapa-invisivel');
      assert.match(r[0]!.mensagem, /^e01 \(planta-desenhando\): a etapa "rotulo" de 1,2 s não aparece no quadro \(/);
      assert.match(r[0]!.mensagem, motivo);
      assert.ok(r[0]!.dica);
      assert.equal(r[0]!.t, 3);
    }
  });
});

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return 'sem HyperFrames (GSAP)';
  }
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();

/** Bloco com duas etapas marcadas: uma visível no card, outra que nunca aparece (opacidade 0). */
const blocoEtapas = (id: string) => `<template>
  <style>
    #${id} { position: absolute; inset: 0; }
    #${id} .card { position: absolute; left: 140px; top: 700px; width: 800px; height: 400px; background: #222; }
    #${id} .alvo { position: absolute; width: 200px; height: 60px; background: #fc0; }
  </style>
  <div id="${id}" data-composition-id="${id}" data-seueditor-bloco="teste-etapas" data-width="1080" data-height="1920">
    <div id="${id}-card" class="card" data-qa-card>
      <div class="alvo" style="left: 40px; top: 40px" data-qa-etapa="0.5" data-qa-etapa-acao="rotulo"></div>
      <div class="alvo" style="left: 40px; top: 200px; opacity: 0" data-qa-etapa="1" data-qa-etapa-acao="luz"></div>
    </div>
  </div>
  <script>
    (function () {
      window.__timelines = window.__timelines || {};
      window.__timelines['${id}'] = gsap.timeline({ paused: true });
    })();
  </script>
</template>`;

function montarComposicao(pasta: string, instancias: { id: string; ini: number; dur: number; html: string }[]): string {
  const comp = join(pasta, 'composicao');
  gravarAssets(MARCAS[0]!, join(comp, 'assets'));
  const fim = Math.max(...instancias.map((i) => i.ini + i.dur));
  const hosts = instancias.map((i) => {
    mkdirSync(join(comp, 'blocos', i.id), { recursive: true });
    writeFileSync(join(comp, 'blocos', i.id, 'bloco.html'), i.html);
    return `<div id="${i.id}" data-composition-id="${i.id}" data-composition-src="blocos/${i.id}/bloco.html" class="clip" style="z-index: 30" data-start="${i.ini}" data-duration="${i.dur}" data-track-index="10" data-width="1080" data-height="1920" data-variable-values='{"duracao_s":${i.dur},"inicio_s":${i.ini}}'></div>`;
  });
  writeFileSync(join(comp, 'index.html'), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main" data-start="0" data-duration="${fim}" data-width="1080" data-height="1920" data-fps="30">
${hosts.join('\n')}
</div></body></html>`);
  return comp;
}

describe('etapa-invisivel no Chrome do motor', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  let pasta: string;
  before(() => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-montagem-'));
  });
  after(() => rmSync(pasta, { recursive: true, force: true }));

  it('etapa-invisivel: o alvo com opacidade 0 reprova; o visível dentro do card passa', async () => {
    const comp = montarComposicao(join(pasta, 'b'), [{ id: 'e01', ini: 1, dur: 3, html: blocoEtapas('e01') }]);
    const m = await medirComposicao(comp, join(pasta, 'b', 'qa'), { quadros: 120 });
    assert.deepEqual(m.erros, []);
    assert.equal(m.etapas?.length, 2);
    const rotulo = m.etapas!.find((e) => e.acao === 'rotulo')!;
    assert.equal(rotulo.q, Math.round((1 + 0.5 + 0.6) * 30));
    assert.equal(rotulo.opacidade, 1);
    const r = analisarEtapas(m.etapas, 30);
    assert.equal(r.length, 1, JSON.stringify(r.map((x) => x.mensagem)));
    assert.equal(r[0]!.estado, 'falha');
    assert.equal(r[0]!.medidas!.acao, 'luz');
    assert.equal(r[0]!.mensagem, 'e01 (teste-etapas): a etapa "luz" de 1 s não aparece no quadro (opacidade 0,00).');
  });
});

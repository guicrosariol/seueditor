// Correções do T24 (terceira rodada), lacuna 1: print (ou cena) em tela cheia é o fundo da
// legenda. Parte pura (trechos e troca do fundo) e, no Chrome do motor, a foto da composição
// sem a legenda (o print com o fundo desfocado, como o render monta).

import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { comFundoComposto, PASSO_FUNDO_LEGENDA, trechosFundoComposto } from '../pacote/scripts/composicao.ts';
import { binarioDisponivel, executarBinario } from '../pacote/scripts/motor.ts';
import { fotografarComposicao } from '../pacote/scripts/qa-medicao.ts';
import { caminhoGsap, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

describe('fundo composto da legenda (prints e cenas em tela cheia)', () => {
  it('trechos: print em tela cheia e cena em tela cheia contam; card sobreposto, B-roll e transição não', () => {
    const t = trechosFundoComposto({
      eventos: [
        { id: 'flash', camadaFinal: 'tela_cheia', def: { funcao: 'transicao' } as never, quadros: [10, 25] },
        { id: 'cena', camadaFinal: 'tela_cheia', def: null, quadros: [300, 390] },
        { id: 'card', camadaFinal: 'sobreposto', def: { funcao: 'numero_dado' } as never, quadros: [50, 90] },
        { id: 'ad', camadaFinal: 'tela_cheia', def: { funcao: 'comparacao' } as never, quadros: [400, 480] },
      ],
      extras: [
        { id: 'p1', tipo: 'print', modo: 'tela_cheia', quadros: [100, 200] },
        { id: 'p2', tipo: 'print', modo: 'sobreposto', quadros: [210, 260] },
        { id: 'b1', tipo: 'broll', modo: 'tela_cheia', quadros: [500, 560] },
      ],
    });
    assert.deepEqual(t.map((x) => [x.id, x.tipo]), [['p1', 'print'], ['cena', 'cena'], ['ad', 'cena']]);
  });

  it('comFundoComposto: dentro do trecho usa a foto; fora, o vídeo base', () => {
    const base = new Uint8Array([10]);
    const foto = new Uint8Array([250]);
    const f = { largura: 1, altura: 1, amostras: (q0: number, q1: number) => { const o: Uint8Array[] = []; for (let q = Math.ceil(q0 / 5) * 5; q < q1; q += 5) o.push(base); return o.length ? o : [base]; } };
    const P = PASSO_FUNDO_LEGENDA;
    const c = comFundoComposto(f, [[100, 200]], new Map([[100, foto], [105, foto], [110, foto]]));
    assert.deepEqual(c.amostras(95, 112).map((x) => x[0]), [10, 250, 250, 250]);
    assert.deepEqual(c.amostras(102, 104).map((x) => x[0]), [250]); // frase curta: o quadro amostrado mais perto
    assert.deepEqual(c.amostras(0, 2 * P).map((x) => x[0]), [10, 10]);
    assert.equal(comFundoComposto(f, [], new Map()), f);
  });

  const semChrome = !binarioDisponivel('chrome') || !binarioDisponivel('ffmpeg');
  it('fotografa a composição sem a legenda: print com fundo desfocado e escurecido (Chrome do motor)', { skip: semChrome ? 'sem Chrome/ffmpeg no motor' : false }, async () => {
    const comp = mkdtempSync(join(tmpdir(), 'seueditor-fundo-'));
    try {
      mkdirSync(join(comp, 'assets', 'extras'), { recursive: true });
      mkdirSync(join(comp, 'blocos'), { recursive: true });
      copyFileSync(caminhoGsap(), join(comp, 'assets', 'gsap.min.js'));
      copyFileSync(fileURLToPath(new URL('../pacote/motion/seueditor-bloco.js', import.meta.url)), join(comp, 'assets', 'seueditor-bloco.js'));
      writeFileSync(join(comp, 'assets', 'estilo.css'), ':root{}');
      // Print 4:5 (1080×1350): metade de cima branca, de baixo preta.
      const r = await executarBinario('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=white:s=1080x675,format=rgb24', '-f', 'lavfi', '-i', 'color=black:s=1080x675,format=rgb24', '-filter_complex', '[0][1]vstack', '-frames:v', '1', join(comp, 'assets', 'extras', 'p.png')], { timeoutMs: 30_000 });
      assert.equal(r.codigo, 0, r.stderr);
      // A mesma marcação do compor para um print em tela cheia (montarExtra), e uma "legenda" branca por cima.
      const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#000}#main{position:relative;width:1080px;height:1920px;overflow:hidden;background:#000}
.extra-print-fundo{position:absolute;left:-120px;top:-120px;width:1320px;height:2160px;object-fit:cover;filter:blur(48px) brightness(0.55)}
.extra-print-frente{position:absolute;left:0;top:0;width:1080px;height:1920px;object-fit:contain}
.leg{position:absolute;left:0;top:0;width:1080px;height:1920px;background:#fff}</style></head><body>
<div id="main" data-composition-id="main" data-start="0" data-duration="4" data-width="1080" data-height="1920">
<img id="p-fundo" class="clip extra-print-fundo" src="assets/extras/p.png" style="z-index:10" data-start="1" data-duration="2" data-track-index="10" />
<img id="p" class="clip extra-print-frente" src="assets/extras/p.png" style="z-index:10" data-start="1" data-duration="2" data-track-index="11" />
<div class="clip leg" data-seueditor-bloco="legenda-palavra-ativa" style="z-index:40" data-start="0" data-duration="4"></div>
</div><script>(function(){var tl=gsap.timeline({paused:true});tl.fromTo('#p',{scale:1},{scale:1.06,duration:2,ease:'none'},1);window.__timelines={main:tl};})();</script></body></html>`;
      writeFileSync(join(comp, 'index.html'), html);
      const fotos = await fotografarComposicao(comp, join(comp, 'qa'), [15, 45], { largura: 270, altura: 480 });
      const px = (q: number, x: number, y: number) => fotos.get(q)![Math.round(y / 4) * 270 + Math.round(x / 4)]!;
      // Fora do print (q 15): a legenda escondida, fica o preto da página.
      assert.ok(px(15, 540, 960) < 20, `q15 ${px(15, 540, 960)}`);
      // No print (q 45): branco em cima, preto embaixo, e a faixa de cima (fora do print) é o fundo desfocado escurecido.
      assert.ok(px(45, 540, 600) > 230, `branco ${px(45, 540, 600)}`);
      assert.ok(px(45, 540, 1400) < 30, `preto ${px(45, 540, 1400)}`);
      const faixa = px(45, 540, 120);
      assert.ok(faixa > 60 && faixa < 200, `fundo desfocado ${faixa}`);
    } finally {
      rmSync(comp, { recursive: true, force: true });
    }
  });
});

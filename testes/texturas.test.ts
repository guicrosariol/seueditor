import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { esquemaEstilo, ORNAMENTOS } from '../pacote/scripts/estilo.ts';
import { cssTextura, declaracaoTextura, pintaTextura, TEXTURAS, TEXTURAS_V20 } from '../pacote/scripts/texturas.ts';

const RAIZ = join(import.meta.dirname, '..');
const JS = readFileSync(join(RAIZ, 'pacote', 'motion', 'seueditor-bloco.js'), 'utf8');

test('as texturas do schema são as de texturas.ts, e o seueditor-bloco.js pinta só as do V20', () => {
  const props = (esquemaEstilo() as { properties: { tokens: { properties: { textura: { enum: string[] } } } } }).properties.tokens.properties;
  assert.deepEqual(props.textura.enum, [...TEXTURAS]);
  const m = /var TEXTURAS_V20 = (\[[^\]]+\]);/.exec(JS);
  assert.ok(m, 'TEXTURAS_V20 no seueditor-bloco.js');
  assert.deepEqual(JSON.parse(m[1]!.replace(/'/g, '"')), [...TEXTURAS_V20]);
});

test('grade-sutil sai com os mesmos gradientes de antes do V20', () => {
  const css = cssTextura({ tokens: { textura: 'grade-sutil', cores: {} } } as never);
  const linha = 'color-mix(in srgb, var(--cor-texto, #16161A) 7%, transparent)';
  assert.equal(css.fundo, `linear-gradient(${linha} 1px, transparent 1px), linear-gradient(90deg, ${linha} 1px, transparent 1px)`);
  assert.equal(css.tamanho, '54px 54px, 54px 54px');
  assert.equal(css.posicao, '-1px -1px, -1px -1px');
});

test('nenhuma e grao-sutil não pintam; as demais pintam e geram camadas', () => {
  for (const t of ['nenhuma', 'grao-sutil']) {
    assert.equal(pintaTextura(t), false);
    assert.equal(declaracaoTextura(t), '');
    assert.equal(cssTextura({ tokens: { textura: t, cores: {} } } as never).fundo, 'none');
  }
  assert.equal(pintaTextura('inventada'), false);
  for (const t of TEXTURAS.filter((x) => x !== 'nenhuma' && x !== 'grao-sutil')) {
    assert.equal(pintaTextura(t), true, t);
    assert.match(declaracaoTextura(t), /var\(--textura-fundo/);
    const css = cssTextura({ tokens: { textura: t, cores: {} } } as never);
    const n = css.tamanho.split(', ').length;
    assert.ok(n >= 2, `${t}: camadas`);
    assert.equal(css.posicao.split(', ').length, n, `${t}: posições por camada`);
  }
});

test('cada ornamento do schema tem um perfil de traço no seueditor-bloco.js', () => {
  const bloco = /var TRACOS = \{([\s\S]*?)\n {2}\};/.exec(JS);
  assert.ok(bloco);
  const nomes = [...bloco[1]!.matchAll(/^\s+'?([a-z-]+)'?: \{/gm)].map((m) => m[1]);
  assert.deepEqual(nomes, [...ORNAMENTOS]);
});

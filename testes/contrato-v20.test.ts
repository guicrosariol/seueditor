// Campos do contrato que o V20 cria para os estilos V21–V30 e que só ganham efeito no ticket do
// estilo: eixos de fonte variável (V26), render das ilustrações (V21+), moldura `grampo` (V24),
// som original do B-roll e arco emocional (V22, já ligados). Aqui: validam, recusam o que não faz
// sentido e avisam `recurso-ainda-sem-efeito` no plano enquanto o estilo não liga o efeito.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { carregarEstilo, validarEstilo, type Estilo } from '../pacote/scripts/estilo.ts';

const base = () => structuredClone(carregarEstilo('dinamico-creator').estilo) as Estilo;

describe('contrato V20: estilo', () => {
  it('eixos de fonte variável: etiqueta de 4 letras com número; wght e etiqueta inválida recusadas', () => {
    const e = base();
    e.tokens.fontes.display.eixos = { SOFT: 100, opsz: 144 };
    assert.deepEqual(validarEstilo(e), []);
    e.tokens.fontes.display.eixos = { wght: 700 };
    assert.match(validarEstilo(e).map((p) => p.mensagem).join(' '), /pesos/);
    e.tokens.fontes.display.eixos = { suave: 1 };
    assert.match(validarEstilo(e).map((p) => p.mensagem).join(' '), /etiqueta de eixo/);
    (e.tokens.fontes.display as unknown as { eixos: unknown }).eixos = { SOFT: 'alto' };
    assert.ok(validarEstilo(e).length > 0);
  });
  it('render das ilustrações: os 8 valores do ticket; outro é recusado', () => {
    const e = base();
    for (const render of ['chapado', 'pb-sombra', 'traco-clinico', 'traco-tecnico', 'led', 'aquarela', 'giz', 'contorno-neon'] as const) {
      e.tokens.ilustracoes = { render };
      assert.deepEqual(validarEstilo(e), [], render);
    }
    (e.tokens as unknown as { ilustracoes: unknown }).ilustracoes = { render: 'oleo' };
    assert.ok(validarEstilo(e).length > 0);
  });
});

describe('contrato V20: plano (decupagem.json)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-v20-'));
  after(() => rmSync(tmp, { recursive: true, force: true }));
  mkdirSync(join(tmp, 'extras'), { recursive: true });
  for (const f of ['p1.png', 'v1.mp4']) writeFileSync(join(tmp, 'extras', f), '');
  const catalogo = lerCatalogoMotion();
  const validar = (plano: Record<string, unknown>) =>
    validarDecupagem({ versao: 1, eventos: [], ...plano } as unknown as Decupagem, { catalogo, duracaoS: 30, pastaProjeto: tmp });
  const extra = (x: Record<string, unknown>) => ({ id: 'x1', tipo: 'print', arquivo: 'extras/p1.png', inicio: 2, fim: 5, modo: 'janela', ...x });
  const codigos = (r: ReturnType<typeof validar>) => r.avisos.map((a) => a.codigo);

  it('moldura grampo: vale na janela (com aviso de que ainda não é desenhada), não no dispositivo', () => {
    const ok = validar({ extras: [extra({ moldura: 'grampo' })] });
    assert.deepEqual(ok.problemas, []);
    assert.ok(codigos(ok).includes('recurso-ainda-sem-efeito'));
    assert.equal(ok.plano!.extras[0]!.moldura, 'grampo');
    const ruim = validar({ extras: [extra({ moldura: 'grampo', modo: 'dispositivo' })] });
    assert.match(ruim.problemas.map((p) => p.mensagem).join(' '), /só vale no modo "janela"/);
  });
  it('som original do B-roll: só em B-roll, entre −60 e 0 dB (ligado no V22: sem aviso)', () => {
    const ok = validar({ extras: [extra({ tipo: 'broll', arquivo: 'extras/v1.mp4', modo: 'tela_cheia', manter_ambiencia_db: -28 })] });
    assert.deepEqual(ok.problemas, []);
    assert.ok(!codigos(ok).includes('recurso-ainda-sem-efeito'));
    assert.match(validar({ extras: [extra({ manter_ambiencia_db: -28 })] }).problemas.map((p) => p.mensagem).join(' '), /só vale para B-roll/);
    assert.ok(validar({ extras: [extra({ tipo: 'broll', arquivo: 'extras/v1.mp4', modo: 'tela_cheia', manter_ambiencia_db: 6 })] }).problemas.length > 0);
  });
  it('arco emocional: trechos com tom, sem sobreposição, dentro da edição (ligado no V22: vira looks, sem aviso)', () => {
    const ok = validar({ arco: [{ inicio: 0, fim: 8, tom: 'baixo', nota: 'o que deu errado' }, { inicio: 8, fim: 20, tom: 'alto' }] });
    assert.deepEqual(ok.problemas, []);
    assert.ok(!codigos(ok).includes('recurso-ainda-sem-efeito'));
    assert.deepEqual(ok.plano!.looks!.map((l) => l.look), ['frio', 'quente']);
    assert.match(validar({ arco: [{ inicio: 0, fim: 10, tom: 'baixo' }, { inicio: 8, fim: 20, tom: 'alto' }] }).problemas.map((p) => p.mensagem).join(' '), /se sobrepõem/);
    assert.ok(validar({ arco: [{ inicio: 0, fim: 10, tom: 'triste' }] }).problemas.length > 0);
    assert.ok(validar({ arco: [{ inicio: 25, fim: 40, tom: 'alto' }] }).problemas.length > 0);
  });
  it('plano sem os campos novos: nenhum aviso novo', () => {
    assert.ok(!codigos(validar({ extras: [extra({})] })).includes('recurso-ainda-sem-efeito'));
  });
});

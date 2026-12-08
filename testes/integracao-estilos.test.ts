// Integração V21–V30: correções compartilhadas pedidas pelos estilos de nicho.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { transformacaoPunchIn } from '../pacote/scripts/composicao.ts';
import { DERIVA_CAMERA_MIN_MS, derivaDaCamera, escalaDeriva, escalaFinalDeriva } from '../pacote/scripts/deriva.ts';
import { carregarEstilo, listarEstilos, PASTA_ESTILOS_BASE } from '../pacote/scripts/estilo.ts';
import { salvarPerfil } from '../pacote/scripts/marca.ts';
import { analisarPerfil, textoCredencial } from '../pacote/scripts/perfil.ts';

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-integracao-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

describe('perfil salvar: credencial dos estilos regulados', () => {
  const casos: [string, Record<string, string>, string][] = [
    ['prontuario', { conselho: 'CRM-SP', registro: '123456', especialidade: 'Cardiologia', rqe: '7890' }, 'CRM-SP 123456 · RQE 7890'],
    ['prontuario-cro', { conselho: 'CRO-MG', registro: '4321' }, 'CRO-MG 4321'],
    ['prontuario-crefito', { conselho: 'CREFITO-3', registro: '12345-F' }, 'CREFITO-3 12345-F'],
    ['autos', { conselho: 'OAB', uf: 'rj', registro: '98.765' }, 'OAB-RJ 98.765'],
    ['pregao', { conselho: 'CNPI', registro: 'EM-1234', especialidade: 'CPA-20' }, 'CNPI EM-1234'],
    ['pregao-cfp', { conselho: 'CFP', registro: '555' }, 'CFP 555'],
  ];
  for (const [nome, dados, esperado] of casos) {
    it(`${nome}: grava e relê a credencial (${esperado})`, () => {
      const arq = join(tmp, `${nome}.md`);
      const r = salvarPerfil(arq, { nome: 'Teste', ...dados });
      assert.equal(textoCredencial(r.marca.credencial), esperado);
      const lido = analisarPerfil(readFileSync(arq, 'utf8'));
      assert.equal(textoCredencial(lido.marca.credencial), esperado);
      if (dados.especialidade) assert.equal(lido.marca.credencial?.especialidade, dados.especialidade);
      assert.ok(!lido.avisos.some((a) => a.codigo === 'perfil-conselho-desconhecido'), nome);
    });
  }
  it('remove a credencial com null e recusa UF que não existe', () => {
    const arq = join(tmp, 'remover.md');
    salvarPerfil(arq, { conselho: 'CRM-SP', registro: '1' });
    const r = salvarPerfil(arq, { conselho: null, registro: null });
    assert.equal(r.marca.credencial, undefined);
    assert.throws(() => salvarPerfil(join(tmp, 'ruim.md'), { conselho: 'CRM-ZZ', registro: '1' }), /UF "ZZ"/);
  });
});

describe('deriva: uma implementação para o V22 e o V30 (câmera) e o V28 (punch-in)', () => {
  it('Diário de Cinema deriva a câmera inteira (≤ 1,04); Planta Baixa não (a deriva fica nos punch-ins)', () => {
    const diario = carregarEstilo('diario-de-cinema').estilo.movimento.punch_in;
    const planta = carregarEstilo('planta-baixa').estilo.movimento.punch_in;
    assert.deepEqual(derivaDaCamera(diario), { escala: 1.04, periodoS: 6 });
    // V30 (Sessão): a mesma deriva da câmera, mais lenta (1,02 em 10 s).
    assert.deepEqual(derivaDaCamera(carregarEstilo('sessao').estilo.movimento.punch_in), { escala: 1.02, periodoS: 10 });
    assert.ok(planta.duracao_ms < DERIVA_CAMERA_MIN_MS);
    assert.equal(derivaDaCamera(planta), null);
    for (const id of ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono']) assert.equal(derivaDaCamera(carregarEstilo(id).estilo.movimento.punch_in), null, id);
  });
  it('a mesma curva: o punch-in em deriva do V28 e a câmera do V22', () => {
    assert.equal(escalaFinalDeriva(3, 1.04, 6), escalaDeriva(3, 1.04, 6));
    const ev = { quadros: [0, 90] as [number, number], parametros: {} };
    const f = transformacaoPunchIn(ev, new Map([['--punch-in-escala', '1.06'], ['--punch-in-modo', 'deriva']]), null);
    const Q = 1 / 30;
    for (const t of [0, 1, 2, 2.9]) assert.ok(Math.abs(f(t)!.scale - escalaDeriva(t, 1.06, 3 - Q)) < 1e-6, String(t));
  });
});

describe('variantes de estilo (V28) não viram estilo', () => {
  it('pacote/estilos/variantes/ fica fora de listarEstilos', () => {
    const ids = listarEstilos().map((e) => e.id);
    const variantes = readdirSync(join(PASTA_ESTILOS_BASE, 'variantes')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
    assert.ok(variantes.length > 0);
    for (const v of variantes) assert.ok(!ids.includes(v), v);
    assert.ok(!ids.some((id) => id.includes('/')), ids.join(','));
  });
});

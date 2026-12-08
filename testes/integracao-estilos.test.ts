// Integração V21–V30: correções compartilhadas pedidas pelos estilos de nicho.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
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

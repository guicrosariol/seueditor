// Teste cego: a prévia falhava com a porta 3017 ocupada; agora procura a próxima livre.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { describe, it } from 'node:test';
import { portaEstaLivre, portaLivre } from '../pacote/scripts/saida.ts';

describe('prévia: porta livre', () => {
  it('pula a porta ocupada e devolve a próxima livre', async () => {
    const base = 41000 + Math.floor(Math.random() * 2000);
    const ocupante = createServer();
    await new Promise<void>((r) => ocupante.listen({ port: base, host: '127.0.0.1' }, () => r()));
    try {
      assert.equal(await portaEstaLivre(base), false);
      const p = await portaLivre(base);
      assert.ok(p > base && p < base + 40);
      assert.equal(await portaEstaLivre(p), true);
    } finally {
      await new Promise<void>((r) => ocupante.close(() => r()));
    }
  });
});

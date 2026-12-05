// `seueditor catalogo validar motion|som [arquivo]`: contratos dos catálogos (T03).
//
// Sem [arquivo], valida o catálogo do pacote (`.motor/motion/catalogo.json`
// ou `.motor/som/catalogo.json`). Caminhos relativos dentro do catálogo
// (pasta do bloco, arquivo de áudio) são resolvidos a partir da pasta dele.

import { dirname, resolve } from 'node:path';
import type { Comando } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import {
  arquivoCatalogo,
  erroCatalogoInvalido,
  lerJsonCatalogo,
  TIPOS_CATALOGO,
  validarCatalogo,
  type CatalogoMotion,
  type CatalogoSom,
  type TipoCatalogo,
} from '../catalogo.ts';

const validar: Comando = {
  nome: 'validar',
  descricao: 'Valida o catálogo de motion ou de som contra o contrato e lista os problemas.',
  uso: 'motion|som [arquivo]',
  executar(ctx) {
    const [tipo, arquivo, ...resto] = ctx.args;
    if (!tipo) {
      throw new ErroUso('argumento-ausente', 'Informe o catálogo: motion ou som.', {
        dica: 'Ex.: `seueditor catalogo validar motion` ou `seueditor catalogo validar som caminho/catalogo.json`.',
      });
    }
    if (!(TIPOS_CATALOGO as string[]).includes(tipo)) {
      throw new ErroUso('argumento-invalido', `Catálogo desconhecido "${tipo}": use motion ou som.`);
    }
    if (resto.length) {
      throw new ErroUso('argumentos-demais', `Informe só o catálogo e, se quiser, um arquivo (recebidos: ${ctx.args.join(' ')}).`);
    }
    const t = tipo as TipoCatalogo;
    const caminho = arquivo ? resolve(arquivo) : arquivoCatalogo(t);
    const valor = lerJsonCatalogo(caminho);
    const problemas = validarCatalogo(t, valor, { pasta: dirname(caminho) });
    if (problemas.length) throw erroCatalogoInvalido(t, caminho, problemas);

    const exemplo = (valor as { exemplo?: boolean }).exemplo === true;
    if (t === 'motion') {
      const c = valor as CatalogoMotion;
      return {
        dados: { valido: true, tipo: t, caminho, exemplo, blocos: c.blocos.length, ids: c.blocos.map((b) => b.id), problemas: [] },
        texto: `O catálogo de motion é válido: ${c.blocos.length} ${c.blocos.length === 1 ? 'bloco' : 'blocos'}${exemplo ? ' (exemplo)' : ''}.\n${caminho}`,
      };
    }
    const c = valor as CatalogoSom;
    return {
      dados: {
        valido: true,
        tipo: t,
        caminho,
        exemplo,
        faixas: c.faixas.length,
        sfx: c.sfx.length,
        ids: { faixas: c.faixas.map((f) => f.id), sfx: c.sfx.map((x) => x.id) },
        problemas: [],
      },
      texto: `O catálogo de som é válido: ${c.faixas.length} ${c.faixas.length === 1 ? 'faixa' : 'faixas'} e ${c.sfx.length} SFX${exemplo ? ' (exemplo)' : ''}.\n${caminho}`,
    };
  },
};

export const catalogo: Comando = {
  nome: 'catalogo',
  descricao: 'Catálogos de motion e de som: validar contra o contrato.',
  subcomandos: [validar],
};

// Leitura do `perfil.md` do usuário (planejamento, seção 7; D8).
//
// O `perfil.md` é Markdown livre para o usuário e o agente lerem. A parte
// que a máquina usa é a seção `## Marca`, com uma lista `- chave: valor`:
//
//   ## Marca
//   - nome: Ana Souza
//   - arroba: @anasouza
//   - logo: marca/logo.png              (relativo à pasta do perfil.md)
//   - cor_acento: #FF5A36               (cor_<nome> → tokens.cores.<nome>)
//   - cor_fundo: #101014
//   - fonte_display: Poppins (800, 900) (fonte_<papel> → tokens.fontes.<papel>; pesos opcionais)
//   - fonte_corpo: Inter
//   - estilo: dinamico-creator          (estilo escolhido; id de um estilo-base ou de estilos/)
//   - conselho: CRM-SP                  (V20: conselho profissional e UF; ou `uf: SP` à parte)
//   - registro: 123456                  (V20: número no conselho)
//   - especialidade: Cardiologia        (V20; com `rqe: 7890` quando o conselho pede)
//
// Vale só a primeira seção `Marca` (de qualquer nível de título). Itens sem
// valor são ignorados, o resto do arquivo também. Veja
// `estilos/perfil.exemplo.md`.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import type { Mensagem } from './cli.ts';
import { ErroSeuEditor } from './erros.ts';

export type PapelFonte = 'display' | 'corpo' | 'legenda';
export const PAPEIS_FONTE: readonly PapelFonte[] = ['display', 'corpo', 'legenda'];

export type FonteMarca = {
  familia: string;
  /** Pesos pedidos no perfil; sem eles, valem os pesos do estilo. */
  pesos?: number[];
};

export type Marca = {
  nome?: string;
  arroba?: string;
  nicho?: string;
  /** Id do estilo escolhido pelo usuário (T21). Não muda o estilo sozinho: quem compõe lê. */
  estilo?: string;
  /** Caminho absoluto do logo. */
  logo?: string;
  /** Nome do token (sem `cor_`) → cor hexadecimal em maiúsculas. */
  cores: Record<string, string>;
  fontes: Partial<Record<PapelFonte, FonteMarca>>;
  /** V20: credencial profissional (nichos regulados: saúde, direito, finanças, imóveis...). */
  credencial?: Credencial;
};

/** Credencial profissional do perfil (V20). */
export type Credencial = { conselho?: string; uf?: string; registro?: string; especialidade?: string; rqe?: string };

/** Conselhos conhecidos (outros valem, com aviso de conferência). */
export const CONSELHOS = ['CRM', 'CRO', 'OAB', 'CRP', 'CRN', 'CREF', 'CRECI', 'CAU', 'CREA', 'CRC', 'CRF', 'COREN', 'CRMV', 'CREFITO', 'CRFa', 'CVM', 'CORECON', 'CRA', 'CNPI', 'CFP', 'CEA', 'ANCORD'] as const;
const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

/** "CRM-SP 123456 · RQE 7890" (o que a assinatura mostra); vazio sem conselho e registro. */
export function textoCredencial(c: Credencial | undefined): string {
  if (!c?.conselho || !c.registro) return '';
  const base = `${c.conselho}${c.uf ? `-${c.uf}` : ''} ${c.registro}`;
  return c.rqe ? `${base} · RQE ${c.rqe}` : base;
}

export type PerfilLido = {
  marca: Marca;
  avisos: Mensagem[];
};

/** Apelidos aceitos no perfil. */
const APELIDOS_COR: Record<string, string> = {
  principal: 'acento',
  primaria: 'acento',
  destaque: 'acento',
  secundaria: 'acento_2',
  texto_sobre_acento: 'sobre_acento',
};
const APELIDOS_FONTE: Record<string, PapelFonte> = {
  titulo: 'display',
  titulos: 'display',
  texto: 'corpo',
};

const COR_HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FAMILIA = /^[A-Za-z0-9][A-Za-z0-9 ]*[A-Za-z0-9]$/;

/** Tira acentos, põe em minúsculas e troca espaços e hífens por `_`. */
function normalizarChave(chave: string): string {
  return chave
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

function limparValor(valor: string): string {
  let v = valor.trim();
  // `valor` entre crases ou aspas
  const m = /^(`|"|')(.*)\1$/.exec(v);
  if (m) v = m[2]!.trim();
  return v;
}

/**
 * Analisa o texto de um `perfil.md`. `pastaBase` resolve o caminho do logo
 * (padrão: diretório atual). Lança `ErroSeuEditor` (`perfil-invalido`) para
 * valores que não dá para usar (cor ou fonte mal escrita).
 */
export function analisarPerfil(texto: string, opcoes: { arquivo?: string; pastaBase?: string } = {}): PerfilLido {
  const onde = opcoes.arquivo ?? 'perfil.md';
  const avisos: Mensagem[] = [];
  const marca: Marca = { cores: {}, fontes: {} };
  const linhas = texto.split(/\r?\n/);

  let inicio = -1;
  let nivel = 0;
  for (let i = 0; i < linhas.length; i++) {
    const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(linhas[i]!);
    if (m && normalizarChave(m[2]!) === 'marca') {
      inicio = i + 1;
      nivel = m[1]!.length;
      break;
    }
  }
  if (inicio === -1) {
    avisos.push({
      codigo: 'perfil-sem-marca',
      mensagem: `O ${onde} não tem a seção "## Marca": o estilo fica com as cores e fontes dele.`,
      dica: 'Veja o formato em .motor/estilos/perfil.exemplo.md.',
    });
    return { marca, avisos };
  }

  const erros: string[] = [];
  for (let i = inicio; i < linhas.length; i++) {
    const linha = linhas[i]!;
    const titulo = /^(#{1,6})\s/.exec(linha);
    if (titulo && titulo[1]!.length <= nivel) break;
    const item = /^\s*[-*+]\s+([^:]+?)\s*:\s*(.*)$/.exec(linha);
    if (!item) continue;
    const chave = normalizarChave(item[1]!.replace(/[`*]/g, ''));
    const valor = limparValor(item[2]!);
    if (!valor) continue;
    const n = i + 1;

    if (chave === 'nome' || chave === 'nicho') {
      marca[chave] = valor;
    } else if (chave === 'conselho') {
      // "CRM-SP", "CRM/SP", "CRM SP" ou só "CRM" (com `uf` à parte). Integração: os conselhos com
      // região numerada (CREFITO-3, CREF-4) guardam o número no lugar da UF.
      const m = /^([A-Za-z]{2,8})(?:\s*[-/ ]\s*([A-Za-z]{2}|[0-9]{1,2}))?$/.exec(valor);
      if (!m) erros.push(`linha ${n}: \`conselho\` deve ser a sigla do conselho, com ou sem a UF, ex.: CRM-SP (recebido: "${valor}").`);
      else {
        const sigla = CONSELHOS.find((c) => c.toLowerCase() === m[1]!.toLowerCase()) ?? m[1]!.toUpperCase();
        marca.credencial = { ...marca.credencial, conselho: sigla, ...(m[2] ? { uf: m[2].toUpperCase() } : {}) };
        if (!(CONSELHOS as readonly string[]).includes(sigla)) avisos.push({ codigo: 'perfil-conselho-desconhecido', mensagem: `O ${onde} (linha ${n}) usa o conselho "${sigla}", que o Seu Editor não conhece; confira a sigla.` });
        if (m[2] && !/^[0-9]+$/.test(m[2]) && !UFS.has(m[2].toUpperCase())) erros.push(`linha ${n}: a UF "${m[2]}" do \`conselho\` não existe.`);
      }
    } else if (chave === 'uf') {
      if (!UFS.has(valor.toUpperCase())) erros.push(`linha ${n}: \`uf\` deve ser a sigla de um estado, ex.: SP (recebido: "${valor}").`);
      else marca.credencial = { ...marca.credencial, uf: valor.toUpperCase() };
    } else if (chave === 'registro' || chave === 'rqe') {
      if (!/^[0-9A-Za-z./-]{1,20}$/.test(valor)) erros.push(`linha ${n}: \`${chave}\` deve ser o número do registro, ex.: 123456 (recebido: "${valor}").`);
      else marca.credencial = { ...marca.credencial, [chave]: valor };
    } else if (chave === 'especialidade') {
      marca.credencial = { ...marca.credencial, especialidade: valor };
    } else if (chave === 'estilo') {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(valor)) erros.push(`linha ${n}: \`estilo\` deve ser o id de um estilo, ex.: dinamico-creator (recebido: "${valor}").`);
      else marca.estilo = valor;
    } else if (chave === 'arroba' || chave === 'usuario' || chave === 'instagram') {
      marca.arroba = valor.startsWith('@') ? valor : `@${valor}`;
    } else if (chave === 'logo') {
      const caminho = isAbsolute(valor) ? valor : resolve(opcoes.pastaBase ?? '.', valor);
      if (!existsSync(caminho)) {
        avisos.push({
          codigo: 'logo-ausente',
          mensagem: `O logo indicado no ${onde} (linha ${n}) não foi encontrado: ${caminho}.`,
          dica: 'Confira o caminho do logo (relativo à pasta do perfil.md).',
        });
      }
      marca.logo = caminho;
    } else if (chave.startsWith('cor_')) {
      const nome = APELIDOS_COR[chave.slice(4)] ?? chave.slice(4);
      if (!/^[a-z][a-z0-9_]*$/.test(nome)) {
        erros.push(`linha ${n}: nome de cor inválido "${item[1]!.trim()}".`);
      } else if (!COR_HEX.test(valor)) {
        erros.push(`linha ${n}: \`${chave}\` deve ser uma cor hexadecimal, ex.: #FF5A36 (recebido: "${valor}").`);
      } else {
        marca.cores[nome] = valor.toUpperCase();
      }
    } else if (chave.startsWith('fonte_')) {
      const resto = chave.slice(6);
      const papel = (APELIDOS_FONTE[resto] ?? resto) as PapelFonte;
      if (!PAPEIS_FONTE.includes(papel)) {
        avisos.push({
          codigo: 'perfil-chave-desconhecida',
          mensagem: `O ${onde} (linha ${n}) usa \`${chave}\`, que não existe: use fonte_display, fonte_corpo ou fonte_legenda.`,
        });
        continue;
      }
      const fonte = analisarFonte(valor);
      if (typeof fonte === 'string') erros.push(`linha ${n}: \`${chave}\` ${fonte}`);
      else marca.fontes[papel] = fonte;
    } else {
      avisos.push({
        codigo: 'perfil-chave-desconhecida',
        mensagem: `O ${onde} (linha ${n}) tem a chave \`${chave}\`, que o Seu Editor não usa; ela foi ignorada.`,
      });
    }
  }

  if (erros.length) {
    throw new ErroSeuEditor(
      'perfil-invalido',
      `O ${onde} tem ${erros.length === 1 ? 'um valor inválido' : `${erros.length} valores inválidos`} na seção Marca:\n` +
        erros.map((e) => `- ${e}`).join('\n'),
      { dica: 'Corrija os valores (veja .motor/estilos/perfil.exemplo.md) e rode de novo.', detalhes: { arquivo: onde, erros } },
    );
  }
  return { marca, avisos };
}

/** `Poppins (700, 900)` → `{ familia: 'Poppins', pesos: [700, 900] }`; devolve o motivo em texto se for inválido. */
function analisarFonte(valor: string): FonteMarca | string {
  const m = /^([^()]+?)\s*(?:\(([^)]*)\))?$/.exec(valor);
  if (!m) return `deve ser "Família" ou "Família (700, 900)" (recebido: "${valor}").`;
  const familia = m[1]!.trim().replace(/\s+/g, ' ');
  if (!FAMILIA.test(familia)) return `deve ter o nome de uma fonte do Google Fonts, ex.: Poppins (recebido: "${valor}").`;
  if (m[2] === undefined) return { familia };
  const pesos = m[2]
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map(Number);
  if (!pesos.length || pesos.some((p) => !Number.isInteger(p) || p < 100 || p > 900 || p % 100 !== 0)) {
    return `tem pesos inválidos: use números de 100 a 900, ex.: Poppins (700, 900) (recebido: "${valor}").`;
  }
  return { familia, pesos: [...new Set(pesos)].sort((a, b) => a - b) };
}

/** Lê e analisa um `perfil.md`; o logo é relativo à pasta do arquivo. */
export function lerPerfil(caminho: string): PerfilLido {
  const absoluto = resolve(caminho);
  let texto: string;
  try {
    texto = readFileSync(absoluto, 'utf8');
  } catch {
    throw new ErroSeuEditor('perfil-inexistente', `Não encontrei o perfil "${caminho}".`, {
      dica: 'O perfil fica em "Seu Editor/perfil.md". Confira o caminho passado em --perfil.',
      detalhes: { caminho: absoluto },
    });
  }
  return analisarPerfil(texto, { arquivo: absoluto, pastaBase: dirname(absoluto) });
}

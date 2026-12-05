// Confere se a pasta do Chrome headless instalado é exatamente o build que o
// HyperFrames 0.10.15 fixa. Mesmo algoritmo de `headlessShellDigest` do
// HyperFrames: SHA-256 de cada arquivo da pasta do executável (ordem
// alfabética, sem os logs que o Chrome escreve), e SHA-256 da lista
// `nome\0sha\n`. Os digests abaixo são os `PINNED_SHELL_DIGESTS` do HyperFrames
// para a versão 158.0.8127.88 (um por plataforma).
//
// Uso (com o Node do runtime): node conferir-chrome.ts <caminho/do/chrome-headless-shell>
// Sai com 0 se confere, 1 se não.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DIGESTS_FIXADOS = [
  'a6856a54ddbe6a63924abe15002689863373bf006bc97c0d2de597aeffe90bf8',
  '86b3c803ce030155862b9ffae24a47104cd210d7baecb8e97b5e015755877d68',
  '484837f7ba541cbfbd8bd33e42b6783fa5d7ebe6563c847330380993bf6a1d5a',
  '85bbe3b8089609184c194edb0507abeb8632f1eefbec0d1c6ecd00f5c66c3225',
  'e101a1949999a0e6c915d5cbb095cb0cee6e51095f5b3b2f51186c3c06073fbe',
];

const ESCRITOS_PELO_CHROME = ['debug.log', 'chrome_debug.log'];

function arquivos(pasta: string, prefixo = ''): string[] {
  const nomes: string[] = [];
  for (const item of readdirSync(pasta, { withFileTypes: true })) {
    const nome = prefixo + item.name;
    if (item.isFile()) nomes.push(nome);
    else if (item.isDirectory()) nomes.push(...arquivos(join(pasta, item.name), `${nome}/`));
    else throw new Error(`item inesperado na pasta do Chrome: ${nome}`);
  }
  return nomes;
}

export function digestDaPasta(pasta: string): string {
  const nomes = arquivos(pasta)
    .filter((n) => !ESCRITOS_PELO_CHROME.includes(n))
    .sort();
  const linhas = nomes.map((n) => `${n}\0${createHash('sha256').update(readFileSync(join(pasta, n))).digest('hex')}\n`);
  return createHash('sha256').update(linhas.join('')).digest('hex');
}

const executavel = process.argv[2];
if (!executavel || !statSync(executavel, { throwIfNoEntry: false })?.isFile()) {
  console.error('Uso: node conferir-chrome.ts <caminho/do/chrome-headless-shell>');
  process.exit(1);
}
const digest = digestDaPasta(dirname(executavel));
if (DIGESTS_FIXADOS.includes(digest)) {
  console.log(`ok ${digest}`);
} else {
  console.error(`O Chrome em ${dirname(executavel)} não é o build fixado (digest ${digest}).`);
  process.exit(1);
}

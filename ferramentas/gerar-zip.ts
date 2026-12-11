// Gera o ZIP distribuível do Seu Editor (T22; decisões D6, D7, D8 e D10).
//
// Uso (na raiz do repositório):
//   node ferramentas/gerar-zip.ts [--saida dist] [--whisper <whisper-cli>]
//                                 [--modelos-mediapipe <pasta>] [--json]
//                                 [--plataforma universal|macos|windows]
//                                 [--whisper-windows <whisper-cli.exe>]
// Sem --plataforma, preserva macOS e o nome original do ZIP. Universal é explícito.
// Variantes explícitas macos/windows têm sufixo -macos/-windows.
//
// Saída: `dist/seueditor-<versao>.zip` (versão de `pacote/versao.json`) e
// `dist/seueditor-<versao>.zip.sha256`, mais o relatório de tamanho por pasta.
//
// Conteúdo do ZIP (os arquivos ficam na RAIZ do ZIP, como pede a D6):
//   - tudo de `pacote/` (LEIA-ME-AGENTE.md, instalar.sh, LICENCAS.md,
//     CHANGELOG.md, versao.json, skills, scripts, estilos, motion, som com o
//     acervo de áudio que fica fora do git, rastreamento, instalador, agentes e
//     autoteste), menos `.DS_Store`, `._*`, `.gitkeep`, `node_modules` e
//     `instalador/bin/` (substituída pela cópia abaixo);
//   - `instalador/bin/whisper-cli`: o binário arm64 de `ferramentas/saida/`
//     (compilado por `ferramentas/compilar-whisper.sh`);
//   - `instalador/mediapipe/modelos/`: os 3 modelos do MediaPipe, conferidos
//     pelo SHA-256 fixado em `pacote/instalador/runtime.sh`.
// Testes, corpus, `ferramentas/` e `docs/` não entram (só `pacote/` é lido).
//
// Reprodutível: as entradas vão em ordem fixa (caminho em bytes UTF-8), todas
// com a data da versão no CHANGELOG (meia-noite), sem campos extras, com
// permissões normalizadas (0755 para `*.sh` e `whisper-cli`, 0644 para o
// resto) e compressão deflate nível 9 (ou "store", se não ajudar). O mesmo
// conteúdo de entrada gera os mesmos bytes.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));

/** Meta de tamanho do ZIP (T22): abaixo de ~300 MB. */
export const META_BYTES = 300 * 1024 * 1024;

/** Nomes que nunca entram no ZIP, em qualquer pasta. */
export const NOMES_EXCLUIDOS = new Set(['.DS_Store', '.gitkeep', 'node_modules', 'Thumbs.db']);

/** Pastas de `pacote/` que são substituídas por arquivos de fora (binários). */
export const PASTAS_SUBSTITUIDAS = ['instalador/bin'];

/** O que o pacote precisa ter (o ZIP não é gerado sem isso). */
export const OBRIGATORIOS = [
  'LEIA-ME-AGENTE.md',
  'instalar.sh',
  'LICENCAS.md',
  'CHANGELOG.md',
  'versao.json',
  'scripts/seueditor.ts',
  'instalador/runtime.sh',
  'instalador/agentes.ts',
  'skills/seueditor/SKILL.md',
  'skills/seueditor-instalar/SKILL.md',
  'som/catalogo.json',
  'som/LICENCAS.md',
  'motion/catalogo.json',
  'estilos/dinamico-creator.json',
  'rastreamento/rastreador.js',
];

export const DESTINO_WHISPER = 'instalador/bin/whisper-cli';
export const DESTINO_WHISPER_WINDOWS = 'instalador/bin/whisper-cli.exe';
export const OBRIGATORIOS_WINDOWS = ['instalar.cmd', 'instalar.ps1', 'instalador/runtime.ps1'];
export const DESTINO_MODELOS = 'instalador/mediapipe/modelos';
export const VERSAO_WHISPER = '1.9.6';

export type Entrada = {
  /** Caminho dentro do ZIP (com `/`). */
  caminho: string;
  /** Arquivo de origem no disco. */
  origem: string;
  modo: number;
};

export type OpcoesZip = {
  plataforma?: 'macos' | 'windows' | 'universal';
  /** Pasta `pacote/` (padrão: a do repositório). */
  pacote?: string;
  /** Pasta de saída (padrão: `dist/`). */
  saida?: string;
  /** Binário `whisper-cli` (padrão: `ferramentas/saida/whisper-cli`). */
  whisper?: string;
  /** Executável PE x64 (padrão: ferramentas/saida/whisper-cli.exe). */
  whisperWindows?: string;
  /** Pasta com os modelos do MediaPipe (padrão: a primeira candidata íntegra). */
  modelosMediapipe?: string;
  /** Pula a execução de `whisper-cli --version` (só testes). */
  semConferirWhisper?: boolean;
};

export type PastaRelatorio = { pasta: string; arquivos: number; bytes: number; bytesZip: number };

export type Relatorio = {
  plataforma: 'macos' | 'windows' | 'universal';
  versao: string;
  data: string;
  zip: string;
  sha256: string;
  bytes: number;
  bytesConteudo: number;
  arquivos: number;
  metaBytes: number;
  dentroDaMeta: boolean;
  pastas: PastaRelatorio[];
  origens: { whisper?: string; whisperWindows?: string; modelosMediapipe: string };
};

export class ErroZip extends Error {
  dica: string | undefined;
  constructor(mensagem: string, dica?: string) {
    super(mensagem);
    this.dica = dica;
  }
}

// ------------------------------------------------------------ versão e changelog

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

export function lerVersao(pacote: string): string {
  const arquivo = join(pacote, 'versao.json');
  const versao = (JSON.parse(readFileSync(arquivo, 'utf8')) as { versao?: unknown }).versao;
  if (typeof versao !== 'string' || !SEMVER.test(versao)) {
    throw new ErroZip(`A versão em ${arquivo} não é semântica: ${JSON.stringify(versao)}.`, 'Use MAIOR.MENOR.CORREÇÃO, por exemplo 0.1.0.');
  }
  return versao;
}

/** Data (AAAA-MM-DD) da entrada da versão no CHANGELOG: `## [x.y.z] - AAAA-MM-DD`. */
export function dataNoChangelog(changelog: string, versao: string): string {
  const esc = versao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`^## \\[${esc}\\] - (\\d{4})-(\\d{2})-(\\d{2})\\s*$`, 'm').exec(changelog);
  if (!m) {
    throw new ErroZip(`O CHANGELOG.md não tem a entrada da versão ${versao}.`, `Acrescente "## [${versao}] - AAAA-MM-DD" com as mudanças antes de gerar o ZIP.`);
  }
  const [, a, me, d] = m;
  if (Number(a) < 1980 || Number(a) > 2107) throw new ErroZip(`Data fora do intervalo do ZIP no CHANGELOG: ${a}-${me}-${d}.`);
  return `${a}-${me}-${d}`;
}

/** Data e hora no formato do MS-DOS (meia-noite do dia). */
export function dataDos(data: string): { data: number; hora: number } {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number];
  return { data: ((a - 1980) << 9) | (m << 5) | d, hora: 0 };
}

// ------------------------------------------------------------ binários de fora

/** SHA-256 dos modelos MediaPipe fixados no runtime.sh: nome -> sha256. */
export function shaModelosMediapipe(runtimeSh: string): Map<string, string> {
  const texto = readFileSync(runtimeSh, 'utf8');
  const valor = (v: string) => new RegExp(`^${v}=(\\S+)$`, 'm').exec(texto)?.[1];
  const r = new Map<string, string>();
  for (const k of ['ROSTO', 'MASCARA', 'DETECTOR']) {
    const nome = valor(`MODELO_${k}_NOME`);
    const sha = valor(`MODELO_${k}_SHA256`);
    if (!nome || !sha || !/^[0-9a-f]{64}$/.test(sha)) throw new ErroZip(`Não achei MODELO_${k}_NOME/SHA256 em ${runtimeSh}.`);
    r.set(nome, sha);
  }
  return r;
}

export function sha256Arquivo(caminho: string): string {
  return createHash('sha256').update(readFileSync(caminho)).digest('hex');
}

function candidatasModelos(): string[] {
  const c = [join(RAIZ, 'ferramentas', 'saida', 'mediapipe-modelos')];
  const motor = process.env.SEUEDITOR_MOTOR?.trim();
  if (motor) c.push(join(resolve(motor), 'runtime', 'mediapipe', 'modelos'));
  c.push(join(RAIZ, 'testes', 'saidas', '.motor', 'runtime', 'mediapipe', 'modelos'));
  return c;
}

/** Acha a pasta de modelos íntegra (todos os SHA-256 batem). */
export function localizarModelos(esperados: Map<string, string>, pasta?: string): string {
  const lista = pasta ? [resolve(pasta)] : candidatasModelos();
  const problemas: string[] = [];
  for (const p of lista) {
    if (!existsSync(p)) {
      problemas.push(`${p}: não existe`);
      continue;
    }
    const ruins = [...esperados].filter(([nome, sha]) => !existsSync(join(p, nome)) || sha256Arquivo(join(p, nome)) !== sha).map(([n]) => n);
    if (ruins.length === 0) return p;
    problemas.push(`${p}: faltam ou não batem ${ruins.join(', ')}`);
  }
  throw new ErroZip(
    `Modelos do MediaPipe não encontrados ou com SHA-256 diferente do runtime.sh (${problemas.join('; ')}).`,
    'Rode o instalador/runtime.sh num motor de desenvolvimento (SEUEDITOR_MOTOR) ou passe --modelos-mediapipe <pasta>.',
  );
}

/** Confere que é um Mach-O arm64 e, se pedido, que responde a versão fixada. */
export function conferirWhisper(caminho: string, executar: boolean): void {
  if (!existsSync(caminho)) {
    throw new ErroZip(`O whisper-cli não existe em ${caminho}.`, 'Compile com `sh ferramentas/compilar-whisper.sh` ou passe --whisper <caminho>.');
  }
  const cab = readFileSync(caminho).subarray(0, 8);
  // MH_MAGIC_64 (0xfeedfacf, little-endian) e CPU_TYPE_ARM64 (0x0100000c).
  if (cab.length < 8 || cab.readUInt32LE(0) !== 0xfeedfacf || cab.readUInt32LE(4) !== 0x0100000c) {
    throw new ErroZip(`${caminho} não é um binário Mach-O arm64.`);
  }
  if (!executar || process.platform !== 'darwin' || process.arch !== 'arm64') return;
  const r = spawnSync(caminho, ['--version'], { encoding: 'utf8', timeout: 30_000 });
  const saida = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0 || !new RegExp(`version: ${VERSAO_WHISPER.replace(/\./g, '\\.')}\\s*$`, 'm').test(saida)) {
    throw new ErroZip(`O whisper-cli em ${caminho} não é a versão ${VERSAO_WHISPER} (saída: ${saida.trim().slice(0, 200)}).`);
  }
}

/** Confere DOS/PE32+ AMD64 antes de empacotar; executa só em Windows. */
export function conferirWhisperWindows(caminho: string, executar: boolean): void {
  if (!existsSync(caminho)) {
    throw new ErroZip(`O whisper-cli.exe não existe em ${caminho}.`, 'Compile com ferramentas/compilar-whisper-win.ps1 ou passe --whisper-windows <caminho>.');
  }
  const b = readFileSync(caminho);
  const pe = b.length >= 64 ? b.readUInt32LE(60) : -1;
  if (b.length < 64 || b.toString('ascii', 0, 2) !== 'MZ' || pe < 64 || pe + 26 > b.length
      || b.readUInt32LE(pe) !== 0x00004550 || b.readUInt16LE(pe + 4) !== 0x8664 || b.readUInt16LE(pe + 24) !== 0x20b) {
    throw new ErroZip(`${caminho} não é um binário PE32+ x64 válido.`);
  }
  if (!executar || process.platform !== 'win32') return;
  const r = spawnSync(caminho, ['--version'], { encoding: 'utf8', timeout: 30_000 });
  const saida = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0 || !new RegExp(`version: ${VERSAO_WHISPER.replace(/\./g, '\\.')}\\s*$`, 'm').test(saida)) {
    throw new ErroZip(`O whisper-cli.exe em ${caminho} não é a versão ${VERSAO_WHISPER} (saída: ${saida.trim().slice(0, 200)}).`);
  }
}

// ------------------------------------------------------------ lista de entradas

export function modoDe(caminho: string): number {
  return caminho.endsWith('.sh') || basename(caminho) === 'whisper-cli' ? 0o755 : 0o644;
}

export function excluido(nome: string): boolean {
  return NOMES_EXCLUIDOS.has(nome) || nome.startsWith('._');
}

/** Compara pelos bytes UTF-8 (ordem estável, independente de locale). */
export function compararCaminhos(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/** Arquivos de `pacote/` que entram no ZIP (sem os binários de fora). */
export function listarPacote(pacote: string): Entrada[] {
  const r: Entrada[] = [];
  const andar = (dir: string, rel: string) => {
    for (const nome of readdirSync(dir)) {
      if (excluido(nome)) continue;
      const caminho = rel ? `${rel}/${nome}` : nome;
      if (PASTAS_SUBSTITUIDAS.includes(caminho)) continue;
      const origem = join(dir, nome);
      const st = lstatSync(origem);
      if (st.isSymbolicLink()) throw new ErroZip(`Link simbólico no pacote não é suportado: ${origem}.`);
      if (st.isDirectory()) andar(origem, caminho);
      else if (st.isFile()) r.push({ caminho, origem, modo: modoDe(caminho) });
    }
  };
  andar(pacote, '');
  return r;
}

/** Confere o pacote: obrigatórios e o acervo de som (fora do git) completo. */
export function conferirPacote(pacote: string, entradas: Entrada[], plataforma: OpcoesZip['plataforma'] = 'macos'): string[] {
  const avisos: string[] = [];
  const tem = new Set(entradas.map((e) => e.caminho));
  const obrigatorios = plataforma === 'macos' ? OBRIGATORIOS : [...OBRIGATORIOS, ...OBRIGATORIOS_WINDOWS];
  const faltam = obrigatorios.filter((o) => !tem.has(o));
  if (faltam.length) throw new ErroZip(`O pacote está incompleto: faltam ${faltam.join(', ')}.`);
  const catalogo = JSON.parse(readFileSync(join(pacote, 'som', 'catalogo.json'), 'utf8')) as {
    faixas?: { arquivo: string }[];
    sfx?: { arquivo: string }[];
  };
  const audio = [...(catalogo.faixas ?? []), ...(catalogo.sfx ?? [])].map((x) => `som/${x.arquivo}`);
  const semArquivo = audio.filter((a) => !tem.has(a));
  if (semArquivo.length) {
    throw new ErroZip(
      `O acervo de som está incompleto: ${semArquivo.length} arquivo(s) do som/catalogo.json não estão em pacote/som (ex.: ${semArquivo.slice(0, 3).join(', ')}).`,
      'O áudio fica fora do git (T12): regenere com `ferramentas/catalogar-som.ts` antes de gerar o ZIP.',
    );
  }
  const noCatalogo = new Set(audio);
  const sobrando = [...tem].filter((c) => /^som\/(faixas|sfx)\//.test(c) && !noCatalogo.has(c));
  if (sobrando.length) avisos.push(`Arquivos de áudio fora do catálogo entram no ZIP: ${sobrando.join(', ')}.`);
  return avisos;
}

export type Fontes = { whisper?: string; whisperWindows?: string; modelosMediapipe: string };

/** Lista completa e ordenada do ZIP. */
export function listarEntradas(pacote: string, fontes: Fontes, esperados: Map<string, string>): Entrada[] {
  const entradas = listarPacote(pacote);
  if (fontes.whisper) entradas.push({ caminho: DESTINO_WHISPER, origem: fontes.whisper, modo: 0o755 });
  if (fontes.whisperWindows) entradas.push({ caminho: DESTINO_WHISPER_WINDOWS, origem: fontes.whisperWindows, modo: 0o644 });
  for (const nome of [...esperados.keys()]) {
    entradas.push({ caminho: `${DESTINO_MODELOS}/${nome}`, origem: join(fontes.modelosMediapipe, nome), modo: 0o644 });
  }
  entradas.sort((a, b) => compararCaminhos(a.caminho, b.caminho));
  for (let i = 1; i < entradas.length; i++) {
    if (entradas[i]!.caminho === entradas[i - 1]!.caminho) throw new ErroZip(`Entrada duplicada no ZIP: ${entradas[i]!.caminho}.`);
  }
  return entradas;
}

// ------------------------------------------------------------ escrita do ZIP

export type EntradaEscrita = { caminho: string; bytes: number; bytesZip: number };

/**
 * Monta o ZIP (formato PKZIP 2.0, sem ZIP64, sem campos extras) em memória.
 * Todas as entradas têm a mesma data e a permissão Unix nos atributos externos.
 */
export function montarZip(entradas: Entrada[], data: string): { zip: Buffer; escritas: EntradaEscrita[] } {
  const dos = dataDos(data);
  const partes: Buffer[] = [];
  const central: Buffer[] = [];
  const escritas: EntradaEscrita[] = [];
  let offset = 0;
  for (const e of entradas) {
    const nome = Buffer.from(e.caminho, 'utf8');
    const original = readFileSync(e.origem);
    // CMD exige CRLF também quando o pacote é preparado em um checkout macOS.
    const conteudo = e.caminho.endsWith('.cmd')
      ? Buffer.from(original.toString('utf8').replace(/\r?\n/g, '\r\n'), 'utf8')
      : original;
    const comprimido = deflateRawSync(conteudo, { level: 9 });
    const usarDeflate = comprimido.length < conteudo.length;
    const dados = usarDeflate ? comprimido : conteudo;
    const crc = crc32(conteudo) >>> 0;
    if (offset > 0xffffffff || conteudo.length > 0xffffffff) throw new ErroZip('O ZIP passou de 4 GB (ZIP64 não suportado).');

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // versão necessária: 2.0
    local.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    local.writeUInt16LE(usarDeflate ? 8 : 0, 8);
    local.writeUInt16LE(dos.hora, 10);
    local.writeUInt16LE(dos.data, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(conteudo.length, 22);
    local.writeUInt16LE(nome.length, 26);
    local.writeUInt16LE(0, 28);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE((3 << 8) | 20, 4); // feito por: Unix, 2.0
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(usarDeflate ? 8 : 0, 10);
    cd.writeUInt16LE(dos.hora, 12);
    cd.writeUInt16LE(dos.data, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(dados.length, 20);
    cd.writeUInt32LE(conteudo.length, 24);
    cd.writeUInt16LE(nome.length, 28);
    cd.writeUInt16LE(0, 30); // extra
    cd.writeUInt16LE(0, 32); // comentário
    cd.writeUInt16LE(0, 34); // disco
    cd.writeUInt16LE(0, 36); // atributos internos
    cd.writeUInt32LE(((0o100000 | e.modo) << 16) >>> 0, 38); // arquivo regular + permissão
    cd.writeUInt32LE(offset, 42);

    partes.push(local, nome, dados);
    central.push(cd, nome);
    offset += local.length + nome.length + dados.length;
    escritas.push({ caminho: e.caminho, bytes: conteudo.length, bytesZip: local.length + nome.length + dados.length + cd.length + nome.length });
  }
  const tamanhoCentral = central.reduce((s, b) => s + b.length, 0);
  if (entradas.length > 0xffff) throw new ErroZip('Entradas demais para um ZIP sem ZIP64.');
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(0, 4);
  fim.writeUInt16LE(0, 6);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(tamanhoCentral, 12);
  fim.writeUInt32LE(offset, 16);
  fim.writeUInt16LE(0, 20);
  return { zip: Buffer.concat([...partes, ...central, fim]), escritas };
}

/** Lê o diretório central de um ZIP: caminho, permissão e tamanho. */
export function lerIndiceZip(zip: Buffer): { caminho: string; modo: number; bytes: number; data: number; hora: number }[] {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (fim < 0) throw new ErroZip('Fim do diretório central não encontrado.');
  const total = zip.readUInt16LE(fim + 10);
  let p = zip.readUInt32LE(fim + 16);
  const r = [];
  for (let i = 0; i < total; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new ErroZip('Diretório central corrompido.');
    const n = zip.readUInt16LE(p + 28);
    const x = zip.readUInt16LE(p + 30);
    const c = zip.readUInt16LE(p + 32);
    r.push({
      caminho: zip.subarray(p + 46, p + 46 + n).toString('utf8'),
      modo: (zip.readUInt32LE(p + 38) >>> 16) & 0o7777,
      bytes: zip.readUInt32LE(p + 24),
      hora: zip.readUInt16LE(p + 12),
      data: zip.readUInt16LE(p + 14),
    });
    p += 46 + n + x + c;
  }
  return r;
}

// ------------------------------------------------------------ relatório

export function relatorioPastas(escritas: EntradaEscrita[]): PastaRelatorio[] {
  const m = new Map<string, PastaRelatorio>();
  for (const e of escritas) {
    const partes = e.caminho.split('/');
    // som/ e instalador/ são divididos um nível abaixo (acervo e binários pesam).
    const pasta = partes.length === 1 ? '(raiz)' : ['som', 'instalador'].includes(partes[0]!) && partes.length > 2 ? `${partes[0]}/${partes[1]}` : partes[0]!;
    const r = m.get(pasta) ?? { pasta, arquivos: 0, bytes: 0, bytesZip: 0 };
    r.arquivos++;
    r.bytes += e.bytes;
    r.bytesZip += e.bytesZip;
    m.set(pasta, r);
  }
  return [...m.values()].sort((a, b) => b.bytesZip - a.bytesZip || compararCaminhos(a.pasta, b.pasta));
}

export function formatarMB(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function textoRelatorio(r: Relatorio): string {
  const linhas = [
    `Seu Editor ${r.versao} (${r.data}; ${r.plataforma})`,
    `ZIP: ${r.zip}`,
    `SHA-256: ${r.sha256}`,
    `Tamanho: ${formatarMB(r.bytes)} (${r.bytes} bytes; conteúdo descompactado ${formatarMB(r.bytesConteudo)}; ${r.arquivos} arquivos)`,
    `Meta: abaixo de ${formatarMB(r.metaBytes)} -> ${r.dentroDaMeta ? 'OK' : 'ACIMA DA META'}`,
    '',
    'Pasta                        Arquivos   Descompactado        No ZIP',
  ];
  for (const p of r.pastas) {
    linhas.push(`${p.pasta.padEnd(28)} ${String(p.arquivos).padStart(8)}   ${formatarMB(p.bytes).padStart(13)}   ${formatarMB(p.bytesZip).padStart(11)}`);
  }
  return linhas.join('\n');
}

// ------------------------------------------------------------ geração

export function gerarZip(opcoes: OpcoesZip = {}): { relatorio: Relatorio; avisos: string[] } {
  const plataforma = opcoes.plataforma ?? 'macos';
  if (!['macos', 'windows', 'universal'].includes(plataforma)) throw new ErroZip(`Plataforma desconhecida: ${plataforma}. Use macos, windows ou universal.`);
  const pacote = resolve(opcoes.pacote ?? join(RAIZ, 'pacote'));
  const saida = resolve(opcoes.saida ?? join(RAIZ, 'dist'));
  const versao = lerVersao(pacote);
  const data = dataNoChangelog(readFileSync(join(pacote, 'CHANGELOG.md'), 'utf8'), versao);
  const esperados = shaModelosMediapipe(join(pacote, 'instalador', 'runtime.sh'));
  const whisper = plataforma === 'windows' ? undefined : resolve(opcoes.whisper ?? join(RAIZ, 'ferramentas', 'saida', 'whisper-cli'));
  const whisperWindows = plataforma === 'macos' ? undefined : resolve(opcoes.whisperWindows ?? join(RAIZ, 'ferramentas', 'saida', 'whisper-cli.exe'));
  if (whisper) conferirWhisper(whisper, !opcoes.semConferirWhisper);
  if (whisperWindows) conferirWhisperWindows(whisperWindows, !opcoes.semConferirWhisper);
  const modelosMediapipe = localizarModelos(esperados, opcoes.modelosMediapipe);

  const entradas = listarEntradas(pacote, { whisper, whisperWindows, modelosMediapipe }, esperados);
  const avisos = conferirPacote(pacote, entradas, plataforma);
  const { zip, escritas } = montarZip(entradas, data);

  mkdirSync(saida, { recursive: true });
  const nome = `seueditor-${versao}${!opcoes.plataforma || plataforma === 'universal' ? '' : `-${plataforma}`}.zip`;
  const destino = join(saida, nome);
  const tmp = `${destino}.tmp`;
  writeFileSync(tmp, zip);
  renameSync(tmp, destino);
  const sha256 = createHash('sha256').update(zip).digest('hex');
  writeFileSync(`${destino}.sha256`, `${sha256}  ${nome}\n`);

  const relatorio: Relatorio = {
    plataforma,
    versao,
    data,
    zip: destino,
    sha256,
    bytes: zip.length,
    bytesConteudo: escritas.reduce((s, e) => s + e.bytes, 0),
    arquivos: entradas.length,
    metaBytes: META_BYTES,
    dentroDaMeta: zip.length < META_BYTES,
    pastas: relatorioPastas(escritas),
    origens: { whisper, whisperWindows, modelosMediapipe },
  };
  if (!relatorio.dentroDaMeta) avisos.push(`O ZIP tem ${formatarMB(zip.length)}, acima da meta de ${formatarMB(META_BYTES)}.`);
  return { relatorio, avisos };
}

// ------------------------------------------------------------ CLI

function principal(argv: string[]): number {
  const json = argv.includes('--json');
  const opcoes: OpcoesZip = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const valor = () => {
      const v = argv[++i];
      if (!v) throw new ErroZip(`Falta o valor de ${a}.`);
      return v;
    };
    if (a === '--json') continue;
    else if (a === '--saida') opcoes.saida = valor();
    else if (a === '--whisper') opcoes.whisper = valor();
    else if (a === '--whisper-windows') opcoes.whisperWindows = valor();
    else if (a === '--plataforma') {
      const p = valor();
      if (p !== 'macos' && p !== 'windows' && p !== 'universal') throw new ErroZip(`Plataforma desconhecida: ${p}. Use macos, windows ou universal.`);
      opcoes.plataforma = p;
    }
    else if (a === '--modelos-mediapipe') opcoes.modelosMediapipe = valor();
    else if (a === '--ajuda' || a === '-h') {
      console.log('Uso: node ferramentas/gerar-zip.ts [--plataforma universal|macos|windows] [--saida dist] [--whisper <whisper-cli>] [--whisper-windows <whisper-cli.exe>] [--modelos-mediapipe <pasta>] [--json]\nPadrão: universal (exige os binários macOS arm64 e Windows x64).');
      return 0;
    } else throw new ErroZip(`Opção desconhecida: ${a}.`);
  }
  try {
    const { relatorio, avisos } = gerarZip(opcoes);
    if (json) console.log(JSON.stringify({ ok: true, dados: relatorio, erros: [], avisos }, null, 2));
    else {
      console.log(textoRelatorio(relatorio));
      for (const a of avisos) console.log(`AVISO: ${a}`);
    }
    return 0;
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : String(e);
    const dica = e instanceof ErroZip ? e.dica : undefined;
    if (json) console.log(JSON.stringify({ ok: false, dados: null, erros: [{ codigo: 'zip-falhou', mensagem, ...(dica ? { dica } : {}) }], avisos: [] }, null, 2));
    else console.error(`ERRO: ${mensagem}${dica ? `\nO que fazer: ${dica}` : ''}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = principal(process.argv.slice(2));
  } catch (e) {
    console.error(`ERRO: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  }
}

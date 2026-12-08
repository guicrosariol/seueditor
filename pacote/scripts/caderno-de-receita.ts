// Caderno de Receita (V26): o que os blocos do estilo precisam do plano e do compor.
//
// - `marcasDasAncoras`: a `lista-ingredientes` tica cada ingrediente no quadro em que a fala o cita.
//   O plano (`validarDecupagem`, com as palavras da timeline) troca as `ancoras` do evento pelas
//   `marcas` (s desde o início do bloco, uma por linha), que o bloco e o plano de som leem. Regra do
//   ticket: o tique cai na palavra com erro ≤ 1 quadro (o quadro em que a palavra começa, para baixo).
// - `prepararFotosFita`: a `foto-fita` mostra quadros congelados do próprio vídeo. O compor tira cada
//   quadro do `base.mp4` (vídeo editado) nos instantes de `quadros` e grava em assets/fotos/ (pasta
//   própria: a assets/imagens/ é dos blocos de imagem do V21, que apagam o que não é deles).
// - `SFX_NAS_MARCAS` e `sfxExtrasCaderno`: os SFX que dependem dos parâmetros (o tique de cada
//   ingrediente na marca da fala; o pop-seco de cada foto a mais da `foto-fita`). O catálogo só tem os
//   fixos (t = 0); o plano de som acrescenta estes.

import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { extname, isAbsolute, join, resolve } from 'node:path';
import type { Mensagem } from './cli.ts';
import { normalizarPalavra } from './legenda.ts';

export const ID_CADERNO_DE_RECEITA = 'caderno-de-receita';
const FPS = 30;

/** Blocos cujas `ancoras` (palavras da fala) viram `marcas` no plano. */
export const BLOCOS_COM_ANCORAS: ReadonlySet<string> = new Set(['lista-ingredientes']);

/** SFX em cada marca do bloco (além dos do catálogo, que são fixos). */
export const SFX_NAS_MARCAS: Readonly<Record<string, { familia: 'tick-sutil'; ganho_db: number }>> = {
  'lista-ingredientes': { familia: 'tick-sutil', ganho_db: -16 },
};

/** SFX de cada foto a mais da `foto-fita` (a primeira cai com o papel do t = 0); as fotos caem a cada 0,6 s. */
export const SFX_FOTO_FITA = { familia: 'pop-seco' as const, ganho_db: -18, passoS: 0.6 };

/** Os SFX que o bloco ganha pelos parâmetros (além dos fixos do catálogo), em s desde o início do bloco. */
export function sfxExtrasCaderno(bloco: string, parametros: Record<string, unknown>, durS: number): { t: number; familia: 'tick-sutil' | 'pop-seco'; ganho_db: number }[] {
  const out: { t: number; familia: 'tick-sutil' | 'pop-seco'; ganho_db: number }[] = [];
  const m = SFX_NAS_MARCAS[bloco];
  if (m && parametros.modo !== 'resumo') {
    const bruto = parametros.marcas;
    const lista = Array.isArray(bruto) ? bruto : typeof bruto === 'string' ? bruto.split(/[\n,;]+/) : [];
    for (const x of lista) {
      const t = Math.floor(Number(String(x).trim()) * FPS + 1e-6) / FPS;
      if (Number.isFinite(t) && t > 0 && t < durS) out.push({ t, familia: m.familia, ganho_db: m.ganho_db });
    }
  }
  if (bloco === 'foto-fita') {
    const qtd = (k: string) => (Array.isArray(parametros[k]) ? (parametros[k] as unknown[]).length : typeof parametros[k] === 'string' ? String(parametros[k]).split('\n').filter((x) => x.trim()).length : 0);
    const n = Math.min(3, Math.max(qtd('imagens'), qtd('quadros')));
    for (let k = 1; k < n; k++) {
      const t = Math.round(k * SFX_FOTO_FITA.passoS * FPS) / FPS;
      if (t < durS) out.push({ t, familia: SFX_FOTO_FITA.familia, ganho_db: SFX_FOTO_FITA.ganho_db });
    }
  }
  return out;
}

export type PalavraTempo = { texto: string; inicio: number; fim: number };

/**
 * Instantes (s desde `inicio`, no quadro) de cada âncora: a próxima palavra ouvida, em ordem, dentro
 * do evento (com 0,3 s de folga antes), que bate com a âncora (sem acento e caixa; 4+ letras casam
 * por prefixo: "ovo" ≠ "ovos", "farinha" casa "farinhas"). O instante é o quadro em que a palavra
 * começa, arredondado para baixo (o tique nunca vem depois da palavra; erro < 1 quadro). Âncora não
 * achada: a anterior + 0,6 s, e ela entra em `faltando`.
 */
export function marcasDasAncoras(ancoras: readonly string[], palavras: readonly PalavraTempo[], inicio: number, fim: number): { marcas: number[]; faltando: string[] } {
  const janela = palavras.filter((p) => p.inicio >= inicio - 0.3 && p.inicio < fim);
  const marcas: number[] = [];
  const faltando: string[] = [];
  let k = 0;
  let ant = 0;
  for (const a of ancoras) {
    const alvo = normalizarPalavra(String(a).trim().split(/\s+/)[0] ?? '');
    let achou = -1;
    for (let i = k; i < janela.length; i++) {
      const n = normalizarPalavra(janela[i]!.texto);
      if (alvo && (n === alvo || (alvo.length >= 4 && n.startsWith(alvo)))) {
        achou = i;
        break;
      }
    }
    let t: number;
    if (achou >= 0) {
      t = Math.max(ant, Math.floor(Math.max(0, janela[achou]!.inicio - inicio) * FPS + 1e-6) / FPS);
      k = achou + 1;
    } else {
      faltando.push(String(a));
      t = Math.floor(Math.min(Math.max(0, fim - inicio - 0.4), ant + 0.6) * FPS) / FPS;
    }
    marcas.push(Number(t.toFixed(4)));
    ant = t;
  }
  return { marcas, faltando };
}

/**
 * Os parâmetros do evento com as `marcas` resolvidas das `ancoras` (só nos blocos de
 * `BLOCOS_COM_ANCORAS`, só se o plano não trouxe `marcas` e há palavras). Sem mudança, o mesmo objeto.
 */
export function parametrosComMarcas(
  bloco: string | null | undefined,
  parametros: Record<string, unknown>,
  palavras: readonly PalavraTempo[] | undefined,
  inicio: number,
  fim: number,
): { parametros: Record<string, unknown>; faltando: string[] } {
  if (!bloco || !BLOCOS_COM_ANCORAS.has(bloco) || !palavras?.length) return { parametros, faltando: [] };
  const ancoras = Array.isArray(parametros.ancoras) ? parametros.ancoras.map(String).filter((x) => x.trim()) : [];
  const temMarcas = typeof parametros.marcas === 'string' && parametros.marcas.trim() !== '';
  if (!ancoras.length || temMarcas) return { parametros, faltando: [] };
  const r = marcasDasAncoras(ancoras, palavras, inicio, fim);
  return { parametros: { ...parametros, marcas: r.marcas.map((x) => x.toFixed(4)).join('\n') }, faltando: r.faltando };
}

// ------------------------------------------------------------ fotos com fita (quadros do vídeo)

type EventoFoto = { id: string; bloco: string | null; parametros: Record<string, unknown> };
type Ffmpeg = (args: string[]) => Promise<void>;

/**
 * Prepara as fotos da `foto-fita`: os `quadros` (s do vídeo editado) viram JPGs tirados do `base.mp4`
 * (`assets/fotos/<evento>-q<quadro>.jpg`); as `imagens` do usuário são ligadas em assets/fotos/. O
 * parâmetro `imagens` passa a apontar para lá. Os arquivos da pasta que nenhum evento usa são apagados.
 */
export async function prepararFotosFita(
  eventos: EventoFoto[],
  opcoes: { pasta: string; assets: string; base: string; duracaoS: number; ffmpeg: Ffmpeg; ligar: (de: string, para: string) => void },
): Promise<{ vivas: Set<string>; avisos: Mensagem[] }> {
  const pastaImagens = join(opcoes.assets, 'fotos');
  const vivas = new Set<string>();
  const avisos: Mensagem[] = [];
  for (const e of eventos) {
    if (e.bloco !== 'foto-fita') continue;
    const quadros = (Array.isArray(e.parametros.quadros) ? e.parametros.quadros : []).map((x) => Number(String(x).replace(',', '.'))).filter((x) => Number.isFinite(x));
    const dadas = (Array.isArray(e.parametros.imagens) ? e.parametros.imagens : []).map((x) => String(x).trim()).filter(Boolean);
    const saida: string[] = [];
    for (const [k, bruto] of dadas.entries()) {
      if (bruto.startsWith('assets/fotos/')) {
        saida.push(bruto);
        vivas.add(bruto.slice('assets/fotos/'.length));
        continue;
      }
      const arq = isAbsolute(bruto) ? bruto : resolve(opcoes.pasta, bruto);
      if (!existsSync(arq)) {
        avisos.push({ codigo: 'imagem-inexistente', mensagem: `${e.id}: não achei a foto "${bruto}"; ela ficou de fora.`, dica: 'Use o caminho do arquivo em recebidos/ (absoluto ou relativo à pasta do projeto).' });
        continue;
      }
      const nome = `${e.id}-u${k}${extname(arq).toLowerCase()}`;
      opcoes.ligar(arq, join(pastaImagens, nome));
      vivas.add(nome);
      saida.push(`assets/fotos/${nome}`);
    }
    for (const t of quadros) {
      if (saida.length >= 3) break;
      if (t < 0 || t > opcoes.duracaoS) {
        avisos.push({ codigo: 'foto-fora-do-video', mensagem: `${e.id}: o instante ${t} s está fora do vídeo editado (0 a ${opcoes.duracaoS.toFixed(1)} s).` });
        continue;
      }
      const nome = `${e.id}-q${Math.round(t * FPS)}.jpg`;
      const destino = join(pastaImagens, nome);
      if (!existsSync(destino)) {
        mkdirSync(pastaImagens, { recursive: true });
        await opcoes.ffmpeg(['-ss', (Math.round(t * FPS) / FPS + 0.5 / FPS).toFixed(4), '-i', opcoes.base, '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '3', destino]);
      }
      vivas.add(nome);
      saida.push(`assets/fotos/${nome}`);
    }
    if (!saida.length) avisos.push({ codigo: 'foto-fita-sem-foto', mensagem: `${e.id}: as fotos com fita estão sem foto (nem \`quadros\` nem \`imagens\`).`, dica: 'Ponha em `quadros` os instantes (s do vídeo editado) em que a comida aparece bem.' });
    e.parametros = { ...e.parametros, imagens: saida.slice(0, 3) };
  }
  if (existsSync(pastaImagens)) for (const f of readdirSync(pastaImagens)) if (!vivas.has(f)) rmSync(join(pastaImagens, f), { force: true });
  return { vivas, avisos };
}

// HEIC sintético para os testes do T10.
//
// O ffmpeg do motor codifica HEVC (libx265) mas não tem muxer HEIF. Então o
// HEVC sai num MP4 de um quadro só e este módulo remonta o mesmo bitstream
// num contêiner HEIF mínimo (ISO/IEC 23008-12): ftyp `heic`, meta com hdlr
// `pict`, pitm, iinf, iloc, iprp (hvcC + ispe) e mdat. Com `grade`, a imagem
// vira uma grade de tiles (item `grid` + iref `dimg`), como as fotos do iPhone.

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { executarBinario } from '../pacote/scripts/motor.ts';

function caixa(tipo: string, ...partes: Buffer[]): Buffer {
  const corpo = Buffer.concat(partes);
  const cab = Buffer.alloc(8);
  cab.writeUInt32BE(8 + corpo.length, 0);
  cab.write(tipo, 4, 'latin1');
  return Buffer.concat([cab, corpo]);
}

function caixaCheia(tipo: string, versao: number, flags: number, ...partes: Buffer[]): Buffer {
  const vf = Buffer.alloc(4);
  vf.writeUInt32BE(((versao & 0xff) << 24) | (flags & 0xffffff), 0);
  return caixa(tipo, vf, ...partes);
}

const u16 = (n: number) => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const u8 = (...n: number[]) => Buffer.from(n);

/** Acha a primeira caixa `tipo` em qualquer profundidade (busca pelo 4CC). */
function acharCaixa(mp4: Buffer, tipo: string): Buffer {
  const i = mp4.indexOf(Buffer.from(tipo, 'latin1'));
  if (i < 4) throw new Error(`caixa ${tipo} não encontrada`);
  const tam = mp4.readUInt32BE(i - 4);
  return mp4.subarray(i - 4, i - 4 + tam);
}

/** Payload da caixa `mdat` do topo (um quadro só, sem outras faixas). */
function payloadMdat(mp4: Buffer): Buffer {
  let o = 0;
  while (o < mp4.length) {
    const tam = mp4.readUInt32BE(o);
    if (mp4.toString('latin1', o + 4, o + 8) === 'mdat') return mp4.subarray(o + 8, o + tam);
    o += tam;
  }
  throw new Error('mdat não encontrado');
}

async function hevcDeUmQuadro(fonte: string, largura: number, altura: number, pasta: string, nome: string): Promise<{ hvcC: Buffer; dados: Buffer }> {
  const mp4 = join(pasta, `${nome}.mp4`);
  const r = await executarBinario('ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', fonte, '-frames:v', '1',
    '-vf', `scale=${largura}:${altura},format=yuv420p`,
    '-c:v', 'libx265', '-x265-params', 'log-level=error:keyint=1', '-tag:v', 'hvc1', '-an', '-f', 'mp4', mp4,
  ]);
  if (r.codigo !== 0) throw new Error(`ffmpeg/x265 falhou: ${r.stderr}`);
  const b = readFileSync(mp4);
  rmSync(mp4, { force: true });
  return { hvcC: acharCaixa(b, 'hvcC'), dados: payloadMdat(b) };
}

/**
 * Escreve um HEIC sintético em `destino`. Sem `grade`, uma imagem só de
 * `largura`×`altura`; com `grade: [colunas, linhas]`, tiles de
 * (largura/colunas)×(altura/linhas) formando a imagem inteira.
 */
export async function escreverHeic(destino: string, largura: number, altura: number, opcoes: { grade?: [number, number]; pasta: string }): Promise<void> {
  const [cols, rows] = opcoes.grade ?? [1, 1];
  const tw = largura / cols;
  const th = altura / rows;
  const tiles: { hvcC: Buffer; dados: Buffer }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Cada tile é um pedaço da mesma imagem de teste (cores e padrões distintos).
      const fonte = `testsrc2=s=${largura}x${altura}:d=1,crop=${tw}:${th}:${c * tw}:${r * th}`;
      tiles.push(await hevcDeUmQuadro(fonte, tw, th, opcoes.pasta, `tile-${r}-${c}`));
    }
  }
  const grade = cols * rows > 1;
  const idsTiles = tiles.map((_, i) => i + 1);
  const idGrade = tiles.length + 1;
  const principal = grade ? idGrade : 1;
  const dadosGrade = Buffer.concat([u8(0, 0, rows - 1, cols - 1), u16(largura), u16(altura)]);
  const blobs = [...tiles.map((t) => t.dados), ...(grade ? [dadosGrade] : [])];
  const ids = [...idsTiles, ...(grade ? [idGrade] : [])];

  const montarMeta = (base: number) => {
    let off = base;
    const entradasIloc = ids.map((id, i) => {
      const e = Buffer.concat([u16(id), u16(0), u16(1), u32(off), u32(blobs[i]!.length)]);
      off += blobs[i]!.length;
      return e;
    });
    const iloc = caixaCheia('iloc', 0, 0, u8(0x44, 0x00), u16(ids.length), ...entradasIloc);
    const infes = ids.map((id) =>
      caixaCheia('infe', 2, grade && id !== idGrade ? 1 : 0, u16(id), u16(0), Buffer.from(id === idGrade ? 'grid' : 'hvc1', 'latin1'), u8(0)),
    );
    const iinf = caixaCheia('iinf', 0, 0, u16(infes.length), ...infes);
    const ispeTile = caixaCheia('ispe', 0, 0, u32(tw), u32(th));
    const ispeGrade = caixaCheia('ispe', 0, 0, u32(largura), u32(altura));
    const ipco = caixa('ipco', tiles[0]!.hvcC, ispeTile, ...(grade ? [ispeGrade] : []));
    const assoc = ids.map((id) => (id === idGrade ? Buffer.concat([u16(id), u8(1, 3)]) : Buffer.concat([u16(id), u8(2, 0x81, 2)])));
    const ipma = caixaCheia('ipma', 0, 0, u32(ids.length), ...assoc);
    const iprp = caixa('iprp', ipco, ipma);
    const hdlr = caixaCheia('hdlr', 0, 0, u32(0), Buffer.from('pict', 'latin1'), u32(0), u32(0), u32(0), u8(0));
    const pitm = caixaCheia('pitm', 0, 0, u16(principal));
    const iref = grade ? [caixaCheia('iref', 0, 0, caixa('dimg', u16(idGrade), u16(idsTiles.length), ...idsTiles.map(u16)))] : [];
    return caixaCheia('meta', 0, 0, hdlr, pitm, iloc, iinf, ...iref, iprp);
  };

  const ftyp = caixa('ftyp', Buffer.from('heic', 'latin1'), u32(0), Buffer.from('mif1heic', 'latin1'));
  const metaProvisoria = montarMeta(0);
  const base = ftyp.length + metaProvisoria.length + 8;
  const meta = montarMeta(base);
  const mdat = caixa('mdat', ...blobs);
  writeFileSync(destino, Buffer.concat([ftyp, meta, mdat]));
}

// V14: conferência da gravação (fundo que confunde a máscara, rosto cortado
// ou fora do quadro, pouca luz) e lista de tomadas.
//
// - Funções puras: máscaras, rostos e quadros sintéticos.
// - Corpus (precisa do motor e dos projetos do T24 em testes/saidas/t24):
//   os três vídeos bons não disparam nenhum aviso.
// - Lento e opcional (SEUEDITOR_TESTE_GRAVACAO=1): deriva vídeos com defeito
//   do IMG_8416 normalizado (escuro, cabeça cortada, outra pessoa atrás,
//   pessoa na TV atrás), rastreia no Chrome do motor e confere os avisos.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executarCli } from '../pacote/scripts/cli.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';
import {
  LIMIARES_GRAVACAO,
  avaliarGravacao,
  avisosGravacao,
  brilhoNaCaixa,
  componentes,
  conferirGravacao,
  excessoCabeca,
  ladosCortados,
  medirQuadroMascara,
  resumirEnquadramento,
  resumirLuz,
  resumirMascara,
  tremorEntre,
  type MedidasGravacao,
} from '../pacote/scripts/conferencia-gravacao.ts';
import { binarioDisponivel, pastaMotor, resolverMediapipe } from '../pacote/scripts/motor.ts';
import { rastrearVideo } from '../pacote/scripts/rastreador.ts';
import { lerRosto, type AmostraRosto, type ArquivoRosto, type Caixa } from '../pacote/scripts/rastreamento.ts';
import { analisarRoteiro, dividirFrases, marcarFrase, montarTomadas, nomesCitados, tabelaTomadas } from '../pacote/scripts/tomadas.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const T24 = join(RAIZ, 'testes', 'saidas', 't24', 'home', 'Documents', 'Seu Editor', 'projetos');
const ROTEIRO = join(RAIZ, 'testes', 'fixtures', 'roteiro-exemplo.txt');

// ------------------------------------------------------------ ajudantes

const W = 90;
const H = 160;

/** Quadro de máscara 90×160 com retângulos (coordenadas em pixels) no valor `v`. */
function quadro(retangulos: [number, number, number, number, number?][], largura = W, altura = H): Uint8Array {
  const q = new Uint8Array(largura * altura);
  for (const [x0, y0, x1, y1, v = 255] of retangulos) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) q[y * largura + x] = v;
  }
  return q;
}

/** "Pessoa": cabeça (30×40) no centro e tronco largo até a base. */
const PESSOA: [number, number, number, number][] = [
  [30, 40, 60, 80],
  [5, 80, 85, 160],
];

function amostra(t: number, caixa: Caixa | null): AmostraRosto {
  return {
    t,
    detectado: !!caixa,
    confianca: caixa ? 0.95 : null,
    interpolado: false,
    caixa,
    olhos: null,
    pontos: null,
    rotacao: null,
    zonas: caixa ? { rosto: { x: caixa.x - 0.05, y: caixa.y - 0.08, w: caixa.w + 0.1, h: caixa.h + 0.12 }, olhos: null, boca: null } : null,
    pessoa: null,
  };
}

function rostoCom(caixas: (Caixa | null)[]): Pick<ArquivoRosto, 'amostras'> {
  return { amostras: caixas.map((c, i) => amostra(i / 10, c)) };
}

const ROSTO_BOM: Caixa = { x: 0.35, y: 0.34, w: 0.32, h: 0.23 };

function medidasBoas(): MedidasGravacao {
  return {
    mascara: { quadros: 100, areaMediana: 0.5, fracaoQuadrosComIlha: 0, fracaoQuadrosComExcesso: 0, tremorMediano: 0.01, incertezaMediana: 0.015 },
    enquadramento: { amostras: 100, fracaoComRosto: 1, fracaoCortado: 0, lados: { topo: 0, base: 0, esquerda: 0, direita: 0 } },
    luz: { quadros: 20, rostoMediana: 0.48, quadroMediana: 0.6 },
  };
}

// ------------------------------------------------------------ máscara

describe('conferência da gravação: máscara', () => {
  it('componentes conexos (vizinhança 4)', () => {
    const q = quadro([[0, 0, 2, 2], [5, 5, 8, 6]], 10, 10);
    const bin = q.map((v) => (v ? 1 : 0));
    assert.deepEqual(componentes(bin, 10, 10).sort((a, b) => a - b), [3, 4]);
    // Diagonal não liga.
    const d = new Uint8Array(9);
    d[0] = 1;
    d[4] = 1;
    assert.equal(componentes(d, 3, 3).length, 2);
  });

  it('pessoa sozinha: sem ilha, sem incerteza; com outra pessoa no fundo: ilha', () => {
    const so = medirQuadroMascara(quadro(PESSOA), W, H);
    assert.equal(so.ilhas, 0);
    assert.equal(so.incerteza, 0);
    assert.ok(so.area > 0.4 && so.area < 0.6);
    const com = medirQuadroMascara(quadro([...PESSOA, [2, 10, 14, 40]]), W, H);
    assert.ok(com.ilhas >= LIMIARES_GRAVACAO.ilhaMinFracaoPessoa, `ilhas ${com.ilhas}`);
    // Farelo (menor que o mínimo) não conta.
    const farelo = medirQuadroMascara(quadro([...PESSOA, [2, 10, 5, 13]]), W, H);
    assert.equal(farelo.ilhas, 0);
  });

  it('borda incerta: pixels cinza contam sobre a área da pessoa', () => {
    const m = medirQuadroMascara(quadro([...PESSOA, [0, 70, 90, 90, 128]]), W, H);
    assert.ok(m.incerteza > 0.1, `incerteza ${m.incerteza}`);
  });

  it('tremor: pixels que trocam de lado sobre a área média', () => {
    const a = quadro(PESSOA);
    assert.equal(tremorEntre(a, a), 0);
    const b = quadro([[30, 40, 60, 80], [5, 82, 85, 160]]);
    const t = tremorEntre(a, b);
    assert.ok(t > 0.02 && t < 0.05, `tremor ${t}`);
  });

  it('excesso ao lado da cabeça: zero na pessoa sozinha, alto com fundo grudado', () => {
    const zona: Caixa = { x: 30 / W, y: 35 / H, w: 30 / W, h: 43 / H };
    assert.equal(excessoCabeca(quadro(PESSOA), W, H, zona), 0);
    const grudado = excessoCabeca(quadro([...PESSOA, [0, 45, 30, 80]]), W, H, zona)!;
    assert.ok(grudado >= LIMIARES_GRAVACAO.cabecaExcessoMin, `excesso ${grudado}`);
    assert.equal(excessoCabeca(quadro(PESSOA), W, H, null), null);
  });

  it('resumo: frações de quadros com ilha/excesso, tremor e incerteza medianos', () => {
    const limpo = quadro(PESSOA);
    const sujo = quadro([...PESSOA, [2, 30, 14, 70]]);
    const bytes = new Uint8Array(W * H * 10);
    for (let k = 0; k < 10; k++) bytes.set(k < 3 ? sujo : limpo, k * W * H);
    const caixa: Caixa = { x: 35 / W, y: 45 / H, w: 20 / W, h: 30 / H };
    const rosto = rostoCom(Array.from({ length: 20 }, () => caixa));
    const r = resumirMascara(bytes, W, H, rosto);
    assert.equal(r.quadros, 10);
    assert.equal(r.fracaoQuadrosComIlha, 0.3);
    assert.equal(r.fracaoQuadrosComExcesso, 0.3, 'a ilha à esquerda da cabeça também é excesso');
    assert.equal(r.tremorMediano, 0);
    assert.equal(r.incertezaMediana, 0);
  });
});

// ------------------------------------------------------------ rosto

describe('conferência da gravação: enquadramento', () => {
  it('rosto inteiro com espaço acima: nada cortado', () => {
    assert.deepEqual(ladosCortados(ROSTO_BOM), []);
  });

  it('topo da cabeça fora (testa perto da borda) e caixa na borda', () => {
    assert.deepEqual(ladosCortados({ x: 0.3, y: 0.05, w: 0.4, h: 0.3 }), ['topo']);
    assert.deepEqual(ladosCortados({ x: 0, y: 0.4, w: 0.3, h: 0.2 }), ['esquerda']);
    assert.deepEqual(ladosCortados({ x: 0.7, y: 0.8, w: 0.3, h: 0.2 }), ['base', 'direita']);
  });

  it('resumo: fração com rosto e fração cortada por lado', () => {
    const cortado: Caixa = { x: 0.3, y: 0.02, w: 0.4, h: 0.3 };
    const r = resumirEnquadramento(rostoCom([ROSTO_BOM, ROSTO_BOM, cortado, cortado, null]));
    assert.equal(r.fracaoComRosto, 0.8);
    assert.equal(r.fracaoCortado, 0.5);
    assert.equal(r.lados.topo, 0.5);
  });
});

// ------------------------------------------------------------ luz

describe('conferência da gravação: luz', () => {
  it('brilho na caixa em luma 0–1 (16–235)', () => {
    const plano = new Uint8Array(100).fill(16);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) plano[y * 10 + x] = 235;
    assert.equal(brilhoNaCaixa(plano, 10, 10, { x: 0, y: 0, w: 0.5, h: 0.5 }), 1);
    assert.equal(brilhoNaCaixa(plano, 10, 10, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }), 0);
    assert.equal(brilhoNaCaixa(plano, 10, 10, null), 0.25);
  });

  it('resumo: mediana do rosto em cada instante e do quadro', () => {
    const w = 10;
    const h = 10;
    const tam = w * h * 1.5;
    const bytes = new Uint8Array(tam * 4);
    for (let k = 0; k < 4; k++) {
      const y = bytes.subarray(k * tam, k * tam + w * h);
      y.fill(16 + 219 * 0.6);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) y[r * w + c] = Math.round(16 + 219 * 0.2);
    }
    const r = resumirLuz(bytes, w, h, 2, rostoCom(Array.from({ length: 20 }, () => ({ x: 0, y: 0, w: 0.5, h: 0.5 }))));
    assert.equal(r.quadros, 4);
    assert.ok(Math.abs(r.rostoMediana! - 0.2) < 0.01);
    assert.ok(Math.abs(r.quadroMediana - 0.5) < 0.01);
    assert.equal(resumirLuz(bytes, w, h, 2, null).rostoMediana, null);
  });
});

// ------------------------------------------------------------ avaliação e avisos

describe('conferência da gravação: avaliação e avisos', () => {
  it('medidas boas: nenhum problema', () => {
    assert.deepEqual(avaliarGravacao(medidasBoas()), []);
  });

  it('cada limiar dispara o seu código', () => {
    const L = LIMIARES_GRAVACAO;
    const casos: [string, (m: MedidasGravacao) => void][] = [
      ['pouca-luz', (m) => (m.luz!.rostoMediana = L.luzRostoMin - 0.01)],
      ['pouca-luz', (m) => ((m.luz!.rostoMediana = null), (m.luz!.quadroMediana = L.luzQuadroMin - 0.01))],
      ['rosto-fora-do-quadro', (m) => (m.enquadramento.fracaoComRosto = L.fracaoMinimaComRosto - 0.01)],
      ['rosto-cortado', (m) => (m.enquadramento.fracaoCortado = L.fracaoRostoCortado)],
      ['fundo-confunde-mascara', (m) => (m.mascara!.fracaoQuadrosComIlha = L.fracaoQuadrosComIlha)],
      ['fundo-confunde-mascara', (m) => (m.mascara!.fracaoQuadrosComExcesso = L.fracaoQuadrosComExcesso)],
      ['fundo-confunde-mascara', (m) => (m.mascara!.tremorMediano = L.tremorMediano)],
      ['fundo-confunde-mascara', (m) => (m.mascara!.incertezaMediana = L.incertezaMediana)],
    ];
    for (const [codigo, mudar] of casos) {
      const m = medidasBoas();
      mudar(m);
      assert.deepEqual(avaliarGravacao(m), [codigo]);
    }
    // Sem rosto em parte do vídeo, a luz do quadro só vale quando não há rosto nenhum.
    const m = medidasBoas();
    m.luz!.quadroMediana = 0.1;
    assert.deepEqual(avaliarGravacao(m), []);
  });

  it('avisos: um por código, com mensagem simples, dica para repassar e os clipes', () => {
    const escuro = medidasBoas();
    escuro.luz!.rostoMediana = 0.18;
    const cortado = medidasBoas();
    cortado.enquadramento.fracaoCortado = 1;
    cortado.enquadramento.lados.topo = 1;
    const avisos = avisosGravacao([
      { clipe: 'clipe-01', medidas: escuro, problemas: avaliarGravacao(escuro) },
      { clipe: 'clipe-02', medidas: cortado, problemas: avaliarGravacao(cortado) },
      { clipe: 'clipe-03', medidas: medidasBoas(), problemas: [] },
    ]);
    assert.deepEqual(avisos.map((a) => a.codigo), ['pouca-luz', 'rosto-cortado']);
    assert.match(avisos[0]!.mensagem, /escuro \(clipe-01\).*18%/);
    assert.match(avisos[1]!.mensagem, /cortado em cima em 100% do tempo \(clipe-02\)/);
    for (const a of avisos) {
      assert.match(a.dica!, /^Diga ao criador: "Na próxima/);
      assert.ok(a.detalhes?.porClipe);
    }
  });
});

// ------------------------------------------------------------ lista de tomadas

describe('lista de tomadas (roteiro de exemplo)', () => {
  const texto = readFileSync(ROTEIRO, 'utf8');
  const frases = analisarRoteiro(texto);
  const lista = montarTomadas(frases);

  it('o roteiro de exemplo tem 30 a 45 s e as marcas planejadas', () => {
    assert.equal(dividirFrases(texto).length, 10);
    assert.ok(lista.duracaoEstimadaS >= 30 && lista.duracaoEstimadaS <= 45, `${lista.duracaoEstimadaS} s`);
    const com = (m: string) => frases.filter((f) => f.marcas.includes(m as never)).map((f) => f.n);
    assert.deepEqual(com('gancho'), [1]);
    assert.deepEqual(com('numero'), [1, 2, 6, 8]);
    assert.deepEqual(com('lista'), [2, 3, 4, 5, 8]);
    assert.deepEqual(com('comparacao'), [4, 6]);
    assert.deepEqual(com('virada'), [7]);
    assert.deepEqual(com('marca'), [4, 5]);
    assert.deepEqual(com('tela'), [9]);
    assert.deepEqual(com('cta'), [10]);
  });

  it('cobre os efeitos planejados: cada técnica das frases tem uma tomada', () => {
    const planejadas = new Set(frases.flatMap((f) => f.efeitos.map((e) => e.tecnica)));
    for (const t of planejadas) assert.ok(lista.tecnicas.includes(t), `sem tomada para ${t}`);
    for (const t of ['legenda-continua', 'troca-plano', 'camera-de-cima', 'print-janela', 'cta-comente', 'lista-marcando', 'numero-destaque', 'antes-depois', 'texto-atras']) {
      assert.ok(lista.tecnicas.includes(t), `faltou ${t}`);
    }
  });

  it('formato fixo: tomada, onde, enquadramento, duração, efeito e material', () => {
    assert.equal(lista.tomadas[0]!.id, 'T01');
    assert.deepEqual(lista.tomadas[0]!.frases, frases.map((f) => f.n));
    for (const t of lista.tomadas) {
      assert.ok(t.onde && t.enquadramento && t.duracaoS > 0 && t.efeitos.length, t.id);
    }
    assert.ok(lista.material.some((m) => /Notion/.test(m)));
    assert.ok(lista.material.some((m) => /Google Agenda/.test(m)));
    assert.ok(lista.material.some((m) => /frase 9/.test(m)));
    const tabela = tabelaTomadas(lista);
    assert.match(tabela.split('\n')[0]!, /^\| Tomada \| Onde \| Enquadramento \| Duração \| Para qual efeito \| Prints e telas a separar \|$/);
    assert.equal(tabela.split('\n').length, lista.tomadas.length + 2);
  });

  it('é determinística e não confunde início de frase nem palavra em caixa alta com nome', () => {
    assert.deepEqual(montarTomadas(analisarRoteiro(texto)), lista);
    assert.deepEqual(nomesCitados('Segundo, o Notion: poderoso.'), ['Notion']);
    assert.deepEqual(nomesCitados('Comenta SEMANA que eu te mando.'), []);
    assert.deepEqual(nomesCitados('uso o chatgpt e o Google Agenda'), ['Google Agenda', 'chatgpt']);
    assert.deepEqual(marcarFrase('O que fazer primeiro.', 1, 3).marcas, []);
  });

  it('CLI: seueditor tomadas <roteiro> --json devolve o envelope com a tabela', async () => {
    let saida = '';
    const codigo = await executarCli(['tomadas', ROTEIRO, '--json'], comandos, { stdout: (t) => (saida += t), stderr: () => {} });
    assert.equal(codigo, 0);
    const env = JSON.parse(saida) as { ok: boolean; dados: { tomadas: unknown[]; tabela: string }; avisos: unknown[] };
    assert.equal(env.ok, true);
    assert.equal(env.dados.tomadas.length, lista.tomadas.length);
    assert.match(env.dados.tabela, /\| T01: /);
  });
});

// ------------------------------------------------------------ corpus (vídeos bons)

const BONS = ['2026-12-06-img-8415', '2026-12-06-img-8416', '2026-12-06-whatsapp'].map((p) => join(T24, p));
const temBons = BONS.every((p) => existsSync(join(p, 'rastreamento', 'clipe-01.mascara.mp4')) && existsSync(join(p, 'normalizados', 'clipe-01.mp4')));
const motorFfmpeg = binarioDisponivel('ffmpeg');
const PULAR_CORPUS = !motorFfmpeg ? `sem ffmpeg em ${pastaMotor()}/runtime` : !temBons ? `sem os projetos do T24 em ${T24}` : false;

describe('conferência da gravação: vídeos bons do corpus (sem falso positivo)', { skip: PULAR_CORPUS }, () => {
  for (const pasta of BONS) {
    it(pasta.split('/').pop()!, async () => {
      const r = await conferirGravacao('clipe-01', {
        video: join(pasta, 'normalizados', 'clipe-01.mp4'),
        rosto: lerRosto(join(pasta, 'rastreamento', 'clipe-01.rosto.json')),
        mascara: join(pasta, 'rastreamento', 'clipe-01.mascara.mp4'),
      });
      assert.deepEqual(r.problemas, [], JSON.stringify(r.medidas));
    });
  }
});

// ------------------------------------------------------------ lento: vídeos derivados com defeito

function motorCompleto(): string | false {
  for (const c of ['ffmpeg', 'ffprobe', 'chrome'] as const) if (!binarioDisponivel(c)) return `sem ${c}`;
  try {
    resolverMediapipe();
  } catch {
    return 'sem MediaPipe no motor';
  }
  return false;
}

const PULAR_LENTO = !process.env.SEUEDITOR_TESTE_GRAVACAO
  ? 'defina SEUEDITOR_TESTE_GRAVACAO=1'
  : PULAR_CORPUS || motorCompleto();

describe('conferência da gravação: casos com defeito (rastreamento real)', { skip: PULAR_LENTO }, () => {
  let pasta: string;
  const ffmpeg = () => join(pastaMotor(), 'runtime', 'ffmpeg', 'ffmpeg');
  const n16 = join(BONS[1]!, 'normalizados', 'clipe-01.mp4');
  const m16 = join(BONS[1]!, 'rastreamento', 'clipe-01.mascara.mp4');
  const n15 = join(BONS[0]!, 'normalizados', 'clipe-01.mp4');
  const m15 = join(BONS[0]!, 'rastreamento', 'clipe-01.mascara.mp4');
  // A saída sai como a do `normalizar`: SAR 1:1, faixa limitada, BT.709.
  const FIM = 'scale=out_range=tv,format=yuv420p,setsar=1';
  const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', '30', '-an'];
  const trecho = (arq: string) => ['-ss', '5', '-t', '8', '-i', arq];

  const casos: { nome: string; args: () => string[]; esperado: string[] }[] = [
    { nome: 'bom', args: () => [...trecho(n16), '-vf', FIM], esperado: [] },
    { nome: 'escuro', args: () => [...trecho(n16), '-vf', `eq=brightness=-0.16:gamma=0.75,${FIM}`], esperado: ['pouca-luz'] },
    { nome: 'cabeca-cortada', args: () => [...trecho(n16), '-vf', `crop=742:1320:169:740,scale=1080:1920,${FIM}`], esperado: ['rosto-cortado'] },
    {
      // Outra pessoa (o IMG_8415 recortado pela máscara, a 35%) mexendo atrás, no alto à esquerda.
      nome: 'pessoa-atras',
      args: () => [
        ...trecho(n16), ...trecho(m16), '-ss', '10', '-t', '8', '-i', n15, '-ss', '10', '-t', '8', '-i', m15,
        '-filter_complex',
        `[3:v]format=gray[m2];[2:v][m2]alphamerge,scale=378:672[p2];[0:v][p2]overlay=x='-60+50*sin(t*1.5)':y=160:format=auto[bg];[1:v]format=gray[m1];[0:v][m1]alphamerge[p1];[bg][p1]overlay=format=auto,${FIM}`,
      ],
      esperado: ['fundo-confunde-mascara'],
    },
    {
      // Fundo = o quadro inteiro do IMG_8415 a 70% (uma pessoa numa TV ou pôster logo atrás).
      nome: 'pessoa-na-tv',
      args: () => [
        ...trecho(n16), ...trecho(m16), '-ss', '10', '-t', '8', '-i', n15,
        '-filter_complex',
        `[2:v]scale=756:1344,pad=1080:1920:0:0:black[tv];[1:v]format=gray[m1];[0:v][m1]alphamerge[p1];[tv][p1]overlay=format=auto,${FIM}`,
      ],
      esperado: ['fundo-confunde-mascara'],
    },
  ];

  before(() => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-gravacao-'));
  });
  after(() => {
    if (!process.env.SEUEDITOR_MANTER_SAIDAS) rmSync(pasta, { recursive: true, force: true });
  });

  for (const caso of casos) {
    it(`${caso.nome}: ${caso.esperado.join(', ') || 'nenhum aviso'}`, async () => {
      const video = join(pasta, `${caso.nome}.mp4`);
      const g = spawnSync(ffmpeg(), ['-v', 'error', '-y', ...caso.args(), ...ENC, video], { encoding: 'utf8', env: { PATH: '' } });
      assert.equal(g.status, 0, g.stderr);
      const mascara = join(pasta, `${caso.nome}.mascara.mp4`);
      const r = await rastrearVideo(video, { pastaTrabalho: join(pasta, `trabalho-${caso.nome}`), destinoMascara: mascara, clipe: 'clipe-01' });
      const c = await conferirGravacao('clipe-01', { video, rosto: r.rosto, mascara });
      process.stderr.write(`  ${caso.nome}: ${JSON.stringify(c.problemas)} ${JSON.stringify(c.medidas)}\n`);
      assert.deepEqual(c.problemas, caso.esperado, JSON.stringify(c.medidas));
    });
  }
});

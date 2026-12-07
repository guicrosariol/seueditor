import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { camposObrigatorios, validarEsquema, type Esquema } from '../pacote/scripts/esquema.ts';
import {
  aplicarMarca,
  esquemaEstilo,
  gerarCss,
  lerEstilo,
  localizarEstilo,
  PASTA_ESTILOS_BASE,
  validarEstilo,
  variaveisCss,
  type Estilo,
} from '../pacote/scripts/estilo.ts';
import {
  analisarCssGoogle,
  baixarFontes,
  facesEmCache,
  fontesDoEstilo,
  lerManifesto,
  type Buscar,
} from '../pacote/scripts/fontes.ts';
import { analisarPerfil } from '../pacote/scripts/perfil.ts';

const CLI = fileURLToPath(new URL('../pacote/scripts/seueditor.ts', import.meta.url));
const ARQ_BASE = join(PASTA_ESTILOS_BASE, 'dinamico-creator.json');
const base = (): Estilo => JSON.parse(readFileSync(ARQ_BASE, 'utf8')) as Estilo;
const temp = mkdtempSync(join(tmpdir(), 'seueditor-estilo-'));
after(() => rmSync(temp, { recursive: true, force: true }));

function rodar(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_PASTA: join(temp, 'pasta'), SEUEDITOR_MOTOR: join(temp, 'motor'), ...env },
  });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Remove o campo em `caminho` (com pontos) de um clone do objeto. */
function semCampo<T>(obj: T, caminho: string): T {
  const copia = structuredClone(obj) as Record<string, unknown>;
  const partes = caminho.split('.');
  let alvo = copia;
  for (const p of partes.slice(0, -1)) alvo = alvo[p] as Record<string, unknown>;
  delete alvo[partes.at(-1)!];
  return copia as T;
}

function existeEm(obj: unknown, caminho: string): boolean {
  let atual = obj;
  for (const p of caminho.split('.')) {
    if (typeof atual !== 'object' || atual === null || !Object.hasOwn(atual, p)) return false;
    atual = (atual as Record<string, unknown>)[p];
  }
  return true;
}

// ---------------------------------------------------------------- schema

describe('contrato do estilo.json', () => {
  it('o estilo-base dinamico-creator é válido', () => {
    assert.deepEqual(validarEstilo(base()), []);
    const e = lerEstilo(ARQ_BASE);
    assert.equal(e.id, 'dinamico-creator');
    assert.equal(e.formato, '9:16');
  });

  it('o estilo-base segue a D14 e a D20', () => {
    const e = base();
    assert.equal(e.cortes.silencio_min_ms, 400);
    assert.equal(e.cortes.respiro_ms, 120);
    assert.equal(e.cortes.manter_ultima_tentativa, true);
    assert.equal(e.cortes.remover_tropecos, true);
    assert.equal(e.cortes.preservar_pausa_dramatica, true);
    assert.equal(e.som.loudness.alvo_lufs, -14);
    assert.equal(e.som.loudness.pico_dbtp, -1);
  });

  it('rejeita estilo sem campo obrigatório, com mensagem clara', () => {
    const problemas = validarEstilo(semCampo(base(), 'cortes.silencio_min_ms'));
    assert.equal(problemas.length, 1);
    assert.equal(problemas[0]!.caminho, 'cortes.silencio_min_ms');
    assert.equal(problemas[0]!.codigo, 'obrigatorio');
    assert.equal(problemas[0]!.mensagem, 'Falta o campo obrigatório `cortes.silencio_min_ms`.');
  });

  it('o validador cobra cada campo obrigatório declarado no schema', () => {
    const e = base();
    const obrigatorios = camposObrigatorios(esquemaEstilo()).filter((c) => existeEm(e, c));
    assert.ok(obrigatorios.length > 100, `poucos obrigatórios: ${obrigatorios.length}`);
    for (const campo of obrigatorios) {
      const problemas = validarEsquema(semCampo(e, campo), esquemaEstilo());
      assert.ok(
        problemas.some((p) => p.codigo === 'obrigatorio' && p.caminho === campo),
        `faltando ${campo} não gerou erro: ${JSON.stringify(problemas)}`,
      );
    }
  });

  it('o estilo-base preenche todos os campos obrigatórios do schema', () => {
    const faltando = camposObrigatorios(esquemaEstilo()).filter((c) => {
      // `tokens.fontes.display.familia` etc. vêm do $ref; os opcionais com filhos obrigatórios não existem.
      const pai = c.split('.').slice(0, -1).join('.');
      return (!pai || existeEm(base(), pai)) && !existeEm(base(), c);
    });
    assert.deepEqual(faltando, []);
  });

  it('mensagens de tipo, enum, faixa, formato e campo desconhecido', () => {
    const e = base() as unknown as Record<string, any>;
    e.formato = '16:9';
    e.cortes.respiro_ms = '120';
    e.cortes.silencio_mn_ms = 300;
    e.tokens.cores.acento = 'amarelo';
    e.som.loudness.pico_dbtp = 2;
    e.movimento.ritmo.intervalo_corte_s = [1];
    const msgs = validarEstilo(e).map((p) => p.mensagem);
    assert.ok(msgs.includes('`formato` deve ser "9:16" (recebido: "16:9").'), msgs.join('\n'));
    assert.ok(msgs.includes('`cortes.respiro_ms` deve ser um número inteiro (recebido: "120").'));
    assert.ok(msgs.includes('Campo desconhecido `cortes.silencio_mn_ms`: confira a grafia ou remova-o.'));
    assert.ok(msgs.includes('`tokens.cores.acento` deve ser cor hexadecimal, ex.: #FF5A36 (recebido: "amarelo").'));
    assert.ok(msgs.includes('`som.loudness.pico_dbtp` deve ser no máximo 0 (recebido: 2).'));
    assert.ok(msgs.includes('`movimento.ritmo.intervalo_corte_s` deve ter exatamente 2 itens (recebido: 1).'));
  });

  it('regras entre campos: cor inexistente, peso que a fonte não tem, respiro grande demais', () => {
    const e = base();
    e.camera_e_legenda.legenda.cor_ativa = 'roxo';
    e.camera_e_legenda.legenda.peso = 300;
    e.cortes.respiro_ms = 250;
    const problemas = validarEstilo(e);
    const caminhos = problemas.map((p) => p.caminho).sort();
    assert.deepEqual(caminhos, [
      'camera_e_legenda.legenda.cor_ativa',
      'camera_e_legenda.legenda.peso',
      'cortes.respiro_ms',
    ]);
    assert.match(problemas.find((p) => p.caminho.endsWith('cor_ativa'))!.mensagem, /"roxo".*não existe em `tokens.cores`/);
  });

  it('o subconjunto do schema é o suportado pelo validador', () => {
    const suportadas = new Set([
      '$schema', '$id', 'title', 'description', '$comment', 'x-formato', 'type', 'required', 'properties',
      'additionalProperties', 'enum', 'const', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
      'minLength', 'pattern', 'items', 'minItems', 'maxItems', 'uniqueItems', '$ref', '$defs',
    ]);
    const visitar = (no: Esquema, onde: string) => {
      for (const [chave, valor] of Object.entries(no)) {
        assert.ok(suportadas.has(chave), `palavra-chave não suportada "${chave}" em ${onde}`);
        if (chave === 'properties' || chave === '$defs') {
          for (const [n, sub] of Object.entries(valor as Record<string, Esquema>)) visitar(sub, `${onde}.${n}`);
        } else if ((chave === 'items' || chave === 'additionalProperties') && typeof valor === 'object') {
          visitar(valor as Esquema, `${onde}.${chave}`);
        }
      }
    };
    visitar(esquemaEstilo(), '#');
  });
});

// ---------------------------------------------------------------- perfil

const PERFIL = `# Perfil

Texto livre que o parser ignora.
- cor_acento: #000000

## Marca
- nome: Ana Souza
- arroba: anasouza
- **Logo**: \`marca/logo.png\`
- cor_principal: #ff5a36
- cor_fundo: #101014
- cor-texto-suave: #AABBCC
- fonte_display: Poppins (900, 800)
- fonte_texto: DM Sans
- slogan: algo
- cor_vazia:

## Notas
- cor_acento: #123456
`;

describe('perfil.md', () => {
  it('lê só a seção Marca, com apelidos e pesos', () => {
    const pasta = join(temp, 'perfil');
    mkdirSync(join(pasta, 'marca'), { recursive: true });
    writeFileSync(join(pasta, 'marca', 'logo.png'), 'png');
    const { marca, avisos } = analisarPerfil(PERFIL, { pastaBase: pasta });
    assert.equal(marca.nome, 'Ana Souza');
    assert.equal(marca.arroba, '@anasouza');
    assert.equal(marca.logo, join(pasta, 'marca', 'logo.png'));
    assert.deepEqual(marca.cores, { acento: '#FF5A36', fundo: '#101014', texto_suave: '#AABBCC' });
    assert.deepEqual(marca.fontes, {
      display: { familia: 'Poppins', pesos: [800, 900] },
      corpo: { familia: 'DM Sans' },
    });
    assert.deepEqual(avisos.map((a) => a.codigo), ['perfil-chave-desconhecida']);
    assert.match(avisos[0]!.mensagem, /slogan/);
  });

  it('avisa quando o logo não existe e quando não há seção Marca', () => {
    const r = analisarPerfil('## Marca\n- logo: nao/existe.png\n', { pastaBase: temp });
    assert.equal(r.avisos[0]?.codigo, 'logo-ausente');
    const vazio = analisarPerfil('# Perfil\n- cor_acento: #FFFFFF\n');
    assert.deepEqual(vazio.marca, { cores: {}, fontes: {} });
    assert.equal(vazio.avisos[0]?.codigo, 'perfil-sem-marca');
  });

  it('rejeita cor e fonte mal escritas, citando a linha', () => {
    assert.throws(
      () => analisarPerfil('## Marca\n- cor_acento: laranja\n- fonte_display: Poppins (bold)\n'),
      (e: unknown) =>
        e instanceof ErroSeuEditor &&
        e.codigo === 'perfil-invalido' &&
        /linha 2: `cor_acento` deve ser uma cor hexadecimal/.test(e.message) &&
        /linha 3: `fonte_display` tem pesos inválidos/.test(e.message),
    );
  });

  it('o perfil.exemplo.md do pacote é válido', () => {
    const texto = readFileSync(join(PASTA_ESTILOS_BASE, 'perfil.exemplo.md'), 'utf8');
    const { marca } = analisarPerfil(texto, { pastaBase: PASTA_ESTILOS_BASE });
    assert.equal(marca.cores.acento, '#FF5A36');
    assert.equal(marca.fontes.display?.familia, 'Poppins');
    assert.equal(marca.arroba, '@anasouza');
  });
});

// ---------------------------------------------------------------- merge

describe('marca do perfil sobre o estilo', () => {
  const { marca } = analisarPerfil(
    '## Marca\n- arroba: @ana\n- cor_acento: #1E40FF\n- cor_fundo: #FAFAFA\n- fonte_display: Poppins (800, 900)\n- fonte_legenda: Poppins (700)\n',
  );

  it('as cores e fontes da marca entram; movimento, câmera, som e cortes ficam iguais', () => {
    const original = base();
    const { estilo, avisos } = aplicarMarca(original, marca);
    assert.equal(estilo.tokens.cores.acento, '#1E40FF');
    assert.equal(estilo.tokens.cores.fundo, '#FAFAFA');
    assert.equal(estilo.tokens.cores.texto, original.tokens.cores.texto);
    assert.equal(estilo.tokens.cores.sobre_acento, '#FFFFFF', 'acento escuro pede texto branco');
    assert.deepEqual(estilo.tokens.fontes.display, { familia: 'Poppins', pesos: [800, 900], fallback: original.tokens.fontes.display.fallback });
    assert.deepEqual(estilo.tokens.fontes.corpo, original.tokens.fontes.corpo);
    // física de movimento e o resto intactos
    assert.deepEqual(estilo.movimento, original.movimento);
    assert.deepEqual(estilo.som, original.som);
    assert.deepEqual(estilo.cortes, original.cortes);
    assert.deepEqual(estilo.tokens.tamanhos, original.tokens.tamanhos);
    assert.deepEqual(estilo.tokens.safe_area, original.tokens.safe_area);
    const { peso, ...legenda } = estilo.camera_e_legenda.legenda;
    const { peso: _p, ...legendaOriginal } = original.camera_e_legenda.legenda;
    assert.deepEqual(legenda, legendaOriginal);
    assert.deepEqual(estilo.camera_e_legenda.punch_in, original.camera_e_legenda.punch_in);
    // a fonte da legenda não tem 900: o peso vira o mais próximo, com aviso
    assert.equal(peso, 700);
    assert.equal(avisos[0]?.codigo, 'peso-legenda-ajustado');
    // o estilo original não muda
    assert.deepEqual(original, base());
  });

  it('no CSS, as variáveis de cor e fonte mudam e as de movimento não', () => {
    const semMarca = new Map(variaveisCss(base()).map((v) => [v.nome, v.valor]));
    const junto = aplicarMarca(base(), marca);
    const comMarca = new Map(variaveisCss(junto.estilo, junto.marca).map((v) => [v.nome, v.valor]));
    assert.equal(comMarca.get('--cor-acento'), '#1E40FF');
    assert.match(comMarca.get('--fonte-display')!, /^"Poppins", /);
    assert.equal(comMarca.get('--marca-arroba'), '"@ana"');
    assert.equal(comMarca.get('--legenda-cor-ativa'), 'var(--cor-acento)');
    for (const [nome, valor] of semMarca) {
      if (/^--(easing|duracao|mola|punch-in|ritmo|stagger|permanencia|tamanho|safe|legenda-(tamanho|caixa$|caixa-(caixa|tamanho|raio|padding|opacidade)|linha-base|max))/.test(nome)) {
        assert.equal(comMarca.get(nome), valor, nome);
      }
    }
  });

  it('--marca-logo aponta para o logo só quando o arquivo existe', () => {
    const logo = join(temp, 'logo.png');
    writeFileSync(logo, 'png');
    const com = variaveisCss(base(), { cores: {}, fontes: {}, logo }).find((v) => v.nome === '--marca-logo');
    assert.equal(com?.valor, `url("file://${logo}")`);
    const sem = variaveisCss(base(), { cores: {}, fontes: {}, logo: join(temp, 'nao-existe.png') }).find((v) => v.nome === '--marca-logo');
    assert.equal(sem?.valor, 'none');
  });

  it('acento claro da marca pede texto preto', () => {
    const r = aplicarMarca(base(), { cores: { acento: '#C6FF3D' }, fontes: {} });
    assert.equal(r.estilo.tokens.cores.sobre_acento, '#000000');
  });
});

// ---------------------------------------------------------------- CSS

describe('CSS do estilo', () => {
  const variaveisDoc = [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map(
    (m) => m[1]!,
  );

  it('TOKENS.md lista as variáveis', () => {
    assert.ok(variaveisDoc.length >= 80, `só ${variaveisDoc.length} variáveis em TOKENS.md`);
    assert.equal(new Set(variaveisDoc).size, variaveisDoc.length, 'variável repetida em TOKENS.md');
  });

  it('o CSS tem uma variável para cada token de TOKENS.md, e nenhuma fora dele', () => {
    const css = gerarCss(base());
    const noCss = [...css.matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!);
    for (const v of variaveisDoc) assert.ok(noCss.includes(v), `falta ${v} no CSS`);
    assert.deepEqual(noCss.filter((v) => !variaveisDoc.includes(v)), []);
    assert.deepEqual(noCss, variaveisDoc, 'a ordem do CSS segue a de TOKENS.md');
    assert.match(css, /:root \{/);
    assert.match(css, /--cor-acento: #FFE14D;/);
    assert.match(css, /--easing-entrada: cubic-bezier\(0\.16, 1, 0\.3, 1\);/);
  });

  it('gera @font-face para as faces em cache, com URL file:// ou prefixo', () => {
    const face = { familia: 'Anton', peso: 400, estilo: 'normal' as const, caminho: '/x/cache/fontes/anton/a b.woff2', unicodeRange: 'U+0000-00FF' };
    const css = gerarCss(base(), { faces: [face] });
    assert.match(css, /@font-face \{\n  font-family: "Anton";\n  font-style: normal;\n  font-weight: 400;\n  font-display: block;\n  src: url\("file:\/\/\/x\/cache\/fontes\/anton\/a%20b\.woff2"\) format\("woff2"\);\n  unicode-range: U\+0000-00FF;\n\}/);
    const relativo = gerarCss(base(), { faces: [face], urlFonte: () => 'fontes/anton/a.woff2' });
    assert.match(relativo, /src: url\("fontes\/anton\/a\.woff2"\)/);
  });
});

// ---------------------------------------------------------------- fontes

const CSS_GOOGLE = (familia: string, pesos: number[]) =>
  pesos
    .flatMap((p) =>
      ['cyrillic', 'latin-ext', 'latin'].map(
        (sub) => `/* ${sub} */
@font-face {
  font-family: '${familia}';
  font-style: normal;
  font-weight: ${p};
  font-display: block;
  src: url(https://fonts.gstatic.com/s/${familia.toLowerCase()}/v1/${sub}-${p}.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`,
      ),
    )
    .join('\n');

function fetchFalso() {
  const chamadas: string[] = [];
  const buscar: Buscar = async (url) => {
    chamadas.push(url);
    const u = new URL(url);
    if (u.hostname === 'fonts.googleapis.com') {
      const [familia, eixo] = u.searchParams.get('family')!.split(':');
      if (familia === 'Inexistente') return new Response('<html>', { status: 400 });
      const pesos = eixo!.replace('wght@', '').split(';').map(Number);
      return new Response(CSS_GOOGLE(familia!, pesos), { status: 200 });
    }
    return new Response(Buffer.concat([Buffer.from('wOF2'), Buffer.from(url)]), { status: 200 });
  };
  return { buscar, chamadas };
}

describe('cache de fontes do Google Fonts', () => {
  it('analisa o CSS do Google com os subconjuntos', () => {
    const faces = analisarCssGoogle(CSS_GOOGLE('Anton', [400]));
    assert.equal(faces.length, 3);
    assert.deepEqual(faces[2], {
      familia: 'Anton',
      peso: 400,
      estilo: 'normal',
      subconjunto: 'latin',
      url: 'https://fonts.gstatic.com/s/anton/v1/latin-400.woff2',
      unicodeRange: 'U+0000-00FF',
    });
  });

  it('as fontes do estilo-base são pedidas uma vez por família', () => {
    assert.deepEqual(fontesDoEstilo(base()), [
      { familia: 'Anton', pesos: [400] },
      { familia: 'Inter', pesos: [500, 700, 800] },
      { familia: 'Montserrat', pesos: [800, 900] },
    ]);
  });

  it('baixa latin e latin-ext, registra licença e é idempotente', async () => {
    const pasta = join(temp, 'cache-fontes');
    const { buscar, chamadas } = fetchFalso();
    const pedidos = fontesDoEstilo(base());
    const r1 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r1.familias.map((f) => f.estado), ['baixada', 'baixada', 'baixada']);
    // 3 CSS + (1 + 3 + 2 pesos) × 2 subconjuntos
    assert.equal(chamadas.length, 3 + 12);
    assert.ok(chamadas.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)));
    assert.ok(!chamadas.some((u) => u.includes('cyrillic')));
    const m = lerManifesto(pasta);
    assert.equal(m.familias.Inter?.licenca, 'OFL-1.1');
    assert.equal(m.familias.Inter?.faces.length, 6);
    assert.ok(existsSync(join(pasta, 'montserrat', 'latin-900.woff2')));

    const r2 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r2.familias.map((f) => f.estado), ['ja-em-cache', 'ja-em-cache', 'ja-em-cache']);
    assert.equal(chamadas.length, 15, 'segunda vez não acessa a rede');

    const { faces, faltando } = facesEmCache(pedidos, pasta);
    assert.deepEqual(faltando, []);
    assert.equal(faces.length, 12);
    assert.match(gerarCss(base(), { faces }), /font-family: "Montserrat";\n  font-style: normal;\n  font-weight: 900;/);

    // peso novo: baixa só o que falta
    const r3 = await baixarFontes([{ familia: 'Anton', pesos: [400, 700] }], { pasta, buscar });
    assert.equal(r3.familias[0]!.estado, 'baixada');
    assert.equal(chamadas.length, 15 + 1 + 2);
  });

  it('sem rede: erro sem-rede em PT-BR', async () => {
    const buscar: Buscar = async () => {
      throw new TypeError('fetch failed');
    };
    await assert.rejects(baixarFontes([{ familia: 'Anton', pesos: [400] }], { pasta: join(temp, 'sem-rede'), buscar }), (e: unknown) =>
      e instanceof ErroSeuEditor && e.codigo === 'sem-rede' && /sem internet/.test(e.message),
    );
  });

  it('família inexistente: erro fonte-inexistente', async () => {
    const { buscar } = fetchFalso();
    await assert.rejects(baixarFontes([{ familia: 'Inexistente', pesos: [400] }], { pasta: join(temp, 'inex'), buscar }), (e: unknown) =>
      e instanceof ErroSeuEditor && e.codigo === 'fonte-inexistente' && /não existe no Google Fonts/.test(e.message),
    );
  });
});

// ---------------------------------------------------------------- CLI

describe('seueditor estilo (processo real)', () => {
  it('validar o estilo-base', () => {
    const r = rodar(['estilo', 'validar', ARQ_BASE, '--json']);
    assert.equal(r.codigo, 0, r.stdout + r.stderr);
    const e = JSON.parse(r.stdout) as Envelope<{ valido: boolean; id: string }>;
    assert.equal(e.ok, true);
    assert.equal(e.dados?.valido, true);
    assert.equal(e.dados?.id, 'dinamico-creator');
  });

  it('validar um estilo quebrado sai com 1 e lista os problemas', () => {
    const arquivo = join(temp, 'quebrado.json');
    writeFileSync(arquivo, JSON.stringify(semCampo(base(), 'cortes.silencio_min_ms')));
    const r = rodar(['estilo', 'validar', arquivo, '--json']);
    assert.equal(r.codigo, 1);
    const e = JSON.parse(r.stdout) as Envelope<{ valido: boolean; problemas: { caminho: string }[] }>;
    assert.equal(e.ok, false);
    assert.equal(e.erros[0]?.codigo, 'estilo-invalido');
    assert.match(e.erros[0]!.mensagem, /Falta o campo obrigatório `cortes\.silencio_min_ms`\./);
    assert.deepEqual(e.dados?.problemas.map((p) => p.caminho), ['cortes.silencio_min_ms']);
    const texto = rodar(['estilo', 'validar', arquivo]);
    assert.match(texto.stderr, /Erro: O estilo "quebrado.json" tem um problema:\n- Falta o campo obrigatório `cortes.silencio_min_ms`\./);
  });

  it('validar JSON malformado e estilo inexistente', () => {
    const arquivo = join(temp, 'malformado.json');
    writeFileSync(arquivo, '{ "id": "x", }');
    const r = rodar(['estilo', 'validar', arquivo, '--json']);
    assert.equal(JSON.parse(r.stdout).erros[0].codigo, 'json-invalido');
    const r2 = rodar(['estilo', 'validar', 'nao-existe', '--json']);
    const e2 = JSON.parse(r2.stdout) as Envelope;
    assert.equal(e2.erros[0]?.codigo, 'estilo-inexistente');
    assert.match(e2.erros[0]!.dica!, /dinamico-creator/);
  });

  it('css por id, com perfil, avisando das fontes fora do cache', () => {
    const perfil = join(temp, 'perfil.md');
    writeFileSync(perfil, '## Marca\n- cor_acento: #1E40FF\n- arroba: @ana\n');
    const r = rodar(['estilo', 'css', 'dinamico-creator', '--perfil', perfil, '--json']);
    assert.equal(r.codigo, 0, r.stdout + r.stderr);
    const e = JSON.parse(r.stdout) as Envelope<{ css: string; variaveis: Record<string, string>; origem: string }>;
    assert.equal(e.dados?.origem, 'base');
    assert.equal(e.dados?.variaveis['--cor-acento'], '#1E40FF');
    assert.equal(e.dados?.variaveis['--easing-entrada'], base().movimento.easings.entrada);
    assert.match(e.dados!.css, /--marca-arroba: "@ana";/);
    assert.equal(e.avisos[0]?.codigo, 'fontes-fora-do-cache');
  });

  it('estilo do usuário vence o de base com o mesmo id', () => {
    const pasta = join(temp, 'pasta-usuario');
    mkdirSync(join(pasta, 'estilos'), { recursive: true });
    const meu = base();
    meu.tokens.cores.acento = '#00FF00';
    writeFileSync(join(pasta, 'estilos', 'dinamico-creator.json'), JSON.stringify(meu));
    const local = localizarEstilo('dinamico-creator', { SEUEDITOR_PASTA: pasta });
    assert.equal(local.origem, 'usuario');
    const r = rodar(['estilo', 'css', 'dinamico-creator', '--json'], { SEUEDITOR_PASTA: pasta });
    assert.equal(JSON.parse(r.stdout).dados.variaveis['--cor-acento'], '#00FF00');
  });

  it('css sem estilo é erro de uso', () => {
    const r = rodar(['estilo', 'css', '--json']);
    assert.equal(r.codigo, 2);
    assert.equal(JSON.parse(r.stdout).erros[0].codigo, 'argumento-ausente');
  });
});

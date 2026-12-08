// V31, teste de regras de nicho: cada estilo regulado com uma fala "errada" (avisos certos, nos tempos
// certos) e uma fala correta com a credencial e o aviso no plano (nenhum falso positivo). Regulados:
// os que têm `regras_conteudo` (Prontuário, Autos, Pregão, Planta Baixa, Sessão, e também Placar e
// Caderno de Receita, que o V27 e o V26 marcaram com as regras do CREF e do CFN).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { carregarEstilo, listarEstilos } from '../pacote/scripts/estilo.ts';
import type { PalavraLegenda } from '../pacote/scripts/legenda.ts';
import type { Credencial } from '../pacote/scripts/perfil.ts';
import { analisarRegrasNicho, verificarRegras } from '../pacote/scripts/regras-nicho.ts';

/** Fala cronometrada: uma palavra a cada 0,4 s a partir de 0,2 s (a palavra i começa em 0,2 + 0,4·i). */
function fala(texto: string): PalavraLegenda[] {
  return texto.split(/\s+/).map((t, i) => ({ texto: t, inicio: Number((0.2 + i * 0.4).toFixed(2)), fim: Number((0.2 + i * 0.4 + 0.35).toFixed(2)) }));
}
/** Início da palavra: a 1ª que começa com `palavra`, ou a n-ésima com `palavra#n` (n a partir de 1). */
const inicioDa = (texto: string, palavra: string) => {
  const [p, n] = palavra.split('#');
  const idx = texto.split(/\s+/).map((w, i) => [w, i] as const).filter(([w]) => w.toLowerCase().startsWith(p!.toLowerCase()))[Number(n ?? 1) - 1]![1];
  return 0.2 + 0.4 * idx;
};

type Caso = {
  estilo: string;
  credencial: Credencial;
  errada: string;
  /** Regras esperadas na fala errada, com a palavra onde cada uma começa. */
  esperados: { regra: string; palavra: string }[];
  correta: string;
};

const CASOS: Caso[] = [
  {
    estilo: 'prontuario',
    credencial: { conselho: 'CRM', uf: 'SP', registro: '123456' },
    errada: 'Esse tratamento é milagroso e o resultado é garantido porque eu sou o melhor médico da cidade',
    esperados: [
      { regra: 'regra-nicho-sensacionalismo', palavra: 'milagroso' },
      { regra: 'regra-nicho-promessa', palavra: 'garantido' },
      { regra: 'regra-nicho-melhor-medico', palavra: 'o#2' },
    ],
    correta: 'O colesterol alto não dá sintoma por isso o exame de sangue uma vez por ano ajuda a prevenir o infarto',
  },
  {
    estilo: 'autos',
    credencial: { conselho: 'OAB', uf: 'RJ', registro: '98.765' },
    errada: 'Meu cliente ganhou porque a indenização garantida é certa então chama no direct que eu resolvo',
    esperados: [
      { regra: 'regra-nicho-sigilo', palavra: 'Meu' },
      { regra: 'regra-nicho-promessa', palavra: 'indenização' },
      { regra: 'regra-nicho-captacao', palavra: 'chama' },
    ],
    correta: 'Pelo Código de Defesa do Consumidor você tem sete dias para desistir de uma compra feita pela internet',
  },
  {
    estilo: 'pregao',
    credencial: {},
    errada: 'Compre essa ação hoje porque ela vai subir e o retorno garantido faz você ficar com renda',
    esperados: [
      { regra: 'regra-nicho-recomendacao', palavra: 'Compre' },
      { regra: 'regra-nicho-recomendacao', palavra: 'vai' },
      { regra: 'regra-nicho-promessa', palavra: 'retorno' },
    ],
    correta: 'Quando a Selic cai a renda fixa rende menos e por isso muita gente olha para os fundos imobiliários',
  },
  {
    estilo: 'planta-baixa',
    credencial: { conselho: 'CRECI', uf: 'SP', registro: '12345-F' },
    errada: 'Apartamento a partir de quinhentos mil com valorização garantida e são as últimas unidades do prédio',
    esperados: [
      { regra: 'regra-nicho-preco-a-partir-de', palavra: 'a#2' },
      { regra: 'regra-nicho-garantia-valorizacao', palavra: 'valorização' },
      { regra: 'regra-nicho-ultimas-unidades', palavra: 'últimas' },
    ],
    correta: 'Esse apartamento tem setenta e dois metros com suíte varanda gourmet e fica a quatro minutos do metrô',
  },
  {
    estilo: 'sessao',
    credencial: { conselho: 'CRP', uf: '06', registro: '123456' },
    errada: 'Uma paciente minha descobriu que você tem depressão quando não sai da cama e a terapia vai acabar com a depressão',
    esperados: [
      { regra: 'regra-nicho-depoimento', palavra: 'Uma' },
      { regra: 'regra-nicho-diagnostico', palavra: 'você' },
      { regra: 'regra-nicho-promessa', palavra: 'acabar' },
    ],
    correta: 'Quando a ansiedade aperta respira devagar e repara no que você sente sem julgar a emoção que chegou',
  },
  {
    estilo: 'placar',
    credencial: { conselho: 'CREF', uf: 'SP', registro: '012345-G' },
    errada: 'Faça esse treino todo dia sem descanso e o resultado garantido é perder a barriga em 7 dias',
    esperados: [
      { regra: 'regra-nicho-prescricao', palavra: 'todo' },
      { regra: 'regra-nicho-promessa', palavra: 'resultado' },
      { regra: 'regra-nicho-promessa', palavra: 'perder' },
    ],
    correta: 'Quatro séries de doze agachamentos com um minuto de descanso entre elas e um dia de folga na semana',
  },
  {
    estilo: 'caderno-de-receita',
    credencial: { conselho: 'CRN', uf: '3', registro: '12345' },
    errada: 'Com essa salada você vai emagrecer rápido e perder cinco quilos em uma semana',
    esperados: [
      { regra: 'regra-nicho-promessa', palavra: 'emagrecer' },
      { regra: 'regra-nicho-promessa', palavra: 'quilos' },
    ],
    correta: 'Bata os ovos com o açúcar até virar um creme e leve ao forno por quarenta minutos',
  },
];

describe('V31: regras de nicho dos estilos regulados', () => {
  it('os estilos com regras de conteúdo são exatamente os 7 do teste', () => {
    const comRegras = listarEstilos()
      .map(({ id }) => id)
      .filter((id) => carregarEstilo(id).estilo.regras_conteudo?.proibidos?.length)
      .sort();
    assert.deepEqual(comRegras, CASOS.map((c) => c.estilo).sort());
  });

  for (const c of CASOS) {
    describe(c.estilo, () => {
      const regras = carregarEstilo(c.estilo).estilo.regras_conteudo;
      const exigidos = regras?.exigidos ?? [];
      // Plano certo: a credencial no início e o aviso no fim, quando o estilo pede.
      const eventosCertos = [
        ...(exigidos.includes('credencial') ? [{ bloco: 'assinatura-profissional', parametros: { modo: 'credencial' } }] : []),
        ...(exigidos.includes('aviso') ? [{ bloco: 'assinatura-profissional', parametros: { modo: 'aviso' } }] : []),
      ];

      it('fala errada: cada aviso esperado, no tempo da palavra (±1 quadro)', () => {
        const itens = analisarRegrasNicho({ regras, palavras: fala(c.errada), credencial: c.credencial, eventos: eventosCertos });
        const avisos = itens.filter((i) => i.regra.startsWith('regra-nicho-'));
        assert.equal(avisos.length, c.esperados.length, JSON.stringify(avisos.map((a) => [a.regra, a.t])));
        for (const [k, e] of c.esperados.entries()) {
          const a = avisos[k]!;
          assert.equal(a.regra, e.regra);
          assert.equal(a.estado, 'aviso', 'regra de nicho só avisa');
          assert.ok(Math.abs(a.t! - inicioDa(c.errada, e.palavra)) <= 1 / 30 + 1e-9, `${e.regra}: ${a.t} ≠ ${inicioDa(c.errada, e.palavra)}`);
        }
        // O roteiro (sem tempo) acha os mesmos trechos.
        assert.equal(verificarRegras(regras, c.errada.split(' ')).length, c.esperados.length);
      });

      it('fala correta com a credencial e o aviso no plano: nenhum aviso', () => {
        const itens = analisarRegrasNicho({ regras, palavras: fala(c.correta), credencial: c.credencial, eventos: eventosCertos });
        assert.deepEqual(itens.map((i) => [i.regra, i.estado]), [['regras-nicho', 'ok']]);
      });

      if (exigidos.length) {
        it(`sem ${exigidos.join(' e ')} no plano: os avisos de presença`, () => {
          const itens = analisarRegrasNicho({ regras, palavras: fala(c.correta), credencial: exigidos.includes('credencial') ? {} : c.credencial, eventos: [] });
          const regrasAchadas = itens.map((i) => i.regra).sort();
          const esperadas = [
            ...(exigidos.includes('credencial') ? ['assinatura-ausente', 'credencial-ausente'] : []),
            ...(exigidos.includes('aviso') ? ['aviso-padrao-ausente'] : []),
          ].sort();
          assert.deepEqual(regrasAchadas, esperadas);
          assert.ok(itens.every((i) => i.estado === 'aviso'));
        });
      }
    });
  }
});

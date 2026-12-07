# Composição híbrida: a regra dos 3 níveis

Para cada momento do plano, decida **de cima para baixo** e pare no primeiro que serve:

1. **Nível 1, bloco do catálogo como está.** Algum bloco faz o que o momento pede só com parâmetros (texto, número, itens, zona)? Use-o. É o caso de 80–90% dos eventos.
2. **Nível 2, adaptar um bloco.** Um bloco atende 80% e falta um ajuste de layout, de quantidade ou de ritmo que os parâmetros não dão (ex.: uma lista com o número em outra cor, um card com uma segunda linha). Copie e edite.
3. **Nível 3, cena sob medida.** A frase tem uma estrutura que nenhum bloco aproxima: números lado a lado, etapas em ordem, antes e hoje, pergunta e resposta, uma parte do rosto. Parta de um padrão de cena (`seueditor cena criar`) e ilustre **exatamente** aquela frase: `references/cena-sob-medida.md`.

O nível 3 é de primeira classe (DV4): não há número máximo de cenas por vídeo. Use o nível 1 quando um bloco já diz o mesmo só com parâmetros (foi aprovado, medido e tem os SFX certos); use a cena quando a frase pede. Os limites são outros:

- toda cena de nível 3 leva `fala` (a frase, como se ouve no trecho) e `nota` (o motivo); sem elas, o plano não passa;
- cenas e blocos de nível 2/3 contam como **motion pesado**: no máximo 8 s seguidos, depois um respiro de ao menos 1 s só com a pessoa e a legenda (`references/direcao-editorial.md`, seção 3);
- o custo de render das cenas tem limite por cena e por vídeo (o `cena validar` avisa).

## Nível 1

```json
{ "id": "e05-custo", "tipo_momento": "numero_dado", "inicio": 13.6, "fim": 16.4,
  "bloco": "card-numero", "nivel": 1, "zona": null,
  "parametros": { "valor": 10000, "prefixo": "R$", "sufixo": "+", "rotulo": "por minuto de animação" } }
```

O `compor` copia o bloco do catálogo para `composicao/blocos/<id>/` a cada execução (não edite essa cópia: ela é refeita).

## Nível 2

```json
{ "id": "e05-custo", "tipo_momento": "numero_dado", "inicio": 13.6, "fim": 16.4,
  "bloco": "card-numero", "nivel": 2, "zona": null, "parametros": { "valor": 10000, "prefixo": "R$" },
  "nota": "Nível 2: rótulo em duas linhas." }
```

1. Rode `seueditor compor <p>`: a cópia é criada em `projetos/<p>/composicao/blocos/<id>/bloco.html`.
2. Edite essa cópia. Daqui para a frente o `compor` **nunca** a sobrescreve; os parâmetros continuam vindo do plano.
3. Mude só layout, quantidade, ritmo ou posição. Não mude os instantes dos picos (`sfx[].t` do catálogo: 0,40; 0,80…), porque o `mixar` dispara os efeitos sonoros neles.
4. `seueditor compor <p>` de novo (≈1 s) e confira.

Para voltar ao bloco original, apague a pasta da cópia e componha, ou volte o evento para `nivel: 1`.

## Nível 3

```json
{ "id": "e14-selo", "tipo_momento": "prova_social", "inicio": 51.1, "fim": 53.0,
  "bloco": null, "nivel": 3, "cena": "cenas/selo-editado.html", "camada": "sobreposto", "zona": "terco-superior",
  "parametros": { "texto": "EDITADO POR IA", "detalhe": "sem abrir o editor" },
  "fala": "Eu só gravei e a IA editou tudo.",
  "nota": "A frase é o resultado do vídeo: o selo carimba 'editado por IA' no 'editou'." }
```

Na maioria das vezes, comece de um padrão: `seueditor cena criar <p> <evento> --padrao <id>` copia o esqueleto e calcula os instantes pela fala (`references/cena-sob-medida.md`). O exemplo abaixo é o esqueleto mínimo, para quando nenhum padrão serve.

- `cena`: o HTML, relativo à pasta do projeto (`projetos/<p>/cenas/<nome>.html`).
- `camada`: `sobreposto` (por cima da pessoa) ou `tela_cheia` (cobre o quadro, como um B-roll gráfico, 1,5–4 s).
- `zona`: obrigatória (`terco-superior`, `centro`, `acima-da-legenda`, `tela-cheia`...).

### O contrato da cena (o mesmo de um bloco: `$MOTOR/motion/CONTRATO.md`, seção 2)

```html
<template>
  <style>
    #__BLOCO__ { position: absolute; inset: 0; pointer-events: none; }
    #__BLOCO__ .card { opacity: 0; background: var(--cor-superficie, #1A1A24); border-radius: var(--raio-medio, 24px); }
    #__BLOCO__ .titulo { font-family: var(--fonte-display, "Anton", sans-serif); color: var(--cor-acento, #FFE14D); }
  </style>
  <div id="__BLOCO__" data-composition-id="__BLOCO__" data-seueditor-bloco="cena-minha" data-width="1080" data-height="1920"
    data-composition-variables='[
      {"id":"duracao_s","type":"number","label":"Duração (s)","default":2},
      {"id":"inicio_s","type":"number","label":"Início (s)","default":0},
      {"id":"zona","type":"string","label":"Zona","default":"terco-superior"},
      {"id":"texto","type":"string","label":"Texto","default":""}
    ]'>
    <div id="__BLOCO__-posicao" style="position:absolute">
      <div id="__BLOCO__-card" class="card" data-qa-caixa="card"><span id="__BLOCO__-titulo" class="titulo"></span></div>
    </div>
  </div>
  <script>
    (function () {
      var ID = '__BLOCO__', SE = window.SeuEditor;
      var v = SE.variaveis(document.getElementById(ID), window.__hyperframes.getVariables());
      var dur = Number(v.duracao_s);
      var z = SE.zona(v.zona, Number(v.inicio_s)) || SE.zona('terco-superior');
      var pos = document.getElementById(ID + '-posicao');
      pos.style.left = z.x + 'px'; pos.style.top = z.y + 'px'; pos.style.width = z.w + 'px'; pos.style.height = z.h + 'px';
      document.getElementById(ID + '-titulo').textContent = v.texto || '';
      SE.caber(document.getElementById(ID + '-titulo'), z.w - 80, 0, 48);
      var card = document.getElementById(ID + '-card');
      var tl = gsap.timeline({ paused: true });
      tl.set(card, { opacity: 1 }, 0);
      tl.fromTo(card, { y: 40, scale: 0.9 }, { y: 0, scale: 1, duration: SE.segundos('--duracao-entrada', 0.26), ease: SE.easing('--easing-entrada') }, 0);
      tl.fromTo(card, { opacity: 1 }, { opacity: 0, duration: 0.16 }, Math.max(0.3, dur - 0.16 - 1 / 30));
      window.__timelines = window.__timelines || {};
      window.__timelines[ID] = tl;
    })();
  </script>
</template>
```

Regras (o QA e o lint do HyperFrames cobram):

- Tudo dentro de `<template>`; todo `id` começa com `__BLOCO__` (o compositor troca pelo id do evento).
- `data-composition-variables` com `duracao_s`, `inicio_s`, `zona` e os seus parâmetros; os valores chegam por `SeuEditor.variaveis(...)` lido **no próprio script**.
- Só variáveis CSS do estilo (`$MOTOR/estilos/TOKENS.md`), **sempre com fallback**. Nada de cor, fonte ou duração escrita à mão fora do fallback: é isso que faz a cena seguir a marca.
- Uma timeline GSAP pausada em tempo local (0 = começo da cena), registrada em `window.__timelines['__BLOCO__']`. Use `fromTo` e posições absolutas; deixe o estado final um quadro antes do fim.
- Proibido: `Date.now()`, `Math.random()`, `setTimeout`, `requestAnimationFrame`, `fetch`, `repeat: -1`, `play()`/`pause()` em mídia, `transform` no CSS de algo que o GSAP anima.
- Marque com `data-qa-caixa` cada elemento que não pode colidir (card, texto, gráfico); cena `tela_cheia` marca a raiz com `data-qa-caixa="tela-cheia"`.
- Eventos visíveis em múltiplos de 1/30 s e aparecendo secos (`tl.set(el, { opacity: 1 }, t)`).
- Para seguir o rosto: `SeuEditor.rostoEm(inicio_s + t)` (pode ser `null`). Para caber: `SeuEditor.caber(el, largura, altura, mínimo)`.
- Cena de nível 3 tem SFX automático (V12): o `mixar` toca o som de entrada do padrão e um som em cada `marcas` (campo `sfx` de `$MOTOR/motion/cenas/padroes.json`; cena sem padrão: whoosh na entrada e pop nas marcas). Você não escreve SFX no plano.

### Conferir

0. `seueditor cena validar <p> <evento>` e `seueditor cena previa <p> <evento>`, antes de compor (`references/cena-sob-medida.md`).
1. `seueditor compor <p>`: o lint do HyperFrames roda no fim; erro de lint é erro na cena.
2. `seueditor qa <p>` e a folha `problemas.png`: a cena passa pelas mesmas regras de safe area, rosto, colisão e disputa de atenção que um bloco.
3. Olhe a cena no rascunho (`seueditor previa <p> --rascunho`) ou na folha `transicoes.png` se for `tela_cheia`.

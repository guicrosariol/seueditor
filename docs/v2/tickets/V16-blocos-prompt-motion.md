# V16 — Blocos inspirados no Prompt Motion Pro

**Fase:** B · Repertório · **Depende de:** V04, V08, V11 · **Referência:** [`../referencias/_prompt-motion-pro.md`](../referencias/_prompt-motion-pro.md)

## Objetivo
Aumentar o repertório com os movimentos que o Prompt Motion está transformando em produto, adaptados ao vídeo falado vertical. A ênfase é a **mudança de estado dentro do bloco**: frase que vira outra, pílula que vira card, palavra que vira janela.

## Escopo
11 blocos novos, escritos do zero (código nosso; das prévias só a ideia), só com tokens, nos 4 estilos:

| Bloco | Parte de origem | Função |
| --- | --- | --- |
| `palavra-por-batida` | word-punch | Uma palavra por batida, troca seca. |
| `palavra-pendulo` | swing | Palavra pendurada que entra balançando e assenta. |
| `palavra-rolante` | rolling-word, reel | Frase fixa + palavra final que rola como tambor. |
| `texto-decodifica` | scramble | Caracteres embaralhados que resolvem no texto. |
| `frase-reorganiza` | change, settle | Uma frase se reorganiza em outra (palavras comuns deslizam). |
| `numero-gigante` | data-moments, number | Número enorme sem card, dígitos de odômetro. |
| `palavra-janela` | in-word, front | O vídeo aparece dentro das letras; abre e fecha como transição. |
| `fitas-cruzadas` | ribbons | Fitas diagonais com texto em letreiro. |
| `logo-revelacao` | logo-reveal | Símbolo da marca entra e o nome desliza de trás dele. |
| `card-vidro` | glass-cards, glass-drops | Card de vidro fosco sobre o vídeo (avaliação ou informação). |
| `pilula-morph` | shape-morph | Pílula que se expande em card e em botão (ilha dinâmica). |

Fora deste ticket (V17): movimentos de foto na colagem (leque, carrossel, parede, cresce) e fundos animados (aurora, eclipse, bloom) no `fundo-trocado`.

## Critérios de aceite
- [x] Os 11 blocos validam no catálogo (57 blocos) e passam no `blocos.test.ts`: SFX no quadro de ataque, safe zones, texto sem transbordar.
- [x] Renderizam nos 4 estilos sem acessar a rede; folhas de quadros e vitrine em `testes/saidas/v16/`.
- [x] `direcao-editorial.md` diz quando usar cada um.
- [x] O dono aprova a vitrine.

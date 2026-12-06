# Rn — <título curto que você dá ao vídeo>

<!-- Copie este arquivo para docs/v2/referencias/<id>.md (por exemplo R6.md) e preencha.
     As linhas "Estilo" e "Duração" e a tabela de eventos são lidas por
     `node ferramentas/referencia.ts indice`: mantenha o formato. -->

**Estilo:** <família de estilo; use uma do README ou proponha uma nova>
**Duração:** <segundos, ex.: 41,5> s
**Link:** <URL pública do Reel> (o vídeo fica só em `testes/saidas/referencias-v2/`, fora do git)
**Arquivo local:** `testes/saidas/referencias-v2/<arquivo>.mp4` · análise em `testes/saidas/referencias-v2/<id>/`

## Assinatura do estilo
- **Tipografia:** famílias (serifa, grotesca, mono, manuscrita), caixa, peso, como a legenda se comporta.
- **Paleta:** fundo, texto, acento; se a imagem recebe looks.
- **Ritmo:** cortes/min e eventos gráficos/min (da tabela de medidas), respiros.
- **Layouts:** como o vídeo da pessoa é usado (tela cheia, dividida, janela, recorte).
- **Transições:** corte seco, borrão, glitch, flash, etc.
- **Som:** música, SFX por evento, quedas e impactos (inferido do espectrograma e dos transientes).

## Medidas (ferramenta)
| Medida | Valor |
| --- | --- |
| Cortes detectados | n (x/min) |
| Mudanças (proxy de evento visual) | n (x/min) |
| Loudness integrada / pico real | −14,0 LUFS / −1,0 dBTP |
| Transientes (todos / fortes) | x/min / y/min |

## Decomposição por evento
Um evento é qualquer mudança visual que um editor teria de fazer: um elemento entra ou muda de estado, um corte, um look, uma transição. A legenda contínua conta uma vez só. **Camada:** fundo, pessoa, gráfico, texto ou transição. **Técnicas:** ids do catálogo do README, entre crases; se não der para classificar, escreva `não classificado` e explique em "O que aparece".

| # | Início–fim (s) | O que aparece | Camada | Tipografia / cor | Técnicas | Classificação | SFX (inferido) |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0,0–1,0 | … | gráfico | … | `cena-grafica` | cena sob medida (V10) | inferido: … |

## Notas
O que chamou atenção, o que a ferramenta não pegou, dúvidas.

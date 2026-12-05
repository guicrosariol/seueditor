# T06 — Entrada e normalização

**Fase:** 2 · Pipeline · **Depende de:** T01, T04 · **Destrava:** T05, T07, T09, T10, T16 · **Decisões:** D11, D12, D15

## Objetivo
Transformar qualquer bruto vertical numa cópia de trabalho padronizada, sem tocar no original.

## Escopo
- `seueditor receber <arquivos...> --projeto <nome>`: copia para `recebidos/` (com hash), cria `projetos/<data>-<tema>/` e roda o probe.
- Validação:
  - sem áudio ou arquivo corrompido gera erro orientativo;
  - **vídeo horizontal** (já considerando a rotação) gera o aviso da D12 e para.
- `seueditor normalizar`:
  - aplica a rotação;
  - **converte HDR→SDR** (HLG/Dolby Vision para BT.709 com conversão de tons);
  - gera 30 fps CFR em 1080×1920;
  - H.264 com GOP curto e áudio 48 kHz;
  - fontes de baixa resolução são ampliadas e geram um aviso.
- Vários clipes: normaliza um por um e registra a ordem de envio em `projeto.json`. A união acontece na timeline (T08), não num arquivo concatenado.

## Critérios de aceite
- [ ] Os 3 vídeos do corpus saem em 1080×1920, 30 fps CFR, BT.709 e 8-bit.
- [ ] Um quadro dos `IMG_84xx` depois da conversão não fica lavado (comparação visual registrada).
- [ ] Um vídeo horizontal de teste é rejeitado com a mensagem da D12.
- [ ] O original em `recebidos/` tem o mesmo hash do arquivo enviado.

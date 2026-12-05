// Pastas de trabalho do usuário (planejamento, seção 8; D8).
//
//   <Documentos>/Seu Editor/
//   ├── .motor/        DO PACOTE (veja motor.ts)
//   ├── recebidos/     cópias intocadas do que o usuário enviou
//   ├── projetos/      um projeto por edição: <AAAA-MM-DD>-<slug>/
//   └── prontos/       MP4s finais
//
// A variável `SEUEDITOR_PASTA` sobrescreve a pasta de trabalho inteira
// (desenvolvimento e testes: nunca escreva em ~/Documents nos testes).
// Sem `SEUEDITOR_MOTOR`, a pasta `.motor` fica dentro dela.

import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export type Ambiente = Record<string, string | undefined>;

/** Pasta Documentos do usuário (macOS: ~/Documents). */
export function pastaDocumentos(): string {
  return join(homedir(), 'Documents');
}

/** Pasta de trabalho do usuário: `<Documentos>/Seu Editor`, ou `SEUEDITOR_PASTA`. */
export function pastaSeuEditor(env: Ambiente = process.env): string {
  const sobrescrita = env.SEUEDITOR_PASTA?.trim();
  return sobrescrita ? resolve(sobrescrita) : join(pastaDocumentos(), 'Seu Editor');
}

/** `recebidos/`: cópias intocadas dos vídeos e extras enviados. */
export function pastaRecebidos(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), 'recebidos');
}

/** `projetos/`: uma pasta por edição. */
export function pastaProjetos(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), 'projetos');
}

/** `prontos/`: MP4s finais entregues. */
export function pastaProntos(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), 'prontos');
}

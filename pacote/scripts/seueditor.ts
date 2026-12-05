// Entrada da CLI `seueditor`. Uso: node seueditor.ts <subcomando> [opções] [--json]
// Códigos de saída e envelope: veja LEIAME.md nesta pasta.

import { executarCli } from './cli.ts';
import { comandos } from './comandos/index.ts';

process.exitCode = await executarCli(process.argv.slice(2), comandos);

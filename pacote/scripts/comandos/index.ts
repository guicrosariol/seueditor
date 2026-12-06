// Registro dos subcomandos da CLI. Para adicionar um, importe o `Comando`
// do módulo e inclua-o na lista (a ordem é a da ajuda).

import type { Comando } from '../cli.ts';
import { aprendizado } from './aprendizado.ts';
import { autoteste } from './autoteste.ts';
import { catalogo } from './catalogo.ts';
import { compor } from './compor.ts';
import { cortes } from './cortes.ts';
import { estilo } from './estilo.ts';
import { extras } from './extras.ts';
import { folha } from './folha.ts';
import { marca } from './marca.ts';
import { mixar } from './mixar.ts';
import { motor } from './motor.ts';
import { musica } from './musica.ts';
import { normalizar } from './normalizar.ts';
import { perfil } from './perfil.ts';
import { previa } from './previa.ts';
import { qa } from './qa.ts';
import { rastrear } from './rastrear.ts';
import { receber } from './receber.ts';
import { renderizar } from './renderizar.ts';
import { transcrever } from './transcrever.ts';
import { transcricao } from './transcricao.ts';
import { versao } from './versao.ts';

export const comandos: Comando[] = [versao, motor, receber, normalizar, transcrever, transcricao, cortes, rastrear, folha, extras, estilo, perfil, marca, catalogo, musica, compor, mixar, previa, renderizar, qa, aprendizado, autoteste];

# Avisos de terceros

Código de otros proyectos incluido en este paquete, con su origen, su versión y su licencia.

## Gentle Shell v4.6.0

* Repositorio: https://github.com/Gentleman-Programming/gentle-shell (versión marcada `v4.6.0`).
* Archivos de origen y destino:
  * `extensions/quiet-tools.ts` pasó a `extensions/tarjetas.ts` (adaptado).
  * `lib/shell-card.ts` pasó a `lib/tarjetas/marco.ts` (adaptado).
  * `lib/codemode-renderer.ts` pasó a `lib/tarjetas/codemode.ts` (sin cambios de lógica).
  * `lib/terminal-theme.ts` pasó a `lib/tarjetas/texto-terminal.ts` (sin cambios de lógica).
  * `lib/stats-collector.ts` y `extensions/history/session-scan.ts` pasaron a `lib/estadisticas.ts` (traducido y simplificado, misma lógica de sumas).
  * `extensions/gentle-stats.ts` y `lib/stats-view.ts` pasaron a `extensions/estadisticas.ts` (adaptado).
  * `lib/shell-todo.ts` (parte de lógica) pasó a `lib/tareas.ts` y `extensions/gentle-todo.ts` a `extensions/tareas.ts` (adaptado: se dibuja en el panel, en español).
  * `lib/bridge-cost.ts` pasó a `lib/costo.ts` (adaptado) y su gancho `message_end` de `extensions/gentle-shell.ts`, a `extensions/costo.ts`.
  * De la v5.0.0: la lectura del uso de ChatGPT de `lib/shell-usage.ts` (consulta de uso, cabeceras `x-codex-*` y la cuenta del permiso) pasó a `lib/cuentas/chatgpt.ts` (adaptado a la forma común de `lib/cuentas/consumo.ts`).
* Marca: los nombres "gentle-shell" y "gentle-pi" y sus logos son marcas de Alan Buscaglia (`TRADEMARKS.md` del repositorio). Las piezas de este paquete llevan nombres propios.
* Licencia (texto original):

```
MIT License

Copyright (c) 2025 Mario Zechner

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.```


## gentle-hang-guard (d642a0e)

* Repositorio: https://github.com/BlazzzPlay/gentle-hang-guard
* `src/patterns.js` pasó a `lib/comandos-colgados.js` (sin cambios de lógica; motivos sin mencionar `bash_background`).
* `extensions/hang-guard.ts`, `src/timeout.js` y `src/slow.js` se rehicieron en `extensions/limite.ts` (en español, sin variables de entorno).
* Licencia MIT:

```
MIT License

Copyright (c) 2026 Fabian Mendoza

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## pi-notify (685cb34)

* Repositorio: https://github.com/gonzalez962/pi-notify (licencia MIT declarada en su `package.json`; su `NOTICE` dice que incluye código adaptado de https://github.com/mohak34/opencode-notifier).
* La notificación de Windows de `lib/system-notify.ts` y la revisión de la ventana del frente de `lib/focus.ts` se adaptaron en `lib/avisos.ts` (solo Windows, en un solo PowerShell, sin Telegram).

## Pi: ejemplo oficial de subagentes

* Repositorio: https://github.com/earendil-works/pi (`examples/extensions/subagent`), misma licencia que Pi.
* El motor de subagentes de `extensions/delegar.ts` y `lib/puestos.ts` parte de ese ejemplo (adaptado).

## Gentle AI 4.3.1

* Repositorio: https://github.com/Gentleman-Programming (licencia MIT).
* Los puestos de muestra de `config/entorno/agents/` se basan en los agentes que genera Gentle AI 4.3.1 (adaptados).

## rsc-harness, prompt-audit (b4b4464)

* Repositorio: https://github.com/ericrisco/rsc-harness (licencia MIT), `scripts/lib/prompt-audit.js`.
* Las reglas de modelo de una generación anterior y de frases de historia, y las excepciones que piden su motivo, de `config/skills/revisar-skill.mjs` se adaptaron de ese control (en español, con las familias de Claude vigentes y sin sus reglas propias de su catálogo).

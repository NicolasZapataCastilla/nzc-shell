[← Volver al README](../README.md)

# Referencia técnica

Lo que no entra en los demás documentos: los principios de nzc-shell, el equipo donde se prueba, las versiones fijas, la configuración de Pi explicada ajuste por ajuste, el paquete propio, las teclas y la regla de piezas ajenas. Para instalar, ver [docs/instalacion.md](instalacion.md).

* [Principios](#principios)
* [Versiones fijas](#versiones-fijas)
* [La carpeta de Pi de nzc-shell](#la-carpeta-de-pi-de-nzc-shell)
* [El paquete propio](#el-paquete-propio)
* [Hooks](#hooks)
* [Skills](#skills)
* [Teclas](#teclas)
* [Piezas ajenas](#piezas-ajenas)

## Principios

* **Abierto, no atado a un proveedor.** nzc-shell sirve con varios modelos (Claude, ChatGPT, modelos abiertos por OpenCode, DeepSeek y otros) y con más de un sistema operativo. Hoy se usa Windows y Claude; las demás opciones se prueban cuando se evalúen.
* **Versiones fijas.** Cada pieza se instala en la versión probada y no se actualiza sola. Actualizar es una decisión: se prueba la versión nueva y, si funciona, se cambia el número en la documentación.
* **Piezas que se enchufan sin romper.** Toda pieza nueva se agrega encima de lo que ya funciona, sin cambiar lo anterior, y cada extensión dice cómo se quita en [Cómo se quita cada extensión](#cómo-se-quita-cada-extensión); `test/como-se-quita.test.mjs` exige que cada una tenga su fila y que los archivos que nombra existan. Ninguna extensión importa otra: lo que dos comparten vive en `lib/` (que tampoco importa extensiones), así cada una se quita sola sin romper la carga de las demás; `test/extensiones-sueltas.test.mjs` lo exige.
* **Nada asume un disco ni una carpeta** ([docs/portabilidad.md](portabilidad.md)).
* **Sin telemetría de terceros.**

## Cómo se quita cada extensión

Cada extensión de `extensions/` se carga sola. Lo que comparten vive en `lib/` y se va con la última extensión que lo usa.

| Extensión | Qué hace | Cómo se quita |
| :--- | :--- | :--- |
| `ajustes.ts` | Los menús de /ayuda: un tema, una opción, con su estado a la vista. | Borrar este archivo. Lo guardado se borra a mano de esos archivos. |
| `arranque.ts` | Presupuesto del arranque: antes del primer pedido de cada sesión, estima cuánto recibe el modelo. | Borrar este archivo (lib/arranque.ts lo usan también las pruebas). |
| `avisos.ts` | Avisos con sonido de nzc-shell (lib/avisos.ts tiene los sonidos y su configuración). | Borrar este archivo y lib/avisos.ts (el menú de /ayuda → Avisos usa lib/avisos.ts). |
| `btw.ts` | Consulta al margen: /btw hace una pregunta rápida sin sumarla a la conversación. | Borrar este archivo (y su opción en /ayuda → Conversación, en ajustes.ts). |
| `comandos.ts` | La lista de comandos al escribir "/": solo se ven /ayuda, /btw y /mcps. | Borrar este archivo (y sus opciones en ajustes.ts y acciones.ts). |
| `conexiones.ts` | Las conexiones con herramientas externas: registra sus servidores MCP apagados y da la herramienta conexiones. | Borrar este archivo (las carpetas de conexiones quedan como archivos normales). |
| `confianza.ts` | Confianza de carpetas, en español y al estilo de VS Code. | Borrar este archivo; vuelve la pregunta de Pi en inglés y las skills de `.claude/skills` dejan de cargarse. |
| `configuracion.ts` | Configuración inicial: la primera vez que se abre nzc-shell en un equipo, antes del recorrido de bienvenida, una ventana con cinco pantallas: 1. | Borrar este archivo y lib/configuracion.ts, su opción en /ayuda (ajustes.ts) y la espera en guia.ts y puntos.ts. |
| `conocerte.ts` | La configuración inicial conversada: el agente conoce a la persona conversando. | Borrar este archivo, su parte de lib/persona.ts (sobreTi, conocerOfrecido y la nota) y sus renglones de SOBRE TI en extensions/explorador.ts y extensions/memoria.ts. |
| `contexto.ts` | Contexto de nzc-shell para el agente: dónde vive la configuración de nzc-shell, su paquete y sus sesiones. | Borrar este archivo. |
| `conversacion.ts` | Conversaciones: /nueva empieza una conversación nueva (la actual queda guardada y se avisa cómo volver). | Borrar este archivo (y sus opciones en el menú de /ayuda, en ajustes.ts). |
| `costo.ts` | Costo equivalente por API en cada respuesta de una suscripción que registra costo 0. | Borrar este archivo; las conversaciones nuevas vuelven a guardarse con costo 0 (las ya guardadas conservan su monto). |
| `cupo.ts` | Tope del cupo de las cuentas de IA (lib/cupo.ts). | Borrar este archivo (ver lib/cupo.ts). |
| `decisiones.ts` | La cola de decisiones (lib/decisiones.ts). | Borrar este archivo, lib/decisiones.ts y su sección en extensions/explorador.ts. |
| `delegar.ts` | Herramienta delegar: los subagentes, cada uno como un proceso de Pi aparte. | Borrar este archivo (la fila de subagentes en explorador.ts queda vacía). lib/subagentes.ts y lib/puestos.ts se quedan mientras los usen btw.ts y puntos.ts. |
| `diagramas.ts` | Diagramas en la conversación que se adaptan al ancho de la ventana. | Borrar este archivo; vuelve el comportamiento de Pi tal cual. |
| `dictado.ts` | Dictado por voz: Ctrl+Espacio dentro de nzc-shell empieza a escuchar y otro Ctrl+Espacio termina; el texto aparece en el cuadro del chat para revisarlo antes de enviarlo. | Borrar este archivo y lib/dictado.ts (y sus usos en explorador.ts, guia.ts y ajustes.ts). |
| `espacio.ts` | En qué se va el contexto. | Borrar este archivo (y su opción en ajustes.ts y acciones.ts). |
| `estadisticas.ts` | Estadísticas de uso: un panel flotante con los tokens gastados, el mapa de actividad por día, el reparto por modelo y la conversación abierta. | Borrar este archivo y lib/estadisticas.ts, y la categoría Estadísticas del menú de /ayuda (ajustes.ts) y su línea en lib/acciones.ts. |
| `explorador.ts` | Explorador de archivos: columna izquierda que muestra las carpetas y archivos de la carpeta donde se abrió Pi. | Borrar este archivo, o quitar el paquete del settings.json de nzc-shell. Si algo falla al instalarse, se apaga sola y Pi sigue normal. |
| `guardia.ts` | Guardia de comandos peligrosos. | Borrar este archivo y lib/guardia.ts. |
| `guia.ts` | Recorrido de bienvenida: 14 pasos cortos, uno por tema del manual en el orden de sus cinco partes, cada uno junto a la parte de la pantalla de la que habla. | Borrar este archivo (y su opción en el menú de /ayuda, en ajustes.ts). |
| `herramientas-propias.ts` | Las herramientas propias del agente (lib/herramientas-propias.ts). | Borrar este archivo y lib/herramientas-propias.ts. |
| `herramientas.ts` | Herramientas por lugar. | Borrar este archivo (ver lib/herramientas.ts). |
| `indicador.ts` | Indicador de trabajo quieto, en español y con la etapa del agente. | Borrar este archivo; vuelve la animación de Pi. |
| `inicio.ts` | Inicio de sesión. | Borrar este archivo. Las sesiones nuevas arrancan con el modelo y el esfuerzo que quedaron en settings.json, sin seguir el último cambio. |
| `instrucciones.ts` | Archivos de instrucciones en las partes que ya existían. | Borrar este archivo (ver lib/instrucciones.ts). |
| `leer-pdf.ts` | Herramienta leer_pdf. | Borrar este archivo y lib/leer-pdf.ts. |
| `limite.ts` | Límite de tiempo para los comandos del agente, para que uno colgado no trabe la sesión. | Borrar este archivo y lib/comandos-colgados.js. |
| `mcps.ts` | /mcps: prender y apagar las herramientas MCP con clic, para esta sesión. | Borrar este archivo, su entrada en lib/comandos-catalogo.ts, "prender_mcp" de config/herramientas.json y volver /mcp a su destino. |
| `memoria.ts` | La pestaña MEMORIA (lib/memoria-vista.ts): arma lo que se muestra y atiende sus clics. | Borrar este archivo y su pestaña en extensions/explorador.ts (y lib/memoria-vista.ts). |
| `ocultar-claves.ts` | Claves fuera de la conversación. | Borrar este archivo. |
| `pedidos.ts` | Pedidos entre sesiones: el agente de una sesión puede pedirle trabajo a otra sesión abierta, o abrir una sesión nueva y darle trabajo. | Borrar este archivo (y las funciones de buzón de lib/sesiones.ts). |
| `pegar.ts` | Ctrl+V pega texto o imagen, como en Windows. | Borrar este archivo (Ctrl+V vuelve a pegar solo texto; Alt+V sigue pegando imágenes). |
| `plan-solo.ts` | Planes que corren solos (lib/plan-solo.ts): al aprobar un plan (extensions/plan.ts), el agente sigue tarea tras tarea de TAREAS sin pedir aprobación entre una y otra. | Borrar este archivo, lib/plan-solo.ts y su llamada en extensions/plan.ts. |
| `plan.ts` | Modo Plan, segunda mitad (la primera, el freno, está en extensions/guardia.ts). | Borrar este archivo y el freno de Plan en extensions/guardia.ts, y la opción "plan" de lib/modo.ts. |
| `preguntar.ts` | Herramienta "preguntar". | Borrar este archivo. |
| `pruebas.ts` | Herramienta "pruebas" y su regla para el agente (Playwright; ver lib/pruebas.ts y docs/pruebas.md). | Borrar este archivo y lib/pruebas.ts (y su línea en extensions/guardia.ts). |
| `puntos.ts` | Puntos de Git en nzc-shell: punto automático antes de cada pedido, /deshacer y /puntos. | Borrar este archivo y lib/puntos.ts (y sus opciones en ajustes.ts y acciones.ts). |
| `recetario.ts` | El recetario (lib/recetario.ts): un pedido que la persona repite se vuelve un comando suyo, /nombre. | Borrar este archivo y lib/recetario.ts. |
| `reparto.ts` | El reparto de modelos por puesto en la sesión y la pestaña ORQUESTACIÓN. | Borrar este archivo (ver lib/reparto.ts). |
| `riesgo.ts` | Herramienta riesgo: el nivel de riesgo de los cambios de la carpeta, calculado en código. | Borrar este archivo (lib/riesgo.ts lo usa también config/odd/riesgo.mjs), lib/riesgo-fijado.ts, lib/guarda-plan.ts, lib/recibo.ts y lib/hallazgos.ts. |
| `segundo-plano.ts` | Herramienta segundo_plano: comandos que siguen corriendo aparte mientras el agente trabaja. | Borrar este archivo (y su mención en la regla de extensions/limite.ts, en extensions/guardia.ts y la pestaña PROCESOS de extensions/explorador.ts). lib/segundo-plano.ts y lib/procesos.ts se quedan mientras los use extensions/pruebas.ts. |
| `tablero-de-tareas.ts` | La herramienta "tablero" de los subagentes que trabajan en paralelo (lib/tablero-de-tareas.ts). | Borrar este archivo y su uso en lib/ayudante.ts y extensions/delegar.ts. |
| `tablero.ts` | Tablero de sesiones: para quién y para qué es cada sesión, y qué está haciendo en palabras simples. | Borrar este archivo (y las partes de detalles de lib/sesiones.ts). |
| `tareas.ts` | TAREAS: la lista que el agente mantiene mientras trabaja en algo de varios pasos. | Borrar este archivo y lib/tareas.ts (y la sección TAREAS del explorador). |
| `tarjetas.ts` | Tarjetas de herramientas: cada vez que el agente lee, busca o escribe, el chat lo muestra en un recuadro con su estado. | Borrar este archivo y la carpeta lib/tarjetas/, y quitar "-builtin:codemode" de settings.json para que vuelva el codemode de Pi. |
| `versiones-fijas.ts` | Versiones fijas: nzc-shell usa versiones de Pi probadas (docs/referencia.md, "Versiones"). | Borrar este archivo. |

## Versiones fijas

| Pieza | Versión | Para qué |
| :--- | :--- | :--- |
| Windows Terminal | 1.25.3131.0 | La ventana ([docs/terminal.md](terminal.md)) |
| JetBrains Mono | 2.304 | La fuente |
| Git para Windows | 2.47.1 | Historial; trae Git Bash, donde corren los comandos de la IA |
| Node.js | 24.11.1 | Pi pide 22.19 o más nuevo; el instalador baja la propia, en zip y con su huella, a la carpeta de la versión |
| GitHub CLI | 2.105.0 | Opcional: con tu sesión, ver los pedidos de cambio de tus proyectos |
| Pi | 1.5.0 | El agente |
| fd y ripgrep | 10.5.2 y 15.2.0 | Las herramientas de búsqueda de Pi; el instalador las deja con su huella (`config/pi/bajar-herramientas.mjs`) |
| Claude Code | 2.1.308 | El que trae pi-claude-bridge, con el extra de Claude: fijo, sin actualizarse solo (`DISABLE_UPDATES` y `DISABLE_AUTOUPDATER`), sube con cada versión de nzc-shell; su cuenta queda en `%USERPROFILE%\.organizacion-agentica\claude` |
| pi-claude-bridge | 0.10.0 | La suscripción de Claude dentro de Pi |
| pi-web-access | 0.47.0 | Buscar y leer en la web ([docs/navegador-y-web.md](navegador-y-web.md)) |
| Chrome DevTools MCP | 1.13.0 | El navegador del modelo |
| Context7 | Servidor remoto, sin versión local | Documentación al día de librerías ([docs/navegador-y-web.md](navegador-y-web.md#documentación-de-librerías)) |
| @playwright/test | 1.65.1 | Pruebas sin IA ([docs/pruebas.md](pruebas.md)) |
| Handy | 0.10.0 | Dictado ([docs/dictado.md](dictado.md)) |
| Go portátil | 1.26.11 | Solo para compilar Memoriam aparte; el instalador baja su programa publicado |
| herdr | 0.9.5 | En prueba ([docs/herdr.md](herdr.md)) |

**Sin avisos de actualizar.** Pi avisa al abrir que hay una versión nueva ("Run pi update"); nzc-shell apaga ese aviso al cargar su paquete (`extensions/versiones-fijas.ts`, con `PI_SKIP_VERSION_CHECK`), se abra Pi como se abra, para que nadie actualice sin probar. Los paquetes de Pi van con versión fija en `settings.json` (`npm:paquete@versión`), así Pi tampoco avisa que tienen versiones nuevas. Un paquete sin versión fija sí volvería a avisar. Nada de esto impide escribir `pi update` a mano: la guía de instalación dice que no se use.

**Los candados de los paquetes de Pi.** Lo que traen pi-web-access y pi-claude-bridge también queda fijo, cada uno en su candado, con su `package.json` y su `package-lock.json`: `config/instalacion/candados/web`, del núcleo, y `config/instalacion/candados/claude`, del extra de Claude, con el programa de Claude que usa el puente (el SDK 0.3.308). Las piezas que comparten tienen la misma versión y la misma huella. El instalador los deja así con `npm ci` (`config/instalacion/programas.mjs`). Para cambiar una versión, se prueba en una carpeta aparte, se reemplazan los dos archivos del candado y se actualizan `config/entorno/settings.json` y `config/instalacion/bajadas.json`; `test/candados.test.mjs` revisa que digan lo mismo.

**Lo que suman al abrir.** El puente de Claude y la búsqueda web son casi la mitad del arranque. Medido en un equipo con Windows 10 y una carpeta chica, con la mediana de 5 aperturas hasta que la pantalla queda quieta: Pi solo queda listo en 4,2 s; con nzc-shell y Memoriam, en 5,3 s; con los dos paquetes de npm, en 8,9 s. Sacando uno a la vez de `packages`, el puente suma unos 2,1 s y la búsqueda web unos 1,7 s, y nzc-shell abre igual. La primera apertura, con los paquetes todavía fuera de la caché del disco, tarda unos 2 s más. Ya abierto y quieto, los dos suman unos 270 MB de memoria (397 MB en total, con el proceso `claude.exe` del puente) y nzc-shell pasa de usar 0,5 % de un núcleo a 1,5 %. Quien no use la suscripción de Claude o la búsqueda web puede sacar su paquete de `packages` y abre más rápido.

**Falla conocida de Node 24.11.1 en Windows:** `rmSync` no borra nada, sin dar error, si la ruta tiene tildes o ñ ("Común", o una carpeta personal como `C:\Users\José`), ni carpetas ni archivos. En el código de nzc-shell se borra con `borrar` de `lib/borrar.ts` (con `{ carpeta: true }` para una carpeta con lo que tiene; nunca entra a lo que apunta un enlace), o con `rm` de `fs/promises`, que sí funciona. Los scripts sueltos de `.mjs` usan `unlinkSync` y `rmdirSync`.

Con pi-claude-bridge se eligen modelos que empiezan con `claude-bridge/`, nunca con `anthropic/`, que cobran por API. Otros proveedores se agregan con `/login` de Pi o con una clave de API (ver `docs/providers.md` de Pi); la credencial queda en `auth.json` de la carpeta de Pi y nunca se copia.

## La carpeta de Pi de nzc-shell

nzc-shell tiene su propia configuración de Pi, sin cambiar el Pi común: Pi la usa cuando arranca con `PI_CODING_AGENT_DIR` (ver `docs/configuration.md` de Pi). Vive en `%USERPROFILE%\.organizacion-agentica\agent`, fuera del repositorio porque ahí Pi guarda credenciales y conversaciones; su configuración sin secretos está en `config/entorno/`. El instalador deja `fd.exe` y `rg.exe` en su carpeta `bin\`, en sus versiones probadas y con su huella; si faltan, Pi las baja solo al primer uso, en su versión más nueva.

Qué define su `settings.json`:

| Ajuste | Por qué |
| :--- | :--- |
| `defaultProvider` y `defaultModel` | Sin valor fijo en la instalación: Pi empieza con un modelo conectado; cambian solos al elegir otro modelo en la barra ([docs/modos-de-permiso.md](modos-de-permiso.md)) |
| `theme: "tokyonight"` | Los colores oficiales de Tokyo Night (folke/tokyonight.nvim, variante night), en `themes/`; el tema `system` de Pi recalcula la paleta y los tonos no salen exactos |
| `quietStartup: true` | Sin el encabezado de Pi (logo, versión, atajos y extensiones) |
| `collapseChangelog: true` | La primera vez que abre después de actualizar, la lista de cambios de nzc-shell va en una línea ("Updated nzc-shell to v…", el texto de Pi); entera, empujaba fuera de la vista los avisos del arranque, como el del cupo. Lo nuevo está en `CHANGELOG.md` y en las páginas de versiones |
| `showHardwareCursor: true` | Usa el cursor elegido en el perfil de la terminal |
| `fullscreenCopyOnSelect: false` | Seleccionar no copia solo; se copia con Ctrl+C o Ctrl+X |
| `hideThinkingBlock: true` | El razonamiento oculto al abrir |
| `enableInstallTelemetry: false` y `enableAnalytics: false` | Pi trae encendidos los reportes anónimos y los encabezados que identifican al proveedor |
| `doubleEscapeAction: "none"` | Esc dos veces no abre `/tree`, una pantalla técnica en inglés |
| `defaultTools: ["+grep", "+find", "+tool_search"]` | Búsquedas por contenido y por nombre, más rápidas y baratas que por bash, y la búsqueda de herramientas: carga las herramientas diferidas solo cuando hacen falta ([Presupuesto del arranque](#presupuesto-del-arranque)) |
| `terminal.showTerminalProgress: false` | Sin la barra animada en la pestaña y en la barra de tareas, que redibujaba sin parar y gastaba GPU |
| `extensions: ["-builtin:codemode"]` | `extensions/tarjetas.ts` reemplaza esa herramienta por su versión compacta |
| `packages` | En este orden: `npm:pi-claude-bridge@0.10.0`, Memoriam (`<repositorio>/memoriam/pi`), el paquete propio (`<repositorio>`) y `npm:pi-web-access@0.47.0`. Un paquete con versión exacta no se actualiza solo |

Comprobar, con `PI_CODING_AGENT_DIR` definido: `pi list` muestra los paquetes con su versión y `pi --no-session -p "Responde solo: ok"` responde `ok` (`--no-session` no guarda la prueba en el historial). La prueba real de que todo carga es `pi --mode rpc`: un error de sintaxis en una extensión aparece ahí.

## El paquete propio

Las piezas propias para Pi, en la raíz del repositorio: `package.json` con el manifiesto `pi`, `extensions/` (lo que Pi carga), `lib/` (lo que comparten), `test/` y `assets/`. Pi lo lee desde su carpeta, sin copiarlo, y carga los `.ts` sin compilar. Usa partes internas de Pi 1.5.0 (`layout-node`, `ToolExecutionComponent`, `getSelectionColumns` y el estado del cuadro): por eso Pi va con versión fija y esas piezas se revisan antes de actualizarlo. `lib/acciones.ts` conecta las acciones entre extensiones, porque Pi da a cada una su propia copia de los módulos.

* **Selección por columnas** (`extensions/explorador.ts`): fuera de la conversación Pi selecciona renglones de pantalla completa; nzc-shell recorta la selección a la columna donde se presionó el mouse.
* **Borrar lo seleccionado** (`lib/borrar-seleccion.ts`): con texto del cuadro marcado, Retroceso o Supr lo borran y escribir lo reemplaza; Ctrl+Z lo devuelve. Si las partes internas de Pi cambian, no hace nada.
* **Configuración sin archivos cortados** (`lib/escribir.ts`, `escribirSeguro`): el `settings.json` de Pi y el de Windows Terminal, el reparto, los postulantes, las pausas, el modo, el diseño de pantalla, los avisos y el cupo se escriben en un temporal que se renombra encima del original. Quien los lee (otra pestaña, Pi, Windows Terminal) ve el archivo viejo o el nuevo, nunca uno a medias, y un corte de luz deja el viejo entero. Medido con una pestaña que lee mientras otra escribe: con la escritura directa, 86 de 219 lecturas vieron el archivo cortado; así, ninguna.
* **Programas aparte** (`lib/lanzar.ts`, `lanzarSuelto`): la pestaña de Windows Terminal, los PowerShell que vigilan y Handy se abren sin esperar a que terminen y siempre con quién escuche su error. Un programa que falta vuelve como aviso ("No pude abrir la pestaña…") y no como excepción suelta, que en Pi cierra la sesión.
* **Pruebas:** `node --test test/*.test.mjs`. Dan lo mismo dentro de un subagente (el verificador las corre): las que prueban extensiones importan primero `test/sin-variables-de-subagente.mjs`, que quita las variables que pone `delegar`. Las de pantalla, aparte: `node test/pantalla/correr.mjs` ([docs/pruebas.md](pruebas.md#pruebas-de-pantalla-de-nzc-shell)).
* **Revisión del código:** `tsconfig.json` (tipos en modo estricto) y `biome.json` (lint) en la raíz; la corre el hook `pre-commit` con las herramientas de `config/revision/` ([docs/git-y-puntos.md](git-y-puntos.md#revisión-del-código-antes-de-guardar)). A mano, desde la raíz: `node config/git-hooks/revisar-codigo.mjs` revisa lo que está en el índice.

## Hooks

Las reglas duras: se cumplen sí o sí y no gastan tokens ([docs/vision.md](vision.md), "Reglas en capas").

| Dónde | Cuáles |
| :--- | :--- |
| nzc-shell (extensiones de Pi que actúan en cada evento) | `guardia` (comandos que borran sin vuelta atrás), `limite` (tope de tiempo de los comandos), `cupo` (tope de la suscripción), `riesgo` (nivel de ODD fijado), `reparto` (revisor de otra familia; carpeta sensible solo con modelo local), `ocultar-claves`, `confianza` (lo que trae una carpeta), `arranque` (techo del contexto) y `mcps` (los MCP apagados) |
| Git, en todos los repositorios (`config/git-hooks`) | `pre-commit` (claves, historia, términos internos, tipos y lint), `commit-msg` (formato) y `pre-push` (claves) |
| Claude Code, fuera de nzc-shell (`config/claude-code`) | Frenar claves al escribir y recordar ODD al abrir |

**Hooks propios.** Una persona suma los suyos sin tocar el producto, como extensiones de Pi (un `.ts` que actúa en un evento: ver `docs/extensions.md` de Pi):
* **Para todos sus proyectos:** en `%USERPROFILE%\.organizacion-agentica\agent\extensions\`. No viaja con el repositorio.
* **Para un proyecto:** en `.pi\extensions\` de su carpeta. Pi lo carga solo si la persona confía en la carpeta (`extensions/confianza.ts` pregunta).
* Cada uno dice en su encabezado qué asegura, qué evento usa y cómo se quita, y trae su prueba. Se cargan al abrir nzc-shell o con /ayuda → Ayuda → Recargar nzc-shell.
* **Antes de guardarlo, que cargue:** con un error de escritura o un archivo que falta, Pi 1.5.0 no abre nzc-shell entero. `crear-hook` lo prueba con el cargador de Pi (`node skills/crear-hook/scripts/probar-carga.mjs <archivo>`, que dice "carga bien" o el motivo en español). Si igual se rompe uno, el lanzador `nzc` lo dice y ofrece abrir sin él ([docs/terminal.md](terminal.md#el-comando-nzc)).

## Skills

Las reglas blandas: paquetes de instrucciones (`SKILL.md` con la especificación abierta Agent Skills) que el agente carga solo cuando aparece su tarea; en cada pedido va solo su nombre y su descripción.

| Skill | Para qué |
| :--- | :--- |
| `conectar-herramienta` | Conectar una herramienta: busca primero un MCP existente, lo revisa y lo registra ([docs/conexiones.md](conexiones.md)) |
| `crear-skill` | Crear o mejorar una skill. Para mejorar una que ya existe, primero da un informe con cada cambio propuesto y cambia solo lo aprobado, sin perder la intención de quien la escribió. Para crearla: una skill hace un solo trabajo y se llama como ese trabajo; busca si ya existe y, si trae una ajena, la pasa antes por la [revisión de skills ajenas](#revisar-una-skill-ajena); corre primero el caso principal sin ella (si ya sale bien y la persona solo propuso la idea, la skill no hace falta; si pidió crearla, la crea sin volver a preguntar), la escribe con el molde (`skills/crear-skill/references/molde.md`), la prueba con 2 o 3 casos en una carpeta temporal nueva, que deja sin borrar para no abrir la ventana de algo sin vuelta atrás, y la guarda en la carpeta de la persona escribiendo cada archivo, para que se abra la ventana de permiso (pregunta dónde solo si el pedido no lo dice). Al escribirla: la descripción dice qué entrega y cuándo, sin sus pasos; la que solo llama la persona va con `disable-model-invocation: true`, que saca su descripción del contexto; las reglas van en positivo y con su porqué; lo que el proyecto ya responde no se copia; los scripts se llaman con su intérprete; se describe la capacidad, sin pasos que solo sirvan a un modelo; con una skill vecina, la descripción cierra diciendo para qué no es y cuál la toma (apunta a 350 caracteres); la forma de cada regla sale de la falla que evita (un casillero en el molde para lo que se olvida, la forma a lograr para la salida, una condición para lo que depende de la situación); cada archivo de `references/` está enlazado; y en sus pruebas, cada cosa a comprobar falla sin la skill y el caso que no debe cargarla dice qué skill lo toma. Tomado de las guías de los repositorios de skills con más estrellas (mattpocock/skills, obra/superpowers, anthropics/skills y addyosmani/agent-skills) y de las skills para crear y mejorar skills de otros arneses de agentes, en su versión económica |
| `crear-mcp` | Crear un servidor MCP propio, local y de solo lectura, desde un molde revisado: lo acuerda primero con la persona, lo registra como conexión (apagada), pasa la revisión de seguridad sin IA (`scripts/revisar-servidor.mjs`) y su prueba sin IA (`probar.mjs`). La ofrecen `conectar-herramienta` cuando ningún MCP sirve y el contador de las [herramientas propias](#herramientas-propias) ([docs/conexiones.md](conexiones.md)) |
| `crear-hook` | Crear un hook propio ([Hooks](#hooks)): elige el evento, lo escribe con su prueba y lo guarda con el clic de la persona |
| `planear-proposito` | Planear un trabajo grande antes de cambiar archivos (paso 5 de ODD, [docs/metodologia.md](metodologia.md)): asocia el propósito, lo pone en proceso para que nzc-shell cree su nota y la llena con el pedido textual, un resumen corto, el objetivo, el fuera de alcance y las tareas con su prueba y sus dependencias |

* **Solo en Pi:** las skills del paquete las carga Pi; `instalar.ps1` no las pone en Claude Code. `planear-proposito` usa herramientas que solo existen en Pi (`proyectos`, `riesgo`, `presentar_plan`) y se apoya en sus frenos: en Claude Code mandaría a usar lo que no está.
* **Las de cada persona** van en `%USERPROFILE%\.organizacion-agentica\agent\skills\<nombre>\` y no viajan con el producto; las de un solo proyecto, en `.agents\skills\<nombre>\` de su carpeta. Una que sirve a un perfil o a otras personas se propone después al catálogo, donde se revisa antes de volverse el estándar.
* **Revisión del catálogo:** `test/skills.test.mjs` comprueba en cada skill del paquete que el nombre sea válido e igual a su carpeta, que la descripción diga cuándo usarla y no pase los 1024 caracteres, y que existan los archivos que enlaza; además compara de a dos la parte de cuándo usarlas y avisa qué par se dispara con lo mismo (la mitad o más de las palabras que importan de la más corta). `crear-skill` cuida lo mismo con las skills personales al escribir la descripción.

### Herramientas propias

Un script que el agente escribe para una tarea mecánica que va a volver (contar, convertir, ordenar archivos) se guarda una vez y se reutiliza en cualquier proyecto (`extensions/herramientas-propias.ts`, `lib/herramientas-propias.ts`):

* **Guardar:** con la herramienta `herramienta_propia` y el clic de la persona en «Guardar». Queda en `%USERPROFILE%\.organizacion-agentica\agent\herramientas\<nombre>\`, con el script y su `README.md` (qué hace, cómo se corre, sus argumentos y un ejemplo); `INDICE.md` las lista con sus usos. Un script con una clave escrita no se guarda: la lee del ambiente o del `.env` de la conexión.
* **Reutilizar:** las instrucciones del agente llevan solo los nombres de las guardadas, así sabe que existen antes de escribir otro script igual; `herramienta_propia listar` dice cómo se corre cada una. Se corren con bash, así la guardia sigue decidiendo.
* **Contar:** cada corrida se cuenta en `usos.json`. Al llegar a 10 usos (un valor de partida, a ajustar con lo que se mida), el resultado le sugiere al agente ofrecer volverla un MCP con la skill `crear-mcp`, una vez por herramienta.

### Revisar una skill ajena

Antes de usar una skill que no escribiste, revísala: `node config/skills/revisar-skill.mjs <carpeta>`. La carpeta puede ser una skill o varias, como un repositorio clonado. Ninguna skill de afuera entra al catálogo sin pasar esta revisión.

* **Seguridad:** [SkillSpector](https://github.com/NVIDIA/skillspector) (NVIDIA, Apache-2.0) sin IA (`--no-llm`): el contenido de la skill no sale de tu equipo; solo consulta en [OSV.dev](https://osv.dev) las fallas conocidas de los paquetes que la skill declara. Busca instrucciones para saltarse las reglas, robo de claves, código ofuscado, scripts bajados de internet y más (71 patrones en 17 categorías).
* **Calidad:** lo que un escáner de seguridad no mira: la ficha que Pi necesita (nombre válido e igual a su carpeta, descripción de hasta 1024 caracteres), enlaces a archivos que no existen, modelos de Claude de una generación anterior y frases que cuentan el pasado del texto en vez de la regla. Una línea que de verdad necesita una de esas cosas lleva su motivo: `nzc-ignore <regla>: <motivo>`.
* **Veredicto, por skill:** «entra»; «mira esto antes de adoptarla», cuando SkillSpector pide precaución o hay hallazgos de calidad (una persona mira lo que señala: también puede ser un fragmento que no pudo leer entero); o «no entra», cuando SkillSpector recomienda no instalarla. Sale con 0, 1 o 2, y con 3 si la revisión quedó incompleta.
* **Instalar SkillSpector, una sola vez:** `node config/skills/instalar-skillspector.mjs`. Pide Python 3.12 o 3.13 y arma su propio entorno en `config/skills/skillspector/.venv` (unos 290 MB), con la versión 2.13.8 y cada paquete con su versión y su huella fijas (`config/skills/skillspector/requisitos.txt`), solo con ruedas ya armadas (probado en Windows). Para subir de versión: instalarla aparte, probarla y fijar sus paquetes con `node config/skills/skillspector/fijar-versiones.mjs <python de ese entorno>`.
* **Prueba:** `test/revisar-skill.test.mjs`.

## Presupuesto del arranque

Lo que el modelo recibe en cada pedido antes de la conversación (las instrucciones, con los archivos de contexto adentro, y las herramientas declaradas) se paga en todos los pedidos de todas las sesiones. `config/presupuesto.json` le pone límites:

| Clave | Qué es |
| :--- | :--- |
| `techoArranque` | Techo del arranque estimado en el equipo (1 token ≈ 4 letras), para que no crezca. Si una sesión lo pasa, avisa una vez antes del primer pedido, como información: primero en palabras simples y después, entre paréntesis, los tokens y qué pesa más (`extensions/arranque.ts`) |
| `metaArranque` | La meta a la que se quiere bajar; vacía mientras no se fija con mediciones |
| `topeArchivoDeContexto` | Caracteres máximos de un `AGENTS.md` o `CLAUDE.md`: el control de Git no guarda uno más largo (`config/git-hooks/revisar-codigo.mjs`) |
| `limiteBusquedaDeHerramientas` | Cuántas herramientas carga como máximo cada búsqueda de herramientas cuando el modelo no pide otra cantidad. Lo cargado queda declarado el resto de la sesión (`extensions/arranque.ts`) |

* **Herramientas diferidas:** una herramienta registrada con `exposure: "deferred"` no va en cada pedido; el modelo la encuentra con `tool_search` cuando la necesita. Memoriam difiere así sus herramientas de mantenimiento ([su DOCS.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/DOCS.md#herramientas-del-agente)). Medido con Pi real: el primer pedido bajó de 26.901 a 22.736 tokens y la caché se conserva al cargar una.

* **Revisión:** la sección "Arranque" de "En qué se va el contexto" muestra el total estimado, cada archivo de contexto que se cargó (desde la carpeta de trabajo y todas las de arriba, marcando el que pasa el tope) y cada herramienta con su peso y sus usos en la conversación. Después del primer pedido suma lo real que informó el modelo.
* **La estimación se queda corta:** el puente de Claude suma su propio texto y las definiciones de las herramientas cuentan más de 4 letras por token. Medido: una sesión completa estimada en ≈ 17 mil tokens recibió 26,9 mil según el modelo. El techo se compara siempre con la estimación local, que no gasta tokens.

## Tope del cupo

Cada cuenta de IA tiene su lector de consumo en `lib/cuentas/`, y todos entregan la misma forma (`lib/cuentas/consumo.ts`). La barra y el cupo los leen por un registro, `lib/cuentas/lectores.ts`, sin nombrar a ninguno: cada lector dice qué proveedores de Pi lee, anota lo que traen las cabeceras de cada respuesta y, si la cuenta está conectada, la lee por su lado. Medir un proveedor nuevo es escribir su lector y sumarlo a esa lista; hoy están los de Claude y ChatGPT (este, con las cabeceras). La forma: una suscripción, sus ventanas de uso con el porcentaje y el reinicio de cada una; una cuenta por API, su saldo; un modelo local, si está encendido. Cada dato dice su origen: real, simulado o "sin probar" (un lector que todavía no se probó con una cuenta real). El aviso en inglés que el puente con Claude da cada 5 % de cupo usado ("Claude rate limit warning: 25% used (seven_day)") se calla: repite lo que muestran la barra y estos avisos en español (`callarAvisoDelPuente` en `lib/cupo.ts`, al abrir cada sesión).

| Lector | Qué lee | Estado |
| :--- | :--- | :--- |
| `claude.ts` | Ventanas de 5 horas y de 7 días | Real, en uso |
| `chatgpt.ts` | Ventanas de la suscripción de ChatGPT, por su consulta de uso y sus cabeceras | Sin probar con cuenta real |
| `api.ts` | Saldo de DeepSeek (`GET /user/balance`); los demás proveedores por API no dicen su saldo | Sin probar con cuenta real |
| `local.ts` | Si el servidor local responde (llama.cpp, Ollama, LM Studio) | Sin probar con cuenta real |

Los avisos valen para toda cuenta que se lea; hoy se leen la de Claude y, por las cabeceras de sus respuestas, la de ChatGPT. El uso de la suscripción de Claude se lee una vez por pestaña, al abrir y cada 60 segundos, sin gastar tokens (`lib/cuentas/claude.ts`), y solo si hay cuenta de Claude (su puente en el catálogo y la sesión de Claude Code iniciada); también llega en las cabeceras de cada respuesta. Es el de toda la cuenta: incluye lo que se usa fuera de nzc-shell. Con él, `extensions/cupo.ts` y `lib/cupo.ts` aplican los umbrales de `config/presupuesto.json`. Una ventana de menos de un día usa los umbrales de 5 horas; una más larga, los de 7 días:

| Clave | Valor | Qué pasa |
| :--- | :--- | :--- |
| `cupo.cincoHoras` | aviso 80, tope 95 | Al pasar el aviso, un aviso con la hora de reinicio. En el tope, el freno de abajo |
| `cupo.sieteDias` | aviso 75, tope 90 | Lo mismo para la semana |
| `cupo.ritmoSemanal` | 10 | Si la semana va más de 10 puntos por encima del calendario, un aviso al día con el día y la hora en que se acabaría a ese ritmo (desde el segundo día de la ventana) |
| `cupo.saldo` | aviso 2, tope 0,50, en USD | Una cuenta por API con saldo por debajo del aviso avisa una vez al día; por debajo del tope, el freno de abajo. Un saldo en otra moneda no se compara |

* **En el tope:** `delegar` y los pedidos a otras sesiones se frenan si la cuenta de los ayudantes (hoy Claude) está en el tope, y el modelo recibe el motivo con la hora de reinicio; el redactor de la nota de estado de Memoriam se salta el turno si su cuenta está en el tope; tus pedidos piden confirmación con clic (**Seguir** o **Esperar**) una vez por ventana, solo si la cuenta del modelo que usas está en el tope, y Esperar deja el texto en el cuadro. Sin pantalla, esos pedidos se frenan.
* **Cada aviso se da una sola vez** en todas las pestañas del equipo (`cupo-avisos.json` en la carpeta de Pi de nzc-shell) y vuelve en la ventana siguiente.
* **Sin lectura del uso no se frena nada.** Los topes van debajo del 100 % porque una ráfaga puede pasarse unos puntos entre lecturas.
* **Para probar sin gastar cupo:** `OA_USO_SIMULADO="5h,7d,minutos al reinicio de 5h,horas al reinicio de 7d"` (por ejemplo `96,40,30,72`).
* **Para probar entre proveedores sin cuentas:** la tubería falsa ([pruebas](pruebas.md#tubería-falsa)).

## Herramientas por lugar

Al abrir cada sesión, nzc-shell mira la carpeta de trabajo y declara las herramientas de ese lugar (`config/herramientas.json`, `extensions/herramientas.ts`). Las demás quedan diferidas: no van en cada pedido, la búsqueda de herramientas las encuentra (hasta 3 por búsqueda) y `codemode` las llama.

| Lugar | Cómo se reconoce | Herramientas declaradas |
| :--- | :--- | :--- |
| Siempre | | `read`, `bash`, `edit`, `write`, `grep`, `find`, `ls`, `codemode`, la búsqueda de herramientas, `avance`, `preguntar`, `anotar_decision`, `riesgo` y las 6 de memoria |
| Proyecto | Una carpeta con `proyecto.json` (con nombre) más arriba | Siempre, más `proyectos`, `wiki`, `conexiones`, `sesiones`, `delegar`, `segundo_plano` y `pruebas` |
| nzc-shell | Su repositorio (también Memoriam, que vive dentro) y sus ramas en otras carpetas | Siempre, más `proyectos`, `sesiones`, `delegar`, `segundo_plano` y `pruebas` |
| Otra carpeta | Lo demás | Siempre, más `delegar` |
| Modo Plan | Al pasar a Plan | Se suma `presentar_plan` y se queda hasta cerrar la sesión |

* **Diferidas en todo lugar:** `todo`, `leer_pdf` (el texto de un PDF del equipo, por páginas y entre marcas, con la librería de PDF que trae la búsqueda web: `extensions/leer-pdf.ts`), `prender_mcp` (la IA pide prender un MCP apagado, con el clic de la persona: `extensions/mcps.ts`), `sobre_ti` y `revisar_reparto` (se encienden solo en la sesión donde el agente conoce a la persona: [orquestación](orquestacion.md#conocerte-conversando)), las herramientas web (`toolExposure: "deferred"` y `toolActivation: "none"` en `web-search.json`) y las de mantenimiento de Memoriam.
* **Sesión nueva:** declara solo las del lugar. **Sesión retomada, bifurcada o recargada:** suma las del lugar y conserva las que esa sesión ya tenía, también las que cargó con la búsqueda.
* **`delegar` en todo lugar:** queda a mano para que el agente la use apenas la tarea tenga un motivo (mucha lectura, verificar algo riesgoso, trabajo en paralelo o la ventana cargada); si no lo tiene, trabaja solo.
* **Ayudantes de `delegar`:** usan las herramientas de su puesto; el reparto no los toca.
* **Sin `config/herramientas.json` legible:** se declaran todas las propias: las diferidas que registra un archivo de `extensions/`, sacadas de lo registrado (`propiasRegistradas`), así una nueva entra sola, sin escribirla en una lista. Las de Memoriam y las de otros paquetes no cuentan.
* **Revisión:** la sección "Arranque" de "En qué se va el contexto" dice el lugar y lista las diferidas.
* **Primer pedido con Pi:** otra carpeta, unos 14.300 tokens; proyecto, 19.500; nzc-shell, 17.600 (medidos antes de sumar `delegar` en la otra carpeta y en el proyecto, que agrega unos 650 estimados, casi todos desde la caché).
* **Una herramienta propia nueva** se registra con `exposure: "deferred"` y su descripción con `enEspanol(…)` (`lib/herramientas.ts`), y se suma al lugar que la use en `config/herramientas.json`.

## Archivos de instrucciones

Pi lee en cada pedido un archivo de instrucciones por carpeta, de la carpeta de trabajo y de todas las de arriba (`AGENTS.md` primero, si no `CLAUDE.md`). Cada parte nace con su AGENTS.md, corto y con la misma forma (`lib/instrucciones.ts`):

| Carpeta | Archivos | Plantilla |
| :--- | :--- | :--- |
| Cada parte de un proyecto | `AGENTS.md`, en su Git | `config/plantillas/parte/`: su nombre, sus rutas (la tabla nace vacía) y sus reglas |
| `0_Memoria` | `AGENTS.md`, en su Git | `memoriam/plantilla-comun/`: las rutas de la wiki, la bandeja, las fuentes, las conexiones y la base |
| La carpeta de un proyecto de un solo trabajo | `AGENTS.md`, en su Git | `config/plantillas/trabajo/`: un solo trabajo, que se ordena como quiera la persona |
| La carpeta del proyecto y las raíces de los espacios | Ninguno | Se cargaría en todas las partes de abajo; lo compartido va en la wiki |
| El repositorio de nzc-shell y el de Memoriam | `AGENTS.md` | Una tabla "tarea → documento" |

* **`AGENTS.md` es un índice de rutas:** dice dónde está cada cosa y las pocas reglas que valen en cada pedido. Lo que nzc-shell ya manda solo (sus reglas, los pasos de ODD, el protocolo de memoria y el mapa de la wiki) no se repite.
* **Solo `AGENTS.md`, sin `CLAUDE.md`:** Pi lo lee primero y Claude Code, desde la versión 2.1.277, lo lee directo cuando la carpeta no tiene `CLAUDE.md` ([memoria de Claude Code](https://code.claude.com/docs/en/memory)); `instalar.ps1` avisa si la versión es más vieja. Así ningún proyecto queda atado a un proveedor. Los `CLAUDE.md` que ya existían no se tocan, y el puente con Claude Code no vuelve a mandar lo que Pi ya cargó.
* **Cuándo se crean:** al dar de alta un proyecto, dentro del primer guardado de cada parte; en las partes que ya existían, al abrir una sesión en su proyecto, con un aviso. Quedan como cambio por guardar y se leen desde la sesión siguiente.
* **Lo de la persona se respeta:** una carpeta con cualquier archivo de instrucciones no recibe nada, y si la persona los borró y guardó ese cambio, no vuelven.
* **En las ramas de los propósitos** Pi lee solo la copia de la rama.
* **Las plantillas se llaman `AGENTS.plantilla.md` y `CLAUDE.plantilla.md`,** así no se leen como instrucciones del repositorio donde viven; se copian con su nombre final.
* **Tope:** el control de Git no guarda uno de más de `topeArchivoDeContexto` caracteres ([Presupuesto del arranque](#presupuesto-del-arranque)).
* **Peso:** el de una parte suma unos 300 tokens por pedido y el de nzc-shell unos 700.

## Teclas

Solo las teclas de siempre de Windows; lo demás, con clic o desde `/ayuda`. `keybindings.json` (copia en `config/entorno/keybindings.json`) deja sin tecla lo que no es regular para una persona no técnica: borrar lo escrito, salir con Ctrl+D, Bloc de notas con Ctrl+G, selector de modelos (Ctrl+L, Ctrl+P, Alt+P), esfuerzo con Shift+Tab, razonamiento con Ctrl+T, expandir herramientas con Ctrl+O, la cola de mensajes (Ctrl+Q, Alt+Q), los atajos de edición estilo Emacs y los saltos entre mensajes (Ctrl+Arriba y Ctrl+Abajo); Ctrl+C ya no cierra las listas (solo Esc).

Quedan: Enter, Shift+Enter, Esc, flechas, Inicio y Fin, Ctrl+Izquierda y Ctrl+Derecha, RePág y AvPág, Retroceso y Supr, Tab, Ctrl+C (copiar), Ctrl+X (copiar lo seleccionado en el chat), Ctrl+V (pegar texto, imagen o archivos; `extensions/pegar.ts`), Ctrl+Z (deshacer en el cuadro), Ctrl+F (buscar en la conversación) y Ctrl+Espacio (dictado). Alt+V, la tecla de pegado propia de Pi, sigue por debajo. Las acciones sin tecla siguen en los menús. Los atajos de Windows Terminal (pestañas y paneles) no cambian.

## Piezas ajenas

Lo que se toma de otro proyecto se copia al repositorio, adaptado al español y a nuestro diseño, con su origen en el encabezado del archivo y su licencia en [AVISOS-DE-TERCEROS.md](../AVISOS-DE-TERCEROS.md). Nunca se carga desde una instalación de prueba, y nada propio lleva el nombre de otro proyecto. Antes de adoptarla, la pieza original se prueba, se adapta e integra, y se comprueba que no rompe lo que ya funciona.

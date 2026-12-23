[← Volver al README](../README.md)

# Comandos

Al escribir "/" solo se ven /ayuda, /btw y /mcps. Todo lo demás se hace con botones o desde /ayuda.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **La lista de comandos** (`lib/comandos-catalogo.ts`) da a cada comando un destino: visible, botón, /ayuda u oculto. Si aparece uno nuevo sin destino, o cambia la versión de Pi, nzc-shell avisa.
* **/ayuda** tiene Modelos, «Skills, hooks y MCP», Pantalla, Avisos, Estadísticas y Ayuda (recorrido, manual, atajos, «¿Está todo bien?», recargar y versión).
* Un "/algo" que no existe no se envía a la IA.

## Detalle

### La regla de los comandos

Todo comando, venga de donde venga (Pi, este paquete, otros paquetes como pi-web-access, skills), tiene uno de cuatro destinos:

* **Visible al escribir "/":** solo lo que cualquiera usa seguido. Hoy, `/ayuda`, `/btw` y `/mcps` (prender y apagar las herramientas MCP con clic, para esa sesión: `extensions/mcps.ts`). `/mcps` existe porque el `/mcp` de Pi está en inglés y no se cliquea, y no puede usar su nombre: una extensión que registra `/mcp` reemplaza todo el soporte MCP de Pi.
* **Botón o clic:** `/proyecto`, `/historial`, `/nombrar`, `/guardar`, `/deshacer`, `/contexto`, `/compactar`, `/activar-git`, `/confiar-git`, `/asignar`, `/rama-acciones` y `/punto-acciones` existen, pero se llega a ellos con un clic; escritos completos también funcionan.
* **Dentro de /ayuda:** lo que no tiene botón (ver abajo). Las opciones no muestran el comando de Pi que usan por dentro (`/reload`, `/login`, `/logout`).
* **Oculto sin acceso:** los demás de Pi (`/export`, `/fork`, `/clone`, `/tree`, `/session`, `/settings`, `/share`, `/scoped-models`, `/trust`, `/changelog`, `/bug`, `/llama`) y los de pi-web-access (`/search`, `/websearch`, `/curator`, `/google-account`).

* **Tus comandos (el recetario):** un pedido que repites se guarda como comando tuyo, `/nombre`, y aparece al escribir "/" con su descripción. Lo guarda el agente con la herramienta `recetario` (`extensions/recetario.ts`, `lib/recetario.ts`) cuando se lo pides, después de tu clic en «Guardar»; queda como plantilla de pedidos de Pi en la carpeta `prompts` de tu carpeta de Pi (`%USERPROFILE%\.organizacion-agentica\agent\prompts\<nombre>.md`), sirve en todos tus proyectos y funciona después de recargar nzc-shell. Lo que escribes después del comando va donde la plantilla dice `$1` (o `$@`, todo). Al abrir una conversación, nzc-shell busca en tus conversaciones de los últimos 30 días los pedidos parecidos que repetiste (3 veces o más, en al menos 2 conversaciones; no cuentan las aprobaciones, las correcciones ni los comandos); si hay uno que no te sugirió antes, el agente te ofrece al final de su respuesta guardarlo como comando o, si lleva varios pasos o reglas, como skill (`crear-skill`), una sola vez por pedido (anotado en `recetario.json` de tu carpeta de Pi, sin el texto del pedido).

A cualquiera se le puede hacer una versión propia. La lista con el destino, el origen y dónde se llega a cada uno está en `lib/comandos-catalogo.ts`; de ahí salen los visibles (`VISIBLES`) y los propios de Pi que el filtro deja pasar. Pi no deja borrar sus comandos: `extensions/comandos.ts` los saca de las sugerencias (`ctx.ui.addAutocompleteProvider`).

### El aviso al abrir

Al abrir nzc-shell, `extensions/comandos.ts` compara los comandos que hay con la lista y avisa en pantalla si aparece uno sin destino (queda oculto hasta decidirlo; las skills y plantillas de cada persona no cuentan) o si cambió la versión de Pi (`PI_REVISADO` = 1.5.0), porque los comandos propios de Pi no llegan a las extensiones. Prueba: `test/comandos-catalogo.test.mjs`.

### Comandos que no existen

Un `/nombre` que no es un comando de Pi, de un paquete, una skill o una plantilla (`pi.getCommands()`) no se envía a la IA: nzc-shell avisa y lo frena. Si se mandara, pi-claude-bridge se lo pasaría tal cual a Claude Code, que ejecutaría su propio comando (por ejemplo `/clear`) y el puente cerraría Pi. Para `/clear`, `/reset`, `/limpiar` y `/nueva` el aviso dice que se use "+ Nueva". Las rutas como `/e/carpeta` pasan.

### El menú de /ayuda

`extensions/ajustes.ts`, con la regla "un tema, una opción": las variantes (ver u ocultar, borde o fondo, tamaños) son opciones dentro de su menú y nunca comandos aparte; cada opción muestra su estado actual y cambia al instante. En toda ventana anidada "‹ Volver" va primero y regresa a la anterior; las ventanas raíz y las confirmaciones no lo llevan. Lo que ya tiene botón no está en el menú.

| Categoría | Opciones |
| :--- | :--- |
| Modelos | Conectar una cuenta (una lista con clics: Claude, con el extra de Claude; ChatGPT por su suscripción; las claves de API más usadas, DeepSeek, OpenAI, Anthropic, Google y OpenRouter; y "Otro proveedor…", que abre la lista completa de Pi, también con clics: [conectar una cuenta](orquestacion.md#conectar-una-cuenta)), Desconectar una cuenta (una lista con clics de las cuentas guardadas; con el extra de Claude, primero pregunta si es Claude, que se desconecta ahí mismo), Configuración inicial (las cuentas y los puestos, paso a paso: [orquestación](orquestacion.md#configuración-inicial)), Que nzc-shell te conozca (conversando: [orquestación](orquestacion.md#conocerte-conversando)), Asignaciones (las asignaciones con nombre, como `/asignar`) y Consumo de las cuentas (también con ⇄ en la barra) |
| Pantalla | Tamaño de letra (en el perfil "Organización agéntica" de Windows Terminal, que se recarga solo), Tarjetas de herramientas, Panel izquierdo y Resultados de herramientas |
| Avisos | Sonidos, Probar y Notificación de Windows ([docs/sonidos.md](sonidos.md)) |
| Estadísticas | Uso de tokens |
| Ayuda | Recorrido de bienvenida, Manual (abre en el visor una guía de `docs/manual/`, `lib/manual.ts`; se elige cuál), Atajos de teclado (lista informativa, `ATAJOS` en `extensions/ajustes.ts`: Enter, Shift+Enter, Esc, Ctrl+C, Ctrl+X, Ctrl+V, Retroceso o Supr, Ctrl+Z, Ctrl+F y Ctrl+Espacio; las teclas sin acción están en [Teclas](referencia.md#teclas)), Recargar nzc-shell y Versión (la de nzc-shell y la de Pi, `lib/version.ts`) |

`lib/acciones.ts` conecta las acciones de las otras extensiones con los menús, porque Pi da a cada extensión su propia copia de los módulos. El mouse se usa en el explorador, el visor, los separadores, la barra y las listas; no se suman botones para no convertir nzc-shell en un editor completo.

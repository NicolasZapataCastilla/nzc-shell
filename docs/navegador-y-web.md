[← Volver al README](../README.md)

# Navegador, web y MCP

La IA puede mirar y manejar páginas en un Chrome propio de nzc-shell, buscar y leer en la web, consultar la documentación al día de las librerías de programación y conectarse a otros programas por MCP.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Todos los MCP arrancan apagados,** el navegador incluido: se prenden con un clic en `/mcps` cuando hacen falta, y el cambio vale solo para esa sesión (agregar o quitar una conexión no apaga lo que ya estaba prendido). Apagados no corren ni ocupan contexto.
* **Navegador:** Chrome DevTools MCP (servidor `navegador`, 33 herramientas): abre páginas, toma capturas, revisa errores, hace clic y llena formularios.
* **Web:** pi-web-access busca y lee páginas, PDF y repositorios.
* **Documentación de librerías:** Context7 (servidor `context7`) trae la documentación al día de una librería o un framework de programación; va por internet y sin clave.
* **MCP:** cualquier programa con servidor MCP se conecta como conexión del lugar ([docs/conexiones.md](conexiones.md)) o en `mcp.json`; INTEGRACIONES muestra cada uno con su estado.
* **`/mcps`:** la lista con cada servidor y su estado. Clic en uno de base apagado (el navegador o Context7) lo prende; clic en uno prendido ofrece Apagar o Recargar (si no responde). Uno que viene de una conexión ofrece además **Quitar**, que borra la conexión con tu clic ([docs/conexiones.md](conexiones.md#cómo-se-usa)). Un servidor agregado a mano en `mcp.json` abre el `/mcp` de Pi, en inglés y con el teclado (herramientas, inicio de sesión y exposición). La última fila, "＋ Agregar una herramienta", pregunta cuál y se la encarga a la IA, que busca primero si ya existe un MCP y lo revisa antes de conectarlo ([docs/conexiones.md](conexiones.md#cómo-se-usa)).
* **La IA sabe cuáles están apagados:** antes de cada pedido recibe, en una sola línea (unos 60 tokens con el navegador y Context7), los MCP apagados con para qué sirve cada uno en pocas palabras (Pi solo le cuenta los prendidos). Esas palabras salen de `"resumen"` en `config/pi/mcp-base.json`, que nzc-shell no le pasa a Pi; sin él, de las primeras palabras de `"description"`. Las reglas para pedirlos van dentro de la herramienta, que solo se carga cuando se usa. Si el pedido necesita uno, lo pide con la herramienta `prender_mcp`: aparece una ventana con su motivo y los botones Prender y Ahora no. Al aprobar, espera a que el servidor traiga sus herramientas y sigue con el pedido. Prueba de pantalla: `mcp-pedido-por-la-ia`.

## Detalle

### Conectar un programa por MCP

Un servidor MCP convierte las funciones de un programa (Rhino, Grasshopper, AutoCAD, SketchUp, Excel, Word, PowerPoint u otros) en herramientas del agente. Pi 1.5.0 trae MCP nativo: no hace falta instalar nada más.

* **Antes de conectar uno** (casi todos son de la comunidad): revisar su código y su licencia, fijar la versión, ver si necesita el programa abierto con un complemento y trabajar sobre copias de los archivos mientras se prueba.
* **Dónde se declara:** lo más simple es pedirlo en el chat y que quede como conexión del lugar ([docs/conexiones.md](conexiones.md)): nzc-shell la registra apagada al abrir. A mano, para todo nzc-shell, `mcp.json` en la carpeta de Pi de nzc-shell; solo para un proyecto, `.pi\mcp.json` en su carpeta (Pi lo usa solo si la carpeta es de confianza). Un servidor de `mcp.json` sigue la regla de Pi: prenderlo o apagarlo con `/mcp` se guarda en ese archivo y queda así para las sesiones siguientes. El formato es el mismo de Claude Code y Cursor:

  ```
  { "mcpServers": { "<nombre>": { "command": "<programa>", "args": ["..."], "description": "Qué ofrece, en una frase" } } }
  ```

  Para un servidor remoto, `"url": "https://..."` en lugar de `command`.
* **Desde la terminal**, con la carpeta de nzc-shell (sin la variable, Pi lo escribe en su carpeta común `~\.pi\agent`):

  ```
  $env:PI_CODING_AGENT_DIR = "$env:USERPROFILE\.organizacion-agentica\agent"
  pi mcp add <nombre> -- <programa> <argumentos>
  pi mcp list
  ```
* **Exposición** (cómo llegan las herramientas al modelo): `codemode` por defecto (el agente las busca y las combina en un pequeño programa; conviene para servidores con muchas herramientas), `direct` para pocas de uso frecuente y `hidden` en `toolExposure` para esconder las que no se quieren (por ejemplo `"delete_*": "hidden"`). La exposición `deferred` no funciona con pi-claude-bridge: el modelo encuentra las herramientas pero no puede llamarlas.
* **Apagados al abrir:** nzc-shell registra al abrir los servidores de base (`config/pi/mcp-base.json`, hoy el navegador y Context7) y los de las conexiones del lugar, todos con `enabled: false` (`extensions/conexiones.ts` y `lib/mcp.ts`). Como los registra nzc-shell y no un archivo, prenderlos con `/mcps` no se guarda (se vuelve a registrar con `enabled: true` desde la extensión que lo registró, la única a la que Pi se lo permite): cada vez que se abre nzc-shell (también una conversación nueva, que abre su propia ventana) arranca con todo apagado. Apagado, un servidor no corre y el modelo no lo ve. Pruebas: `test/mcp-apagados.test.mjs` y la prueba de pantalla `mcp-apagados`.
* **Cómo se ve:** INTEGRACIONES muestra cada servidor como "MCP: <nombre>", y suma "· apagado" o "· sin conexión" si no está listo; a la derecha, en gris, para qué sirve en hasta tres palabras: "probar páginas web" y "documentación de librerías" salen de `"etiqueta"` en `config/pi/mcp-base.json`, y en una conexión, las tres primeras de su resumen o su descripción (`etiquetaDe` y `renglonesMcp` en `lib/mcp.ts`; se revisa cada 10 s y solo redibuja si cambió). Uno de nzc-shell sin herramientas se muestra apagado. Al apagarlo, Pi deja sus herramientas registradas como ocultas, y esas no cuentan. Cuántas herramientas trae cada uno se ve en `/mcps`, y desde ahí se recarga uno que no responde.
* **Seguridad:** la guardia (`analizarMcp` en `lib/guardia.ts`) pregunta antes de una herramienta que el servidor marca como destructiva o que se llama borrar, eliminar, vaciar, delete, remove, drop, clear y similares (en YOLO pasa); no pregunta si el servidor la declara de solo lectura. El candado de claves revisa todos sus argumentos. Las pistas del servidor no están verificadas: no reemplazan revisar el servidor.
* Fuera de la terminal (otro programa que maneje Pi), la guardia pregunta con la lista estándar de Pi (`ctx.ui.select`).

### El navegador del modelo

El modelo abre una página en un Chrome propio de nzc-shell, la mira con capturas, revisa la consola y la red, hace clic y llena formularios. Sirve para revisar cómo quedan las páginas y los sistemas web en los que se trabaja.

* **Pieza:** Chrome DevTools MCP (https://github.com/ChromeDevTools/chrome-devtools-mcp, del equipo de Chrome, Apache 2.0), versión fija 1.13.0, con 33 herramientas. Con la instalación aislada es un extra del instalador y corre desde la carpeta de la versión (`versiones\<versión>\navegador`) con el Node propio, sin bajarse por npx, y con Chrome for Testing si el instalador lo dejó en lugar de Google Chrome (`--executablePath`; `lib/mcp.ts`); sin ese extra, o sin Google Chrome ni Chrome for Testing, no se registra. Sin ella, requiere Node.js y Google Chrome estable, y se baja por npx la primera vez.
* **Va como servidor de base `navegador`** en `config/pi/mcp-base.json`, que nzc-shell registra apagado al abrir (si está en `mcp.json`, el instalador lo saca de ahí con `config/pi/completar-claves.mjs`), con `--no-usage-statistics` y `--no-performance-crux` (no manda estadísticas ni direcciones a Google), `CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1` (versiones fijas), `--viewport 1366x768` (una laptop común), exposición `codemode` y, en `description`, cómo mirar una página (`new_page`, `take_screenshot` con su `pageId` e `image()`).
* **Perfil propio**, no el personal con sus cuentas abiertas; la ventana se abre a la vista y se cierra al terminar la sesión. El servidor puede leer y cambiar todo lo que haya en ese navegador: no iniciar sesión ahí en cuentas personales.
* Para lo que se revisa una y otra vez, mejor una receta de Playwright ([docs/pruebas.md](pruebas.md)), que no gasta IA.

### Documentación de librerías

El modelo consulta la documentación al día de una librería o un framework (Biome, React, Express y otras) en lugar de responder con lo que recuerda, que puede estar viejo.

* **Pieza:** Context7 (https://github.com/upstash/context7, de Upstash, MIT), el servidor remoto oficial `https://mcp.context7.com/mcp`: no instala nada en el equipo ni tiene versión local. Dos herramientas: `resolve-library-id` (el identificador de la librería) y `query-docs` (la parte de la documentación que responde la pregunta).
* **Va como servidor de base `context7`** en `config/pi/mcp-base.json`, apagado al abrir y con exposición `codemode`. Si la persona tiene uno propio con el mismo nombre en `mcp.json` (por ejemplo, con su clave), Pi usa ese y el instalador no lo toca.
* **Qué sale del equipo:** la consulta que arma el agente y el nombre de la librería, más datos del cliente para medir el uso; nunca el pedido, el código ni la conversación (https://context7.com/docs/security/data-privacy). Context7 guarda las consultas sin nombre para medir su calidad. La `description` le pide al agente escribirlas sin claves, datos personales ni código del proyecto.
* **Cupo:** sin clave tiene un límite bajo; con una clave gratuita, 1.000 consultas al mes (https://context7.com/docs/plans-pricing). La clave va en un `mcp.json` propio, en el encabezado `Authorization` tomado de una variable de entorno (`"Bearer ${CONTEXT7_API_KEY}"`), nunca escrita en el archivo.
* **Límite:** sirve la última versión de cada librería, salvo que su dueño cargue otras. Con una versión fija, como la de Pi, conviene la documentación local: la de Pi viene instalada en `docs/` de `@earendil-works/pi-coding-agent`, y la `description` lo dice.

### Búsqueda y lectura en la web

* **Pieza:** pi-web-access (https://github.com/nicobailon/pi-web-access, MIT), versión fija 0.47.0. La deja el instalador, desde su candado, en la carpeta `web` de la versión.
* **Herramientas:** `web_search` (sin llaves usa Exa, gratuito), `fetch_content` (páginas, PDF y repositorios de la web; de los archivos del equipo, solo videos; los PDF del equipo los lee `leer_pdf`), `get_search_content` y `source_check`.
* **Configuración** en `web-search.json` de la carpeta de Pi de nzc-shell (copia en `config/pi/web-search.json`): sin resumen automático ni ventana del "curator" (`workflow: none`, `autoOpenBrowser: false`), sin leer cookies del navegador (`allowBrowserCookies: false`) y sin YouTube ni videos (piden Gemini). Las herramientas web van diferidas (`toolExposure: "deferred"`, `toolActivation: "none"`): la búsqueda de herramientas las carga cuando hacen falta ([Herramientas por lugar](referencia.md#herramientas-por-lugar)). Si se le ponen llaves de buscadores, ese archivo guarda secretos y el candado ya no deja que el agente lo abra.
* **Límite:** algunas páginas bloquean a los programas (npmjs.com responde 403). El respaldo que lee a través de Jina manda la dirección a un servicio externo: queda apagado salvo pedido (`fetchRouting.allowRemoteHostedProviders`).
* El candado revisa los argumentos que son rutas o direcciones.

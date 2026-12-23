[← Volver al README](../README.md)

# Conexiones

Cómo se registra cada herramienta externa con la que se trabaja (GitHub, Cloudflare, la API de un proveedor), sin guardar nunca una clave, y cómo se impide que una clave llegue a Git o a la memoria.

### Qué es una conexión

Una carpeta con el registro de una herramienta: qué es, para qué sirve, por qué vía se conecta, su permiso, cómo consigue cada persona su clave y una prueba que corre nzc-shell, sin IA.

```
<lugar>\0_Memoria\conexiones\
├─ .gitignore                    .env y *.env nunca entran a Git
└─ <herramienta>\
   ├─ conexion.json              vía, permiso, nombres de las claves, prueba y, si es MCP, su configuración
   ├─ README.md                  para qué sirve, en palabras simples
   ├─ CREDENCIALES.md            cómo conseguir la clave, cada cuánto se renueva y qué hacer si se filtra
   ├─ .env.example               los nombres de las claves, sin valor
   └─ .env                       las claves de este equipo (no viaja; el agente no lo abre)
```

### Dónde viven

* **De un proyecto:** en `0_Memoria\conexiones\` del proyecto.
* **Generales:** las que no son de ningún proyecto, en `%USERPROFILE%\.organizacion-agentica\general\0_Memoria\conexiones\`.
* **De cada taller de un área:** cuando se armen los talleres de cada área, con el mismo molde.

**Una conexión se activa solo dentro del lugar donde vive.** Al abrir una sesión, nzc-shell registra los servidores MCP de las conexiones de ese proyecto (o las generales, fuera de los proyectos), y solo esas, **apagados**: se prenden con un clic en `/mcps` cuando hacen falta y el cambio vale solo para esa sesión ([docs/navegador-y-web.md](navegador-y-web.md#conectar-un-programa-por-mcp)). Nunca van al `mcp.json` global, así ninguna herramienta de un proyecto queda al alcance mientras se trabaja en otro.

### Las reglas

* **Solo lectura por defecto.** Escribir (publicar, borrar, emitir, cobrar) es una parada que aprueba la persona responsable del área. Si la prueba puede comprobarlo, también intenta escribir y espera que falle.
* **El código se revisa antes de registrarla.** De un paquete de npm o de PyPI se baja del registro oficial esa versión exacta, se comprueba su huella y se lee sin ejecutar nada (`config/skills/bajar-paquete.mjs` y `senales.mjs`); de un programa tuyo se leen el archivo que arranca y los que usa. Si trae una trampa, no se registra. Sin versión exacta (`paquete@1.2.3`) tampoco: mañana podría correr otro código. Lo demás que encuentre sale en la ventana, antes del clic. Una conexión que ya venía en un proyecto o en un perfil pasa la misma revisión al probarla o prenderla: si no la pasa, o si no se pudo completar, no arranca (sin internet, arranca solo si esa versión exacta ya se revisó en este equipo). Y al arrancar se usa siempre el registro oficial, aunque el equipo o el proyecto tengan otro configurado: corre el mismo paquete que se leyó. La revisión lee el paquete, no sus dependencias.
* **Las claves son de cada equipo.** Cada persona tiene las suyas en el `.env` de la conexión, en su equipo. No hay bóveda compartida y las claves no viajan (ni por Git ni en el paquete de portabilidad).
* **La prueba la corre nzc-shell**, una sola vez y con 30 segundos de tope, y lo que muestra pasa por el ocultamiento de claves. **Un servidor MCP local se prueba de verdad** y no necesita prueba registrada: nzc-shell lo arranca, lo saluda como lo hace Pi (`initialize` y `tools/list`), cuenta sus herramientas y lo cierra, con 90 segundos de tope porque la primera vez se descarga (`saludarMcp` en `lib/conexiones.ts`). Contesta recién cuando el servidor terminó de verdad y soltó su carpeta (hasta 5 s más), así la conexión se puede quitar enseguida. En Windows lo arranca sin que sus argumentos puedan correr otro comando: un programa `.exe` va directo, sin la consola; un `.cmd` o `.bat`, como `npx`, va por la consola, y si un argumento trae caracteres que ella ejecutaría (`" % ! ^ & | < > ( )` o un salto de línea) no se arranca. Un nombre sin ruta se busca solo en el PATH del equipo, nunca en la carpeta de la conexión. Responde, por ejemplo, "responde (sequential-thinking-server 2.2.0): 1 herramienta (sequentialthinking)".

### Cómo se usa

* **Pedirlo en el chat** ("conecta la API de DeepSeek a este proyecto") **o con un clic** en `/mcps` → "＋ Agregar una herramienta", que pregunta cuál y se la encarga al agente. El agente sigue la skill `conectar-herramienta`:
  1. **Busca primero si ya existe un servidor MCP:** en la documentación oficial del proveedor, en el registro oficial de MCP (`https://registry.modelcontextprotocol.io/v0.1/servers?search=<herramienta>`, la versión congelada de su API) y en repositorios reconocidos de GitHub. Prefiere el oficial del proveedor, después uno del registro publicado por el mismo proveedor y al final uno de la comunidad bien mantenido.
  2. **Lo revisa antes de adoptarlo:** su código de entrada (bajado sin correr sus scripts a una carpeta temporal nueva, sin borrar nada antes, para que la guardia no pregunte), la licencia, lo que puede hacer y las claves que pide; fija la versión exacta, empieza en solo lectura y esconde las herramientas destructivas. Te dice en dos o tres líneas qué encontró; si algo es dudoso, no lo adopta.
  3. **Si no hay servidor MCP,** usa la vía menos peligrosa que quede (API, exportación o copia de solo lectura); si ninguna alcanza, te dice que todavía no existe uno y te ofrece hacer uno propio con la skill `crear-mcp`: local, de solo lectura, desde un molde con el SDK oficial de MCP en versión fija, con su revisión de seguridad y su prueba sin IA, y solo si lo apruebas. Vive en la carpeta `servidor` de su conexión y se registra con `{{CARPETA}}` en sus argumentos, que nzc-shell cambia por la carpeta de la conexión en cada equipo.
  4. **Registra la conexión** con la herramienta `conexiones` (con tu clic) y **la prueba**, con un tope de 3 intentos. Si es un MCP, arranca apagado como todos.
* **Registrar pide un clic**, porque escribe en la carpeta común del proyecto (`0_Memoria`); queda guardado en su Git. Antes del clic se ve todo lo que la conexión va a correr o consultar en el equipo: el servidor MCP con sus argumentos y sus variables, y las pruebas. Lo escribe el agente, así que si algo no se entiende o no se esperaba, no se registra. Se ve también lo demás que Pi usa del servidor (encabezados, su carpeta), con las claves ocultas. Cada dirección lleva al lado su sitio real (lo de antes de una `@` es un usuario, y un nombre con letras de otro alfabeto se ve en su forma `xn--`), y cada valor va entre « », así sus comillas y barras se ven tal cual.
* **Lo que no se acepta en un servidor MCP**, ni al registrarlo ni si su `conexion.json` se escribe a mano (no se prueba ni se activa): solo valen `command`, `args`, `env`, `cwd`, `type`, `url` y `headers`, y los campos de Pi que no corren nada (`exposure`, `description`, `toolExposure`, `enabled`, `timeout`). Todo lo demás se rechaza, también `auth` (Pi le mandaría a la `url` la clave de un proveedor con sesión iniciada en Pi) y `oauth` (un servidor remoto que pide iniciar sesión lo hace solo, en `/mcps`). Un servidor es local (`command`) o remoto (`url`), nunca los dos: Pi usaría la `url` y la confirmación mostraría el comando. Lo que corre tiene que ser texto, y en `env` y `headers` no vale un valor que empiece con `!` ni un `$` que no sea una clave de la conexión con `${NOMBRE}`: Pi ejecuta como comando lo que empieza con `!` y reemplaza `$NOMBRE` con variables del equipo al prender el servidor. Por lo mismo, el valor de una clave del `.env` le llega a Pi escapado (`$` como `$$` y `!` como `$!`), para que lo use como texto. El método de una prueba web es uno de GET, HEAD, POST, PUT, PATCH o DELETE.
* **Poner la clave:** copiar `.env.example` como `.env` en la carpeta de la conexión y pegar el valor. `CREDENCIALES.md` dice dónde se consigue.
* **Probar:** "prueba la conexión de GitHub". INTEGRACIONES muestra `🔌 Conexiones | N · listas` o cuántas esperan su clave.
* **Quitar** una conexión MCP: `/mcps` → clic en ella → Quitar, y confirmar con un clic. Se borra su carpeta, también su `.env` con las claves de este equipo y, si arranca con `npx`, lo que npx descargó de ese paquete en esa versión (`borrarDescargaNpx`), la baja queda guardada en el Git de la parte común y el servidor deja de registrarse. Para volver a usarla hay que conectarla de nuevo.

### Programas de diseño, dibujo y video

También se conectan programas instalados en el equipo, para pedirle al agente que lea o arme un trabajo dentro de ellos. Los fabricantes cambian esto seguido, así que el agente confirma en la página oficial antes de conectar:

| Programa | Servidor oficial | Qué necesitas |
| :--- | :--- | :--- |
| Revit | Sí, en vista previa | Revit 2027.2 o posterior y el complemento de tu cuenta de Autodesk |
| AutoCAD | Solo dentro del asistente de Autodesk; aquí se usa uno de la comunidad | AutoCAD o AutoCAD LT 2024 o posterior; sin AutoCAD, escribe archivos DXF |
| Rhino y Grasshopper | Sí, de McNeel | Rhino 8 y su paquete `Rhino-MCP-Platform` |
| Blender | Sí, de Blender Lab | Blender 5.1 o posterior y su complemento |
| DaVinci Resolve | Sí, incluido | La edición Studio 21.1 o posterior, que es de pago |
| Photoshop, Illustrator, Premiere y After Effects | Anunciado, todavía sin publicar | Mientras tanto, uno de la comunidad en prueba de concepto |

Se pide igual que cualquier otra ("conecta Rhino a este proyecto"). Empieza leyendo; para cambiar un archivo trabaja sobre una copia, comprueba las medidas en el propio programa y te muestra una vista antes de entregar. Los planos, las estructuras y las instalaciones los revisa el profesional que los firma. La guía que sigue el agente es `skills/conectar-herramienta/references/programas-de-escritorio.md`. nzc-shell todavía no se probó con estos programas abiertos: lo comprobado es la información de cada fabricante.

### La regla dura contra las claves

Cuatro capas, de la más dura a la más blanda:

1. **Hooks de Git en las sesiones de nzc-shell** (`config/git-hooks`): `pre-commit` no deja guardar y `pre-push` no deja subir nada que tenga una clave. Muestran el archivo y la línea, nunca la clave. Llegan a Git por el ambiente que pone el lanzador (`GIT_CONFIG_COUNT` con `core.hooksPath`, el alcance "command" de Git), así que corren en todo guardado y subida hechos dentro de nzc-shell, por el agente o por la persona, y fuera de nzc-shell no corren: tu configuración de Git no cambia. Después corren los hooks que Git habría corrido sin nzc-shell, en el mismo orden en que los busca Git: el `core.hooksPath` del repositorio (el de husky, por ejemplo), el tuyo o el del equipo y, si no hay ninguno, `.git/hooks` (`config/git-hooks/siguiente-hook.sh`).
2. **La guardia de nzc-shell:** el agente no puede saltarse esos hooks (`--no-verify`, `-n` en un guardado, cambiar `core.hooksPath`), ni con permiso. Tampoco abre archivos de claves.
3. **El chat:** en nzc-shell (`extensions/ocultar-claves.ts`), una clave que la persona escribe o pega, o que muestra el resultado de una herramienta (un comando, un archivo leído), se oculta antes de llegar a la IA: no sale del equipo hacia el proveedor del modelo, no queda en la conversación guardada de Pi, no pasa por el puente de Claude y la flecha arriba no la vuelve a mostrar. nzc-shell avisa: "Ocultaste una clave: no se mandó a la IA ni quedó en la conversación". En Claude Code, fuera de nzc-shell, un hook (`config/claude-code/frenar-claves.mjs`, que se suma a mano con `node config\claude-code\activar-hook.mjs`) frena el mensaje con una clave antes de que llegue a la IA; Claude Code igual lo deja escrito en su conversación y su historial de pedidos del disco, como dice su documentación, y no deja reemplazar el texto.
4. **Memoriam oculta las claves** antes de guardar en la memoria, la wiki, la bandeja o la nota de estado (`memoriam/pi/private-redaction.js`): cada clave queda como `[CLAVE OCULTA]`.

Estas capas, y la revisión de lo que entra a Git al guardar (`lib/proteger.ts`), reconocen las claves con la misma lista: por su forma (GitHub, Anthropic, OpenAI y DeepSeek, AWS, Google, Slack, JWT, llaves privadas y tokens Bearer) o por estar asignadas a un nombre de clave (`DEEPSEEK_API_KEY=…`, `"password": "…"`, `contraseña: …`), con números o con mayúsculas y minúsculas mezcladas, para no confundir una frase como "la clave: verificación". También reconocen las contraseñas dichas en palabras ("la contraseña del correo es …", "mi PIN es …", "the wifi password is …") cuando el valor tiene números, símbolos de contraseña o mezcla mayúsculas y minúsculas; "la contraseña es segura" no se toca.

**Lo que todavía no cubre:** lo que el propio modelo escribe por su cuenta, y lo que Claude Code ya guardó en sus conversaciones antes de este freno. Por eso la clave va directo al `.env`, nunca al chat. Si una clave real llegó a una conversación, lo seguro es revocarla en su servicio: borrarla del archivo no la invalida.

### Las piezas

| Pieza | Qué hace |
| :--- | :--- |
| `lib/conexiones.ts` | El lugar de cada sesión, el molde, el `.env`, la prueba y la configuración MCP |
| `extensions/conexiones.ts` | Registra apagados los MCP del lugar, le da al agente la lista corta, la herramienta `conexiones`, el renglón de INTEGRACIONES y Quitar (que usa `/mcps`) |
| `config/conexiones/molde/` | Las plantillas de `README.md`, `CREDENCIALES.md`, `.env.example` y `.gitignore` |
| `skills/conectar-herramienta/` | Los pasos que sigue el agente para buscar, revisar, registrar y probar una conexión |
| `extensions/ocultar-claves.ts` | Oculta las claves de lo que la persona escribe y de lo que devuelven las herramientas |
| `config/claude-code/` | `frenar-claves.mjs` (hook de Claude Code) y `activar-hook.mjs` (lo suma a su configuración) |
| `config/git-hooks/` | `pre-commit`, `pre-push` y `revisar-claves.mjs` (y `revisar-codigo.mjs`, la revisión del código: [docs/git-y-puntos.md](git-y-puntos.md#revisión-del-código-antes-de-guardar)) |
| `test/conexiones.test.mjs`, `test/revisar-claves.test.mjs`, `test/guardia-hooks.test.mjs`, `test/ocultar-claves.test.mjs`, `test/claves-claude-code.test.mjs` y la prueba de pantalla `clave-en-el-chat` | Sus pruebas |

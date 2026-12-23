[← Volver al README](../README.md)

# Instalación

Esta guía lleva una computadora con Windows **en blanco** hasta nzc-shell funcionando, en orden: cada paso solo necesita los anteriores. Se probó en Windows 10 Home; nzc-shell funciona hoy solo en **Windows**. Todo queda en una sola carpeta suya, `%LOCALAPPDATA%\nzc-shell`.

> **Versión 1.0.0.** Las novedades llegan como versiones nuevas; cómo traerlas está en [Actualizar](#6-actualizar).

Son dos repositorios que trabajan juntos:

| Repositorio | Qué es |
| :--- | :--- |
| https://github.com/NicolasZapataCastilla/nzc-shell | nzc-shell: la interfaz, sus piezas, la configuración, el instalador y esta guía |
| https://github.com/NicolasZapataCastilla/memoriam | La memoria; llega dentro de nzc-shell como submódulo (`memoriam/`) |

* [Antes de empezar](#antes-de-empezar)
* [Con la ayuda de una IA](#con-la-ayuda-de-una-ia)
* [1. Git y nzc-shell](#1-git-y-nzc-shell)
* [2. El instalador](#2-el-instalador)
* [3. Las cuentas de IA](#3-las-cuentas-de-ia)
* [4. Abrir nzc-shell y comprobar](#4-abrir-nzc-shell-y-comprobar)
* [5. Opcionales](#5-opcionales)
* [6. Actualizar](#6-actualizar)
* [7. Desinstalar](#7-desinstalar)

## Antes de empezar

* **Windows 10 u 11 de 64 bits**, con permiso para instalar programas.
* **Al menos una cuenta de modelo de IA:** una suscripción (Claude Pro o superior, ChatGPT Plus o superior) o la clave de API de un proveedor. Lo ideal son dos o más, para que se repartan el trabajo ([orquestación](orquestacion.md)).
* **Internet** durante la instalación y espacio libre en el disco de Windows: unos 400 MB para el núcleo y hasta unos 3 GB con todos los extras. El plan dice cuánto necesita lo que elegiste, y sin ese espacio no baja nada.
* Las versiones de esta guía son las probadas, y el instalador baja esas mismas, no las más nuevas. Con el extra de Claude, nzc-shell usa el Claude Code que trae el puente, fijo con su candado y sin actualizarse solo, para iniciar sesión y para el modelo de Claude; tu Claude Code, si tienes uno, no cambia.
* Los comandos se escriben en **PowerShell** (búscalo en el menú Inicio; si ya tienes Windows Terminal, ahí también está).

## Con la ayuda de una IA

Si tienes Claude Code o Codex en otra ventana (por ejemplo, en Visual Studio Code), puedes pedirle que te guíe paso a paso. Copia este pedido:

> Quiero instalar nzc-shell en esta computadora con Windows. Son dos repositorios: https://github.com/NicolasZapataCastilla/nzc-shell (nzc-shell) y https://github.com/NicolasZapataCastilla/memoriam (la memoria, que va dentro de nzc-shell como submódulo). La guía está en https://github.com/NicolasZapataCastilla/nzc-shell/blob/main/docs/instalacion.md. Guíame paso a paso, en orden, de uno en uno: dime qué comando correr, espera a que te diga qué salió y comprueba cada paso antes de pasar al siguiente. No te saltes ninguna comprobación. Si algo falla, detente y explícamelo en palabras simples antes de seguir. Nunca me pidas que te pase claves ni contraseñas.

## 1. Git y nzc-shell

1. **Git para Windows** (probado 2.47.1; trae Git Bash, que la IA usa para sus comandos). Es el único requisito y lo único que se instala a mano:
   ```
   winget install --id Git.Git -e --source winget
   ```
   Si PowerShell no reconoce `winget` (pasa en un usuario de Windows recién creado), regístralo con `Add-AppxPackage -RegisterByFamilyName -MainPackage Microsoft.DesktopAppInstaller_8wekyb3d8bbwe` y vuelve a intentar; si sigue sin estar, actualiza el "Instalador de aplicaciones" desde Microsoft Store. También sirve el instalador de [git-scm.com](https://git-scm.com/downloads/win).
2. **Cierra PowerShell y ábrelo de nuevo**, para que reconozca Git. Comprueba: `git --version`.
3. **Baja el instalador de nzc-shell** con un clic: **[nzc-shell-instalador-windows.zip](https://github.com/NicolasZapataCastilla/nzc-shell/releases/latest/download/nzc-shell-instalador-windows.zip)**, siempre de la última versión (todas están en [Releases](https://github.com/NicolasZapataCastilla/nzc-shell/releases)). Haz clic derecho en el zip → **Extraer todo**, abre la carpeta extraída y dale doble clic a **Instalar nzc-shell.cmd** (desde dentro del zip no corre).
   * **Windows avisa la primera vez**, porque el instalador no está firmado con un certificado de Microsoft: en "Windows protegió su PC", elige **Más información** y **Ejecutar de todas formas**.
   * Para comprobar el zip antes de abrirlo, compara su huella con la de `nzc-shell-instalador-SHA256SUMS.txt`, en la misma página: `Get-FileHash nzc-shell-instalador-windows.zip`.

   El instalador comprueba Git y el espacio, baja el código de su versión (con Memoriam) a una carpeta temporal, comprueba que sea el que se publicó y sigue con el [paso 2](#2-el-instalador). Al terminar, instales o no, borra esa carpeta temporal: no tienes que borrar nada, y el zip queda en tus descargas como cualquier archivo bajado.

**Desde un clon del repositorio** (si trabajas en nzc-shell): `git clone --recurse-submodules https://github.com/NicolasZapataCastilla/nzc-shell.git` y, desde esa carpeta, `powershell -ExecutionPolicy Bypass -File instalar.ps1`. El clon no se usa después: nzc-shell corre desde su propia carpeta.

## 2. El instalador

Lo corre el instalador del paso anterior (o, desde un clon, `powershell -ExecutionPolicy Bypass -File instalar.ps1`). Si lo abres desde el PowerShell de 32 bits ("Windows PowerShell (x86)"), sigue solo en el de 64 bits.

Antes de bajar nada, comprueba el único requisito: Git 2.31 o más nuevo, con su Git Bash. Sin Git, dice qué instalar y no instala nada.

nzc-shell trae un núcleo, que siempre se instala (Node.js, Pi, Memoriam, fd y ripgrep, y la búsqueda web), y extras que eliges antes del plan, con una pregunta cada uno (`s` para sumarlo; sin respuesta, no):

| Extra | Qué trae | Baja |
| :--- | :--- | :--- |
| La suscripción de Claude | pi-claude-bridge 0.10.0, con su Claude Code | unos 134 MB |
| El navegador del agente | Chrome DevTools MCP 1.13.0; con las pruebas con Playwright, usan Google Chrome | unos 3 MB, más Chrome si falta |
| La revisión de código | TypeScript y Biome antes de cada guardado, para quien programa | unos 62 MB |
| El dictado | Handy con su modelo, sin internet | unos 722 MB |

Qué baja y para qué: nzc-shell trae sus propias copias, en las versiones probadas, para no cambiar los programas que ya tienes ni depender de cuáles sean. Todo queda dentro de `%LOCALAPPDATA%\nzc-shell`, salvo Google Chrome:

| Bajada | Cuándo | Para qué | Baja |
| :--- | :--- | :--- | :--- |
| Node.js 24.11.1 | Siempre | Corre Pi y las piezas de nzc-shell | 35 MB |
| Pi 1.5.0 | Siempre | El agente, el motor de nzc-shell | 25 MB |
| pi-web-access 0.47.0 | Siempre | La búsqueda web del agente | 16 MB |
| fd 10.5.2 y ripgrep 15.2.0 | Siempre | La búsqueda de archivos del agente | 3 MB |
| Memoriam 1.0.0 | Siempre | La memoria de nzc-shell | 23 MB |
| pi-claude-bridge 0.10.0 | Extra de Claude | La suscripción de Claude dentro de nzc-shell; trae su Claude Code | 134 MB |
| Chrome DevTools MCP 1.13.0 | Extra del navegador | El navegador del agente | 3 MB |
| Google Chrome | Extra del navegador, si falta y lo aceptas | El navegador que usa el agente, con el instalador oficial de Google; queda en el equipo como un programa más | 169 MB |
| Chrome for Testing 159.0.8154.107 | Extra del navegador, si falta Chrome y no lo instalas | El navegador del agente, solo para nzc-shell | 208 MB |
| Herramientas de revisión | Extra de la revisión | Revisan los tipos y el estilo del código antes de cada guardado | 62 MB |
| Handy 0.10.0 y su modelo | Extra del dictado | Dictar en vez de escribir, sin internet | 722 MB |
| Windows Terminal 1.25.3131.0 portátil y JetBrains Mono 2.304 | Si no tienes Windows Terminal | La ventana donde corre nzc-shell y su letra, sin instalarlas en el equipo | 17 MB |

Con el navegador, si falta Google Chrome, dice que lo necesita y ofrece instalarlo con el instalador oficial de Google; si no lo quieres, ofrece bajar Chrome for Testing solo para nzc-shell, dentro de su carpeta; si tampoco, el navegador no se instala y el resto sí. Lo que ya está instalado no se vuelve a preguntar: el plan lo nombra y lo mantiene. Un extra se suma después volviendo a correr el instalador. Después muestra el plan: el núcleo y los extras elegidos, qué baja, para qué, cuánto pesa, dónde queda, qué cambia fuera de su carpeta y cuánto espacio libre necesita, con lo que ocupa cada pieza instalada (`config/instalacion/plan.ps1`, con lo que se baja, lo que ocupa y los extras en `config/instalacion/bajadas.json`; Git y el espacio se comprueban en `config/instalacion/requisitos.ps1`). Sin ese espacio, dice cuánto falta y no baja nada; con él, sigue solo si respondes `s`. Si en el equipo hay otra instalación de nzc-shell fuera de su carpeta, el plan la nombra: dice que quitará su línea del PATH (`%USERPROFILE%\.organizacion-agentica\bin`) y sus atajos `nzc`, porque con ellos `nzc` abriría esa y no la de la carpeta, y lista sus demás piezas, con cómo quitarlas, sin tocarlas, porque puedes seguir usándolas fuera de nzc-shell: los hooks de Git de todos tus repositorios, los hooks de nzc-shell en tu Claude Code, su dictado con su regla del cortafuegos y Pi en tu npm global. Para ver el plan con todos los extras, sin preguntar, sin bajar ni cambiar nada, abre el instalador desde PowerShell con `-SoloRevisar` (`& '.\Instalar nzc-shell.cmd' -SoloRevisar`, o `instalar.ps1 -SoloRevisar` desde un clon).

Con tu sí, en orden (los números son los que muestra el instalador):

* **1.** Deja los programas propios en la carpeta de nzc-shell, `%LOCALAPPDATA%\nzc-shell`, con lo de cada versión en `versiones\<versión>\`. El núcleo: Node.js 24.11.1, Pi 1.5.0, la búsqueda web (pi-web-access 0.47.0, en `web`), fd 10.5.2 y ripgrep 15.2.0, y el programa de Memoriam. Los extras elegidos o ya instalados: pi-claude-bridge 0.10.0 con su Claude Code (en `claude`), las herramientas de revisión (TypeScript 7.0.2 y Biome 2.6.8, con node-pty 1.1.0 y @xterm/headless 6.0.0 para las pruebas de pantalla) y el navegador del agente (chrome-devtools-mcp 1.13.0). Node.js se baja de su versión publicada y se acepta solo si su huella coincide; los paquetes de npm salen de sus candados del repositorio (`config/instalacion/candados/` y `config/revision`), cada pieza en la versión probada y con su huella, sin correr sus scripts y sin leer tu configuración de npm. Memoriam se baja de su versión publicada en GitHub y se acepta solo si su huella coincide con la de `memoriam/huella-del-motor.json`. Con el navegador, si así se eligió, Google Chrome con el instalador oficial de Google, aceptado solo con la firma de Google LLC, o Chrome for Testing en `chrome`, con su huella; con el dictado, Handy en `handy` (Handy, con su modelo y su regla de firewall; pide permiso de administrador una vez, necesita unos 800 MB y micrófono; detalle en [docs/dictado.md](dictado.md)). Usa la carpeta solo si es de nzc-shell: si ya existe con otro contenido, es de otro usuario o es un enlace a otro lugar, no la toca y se detiene. Cada pieza se arma aparte y reemplaza a la anterior solo cuando quedó entera; si algo falla, dice qué pasó y se detiene, y al volver a correr no baja lo que ya está. No usa winget ni instala nada para todo el equipo; tus Node.js, npm y Claude Code no cambian (`config/instalacion/programas.ps1` y `config/instalacion/programas.mjs`).
* **2.** El código de la versión: trae Memoriam si no llegó con el clon y copia el código de nzc-shell, Memoriam incluida, a `versiones\<versión>\nzc-shell`. Después comprueba la versión: su lanzador, corrido con su Node, tiene que responder su número exacto y abrir su Pi. Recién entonces pasa a ser la que se usa (el archivo `actual.txt` de la carpeta de nzc-shell); la que se usaba queda como la de antes (`anterior.txt`), para volver con `nzc volver`, y las versiones más viejas que nadie usa se borran. Si la comprobación falla, la versión no se activa, se borra lo que se instaló de ella y el instalador se detiene sin tocar nada fuera de la carpeta de nzc-shell (`config/instalacion/versiones.mjs`).
* **3.** Prepara la carpeta de Pi de nzc-shell (`%USERPROFILE%\.organizacion-agentica\agent`): `settings.json` con las rutas del código de la versión, el tema, las teclas, los puestos de los subagentes y la búsqueda web. Lo que ya estaba no se pisa, pero se suman las claves que nzc-shell necesita (`config/pi/completar-claves.mjs`): la búsqueda de herramientas, las herramientas web diferidas y la lista de cambios en una línea al abrir después de actualizar; y, si `mcp.json` trae el navegador del agente, sale de ahí, porque lo registra nzc-shell, apagado al abrir. Los puestos que ya estaban se actualizan solo si son iguales a alguna versión que el repositorio tuvo de ellos (`config/pi/actualizar-puestos.mjs`); si los cambiaste, quedan como están y el instalador lo dice.
* **4.** Windows Terminal (`config/windows-terminal/perfil.mjs`). Si ya lo tienes: el perfil "Organización agéntica", que arranca por `%LOCALAPPDATA%\nzc-shell\bin\iniciar.ps1` (carga la versión en uso, así el perfil no cambia al cambiar de versión), en un fragmento aparte; tus ajustes de Windows Terminal no cambian (ni perfil predeterminado ni modo de inicio) y la letra es JetBrains Mono si ya está en tu equipo o, si no, Cascadia Mono, que trae Windows Terminal. Si no lo tienes: el paso 1 baja el Windows Terminal portátil 1.25.3131.0 (`terminal`) y la letra JetBrains Mono 2.304 (`letra`), cada uno con su huella, y este paso lo deja en modo portátil con la letra al lado del programa, este perfil como predeterminado y la ventana maximizada, todo dentro de `%LOCALAPPDATA%\nzc-shell`. Ninguna letra se instala en el equipo.
El instalador no toca tu Claude Code (`%USERPROFILE%\.claude`). Si quieres que tu Claude Code de siempre, fuera de nzc-shell, frene los mensajes con claves y dé los siete pasos de ODD, súmale sus dos hooks a mano: `node config\claude-code\activar-hook.mjs` (guarda una copia del anterior; detalle en [docs/conexiones.md](conexiones.md)).
La revisión de claves y del código en Git no se instala en tu configuración de Git: la pone el lanzador solo en las sesiones de nzc-shell ([docs/conexiones.md](conexiones.md) y [docs/git-y-puntos.md](git-y-puntos.md#revisión-del-código-antes-de-guardar)).
* **5.** Deja el comando `nzc`, que abre nzc-shell desde cualquier terminal con la versión en uso y su Node propio: sus atajos en `%LOCALAPPDATA%\nzc-shell\bin` y esa carpeta en el PATH de tu usuario, sin permisos de administrador; si hay otra instalación de nzc-shell fuera de su carpeta, quita su línea del PATH y sus atajos. Al abrir, el lanzador usa el Pi fijo de la versión y te deja tu ambiente sin cambios. Detalle en [docs/terminal.md](terminal.md#el-comando-nzc).

Se puede volver a correr sin romper nada: lo que ya está, lo deja. Si ya había un `settings.json`, solo corrige las rutas de los dos paquetes propios y guarda el anterior como `settings.json.antes-de-instalar`. Nunca copia credenciales ni sube nada a GitHub. Opciones: `-SoloRevisar` (muestra el plan con todos los extras, sin preguntar, sin bajar ni cambiar nada); para probarlo sin tocar el equipo, `-RutasChrome`, `-CarpetaPi`, `-CarpetaPerfil` y `-MegasLibres` ([docs/portabilidad.md](portabilidad.md#el-instalador)).

Para ver qué cambió fuera de la carpeta de nzc-shell (el PATH, los programas instalados, las letras y la configuración de Git, npm, Claude Code, Pi y Windows Terminal), toma una foto antes de correr el instalador y otra después, y compáralas: dice qué cambió en cada lugar, y nada si todo quedó igual (`config/instalacion/foto.mjs`; lee sin cambiar nada):
```
node config\instalacion\foto.mjs tomar antes.json
node config\instalacion\foto.mjs tomar despues.json
node config\instalacion\foto.mjs comparar antes.json despues.json
```

Lo que el instalador cambia fuera de su carpeta queda anotado en `%LOCALAPPDATA%\nzc-shell\recibo.json`, para que [desinstalar](#7-desinstalar) quite eso y nada más: la línea del PATH (solo si la sumó él; si ya estaba, no se anota), el perfil de Windows Terminal con la huella de cada archivo, la regla del cortafuegos del dictado y Google Chrome, si lo instaló (`config/instalacion/recibo.mjs`).

Cada paso dice al terminar cuánto tardó, y al final se muestran todos con el total. Después dice lo que falta a mano: conectar una cuenta de IA (paso 3) y abrir nzc-shell (paso 4).

## 3. Las cuentas de IA

Conecta las que tengas; ninguna es obligatoria por sí sola.

* **Claude** (con el extra de Claude): dentro de nzc-shell (paso 4), `/ayuda` → Modelos → Conectar una cuenta → Claude, con tu suscripción. El enlace aparece en el chat: clic en **[ Copiar enlace ]**, pégalo en tu navegador y entra con tu cuenta. La página te muestra un código: pégalo en la ventana de nzc-shell y presiona Enter. La cuenta queda en `%USERPROFILE%\.organizacion-agentica\claude`, aparte de tu Claude Code de siempre, que no cambia. Usa el Claude Code que trae el puente, en su versión fija.
* **ChatGPT u otro proveedor:** se conecta dentro de nzc-shell (paso 4): `/ayuda` → Modelos → Conectar una cuenta → ChatGPT, o el proveedor de tu clave de API. ChatGPT deja su enlace en el chat: clic en **[ Copiar enlace ]**, pégalo en tu navegador y entra con tu cuenta; una clave se pega en una ventana aparte, fuera del chat. Un proveedor que no está en la lista se conecta con "Otro proveedor…". La clave queda guardada en la carpeta de Pi de nzc-shell, cerrada a la IA.

## 4. Abrir nzc-shell y comprobar

1. **Abre nzc-shell.** Con tu Windows Terminal: ábrelo (si estaba abierto, ciérralo entero antes, para que lea el perfil nuevo) y elige "Organización agéntica" en la flecha junto a las pestañas. Sin Windows Terminal: escribe `nzc` en una terminal nueva y se abre su ventana portátil, maximizada. Pregunta en qué carpeta trabajar; la primera vez, elige una carpeta para tu trabajo o crea una nueva. `nzc` en cualquier terminal nueva abre nzc-shell en la carpeta donde estás.
2. Haz el **recorrido de bienvenida** (obligatorio la primera vez).
3. Comprueba, una por una:
   * La barra de abajo muestra un modelo de una de tus cuentas y una pregunta corta recibe respuesta.
   * Abajo a la izquierda, MAIN → INTEGRACIONES dice "🧠 Memoriam | … · listo" y "MCP: navegador".
   * El Administrador de tareas muestra un `memoriam.exe` mientras la pestaña está abierta.
   * **Ctrl + Espacio** empieza a escuchar el dictado.
   * Al escribir "/" aparecen solo /ayuda, /btw y /mcps.
   * Al crear el primer proyecto (👤 → Crear proyecto), nzc-shell pregunta para qué es la carpeta: con «Monolítico · un solo trabajo», esa carpeta queda como proyecto (y, si hay carpeta de proyectos, ofrece moverla a su `Monolítico`); con «Modular · con partes que se unen», el proyecto va en la carpeta `Modular` de tus proyectos (si todavía no elegiste dónde van, lo pregunta).

**¿Algo no sale?** `/ayuda` → **Ayuda** → **¿Está todo bien?**, o `nzc revisar` en una terminal si nzc-shell no abre. Mira los programas, la memoria, Git, la palabra `nzc`, el disco, tus ajustes, tus cuentas y tus proyectos, y dice cada falla en un renglón con su arreglo. Solo mira: no cambia nada, no usa internet y de tus claves solo ve si el archivo existe (`config/instalacion/revisar.mjs`).

Si aún no sale, la [referencia técnica](referencia.md) tiene el detalle de cada pieza y [docs/portabilidad.md](portabilidad.md) lo que cambia de un equipo a otro.

## 5. Opcionales

Nada de esto hace falta para que nzc-shell funcione; deja la computadora aún más igual a la de referencia.

* **Los mismos sonidos en Claude Code fuera de nzc-shell.** En `%USERPROFILE%\.claude\settings.json`, dentro de `"hooks"`, cada evento llama a un sonido de `assets\sonidos` y no suena dentro de nzc-shell (Pi pone la variable `PI_CODING_AGENT`). `Stop` usa `termino.wav`; `Notification` y la herramienta `AskUserQuestion` usan `pregunta.wav`; `PostCompact` usa `contexto.wav`. El comando de cada uno, con la carpeta de tu nzc-shell:
  ```
  powershell -NoProfile -Command "if (Test-Path Env:PI_CODING_AGENT) { exit 0 }; (New-Object Media.SoundPlayer '<carpeta de nzc-shell>\assets\sonidos\termino.wav').PlaySync()"
  ```
* **Las preferencias personales** que nzc-shell recuerda (se arman solas al usarlo; se pueden copiar desde otro equipo a la carpeta de Pi de nzc-shell): `modo.json` (el modo), `avisos.json` (sonidos), `diseno-pantalla.json` (anchos y paneles).
* **Tu sesión de GitHub,** si tus proyectos usan GitHub: con ella el panel muestra sus pedidos de cambio (pull requests). Instala GitHub CLI (probado 2.105.0), cierra y abre la terminal para que lo reconozca, e inicia sesión: se abre el navegador y autorizas con tu cuenta:
  ```
  winget install --id GitHub.cli -e
  gh auth login --hostname github.com --git-protocol https --web
  gh auth setup-git
  ```
* **Sin paneles divididos por accidente:** en el `settings.json` de Windows Terminal, dentro de `"keybindings"`, agrega `{ "id": null, "keys": "alt+shift+d" }` y lo mismo para `alt+shift+-`, `alt+shift+plus` y `alt+shift+=`.
* **herdr** (en prueba), para varios agentes en una ventana: [docs/herdr.md](herdr.md).
* **Visual Studio Code** con la extensión de Claude Code, para ver y editar los archivos que cambia el agente: `winget install --id Microsoft.VisualStudioCode -e`.
* **Para correr todas las pruebas del motor de Memoriam:** el modo de desarrollador de Windows (Configuración → Sistema → Para programadores; se apaga en el mismo lugar), que deja crear enlaces simbólicos sin ser administrador, y las herramientas portátiles de sus pruebas: [memoriam/docs/PRUEBAS.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/docs/PRUEBAS.md#las-pruebas-heredadas-de-engram).
* **Los datos de trabajo** (las carpetas de los espacios de proyectos) no viven en los repositorios: se copian aparte. Ver [docs/portabilidad.md](portabilidad.md).

## 6. Actualizar

Cuando haya una versión nueva, en una terminal:

1. Escribe `nzc actualizar`. Busca la última versión publicada (las etiquetas `vX.Y.Z` del repositorio; lo que está en `main` sin publicar no llega) y, si es más nueva que la tuya, pregunta cómo instalarla: **1. Actualizar** conserva tus cuentas, sesiones, ajustes y memoria, y la versión anterior para volver; **2. Instalar limpio** borra tus datos de nzc-shell (`%USERPROFILE%\.organizacion-agentica`) y la versión anterior, y la instala como la primera vez (la memoria de cada proyecto, que vive en su carpeta, no se toca); se niega si nzc-shell sigue abierto en alguna ventana y pide confirmar. Después la trae con Memoriam a la caché de nzc-shell y corre su instalador. Los extras que tenías se mantienen sin preguntarlos; el resto es como la primera vez: el plan y tu sí. La versión nueva se instala al lado de la tuya, en `versiones\<versión>\`, y se comprueba antes de activarla: si falla, sigues con la tuya. Al terminar, el clon se borra. Si ya tienes la última, lo dice y no hace nada. Lo mismo se ve con clics en /ayuda → Ayuda → Versión: busca si hay una versión nueva y dice qué escribir para actualizar, volver o desinstalar.
2. Abre nzc-shell de nuevo. Las pestañas que estaban abiertas siguen con la versión con que se abrieron hasta que las cierres; las nuevas usan la nueva.
3. Si las notas dicen que cambió algún ajuste de `config/entorno/settings.json`, cópialo a mano: el instalador no pisa tus ajustes.

**Volver a la de antes:** `nzc volver` vuelve a la versión que usabas, si sigue entera y pasa su comprobación; la nueva queda como la de antes, para ir y volver. Se guardan dos versiones, la que usas y la de antes; al activar otra, se borran las más viejas, salvo una que una pestaña abierta todavía usa, que se borra en la siguiente.

**A mano:** baja el instalador de la versión nueva de su página y ábrelo, como la primera vez ([paso 1](#1-git-y-nzc-shell)); trae esa versión, la instala al lado de la tuya y borra su copia temporal. Desde un clon: `git clone --branch v<versión> --recurse-submodules` del repositorio y, desde esa carpeta, `powershell -ExecutionPolicy Bypass -File instalar.ps1`; nzc-shell corre desde su copia en `versiones\<versión>\nzc-shell`, no desde el clon.

Las versiones y sus notas están en las páginas de versiones de cada repositorio: https://github.com/NicolasZapataCastilla/nzc-shell/releases y https://github.com/NicolasZapataCastilla/memoriam/releases.

## 7. Desinstalar

En una terminal, escribe `nzc desinstalar`. Muestra qué quita y qué queda, y sigue solo si respondes `s` (`config/instalacion/desinstalar.mjs`):

1. **La línea del PATH** que anotó el recibo, primero: si no se puede quitar, no borra nada más. Si sigue al final, tu PATH queda igual que antes de instalar; si la moviste, quita solo esa entrada y las otras quedan con su texto. Si ya no está, lo dice.
2. **El perfil de Windows Terminal:** cada archivo que sigue como lo escribió el instalador; uno que cambiaste queda, y lo nombra.
3. **La regla del cortafuegos del dictado:** Windows pide permiso de administrador; si no lo das, la nombra con cómo quitarla.
4. **La carpeta de nzc-shell,** `%LOCALAPPDATA%\nzc-shell`, solo si es una carpeta real con su marca (`.nzc-shell`), y dentro, solo lo que escribe la instalación; lo que pusiste tú queda, y la carpeta también si no queda vacía. Lo que usa la ventana desde donde desinstalas (su Node y la carpeta `bin`) se borra apenas se cierra.
5. **Tus datos** (`%USERPROFILE%\.organizacion-agentica`: ajustes, sesiones, cuentas conectadas y la memoria general) se preguntan aparte, y sin un sí quedan.

No toca nada sin la marca o fuera del recibo, ni sigue enlaces a otras carpetas. Si hay programas abiertos desde la carpeta de nzc-shell (otra ventana de nzc-shell, Memoriam o el dictado), no hace nada y los nombra: ciérralos y vuelve a probar. Nunca desinstala Google Chrome, aunque lo haya instalado el instalador, porque puedes seguir usándolo: lo nombra, y se quita desde Configuración → Aplicaciones. La memoria general de Memoriam va con tus datos de nzc-shell (`%USERPROFILE%\.organizacion-agentica\memoria`), que se preguntan aparte y por omisión quedan. La de `%USERPROFILE%\.engram` (la carpeta de Engram, que puedes usar fuera de nzc-shell) queda siempre.

Opciones: `--revisar` muestra lo que haría, sin cambiar nada; `--si` no pregunta (los datos quedan); `--con-datos` borra también tus datos. Las terminales que estaban abiertas siguen viendo el PATH de antes hasta cerrarlas.

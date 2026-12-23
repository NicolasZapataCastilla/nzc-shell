[← Volver al README](../README.md)

# Portabilidad

Qué depende de cada equipo, qué vive fuera del repositorio y cómo se recrea todo en otro equipo.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* nzc-shell se instala con el instalador chico de cada versión en `%LOCALAPPDATA%\nzc-shell`, del usuario de Windows que lo instala; ninguna ruta asume un disco ([docs/instalacion.md](instalacion.md), pasos 1 y 2).
* Los espacios de proyectos se eligen con clic en cada equipo.
* Credenciales y sesiones iniciadas nunca se copian: se inicia sesión de nuevo.

## Detalle

### Cada equipo es otra realidad

Antes de instalar en otro equipo se revisa esta lista. Todo lo que depende del equipo se prueba aparte (en una ventana o carpeta de prueba) y recién después se deja fijo.

| Qué depende del equipo | Dónde está fijado hoy | Qué hacer en el equipo nuevo |
| :--- | :--- | :--- |
| Carpeta de nzc-shell | `%LOCALAPPDATA%\nzc-shell`, del usuario de Windows que instala | El instalador la escribe en la carpeta de Pi de nzc-shell y en el perfil de Windows Terminal; los atajos de `nzc` la deducen de su propia carpeta |
| Espacios de proyectos | `%USERPROFILE%\.organizacion-agentica\espacios.json` | Se eligen en el equipo nuevo: al terminar la configuración inicial se pregunta con clic dónde van, entre los discos del equipo o una ruta escrita (si no se eligió, lo pregunta el primer proyecto con partes) |
| Perfil personal de PowerShell | El perfil abre con `-NoProfile` e `iniciar.ps1` | La prueba de [docs/terminal.md](terminal.md), "Arranque rápido", antes de dejarlo |
| Versión de Windows y de PowerShell | Probado en Windows 10 Home con Windows PowerShell 5.1 | En Windows 11 o con PowerShell 7, probar lo que usa PowerShell: sonidos, notificación de Windows, salto entre sesiones y dictado |
| Letra y tamaño de pantalla | JetBrains Mono 12, maximizado; el visor necesita 150 columnas | En pantallas chicas o con escala alta, comprobar que se ve el visor; si no, bajar el tamaño de letra |
| Tarjeta gráfica y consumo | Indicador quieto, sin animaciones que redibujen (1 % a 2 % de GPU) | Mirar el administrador de tareas con una tarea de 30 s |
| Programas externos | Los de [docs/instalacion.md](instalacion.md) | Instalarlos en esas versiones, no en las más nuevas |
| Cuentas | Las de IA, en `%USERPROFILE%\.organizacion-agentica`; GitHub, en `gh` | Iniciar sesión de nuevo; las credenciales nunca se copian |

### Rutas: nada asume un disco

nzc-shell funciona en un equipo con un solo disco (C) o con varios. Ninguna ruta del código asume un disco ni una carpeta: cada una se elige en el equipo o se deduce de dónde quedó instalado nzc-shell. Toda ruta nueva se anota aquí.

* **Se adapta solo:** los espacios de trabajo (`discosDelEquipo` en `lib/espacios.ts`), las carpetas del usuario (siempre en el perfil de Windows de quien instala) y las ramas (dentro de cada parte, en `<parte>\worktrees\`).
* **La escribe el instalador:** las plantillas del repositorio llevan una marca en lugar de una carpeta, y `instalar.ps1` la cambia por la de la carpeta de nzc-shell (`%LOCALAPPDATA%\nzc-shell`). El código corre desde su copia en `versiones\<versión>\nzc-shell`, no desde el clon.

| Archivo | Qué lleva en el repositorio | Qué escribe el instalador |
| :--- | :--- | :--- |
| `config/windows-terminal/organizacion-agentica.json` (`commandline`) | `__NZC_INICIO__` | `bin\iniciar.ps1` de la carpeta de nzc-shell, en el perfil instalado: no cambia con la versión |
| `config/entorno/settings.json` (`packages`) | `__NZC_SHELL__/memoriam/pi` y `__NZC_SHELL__` | El código de la versión, `versiones/<versión>/nzc-shell`, con `/`, en la carpeta de Pi de nzc-shell; al abrir, el lanzador las deja en el código que corre |
| `%USERPROFILE%\.organizacion-agentica\espacios.json` | No está en el repositorio | Nada: lo pregunta la configuración inicial |
| `%LOCALAPPDATA%\nzc-shell\bin\nzc.cmd`, `nzc` e `iniciar.ps1` | No están en el repositorio: los arma `config/lanzador/instalar-nzc.mjs` | Nada: salen de su propia carpeta y de la versión en uso (`actual.txt`) |

nzc-shell corre desde su copia en la carpeta de la versión: el instalador chico borra el código que bajó, y un clon del repositorio se puede mover o borrar después de instalar. Para instalar desde un clon, basta con correr `instalar.ps1` desde él: copia el código a su versión, corrige las rutas y guarda la configuración anterior como `settings.json.antes-de-instalar`.

### El instalador

`instalar.ps1`, en la raíz del repositorio, que corre el instalador chico de cada versión ([docs/instalacion.md](instalacion.md), paso 2): comprueba Git y muestra el plan, deja los programas propios en `%LOCALAPPDATA%\nzc-shell`, trae Memoriam, prepara la carpeta de Pi de nzc-shell, suma el perfil de Windows Terminal (aparte, sin tocar tus ajustes) o deja listo el Windows Terminal portátil si no lo tienes, y deja el comando `nzc`; lo que cambia fuera de su carpeta queda en su recibo, para que `nzc desinstalar` quite eso y nada más. Se puede volver a correr sin romper nada (lo que ya está, lo deja), nunca borra carpetas con contenido, nunca copia credenciales y nunca sube nada a GitHub. Para probarlo sin tocar el equipo, `-CarpetaPi` y `-CarpetaPerfil` lo llevan a carpetas aparte.

### Lo que vive fuera del repositorio

| Qué | Dónde | Cómo se migra |
| :--- | :--- | :--- |
| Carpeta de Pi de nzc-shell | `%USERPROFILE%\.organizacion-agentica\agent` | Se recrea desde `config/entorno/` ([docs/instalacion.md](instalacion.md), paso 2); `auth.json` y `sessions` no se copian |
| Servidores MCP y búsqueda web | `mcp.json` y `web-search.json` en la carpeta de Pi de nzc-shell; los de base de nzc-shell, en `config/pi/mcp-base.json` del repositorio | Copias sin secretos en `config/pi/`; si se les agregan llaves, esas no se suben |
| Ajustes personales | `avisos.json`, `diseno-pantalla.json`, `trust.json`, `modo.json` y `persona.json` en la carpeta de Pi de nzc-shell | Opcional: se copian o se eligen de nuevo; sin ellos, valores de fábrica |
| Login de Claude | `%USERPROFILE%\.organizacion-agentica\claude`, aparte del Claude Code de la persona | Se inicia sesión de nuevo (/ayuda → Modelos → Conectar una cuenta → Claude); nunca se copia ni se sube a Git |
| Perfil de Chrome del navegador de nzc-shell | `%USERPROFILE%\.cache\chrome-devtools-mcp\` | Se crea solo |
| Handy y su modelo | `%LOCALAPPDATA%\nzc-shell\handy` | Se recrea con el extra del dictado del instalador; el historial de dictados no se copia |
| Regla del firewall de Handy | Firewall de Windows | La crea el mismo extra, y queda en el recibo para `nzc desinstalar` |
| Revisión de claves y del código en Git | `core.hooksPath` por el ambiente de cada sesión de nzc-shell y las herramientas en la carpeta de la versión | Las instala `instalar.ps1` (paso 1) y las activa el lanzador |
| Hooks de Claude Code, fuera de nzc-shell | `UserPromptSubmit` (frena los mensajes con claves) y `SessionStart` (los siete pasos de ODD) en `%USERPROFILE%\.claude\settings.json` | Solo si la persona los quiere: `node config\claude-code\activar-hook.mjs`; el instalador no los suma |
| Comando `nzc` | Atajos en `%LOCALAPPDATA%\nzc-shell\bin` y esa carpeta en el PATH del usuario | Los deja el instalador (paso 5) |
| Claves de las conexiones | `.env` de cada carpeta de conexión | No viajan: cada persona pone las suyas siguiendo `CREDENCIALES.md` |
| Memoria general | `%USERPROFILE%\.organizacion-agentica\memoria\engram.db` | Viaja con la carpeta `.organizacion-agentica`, copiada con Pi cerrado |
| Memoria de cada proyecto | `<proyecto>\0_Memoria\.memoria\` | Viaja al copiar la carpeta del proyecto, con Pi cerrado; va en las copias de seguridad |
| Historial de chats de cada proyecto | `sessions\--<ruta>--` en la carpeta de Pi de nzc-shell, una carpeta por parte y rama | Si el proyecto queda en otra ruta, al abrirlo nzc-shell ofrece traer sus chats con un clic ([proyectos](proyectos-y-propositos.md#mover-o-copiar-un-proyecto)) |
| Configuración de Windows Terminal | `settings.json` de Windows Terminal | No se copia: el perfil vive en el fragmento, en `config/windows-terminal/` |
| Espacios de trabajo elegidos | `%USERPROFILE%\.organizacion-agentica\espacios.json` | Se eligen de nuevo en el equipo nuevo |
| Carpetas recientes, último acceso a cada proyecto, sesiones, procesos y salidas | `carpetas-recientes.json`, `accesos.json`, `sesiones\` y `procesos\` en `%USERPROFILE%\.organizacion-agentica`, y `%TEMP%\organizacion-agentica-trabajos` | No se copian: se arman o se limpian solos |

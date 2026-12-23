[← Volver al README](../README.md)

# Git y puntos

Git es la red de seguridad de nzc-shell: guarda versiones del trabajo y permite volver atrás. La pestaña GIT lo maneja con botones.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **▶ Activar Git** en una carpeta sin historial; **💾 Guardar cambios** saca una foto con un nombre que propone la IA.
* **CAMBIOS e HISTORIAL** muestran lo que cambió y las fotos anteriores; clic abre las diferencias en el visor. Las ramas (el trabajo en paralelo) están en la pestaña UNIR, junto a sus pedidos de unión.
* **PUNTOS:** antes de cada pedido a la IA se guarda un punto automático; **↶ Deshacer el último pedido** vuelve archivos y conversación, con aviso fuerte.
* **Revisión de lo que entra a Git:** los archivos con claves quedan fuera siempre; los muy pesados y las hojas de datos, fuera por defecto.
* **Revisión del código antes de guardar:** un guardado con errores de tipos o de lint, o con comentarios nuevos que cuentan historia, no se hace; muestra el archivo, la línea y el motivo. No gasta tokens.
* **En un repositorio de producto,** cada guardado empieza con su tipo (`feat`, `fix`, `docs`…) y la versión siguiente sale de ahí.

## Detalle

### Activar Git

En una carpeta sin historial, al abrir sale "Sin historial: actívalo en la pestaña GIT" y la pestaña muestra **▶ Activar Git** (comando oculto `/activar-git`). Pide confirmación y, si falta, el nombre para firmar (y un correo opcional; sin nombre firma como "Entorno", y se pide también al empezar, en los [primeros pasos](espacio-de-trabajo.md#primeros-pasos)), y hace `git init -b main`, un `.gitignore` seguro si no había (las claves `.env` y `.env.*`, y las carpetas de dependencias y archivos generados `node_modules/`, `.venv/`, `venv/`, `__pycache__/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `coverage/` y `.cache/`) y un primer guardado "Inicio del proyecto". En la carpeta personal, la raíz de un disco o una carpeta que ya contiene otros proyectos con Git (hasta dos niveles adentro) el botón no aparece y la pestaña dice por qué. Tampoco aparece en la carpeta de proyectos ni en su `Monolítico` o `Modular`: ahí, al abrir, el aviso invita a elegir o crear un proyecto desde 👤, porque cada proyecto lleva su propio Git. No hay botón para desactivar Git: quitarlo borraría el historial. Sin Git no hay puntos ni deshacer.

### Una carpeta con Git de otro usuario

Un proyecto con Git que creó otro usuario de Windows (otra cuenta del mismo equipo, o un disco traído de otra computadora) Git no lo abre: lo marca como de dueño dudoso, porque la configuración de un repositorio ajeno podría correr programas al usar Git. nzc-shell lo reconoce (`lib/puntos.ts`, `repoAjeno`): al abrir avisa que la carpeta es de otro usuario, y la pestaña GIT (y UNIR) muestra **▶ Confiar en esta carpeta** (comando oculto `/confiar-git`) en lugar de "Sin historial". Con el sí de la persona, la deja como de confianza (`safe.directory`, solo esa carpeta, sin comodín ni repetirla; `confiarEnRepo`) y se sigue con su historia y sus puntos. Con la instalación aislada, la carpeta se anota en `%USERPROFILE%\.organizacion-agentica\confianza-git.json` y vale solo dentro de nzc-shell: desde ese momento en la sesión abierta, y en las siguientes porque el lanzador la pasa a Git por el ambiente; tu configuración de Git no cambia. Se quita borrando su línea de ese archivo. Sin la instalación aislada va a la configuración global de Git (`git config --global --add safe.directory`) y se quita con `git config --global --unset safe.directory "<carpeta>"`. Lo decide la persona con el botón; nzc-shell no lo hace solo, y si el agente intenta cambiar la configuración global de Git con un comando, la guardia pregunta antes, también en YOLO ([modos de permiso](modos-de-permiso.md#la-guardia-de-comandos)).

### Guardar cambios

**💾 Guardar cambios** (comando oculto `/guardar`) hace `git add -A` sin `.env` ni `.env.*` y `git commit` en la rama actual, sin subir nada. Mientras dice "Pensando un nombre para el guardado…", un ayudante con el modelo de la sesión, sin razonamiento ni herramientas, lee los pedidos desde el último guardado y lo que cambió de verdad (lista de archivos y los primeros 4000 caracteres de las diferencias; los pedidos deshechos no cuentan) y propone un nombre en español de 3 a 6 palabras y hasta 50 caracteres, con abreviaturas y siglas conocidas cuando acortan. Si tarda más de 25 s o falla, el respaldo es "Cambios en <archivo>" o "Cambios en N archivos". El nombre se puede editar. Si el control de Git frena el guardado (una clave, un error de tipos o de lint, un comentario con historia), el aviso dice el motivo principal y el visor muestra el detalle completo, sin el comando de Git; si guarda con un aviso (falta una herramienta de revisión), también lo muestra.

### Lo que entra a Git

Todo lo que se guarda en Git puede terminar en GitHub, y ahí no se borra. Al activar Git y antes de cada guardado se revisan los archivos nuevos (`lib/proteger.ts`):

* 🔑 **Claves**, por el nombre (`.pem`, `.key`, `.pfx`, `id_rsa`, `.npmrc`, `.netrc`, y palabras como credencial, secreto, password o token fuera del código) o por el contenido de los archivos de texto de hasta 2 MB, con la misma lista de claves que los hooks de Git y Memoriam ([docs/conexiones.md](conexiones.md)); el aviso dice en qué línea está la clave. Quedan **"🔒 fuera siempre"**: para guardarlo, se saca la clave a `.env`.
* 📦 **Más de 50 MB** y 📊 **hojas y bases de datos** (`.csv`, `.xlsx`, `.sql`, `.db`, `.sqlite`, `.parquet` y similares): fuera por defecto; un clic cambia cada uno, y hay "Dejar todos fuera / Que entren todos".

Lo que queda fuera se anota en `.gitignore` con la fecha. Cancelar al activar deja la carpeta como estaba; cancelar al guardar no guarda.

**Miles de archivos que Git no sigue** (`lib/sin-seguimiento.ts`). Lo que deja un instalador o una descarga en una carpeta que `.gitignore` no cubre hace esperar cada pedido, porque el punto automático lo revisa todo, y hace lento el panel en cada cambio. Medido en un equipo con Windows 10: con 1.000 archivos nuevos, cada punto pasa de 0,3 a 0,7 s y cada lectura del panel de 0,2 a 0,6 s; con 10.000, 5,1 y 4,2 s, y el primer punto 20 s. Por eso, al abrir un proyecto con Git, si hay 1.000 o más y alguna carpeta nueva junta 100 o más, una ventana dice cuántos son y en qué carpetas, y ofrece:

* **Sí, dejarlas fuera de Git:** las anota en `.gitignore` desde la raíz (`/bajado/`), con un comentario y la fecha. Los archivos no se tocan; deshacer ya no los cubre. Con 10.000 fuera, el punto y el panel vuelven a 0,3 y 0,2 s.
* **No, que Git las siga:** no vuelve a preguntar en ese repositorio (queda en su configuración local de Git, `nzc.avisoSinSeguimiento`, que no se guarda en el historial).
* **Esc:** pregunta otra vez la próxima vez que se abra.

Contarlos al abrir tarda unos 0,1 s con 10.000 y no frena nada: corre aparte.

### Revisión del código antes de guardar

La capa dura del código: una revisión que hace una máquina, siempre, sin depender de que el modelo se acuerde y sin gastar tokens. La corre el hook `pre-commit` de `config/git-hooks` (el mismo de la revisión de claves, que el lanzador activa para todo repositorio en las sesiones de nzc-shell), después de revisar las claves. Vale igual para un agente que para una persona, y la guardia no deja saltarla (`--no-verify`).

* **Cuándo corre:** según lo que trae el guardado. Los tipos y el lint, solo si trae código JavaScript o TypeScript (`.ts`, `.js`, `.mjs` y similares); Go, si trae `.go`; la historia, en los archivos con comentarios (también `.ps1`, `.sh` y `.py`) y, en un repositorio de producto, también en los documentos `.md`; el tope, en un `AGENTS.md` o `CLAUDE.md`. En un repositorio que no es de producto, un guardado de documentos, de la wiki o de la nota de estado no la corre.
* **Qué revisa:** en todo repositorio, los comentarios con historia; lo demás, según lo que el repositorio declara en su raíz.

| Archivo en la raíz | Revisión | Herramienta |
| :--- | :--- | :--- |
| (siempre) | Un `AGENTS.md` o `CLAUDE.md` del guardado que pasa el tope de caracteres de `config/presupuesto.json`: se cargan solos en cada sesión | `config/git-hooks/revisar-codigo.mjs` |
| (siempre) | Historia en las líneas nuevas de los comentarios (y de los documentos, en un repositorio de producto): fechas, quién encargó cada cosa (con los nombres de los autores del repositorio, tomados de Git) y cómo era antes. El texto entre comillas no cuenta, y el motor heredado (`motor/`, el código de Engram) tampoco: conserva los comentarios de su autor | `config/git-hooks/revisar-historia.mjs` |
| (repositorio de producto) | Las expresiones de la lista interna del equipo en cualquier línea nueva, también entre comillas. Es de producto el repositorio que tiene la clave local `nzc.terminosInternos` de Git con la ruta de esa lista, un archivo de texto fuera del repositorio | `config/git-hooks/revisar-historia.mjs` |
| `tsconfig.json` | Tipos, en modo estricto: que las piezas encajen (datos, nombres, valores que pueden faltar) | TypeScript 7.0.2 |
| `biome.json` | Lint: código sospechoso, variables e importaciones sin usar, tipos vagos | Biome 2.6.8 |
| `go.mod` (del archivo `.go` o más arriba) | Formato (`gofmt`, sobre lo que va al guardado) y `go vet` de los paquetes tocados; con `.golangci.yml`, golangci-lint **solo sobre lo nuevo** | El Go del equipo o el portátil del repositorio (`herramientas/go`) |

* **Si falla:** no guarda y muestra cada error con su archivo y su línea (hasta 25 líneas por revisión). Se corrige y se vuelve a guardar. Si una regla del lint no aplica a un archivo, va en `overrides` de `biome.json`, no en un comentario.
* **Comentarios con historia:** la regla es la de [docs/vision.md](vision.md): los comentarios dicen para qué sirve la pieza y por qué está así; la historia vive en Git. El agente la recibe en sus instrucciones (`extensions/contexto.ts`) para no escribirla, y el freno la ataja si igual se escapa. Lo ya escrito no frena mientras nadie toque esa línea. Una línea que de verdad necesita una fecha (un ejemplo de formato) lleva `nzc-ignore historia: <motivo>` en la misma línea o en la anterior. En los repositorios que no son de producto, los documentos quedan fuera (los documentos de trabajo llevan fechas a propósito); en uno de producto también se revisan, el CHANGELOG incluido, que cuenta qué trae cada versión sin fechas ni relatos.
* **Si falta una herramienta:** avisa y deja guardar. Las instala `instalar.ps1` (paso 1) en la carpeta de la versión (`%LOCALAPPDATA%\nzc-shell\versiones\<versión>\revision`), con versiones fijas desde el candado de `config/revision/`; dentro de nzc-shell, los hooks las toman de ahí (`NZC_REVISION_HERRAMIENTAS`) y corren con el Node propio (`NZC_NODE`), y los tipos de Pi salen del Pi de la versión (`NZC_PI_PAQUETE`). Sin esas variables, las buscan en `config/revision/node_modules`.
* **Tiempo:** unos 2 s en nzc-shell y en el conector de Memoriam; unos 5 s si el guardado toca el motor en Go.
* **Tipos de Pi:** el código de nzc-shell usa los tipos de Pi. La revisión los toma de donde Pi está instalado y los suma a un `tsconfig` temporal, que se borra al terminar, así el `tsconfig.json` del repositorio no lleva rutas del equipo.
* **Qué no hace:** no corrige nada sola ni ejecuta el código. Los tipos y el lint miran la copia de trabajo; el formato de Go mira lo que va al guardado.
* **Qué alcanza el lint:** todo el código guardado en Git. En nzc-shell, los `.ts`, `.mjs` y `.js` de todas las carpetas (las extensiones, `lib/`, `config/` y las pruebas); en Memoriam, todo el conector (`pi/`), también sus `.js` y sus pruebas. El motor en Go tiene su propia revisión. `test/alcance-del-lint.test.mjs` falla si un archivo de código queda fuera del `biome.json`.
* **Reglas de lint apagadas en nzc-shell y Memoriam:** caracteres de control en expresiones regulares (los colores de la terminal los necesitan), `void` en uniones de tipos, el signo `!` y la forma de escribir los textos (en Memoriam, también los espacios seguidos en las expresiones regulares: sus pruebas comparan salidas alineadas con espacios); las demás son las recomendadas de Biome.
* **Para un proyecto nuevo:** basta con poner su `tsconfig.json` o su `biome.json` en la raíz.
* **Piezas:** `config/git-hooks/revisar-codigo.mjs`, `revisar-historia.mjs` y `pre-commit`, `config/revision/` (herramientas), `tsconfig.json` y `biome.json` de cada repositorio, `test/revisar-codigo.test.mjs` y `test/alcance-del-lint.test.mjs`.

### Mensaje del guardado en un repositorio de producto

En un repositorio de producto (el que tiene la clave local `nzc.terminosInternos`), cada guardado empieza con su tipo, como en Conventional Commits, y la descripción va en español:

| Tipo | Cuándo |
| :--- | :--- |
| `feat` | Algo nuevo para quien usa nzc-shell |
| `fix` | Se arregló un error |
| `perf` | Lo mismo, más rápido o más liviano |
| `docs` | Solo documentación |
| `refactor` | Código reordenado sin cambiar lo que hace |
| `test` | Solo pruebas |
| `chore` | Mantenimiento |

* **Forma:** `tipo: descripción` o `tipo(zona): descripción`. Un `!` antes de los dos puntos marca un cambio que obliga a hacer algo para seguir usándolo.
* **El freno:** el hook `commit-msg` de `config/git-hooks` (`revisar-mensaje.mjs`) no deja guardar un mensaje sin tipo y muestra un ejemplo. Los mensajes que escribe nzc-shell (unir una rama, guardar un propósito, el primer guardado) pasan tal cual. En los demás repositorios no revisa nada.
* **💾 Guardar cambios** en un repositorio de producto ya propone el nombre con su tipo; sin IA, el tipo sale de los archivos (solo documentos, solo pruebas o mantenimiento).
* **La versión siguiente:** `node config/version/borrador.mjs <carpeta>` lee los guardados desde la última etiqueta `vX.Y.Z`, propone el número (un `!` sube el primero, o el del medio mientras el primero es 0; un `feat` sube el del medio; lo demás, el último) y arma el borrador de la sección del CHANGELOG, con los guardados sin tipo aparte para revisarlos a mano.
* **Piezas:** `config/git-hooks/commit-msg` y `revisar-mensaje.mjs`, `lib/tipo-de-guardado.ts`, `config/version/borrador.mjs`, y `test/revisar-mensaje.test.mjs`, `test/tipo-de-guardado.test.mjs` y `test/borrador-version.test.mjs`.

### La pestaña GIT

* **Rama** actual con el botón 💾 a la derecha.
* **CAMBIOS · sin guardar aún:** cada archivo con `+N −M`; clic abre sus diferencias en el visor.
* **RAMAS · versiones paralelas de este proyecto** (en la pestaña UNIR, arriba de los pedidos de unión, porque una rama es lo que después se une): cada rama con el nombre de su carpeta aparte y su estado frente a la principal ("principal", "N sin unir", "sin trabajo nuevo"); clic abre su menú (`/rama-acciones`): Ver qué trae, Abrir su pestaña, Unir a main y Descartar (con "Cancelar" marcado; si su propósito sigue abierto, ofrece cerrarlo también). En la rama de un propósito, Unir a main va por su pedido de unión, como en la pestaña UNIR ([docs/proyectos-y-propositos.md](proyectos-y-propositos.md#pestaña-unir)). Al abrir nzc-shell, las ramas ya unidas sin carpeta se borran solas. La interfaz no crea ramas ni cambia de rama en la misma carpeta: las ramas nacen de los propósitos ([docs/proyectos-y-propositos.md](proyectos-y-propositos.md)).
* **HISTORIAL · lo que quedó guardado:** los guardados tuyos, los que le pides al agente y los que llegan al unir una versión paralela (los de las notas de los propósitos, que el taller guarda solo, no se listan). En la carpeta del proyecto, lo que cambia el agente queda en CAMBIOS hasta que tú lo guardas; en la rama de un propósito o en una versión paralela, el agente guarda cada tarea, porque la unión lo necesita (`extensions/contexto.ts`); clic en uno muestra sus archivos y clic en un archivo, lo que ese guardado le cambió.
* **PUNTOS · automáticos:** arriba, ↶ Deshacer el último pedido y, después de una fila vacía, los puntos; ver abajo.
* Cada lista muestra 10 con "··· ver más". Se actualiza sola cuando algo cambia en el disco, en las ramas o en los puntos (con Git anterior a 2.41, cuenta los guardados rama por rama).

### Puntos y deshacer

* **Antes de cada pedido a la IA** se guarda un punto automático: una foto de los archivos como guardado colgado de una referencia propia (`refs/puntos/auto/<fecha>`, como `git stash`), armada desde una copia del índice real para que sea rápida (0,15 s con 380 MB de datos). No cambia la rama, el historial ni el área de preparación. Nunca entran `.env`, `.env.*` ni lo ignorado. Se conservan los últimos 100: la lista de puntos se lee mientras se arma la foto, y una sola llamada a Git anota el nuevo y borra los que pasan del tope (prueba: `test/punto-automatico.test.mjs`). Cada punto anota la carpeta donde se tomó, así una carpeta de rama ve solo sus puntos.
* **↶ Deshacer el último pedido** (`/deshacer`): toma el último pedido que sigue en la conversación y, con un aviso fuerte ("⚠ Lo que hizo la IA después de ese punto se pierde"), vuelve **archivos y conversación** si el punto es de esta conversación, o solo los archivos si es de otra. Antes de volver guarda un respaldo. El cuadro de escritura queda vacío y el visor se recarga. La nota de estado que vuelve se guarda aparte. Deshacer otra vez toma el pedido anterior, sin saltarse ninguno. Si la vuelta de la conversación se cancela, avisa que solo volvieron los archivos. Cuando vuelve también la conversación, los puntos de los pedidos deshechos (los de su camino, no los de otra rama de la conversación) pasan a `refs/puntos/deshechos/` (no se borran; se guardan los últimos 20, `apartarDeshechos` en `lib/puntos.ts`): PUNTOS los muestra apagados, con "↶" y "deshecho", sin contarlos ni ofrecerlos para volver.
* **Clic en un punto** (`/punto-acciones`): "Ver qué cambió desde este punto hasta ahora" y "Volver a este punto", con la misma confirmación.
* **La IA no rehace lo deshecho:** si un archivo no está como lo dejó, cuenta lo que encontró y pregunta antes de reescribirlo (bloque `<cambios_ajenos>` de `extensions/contexto.ts`).

[← Volver al README](../README.md)

# Modos de permiso y seguridad

nzc-shell pregunta antes de lo peligroso, nunca permite lo catastrófico y nunca deja que la IA abra archivos de claves. El modo se elige con un clic en la barra.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Normal** pregunta antes de lo delicado; **⚡ YOLO** deja de preguntar lo que se puede deshacer; **📋 Plan** solo investiga y propone un plan que se aprueba antes de cambiar nada. El modo se recuerda entre conversaciones y reinicios.
* **La guardia** ofrece "Permitir esta vez" o "No permitir". Lo grave (`git reset --hard`, borrar una base de datos) pregunta siempre, también en YOLO.
* **Archivos de claves** (`.env`, llaves, credenciales): cerrados para la IA, con o sin permiso.
* **Paquetes de internet:** la IA instala solo versiones exactas, y lo que no sale del registro oficial te pide un clic.
* **Límite de 120 s** para los comandos que no traen el suyo, para que nada trabe la sesión.

## Detalle

### Los tres modos

`lib/modo.ts`. Se elige con un clic en la barra de abajo del chat. La primera vez se pregunta una sola vez, entre Normal y YOLO, al terminar la configuración inicial; cerrar esa ventana deja Normal.

* **Normal:** pregunta antes de cada acción peligrosa.
* **YOLO** ("⚡ YOLO" en la barra): deja pasar sin preguntar lo recuperable. Lo grave sigue preguntando cada vez, lo catastrófico sigue bloqueado y los archivos de claves siguen cerrados.
* **Plan** ("📋 PLAN"): el agente solo lee e investiga. Ver abajo.
* **Se recuerda:** el modo se guarda en `modo.json` de la carpeta de Pi de nzc-shell. Cada conversación o pestaña nueva arranca con el último elegido, también tras apagar el equipo, y al empezar una conversación se vuelve a leer lo guardado, así toma el modo que otra pestaña haya cambiado (`retomarModoGuardado`). Una sesión abierta por otro agente o un agente hijo arranca en Normal sin tocar lo guardado; un subagente de solo lectura, en Plan.

### La guardia de comandos

`extensions/guardia.ts` con `lib/guardia.ts`. Antes de cada comando de bash del agente reconoce lo que borra o pisa sin vuelta atrás, también dentro de `bash -c`, `powershell -Command`, `cmd /c`, `$( )`, heredocs y SQL de `psql`, y detrás de envoltorios (`sudo`, `doas`, `env`, `nice`, `timeout`, `stdbuf`, `time`, `exec`, `setsid`, `ionice`, `chrt`, `xargs`, `parallel`), aunque lleven opciones con valor como `sudo -u root` o `env -S "…"`, también agrupadas (`sudo -iu root`), con el valor pegado (`sudo -uroot`), abreviadas como las acepta el programa (`sudo --us root`), el equipo de `sudo -h equipo`, las de valor optativo de `parallel` (`-i {}`, `-l 2`) o cualquiera de las de `parallel`, que son muchas (`--delay 1`), en tres niveles:

| Nivel | Ejemplos | Normal | YOLO |
| :--- | :--- | :--- | :--- |
| Catastrófico | Borrar la raíz del disco, una unidad o la carpeta personal; formatear o escribir directo en un disco | Bloqueado | Bloqueado |
| Grave | `git reset --hard`, `git clean -f`, `git push` forzado, cambiar la configuración de Git de todo el equipo (`git config --global` o `--system` con un valor, `--add`, `--unset` o `--edit`, y sus formas `git config set` y `unset`; leerla con `--get`, `--list` o una sola clave no pregunta), `DROP DATABASE`, `dropdb`, borrar todo lo de la carpeta actual; un borrado recursivo cuyo destino se decide al correr (una sustitución o una variable de bash o PowerShell, una variable de cmd (`%VARIABLE%`, `!VARIABLE!`, la de un `for` o un argumento de un `.bat`), una expresión de PowerShell entre paréntesis o con splatting (`@p`), lo que llega por `xargs`, `parallel` o una tubería) y un `find` que empieza en la raíz o en un lugar que se decide al correr (`find $DIR`) con `-delete` o `-exec` | Pregunta | Pregunta |
| Recuperable | `rm -r`, `Remove-Item -Recurse`, `rd /s`, `find -delete`, descartar cambios de git, borrar ramas, `DROP TABLE`, `TRUNCATE`, `DELETE` sin `WHERE`, `docker compose down -v`, `prisma migrate reset` | Pregunta, salvo un `rm -r` que nombre, sin comodines, solo algo de dentro de la carpeta temporal del sistema y ajeno al proyecto (`borraSoloLoTemporal`) | Pasa |

* La ventana ofrece "Permitir esta vez" o "No permitir" (clic, rueda o teclado; Esc es "No permitir"). Con "No permitir", el agente avisa en una frase que no lo hizo y se detiene, sin volver a preguntar. Sin pantalla, lo que pregunta se bloquea.
* También frena un `git commit` que guardaría marcas de conflicto sin resolver.
* **Escribir fuera del proyecto:** si el agente va a crear o editar un archivo (las herramientas `write` y `edit`) fuera de la carpeta del proyecto, o de la carpeta de la sesión cuando no es un proyecto, pregunta siempre, también en YOLO: "⚠ El agente quiere escribir fuera de este proyecto", con el archivo. Guardar un hook en `.pi/extensions/` también pregunta aunque esté dentro del proyecto, porque corre con todos los permisos. La carpeta temporal del sistema no cuenta como afuera, tampoco cuando el agente la nombra como la consola (`/tmp/…`): en Windows, la guardia pasa esas rutas (y las `/c/…`) a su ruta de Windows antes de leer o escribir, para que el archivo quede donde la consola lo ve, y leer fuera sigue libre. Sin pantalla, se bloquea. Vale también para la consola: lo que va detrás de `>` y `>>` y lo que escriben `cp`, `mv`, `tee`, `touch`, `mkdir`, `sed -i`, `dd` y `git config --file` (`escriturasDelComando`; leer con `git config --file` no cuenta), también detrás de `sudo`, `timeout`, `env` y los demás envoltorios, con sus opciones leídas como en el borrado (`sudo -u root tee …`), con las rutas de Git Bash (`/c/…`, `/tmp/…`) leídas como las de Windows y la carpeta personal escrita como `~`, `$HOME` o `$USERPROFILE` (`~/.gitconfig`) leída como tal; `/dev/null` y `NUL` no cuentan.
* **Bajar y ejecutar:** bajar algo de internet y pasárselo directo a un intérprete (`curl … | bash`, `wget -qO- … | sh`, `bash <(curl …)`, `iwr … | iex`) pregunta siempre, también en YOLO: lo que corre no se ve antes.
* **Un `$( )` dentro de comillas dobles** se lee como bash: sus propias comillas no cierran el texto, así un borrado escondido ahí se ve (`echo "$(echo ")"; rm -rf /)"`).
* **Dentro de `cmd /c`** (y `cmd /k`), lo que no es propio de cmd (git, docker, las bases de datos, `bash -c`, `powershell -Command`) pasa por las mismas reglas que en bash, también después de `&&`, dentro de un `for` o detrás de un `if`, con el `^` de cmd quitado (`git push ^--force`) y la línea leída como la recibe cmd (lo que tiene espacios entre comillas, y sin la primera y la última comilla si empieza con una).
* **El borrado de Windows** (`del /s`, `rd /s`) pregunta también escrito suelto o con `cmd //c`, como lo escribe Git Bash, entre paréntesis o con `@`, dentro de un `for` de cmd (lo que sigue a `do` y el comando del conjunto de `for /f`) y detrás de un `if` de cmd (con cualquier forma de su condición, y su `else`); el `for /f` que lee un archivo de claves se bloquea como cualquier otra lectura.
* Reconoce el comando por cómo está escrito: no es una caja de arena. Lo que hace un intérprete con código adentro (`node -e`, `python -c`) no se lee: el agente podría borrar o escribir afuera así sin que la guardia lo vea. Es un límite conocido.

### El candado de archivos de claves

En los mismos archivos. El agente nunca lee, escribe ni edita, ni con permiso:

* `.env` y sus variantes (`.env.local`, `.env.production`); las plantillas `.env.example`, `.sample`, `.template`, `.dist` y `.defaults` sí se leen.
* Lo que esté dentro de `.ssh`, `.aws`, `.azure`, `.gnupg`, `.kube`, `secrets/` o `.secrets/`, menos las llaves públicas `.pub` y `known_hosts`.
* Certificados y llaves (`.pem`, `.key`, `.p12`, `.pfx`, `.jks`, `.keystore`, `.ppk`, `id_rsa` y similares), bases de KeePass (`.kdbx`), `.credentials.json` (la cuenta de Claude), `auth.json` de la carpeta de Pi, `.npmrc`, `.netrc`, `.pypirc`, `.git-credentials`, credenciales de Google Cloud y `.docker/config.json`.

Vale para las herramientas `read`, `write`, `edit` y `grep` (también dentro de codemode) y para los comandos (`cat .env`, `echo > .env`, `git add .env`, `--env-file=.env`), también si la ruta lleva espacios (`cat "Mis cosas/.env"`). `ls`, `find`, `echo` y los git que solo miran nombres (`git check-ignore`, `git ls-files`, `git status`, `git rm --cached`) quedan libres porque no abren el archivo. El código de nzc-shell no pasa por la guardia. Límite: una búsqueda en toda una carpeta (`grep -r` o `grep` sin ruta) puede pasar por un `.env`.

### Modo Plan

Freno en `extensions/guardia.ts` y aprobación en `extensions/plan.ts`. Se frenan `write`, `edit`, los comandos que no son de solo lectura (`soloLectura` en `lib/guardia.ts`: programas de lectura, git de consulta, `npm ls` o `view`, `curl` sin enviar datos, sin escribir con `>`; los bucles `for`, `while` y las condiciones `if` pasan si todo lo de adentro solo lee, y leer de un archivo con `<` también; lo que corre dentro de `<( )` o `>( )` y escribir con `>&archivo` frenan; ante la duda, frena), dejar algo en segundo plano y las herramientas MCP que borran. Al ayudante que solo lee, el bloqueo le dice que siga leyendo con `read`, `grep`, `find` y `ls`, y que ponga en su informe lo que habría que cambiar. El verificador, además, puede crear y correr scripts de `node` o `python` dentro de la carpeta temporal que `delegar` le da para cada revisión (`scriptEnTemporal` en `lib/guardia.ts`: escribir con `>` solo hacia ella, `mkdir` dentro de ella y el script de ella justo después del programa; una ruta con una variable, un comodín o unas llaves se frena, porque bash la cambiaría antes de correrla y podría quedar fuera de la carpeta; un enlace de carpeta que lleva afuera también se frena, porque se mira adónde llega de verdad); también puede correr, sin cambiarlo, un script que ya exista en la carpeta temporal del equipo. También puede mirar una página con el programa de nzc-shell, con sus pasos y sus fotos dentro de su carpeta temporal; en modo Plan, el agente la mira sin pasos (`soloMira`). `node -e`, `python -c` y cualquier otra cosa siguen frenados, y la carpeta se borra al terminar. El control de fondo no es la guardia: la foto del proyecto y de su estado de Git se compara antes y después de la revisión, con su límite conocido ([metodología](metodologia.md#revisión-del-cambio-exacto)). El freno va antes que la guardia, así no se pregunta "¿permitir?" por algo que igual no se hará. Mientras dura, las instrucciones del agente llevan la regla de Plan (cambiar de modo cuesta releer la caché una vez). Al terminar, el agente llama a `presentar_plan`: el plan se abre en el visor y la persona elige aprobar y ejecutar (pasa a Normal), aprobar en YOLO, pedir cambios (sigue en Plan) o rechazar.

**El plan corre solo** (`extensions/plan-solo.ts`, decisiones en `lib/plan-solo.ts`): aprobado una vez, el agente escribe los pasos en TAREAS y sigue tarea tras tarea sin pedir aprobación entre una y otra. Cada vez que queda quieto, si quedan tareas abiertas, recibe un aviso oculto para seguir con la próxima (una vuelta). Se detiene y avisa por qué cuando termina con una pregunta, cuando lo que queda espera una decisión tuya (todo bloqueado), cuando el nivel de riesgo es irreversible, cuando lo detienes con Esc, cuando la sesión vuelve a Plan, cuando la cuenta del modelo llega a su tope y al llegar a 10 vueltas. En TAREAS, la primera fila muestra la corrida: «▶ el plan corre solo» con ⏸ Pausar y las vueltas, o «⏸ plan en pausa» con ▶ Seguir, que vuelve a contar las vueltas desde cero. Un clic en una tarea abierta la salta o la mueve un lugar ([docs/espacio-de-trabajo.md](espacio-de-trabajo.md)). Sin lista en TAREAS, el plan aprobado queda como un pedido normal.

### Paquetes de internet

`lib/paquetes.ts`, dentro de la guardia. Reconoce lo que instalan o corren prestado npm, npx, pnpm, yarn, bun, pip, pipx, uv y uvx:

* **Sin versión exacta** (`npm install left-pad`, `npx cowsay@latest`): el comando vuelve a la IA, que busca la versión y lo escribe con ella. No abre ninguna ventana.
* **Desde un enlace, un repositorio de Git, un archivo comprimido u otro registro:** pide un clic, también en YOLO.
* **Pasa sin preguntar** lo que ya está declarado o instalado en el proyecto: `npm ci`, `npm install`, `pip install -r requirements.txt`, una carpeta tuya y `npx` con una herramienta que ya está en `node_modules`.

Una versión exacta evita que mañana corra otro código con el mismo nombre; no dice si el paquete es bueno.

### Límite de tiempo de los comandos

`extensions/limite.ts` y `lib/comandos-colgados.js`: todo comando de bash sin límite se corta a los 120 s (el agente recibe el error y sigue); si uno con límite mayor lleva 5 minutos, avisa en pantalla; bloquea `--root /` y `wait` sin argumentos junto con trabajos en segundo plano. Los servidores van a la herramienta `segundo_plano` ([docs/procesos.md](procesos.md)).

### Confianza en una carpeta

`extensions/confianza.ts` (evento `project_trust` de Pi, con la lógica en `lib/confianza.ts`): cuando una carpeta trae su propia configuración para el agente (`.pi/settings.json`, `.pi/mcp.json`, `.pi/extensions`, `.pi/skills`, `.pi/prompts`, `.pi/themes`, `.pi/SYSTEM.md`, `.pi/APPEND_SYSTEM.md` o `.agents/skills`), pregunta en español si se confía, dice qué trae y, si trae hooks, qué hace cada uno según la revisión ([docs/referencia.md](referencia.md#traer-de-fuera-con-seguridad)), y ofrece confiar o no, recordándolo o solo esta vez (cerrar la ventana es no confiar). Lo recordado queda en `trust.json` de la carpeta de Pi de nzc-shell. Las skills de Claude Code (`.claude/skills` de la carpeta y de las de arriba hasta la raíz de su repositorio de Git, sin la de tu carpeta personal) también se cargan solo si confías (evento `resources_discover`, `lib/skills-de-claude.ts`): si la carpeta trae algo de la lista anterior, vale la respuesta a esa pregunta; si no, nzc-shell hace la misma pregunta, con las mismas opciones y el mismo `trust.json`, y sin pantalla no las carga salvo que la confianza esté recordada. Al abrir avisa en una línea, solo con los nombres ("Esta carpeta trae instrucciones para la IA: AGENTS.md y CLAUDE.md."), si la carpeta, o una de arriba, trae reglas para el agente (`AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`), que Pi carga siempre. Dentro de un proyecto de nzc-shell no avisa las del proyecto, que crea su alta; sí las de fuera de él. Confiar solo decide qué se carga; lo que hacen las herramientas lo decide la guardia.

### Modelo y esfuerzo de las sesiones nuevas

`extensions/inicio.ts`: en las sesiones de una persona, cada cambio de modelo o de esfuerzo se guarda como el de las sesiones nuevas (`defaultProvider`, `defaultModel` y `defaultThinkingLevel` de `settings.json`), salvo el "off" que fuerza un modelo que no razona. No guarda nada con /reload, sin pantalla, en carpetas de rama, en agentes delegados ni en una sesión abierta por otro agente (marca en `sesiones/abriendo/`, que vence a los 2 minutos; la consume la primera extensión que pregunta, `configuracion.ts` o `inicio.ts`, y la respuesta queda para las demás de esa conversación).

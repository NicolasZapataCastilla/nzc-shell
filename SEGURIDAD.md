# Seguridad y privacidad

## El repositorio

* **Es público:** cualquiera puede leerlo.
* **No guarda claves, contraseñas ni datos de los proyectos.** Lo que se guarda y lo que se sube pasa por una revisión de claves.
* **No guarda el correo personal de nadie.** Los guardados usan el correo privado de GitHub.
* **Ningún guardado ni subida con claves:** los hooks de nzc-shell (`config/git-hooks`) revisan lo que entra a Git y lo que se sube.

## La instalación

* **El instalador no está firmado** con un certificado de Microsoft: Windows avisa la primera vez que lo abres. Para comprobar que el zip es el publicado, compara su huella con la de `nzc-shell-instalador-SHA256SUMS.txt`, en la misma página de la versión (`Get-FileHash`).
* **El código que baja es el de la versión:** el instalador trae la etiqueta de su versión y la usa solo si su guardado es el que se anotó al publicarla.
* **Cada bajada se acepta solo con su huella,** fijada en el repositorio; Google Chrome, que no publica una, solo con la firma de Google LLC. Los paquetes de npm se instalan desde sus candados, sin correr sus scripts.
* **Todo en su carpeta,** `%LOCALAPPDATA%\nzc-shell`, que se reclama con una marca: si ya existe con otro contenido o es un enlace, no la toca. Lo que cambia fuera (una línea del PATH, el perfil de Windows Terminal y, con el dictado, una regla del cortafuegos) queda en un recibo, y `nzc desinstalar` quita eso y nada más ([docs/instalacion.md](docs/instalacion.md#7-desinstalar)).
* **Sin telemetría:** la de Pi y la de Claude Code van apagadas.

## Lo que cuida nzc-shell

* **La guardia de comandos:** antes de cada comando del agente reconoce lo que borra o pisa sin vuelta atrás, también dentro de `bash -c`, `powershell -Command`, `cmd /c` y `$( )`, y pregunta o lo bloquea según lo grave. Detalle en [docs/modos-de-permiso.md](docs/modos-de-permiso.md).
* **El candado de claves:** el agente no lee, escribe ni edita los archivos de claves que reconoce (`.env`, llaves, credenciales), ni con permiso.
* **Claves fuera del chat:** una clave pegada en el chat o que muestra un comando se oculta antes de llegar a la IA ([docs/conexiones.md](docs/conexiones.md)).
* **Escribir fuera del proyecto** pide un clic, también en YOLO.
* **Lo que viene de fuera se revisa antes de entrar:** una skill, un hook o un servidor MCP de otra persona se lee sin ejecutarlo. Con una trampa a la vista no entra; lo demás te dice qué hace y espera tu clic ([docs/referencia.md](docs/referencia.md#traer-de-fuera-con-seguridad)).
* **Los paquetes de internet** entran solo con versión exacta; los de un enlace, de Git o de otro registro te piden un clic.
* **Las conexiones MCP** muestran todo lo que van a correr antes de instalarse, y un servidor no puede colar otro comando.
* **Lo que llega de afuera no da órdenes:** la memoria y las páginas web le llegan al agente como datos.
* **Los servidores locales** (la memoria de cada pestaña y el ensayo de pruebas) atienden solo al propio equipo y piden una clave al azar.

## Límites conocidos

* **La guardia reconoce los comandos por cómo están escritos:** no es una caja de arena. Un script que borra por dentro, o una forma de escribir el comando que no conoce, pasa sin que lo vea.
* **Lo que corre un intérprete con código adentro** (`node -e`, `python -c`) no se lee: el agente podría borrar o escribir afuera así sin que la guardia lo vea.
* **La revisión de lo que viene de fuera lee texto:** no garantiza la intención de su autor, no lee las dependencias de un paquete y una trampa escrita de otra forma puede pasar. Trae cosas solo de quien confías.
* **El candado reconoce los archivos de claves por su nombre y su carpeta:** una clave guardada en un archivo con otro nombre no queda cerrada.
* **Pi 1.5.0 trae adentro una pieza con fallas conocidas** (cross-spawn 7.0.6, la que abre programas en Windows; [aviso](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)). Está copiada dentro de su programa, así que solo se corrige con una versión nueva de Pi. Pi la usa para abrir npm y las conexiones MCP que tú configuras: agrega solo conexiones en las que confías. Los paquetes de la búsqueda web y del puente de Claude ya usan la corregida, 7.1.2.
* **Pi también trae minimatch 11.0.3 y semver 7.8.5,** con fallas conocidas que pueden trabar el programa con un patrón o una versión armados a propósito. Se corrigen, igual que la anterior, con una versión nueva de Pi.
* **La lectura de páginas web usa css-what 6.2.2 y domutils,** con fallas que hacen lenta o fallida la lectura de una página armada a propósito; sus paquetes todavía no admiten las corregidas.
* **Quien revisa corre las pruebas del proyecto en tu equipo,** con tus permisos: un proyecto ajeno puede traer una prueba que haga daño. Mira de dónde viene antes de pedir que se revise.

## Si se encuentra un problema

**Para avisar una falla de seguridad en privado:** usa el [formulario privado de GitHub](https://github.com/NicolasZapataCastilla/nzc-shell/security/advisories/new) (pide una cuenta de GitHub). No abras un issue, porque lo ve cualquiera.

Si algo expone una clave o un dato de un proyecto, se avisa de inmediato al dueño del repositorio, en privado. No se corrige con un guardado nuevo encima: lo que ya se subió queda en el historial, así que hay que cambiar la clave y limpiar el historial.

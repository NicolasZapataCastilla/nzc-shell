# Seguridad y privacidad

## El repositorio

* **Es público:** cualquiera puede leerlo.
* **No guarda claves, contraseñas ni datos de los proyectos.** Antes de publicarlo se revisó todo su contenido: no hay nada.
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
* **Las conexiones MCP** muestran todo lo que van a correr antes de instalarse, y un servidor no puede colar otro comando.
* **Lo que llega de afuera no da órdenes:** la memoria y las páginas web le llegan al agente como datos.
* **Los servidores locales** (la memoria de cada pestaña y el ensayo de pruebas) atienden solo al propio equipo y piden una clave al azar.

## Límites conocidos

* **La guardia reconoce los comandos por cómo están escritos:** no es una caja de arena. Un script que borra por dentro, o una forma de escribir el comando que no conoce, pasa sin que lo vea.
* **Lo que corre un intérprete con código adentro** (`node -e`, `python -c`) no se lee: el agente podría borrar o escribir afuera así sin que la guardia lo vea.
* **El candado reconoce los archivos de claves por su nombre y su carpeta:** una clave guardada en un archivo con otro nombre no queda cerrada.

## Si se encuentra un problema

Si algo expone una clave o un dato de un proyecto, se avisa de inmediato al dueño del repositorio, en privado. No se corrige con un guardado nuevo encima: lo que ya se subió queda en el historial, así que hay que cambiar la clave y limpiar el historial.

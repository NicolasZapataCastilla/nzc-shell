[← Volver al README](../README.md)

# herdr (en prueba)

herdr es un multiplexor de terminal que abre varios agentes en paneles de una misma ventana y deja que uno le pida algo a otro. Está en prueba como pasillo entre agentes.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* Se instala aparte y no toca Pi ni la memoria.
* Con dos Pi funciona y casi no suma tokens: sirve de pasillo entre sesiones, no de traspaso.

## Detalle

* Página: https://herdr.dev (repositorio https://github.com/herdrdev/herdr, Apache 2.0). Versión probada: 0.9.5, canal stable.
* Abre varios agentes (Pi, Claude Code, OpenCode y otros) en paneles de una misma ventana, muestra su estado (idle, working, blocked, done) y deja que un agente le envíe un pedido a otro y espere su respuesta. Candidato a "pasillo" entre entornos; el traspaso viaja en archivos con formato fijo.
* **Instalación** (PowerShell; el script verifica el SHA-256 de la descarga, instala en `%USERPROFILE%\.herdr\` y agrega esa carpeta al PATH del usuario):

  ```
  powershell -ExecutionPolicy Bypass -c "irm https://herdr.dev/install.ps1 | iex"
  ```
* **Comprobar** (en una ventana nueva): `herdr --version` y `herdr status`.
* **Uso:** `herdr` abre la ventana con sus paneles. Sin ventana: `herdr server` en segundo plano y después `herdr workspace create --cwd <carpeta>`, `herdr pane split w1:p1 --direction right`, `herdr agent start <nombre> --kind pi --pane <panel>`, `herdr agent prompt <nombre> "<pedido>" --wait` y `herdr agent read <nombre>`. Se apaga con `herdr server stop`.
* Configuración y socket en `%APPDATA%\herdr\`. Descarga reglas de detección desde herdr.dev; se desactiva con `[update] manifest_check = false` en su `config.toml`.
* Con dos Pi funciona y casi no suma tokens; es el pasillo, no el traspaso.
* **Se desinstala** con `herdr server stop`, borrando `%USERPROFILE%\.herdr\` y `%APPDATA%\herdr\`, y quitando su entrada del PATH del usuario.

# Cómo colaborar con nzc-shell

Esta guía es para quien quiera proponer un cambio o entender cómo se mantiene el repositorio: qué se pide antes de cambiar algo, qué documento se actualiza y cómo se publica una versión.

---

## Proponer un cambio

1. **Abre un issue** con lo que quieres cambiar y por qué. Si es un error, con los pasos para verlo y lo que esperabas.
2. **Con el visto bueno del dueño, un pull request** desde tu fork, con el cambio, su prueba y el documento que corresponde ya actualizado.
3. **El dueño lo revisa y decide** si entra.

## El flujo de un cambio

El método es ODD ([docs/metodologia.md](docs/metodologia.md)): el proceso crece con el problema.

1. **Se acuerda antes.** Todo cambio parte de un pedido o de un hallazgo y se aprueba antes de tocar el código.
2. **Un guardado por paso.** Cada paso pequeño lleva su propio guardado, para poder volver a cualquiera.
3. **Se prueba antes de darlo por hecho:** la batería (`node --test test/*.test.mjs`) y, si cambia la pantalla, sus pruebas en la terminal invisible ([docs/pruebas.md](docs/pruebas.md)).

## Qué documento se actualiza

| Si el cambio… | Se actualiza |
| :--- | :--- |
| Se ve o cambia cómo se usa | Su documento en `docs/` y su línea en [docs/funciones.md](docs/funciones.md); la portada ([README.md](README.md)), solo si cambia lo esencial |
| Cambia un ajuste, una versión fija o una pieza | [docs/referencia.md](docs/referencia.md) |
| Cambia cómo se instala o lo que depende del equipo | [docs/instalacion.md](docs/instalacion.md) y [docs/portabilidad.md](docs/portabilidad.md) |
| Cambia cómo se prueba | [docs/pruebas.md](docs/pruebas.md) |
| Toma código de otro proyecto | Su origen y su licencia en [AVISOS-DE-TERCEROS.md](AVISOS-DE-TERCEROS.md) |
| Cambia Memoriam | Lo dice [su guía](https://github.com/NicolasZapataCastilla/memoriam/blob/main/CONTRIBUIR.md) |

Los documentos muestran solo lo vigente: qué es el producto, qué usa, cómo se usa y con qué versiones. Cada extensión nueva suma su fila en la [tabla de cómo se quita](docs/referencia.md#cómo-se-quita-cada-extensión).

## Publicar una versión

1. En el [CHANGELOG](CHANGELOG.md), la sección `## X.Y.Z` dice qué trae la versión. El número y el borrador salen de los guardados desde la última etiqueta (sin etiquetas, sobre la versión de `package.json`): `node config/version/borrador.mjs .`. El borrador se revisa y se completa a mano.
2. Se sube el número en `package.json`, en la portada del README y en el estado de [docs/instalacion.md](docs/instalacion.md).
3. Si Memoriam publicó una versión nueva, se guarda la nueva versión del submódulo `memoriam/`.
4. Se guarda, se marca la etiqueta y se sube con ella:
   ```
   git tag -a vX.Y.Z -m "nzc-shell X.Y.Z"
   git push origin main --follow-tags
   ```
5. Se arma el instalador chico de esa etiqueta (el zip con el doble clic y su lista de huellas; los archivos salen de la etiqueta, no de la carpeta de trabajo):
   ```
   node config/instalacion/armar-instalador.mjs vX.Y.Z <carpeta>
   ```
6. Se crea la versión en GitHub como la última, sin marcarla como preliminar, para que el enlace directo del README (`releases/latest/download/…`) baje su instalador. Lleva las notas de esa sección del CHANGELOG y los dos archivos del instalador adjuntos:
   ```
   gh release create vX.Y.Z --latest --title "nzc-shell X.Y.Z" --notes-file <notas.md> <carpeta>/nzc-shell-instalador-windows.zip <carpeta>/nzc-shell-instalador-SHA256SUMS.txt
   ```
   El instalador baja el programa de Memoriam de su propia versión publicada: si el submódulo cambió de versión, la de Memoriam tiene que estar publicada antes.

## Cómo se escriben los guardados

* El título empieza con su tipo, como en Conventional Commits: `feat`, `fix`, `perf`, `docs`, `refactor`, `test` o `chore`, con la zona entre paréntesis si ayuda y un `!` antes de los dos puntos si el cambio obliga a hacer algo. El hook `commit-msg` frena un título sin tipo ([docs/git-y-puntos.md](docs/git-y-puntos.md#mensaje-del-guardado-en-un-repositorio-de-producto)).
* Después del tipo, en español, un título corto que diga qué cambió y, si hace falta, unas líneas de por qué.
* Autor: tu nombre con tu correo privado de GitHub (`<id>+<usuario>@users.noreply.github.com`). Sin líneas de coautor.

## Reglas que no cambian

* **Nada de claves ni datos de proyectos en el repositorio** (ver [SEGURIDAD.md](SEGURIDAD.md)).
* **El código no lleva comentarios.** Lo que hace falta explicar va a su documento de `docs/`.
* **Código revisado antes de guardar:** con los hooks de nzc-shell activos, el `pre-commit` revisa los tipos (`tsconfig.json`), el lint (`biome.json`), que el código no traiga comentarios y que ningún documento nuevo cuente historia (fechas, quién encargó cada cosa, cómo era antes). Si una regla del lint no aplica a un archivo, va en `overrides` de `biome.json`. Si falla, no se guarda.
* **Versiones fijas:** nada se actualiza solo (Pi, sus paquetes, Node.js). Actualizar es una decisión que se prueba antes ([docs/referencia.md](docs/referencia.md)).
* **Piezas ajenas copiadas, no cargadas:** lo que se toma de otro proyecto se copia al repositorio, con su origen y su licencia en [AVISOS-DE-TERCEROS.md](AVISOS-DE-TERCEROS.md), y nada propio lleva el nombre de otro proyecto.
* **Viñetas con asterisco**, sin guiones como separadores.

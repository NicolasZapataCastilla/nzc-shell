# nzc-shell: guía para agentes

## Cómo usar esta guía

1. Busca en la tabla el tipo de tarea que vas a hacer.
2. Lee lo que indica antes de escribir código.
3. Sigue todas sus reglas; varias pueden aplicar a la vez.

## Guías

| Tarea | Cuándo | Dónde |
| :--- | :--- | :--- |
| Trabajar con el método de nzc-shell | Siempre | [docs/metodologia.md](docs/metodologia.md) |
| Entender una pieza o un ajuste | Antes de cambiar `extensions/`, `lib/` o `config/` | [docs/referencia.md](docs/referencia.md) y el documento de su tema en `docs/` |
| Probar | Antes de dar algo por hecho | [docs/pruebas.md](docs/pruebas.md) |
| Guardar y deshacer | Cada guardado | [docs/git-y-puntos.md](docs/git-y-puntos.md) |
| Instalar o llevar a otro equipo | Cambios en `instalar.ps1` o en lo que depende del equipo | [docs/instalacion.md](docs/instalacion.md) y [docs/portabilidad.md](docs/portabilidad.md) |
| Cambiar Memoriam | Cualquier cambio en `memoriam/` | `memoriam/AGENTS.md` |

## Reglas que no se rompen

* Todo cambio se hace y se prueba en el equipo, con un guardado por paso; se sube a GitHub solo con la aprobación del dueño.
* Cada cambio que se vea o cambie cómo se usa actualiza su documento en `docs/` y el README.
* Guardados con su tipo al inicio (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`) y la descripción en español, con el nombre del dueño y su correo privado de GitHub, sin coautores ([docs/git-y-puntos.md](docs/git-y-puntos.md#mensaje-del-guardado-en-un-repositorio-de-producto)).
* El código no lleva comentarios: lo que hace falta explicar va a su documento de `docs/`.
* Viñetas con asterisco; sin guiones como separadores.

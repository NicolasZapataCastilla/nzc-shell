# Versiones

Qué trae cada versión de nzc-shell, de la más nueva a la más antigua. Cada versión publicada tiene su página en **[Releases de GitHub](https://github.com/NicolasZapataCastilla/nzc-shell/releases)**, con el instalador listo para bajar.

## Cómo se numeran

* Tres números, `X.Y.Z` ([versionado semántico](https://semver.org/lang/es/)): el del medio sube cuando llega algo nuevo, el último cuando solo se arregla algo, y el primero cuando un cambio obliga a hacer algo para seguir usándolo.
* Cada versión publicada lleva su etiqueta en Git (`v1.0.0`) y su número en `package.json`, en la portada y en la guía de instalación.
* Un cambio que obliga a hacer algo para seguir usando nzc-shell se marca como **⚠ obliga** y dice qué hacer.

## 1.0.1

Tres arreglos:

* **Mejorar lo que falló:** si una skill y un hook se llaman igual, la ventana de un error que se repite muestra los dos y eliges cuál mejorar; antes ofrecía solo el hook ([docs/memoria.md](docs/memoria.md#errores-aprendidos)).
* **Notas de errores más cuidadas:** como nombre de skill o de hook solo se escribe uno que existe. Una contraseña dicha en ese lugar ya no queda en la nota.
* **El verificador se queda en su carpeta temporal:** un enlace de carpeta que lleva afuera ya no le sirve para dejar fotos ni archivos en otro lado ([docs/modos-de-permiso.md](docs/modos-de-permiso.md)).

## 1.0.0

Primera versión publicada. Trae:

**Trabajar con la IA en tus archivos**

* **Una pantalla de tres columnas** que se maneja con el mouse: tus archivos y lo que pasa, el visor y la conversación ([docs/espacio-de-trabajo.md](docs/espacio-de-trabajo.md)).
* **Un comienzo guiado:** conectas tu cuenta, dices cuánto quieres gastar y un [recorrido](docs/recorrido.md) te muestra cada zona. Después, un [manual en ocho guías](docs/manual/01-entrar-y-ubicarte.md).
* **Proyectos Monolíticos y Modulares:** uno solo, o varias partes que comparten la memoria. De uno a otro se pasa con un clic, sin perder nada ([docs/proyectos-y-propositos.md](docs/proyectos-y-propositos.md)).
* **Tus proyectos de antes entran como están,** y puedes traer lo que Claude Code recordaba de ellos.
* **La IA pregunta y muestra antes de construir** algo nuevo, y prueba la página en Chrome, en computadora y en teléfono, antes de entregarla ([docs/pruebas.md](docs/pruebas.md)).

**Decidir tú**

* **Lo que cambia la IA queda a la vista y sin guardar** hasta que tú lo guardas con un clic; **↶ Deshacer** vuelve los archivos y la conversación ([docs/git-y-puntos.md](docs/git-y-puntos.md)).
* **Una guardia que pregunta antes de lo delicado,** con tres modos: Normal, Plan y YOLO ([docs/modos-de-permiso.md](docs/modos-de-permiso.md)).
* **Paquetes de internet solo con versión exacta,** y lo que escribió otra persona se revisa sin ejecutarlo antes de entrar ([docs/referencia.md](docs/referencia.md#traer-de-fuera-con-seguridad)).
* **Versiones paralelas:** otra pestaña avanza un tema en su propia copia y tú decides si se une ([docs/manual/06-versiones-paralelas.md](docs/manual/06-versiones-paralelas.md)).

**Recordar y aprender**

* **Una memoria por proyecto, en tu computadora,** con [Memoriam](https://github.com/NicolasZapataCastilla/memoriam) ([docs/memoria.md](docs/memoria.md)).
* **Propósitos con su nota de avance,** para retomar un tema otro día donde quedó.
* **🧩 Skills y hooks:** le enseñas tu forma de trabajar; si repite un error, te propone volverlo una regla.
* **Perfiles, tu propio arnés para un oficio:** juntan skills, hooks, conexiones e instrucciones, y se llevan a otro equipo ([docs/referencia.md](docs/referencia.md#perfiles)).

**Cuidar tu gasto**

* **Claude, ChatGPT y DeepSeek,** cada uno con su consumo a la vista y un aviso antes del tope ([docs/referencia.md](docs/referencia.md#tope-del-cupo)).
* **Tres niveles de modelos:** Alto decide y hace el trabajo, Medio revisa y Bajo ayuda. Los ayudantes entran cuando los pides o cuando el código comprueba que hacen falta ([docs/orquestacion.md](docs/orquestacion.md)).
* **Una IA que repite lo mismo sin avanzar se detiene sola** y te lo dice.

**Instalar y mantener**

* **Un instalador para Windows** que dice qué baja y qué cambia, todo en su propia carpeta; `nzc actualizar`, `nzc volver`, `nzc revisar` y `nzc desinstalar` ([docs/instalacion.md](docs/instalacion.md)).
* **Conexiones con otros programas (MCP)** apagadas hasta que hacen falta ([docs/conexiones.md](docs/conexiones.md)).

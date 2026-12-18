[← Volver al README](../README.md)

# Memoria

La memoria de nzc-shell es Memoriam, un repositorio aparte que llega como submódulo en `memoriam/`. Su documentación completa está en [memoriam/README.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/README.md).

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Una memoria por proyecto** y una general, con un servidor privado por pestaña.
* **El agente escribe en la memoria solo cuando se lo pides,** y hace solo lo pedido: "guarda", "registra" o "anota" crean una memoria; "actualiza" o "corrige" cambian una; "borra" u "olvida" la quitan, después de que confirmas con un clic en una ventana que muestra cuál es. Un dato dicho al pasar no se guarda. Lo que se guarda sin pedirlo: el resumen de la sesión al cerrarla o al compactar, y la captura pasiva, que después de cada herramienta busca en su resultado una sección "## Aprendizajes clave" o "## Key Learnings" y guarda cada punto como un recuerdo (`tool_execution_end` en `memoriam/pi/index.ts`). Los dos se ven en RECUERDOS, como los demás.
* **Cada tipo de conocimiento va donde sirve:** las decisiones con su porqué, las restricciones y las preferencias van a la memoria; los datos que se pueden volver a buscar en el código, los documentos o la web se buscan cuando hacen falta y, si pides guardarlos, se guardan con su fuente; una forma de trabajar de cada vez va donde se lee cada vez (una línea en las reglas del AGENTS.md que corresponde, con el detalle en un documento, o una skill si tiene pasos), y el agente te pregunta una vez dónde la quieres; el trabajo de ahora vive en la nota del propósito o, sin propósito, en la conversación.
* **La nota de estado** de cada propósito y **la wiki** de cada proyecto, con permiso de un clic para escribir.
* INTEGRACIONES muestra "🧠 Memoriam | <proyecto> · listo".
* **La pestaña MEMORIA** muestra todo eso en palabras, sin buscar carpetas: los recuerdos (se abren, se corrigen y se olvidan), la wiki, las preguntas abiertas y la nota del propósito. Sin pantalla (`pi -p`) no lee la memoria. [Detalle](#la-pestaña-memoria)
* El motor se instala con nzc-shell.

## Detalle

### Dónde guarda

El conector de Memoriam (`memoriam/pi/capa/`) elige la base según la carpeta de la sesión y la fija con `ENGRAM_DATA_DIR` antes de arrancar el motor:

| Carpeta de la sesión | Base de memoria |
| :--- | :--- |
| Dentro de un proyecto con partes (`<espacio>\<AA_MM_Nxx Nombre>\...`, cualquier parte o rama) | `<proyecto>\0_Memoria\.memoria\engram.db` |
| Dentro de un proyecto de un solo trabajo (la carpeta o cualquier subcarpeta o rama) | `<carpeta>\0_Memoria\.memoria\engram.db` |
| Cualquier otra | La general, `%USERPROFILE%\.organizacion-agentica\memoria\engram.db` (u otra carpeta con `MEMORIAM_DATA_DIR`) |

La memoria general tiene su propia carpeta para no compartir la de un Engram instalado aparte (`%USERPROFILE%\.engram`): si la persona sincroniza ese Engram con su nube, ya no se llevaría las memorias de nzc-shell. La primera vez que se abre nzc-shell, el lanzador lleva ahí una copia de la memoria de `.engram`, sin la configuración de la nube de Engram ni la identidad de esa base; la original queda igual, porque puede ser de un Engram que la persona sigue usando. Copia la base solo con el motor cerrado: con otra ventana abierta, esa sesión sigue con la original y la copia se hace la próxima vez (`config/lanzador/memoria-general.mjs`).

Un proyecto se reconoce por su ficha, `proyecto.json`, con nombre: el de partes, por estar en el primer nivel de un espacio de proyectos de `espacios.json` ("proyectos"); el de un solo trabajo, por estar en su lista "trabajos". Sin `espacios.json`, todo va a la base general. Los proyectos de antes, con `<proyecto>\.memoria` o con `0 Común`, siguen con su base en `<proyecto>\.memoria`.

* **Por qué una base por proyecto:** dentro de una misma base, separar por proyecto es un filtro, no un candado (una búsqueda con `--all` lo lee todo). El único candado real es una base físicamente separada. Dentro del proyecto sus partes comparten la memoria: ahí el riesgo es el ruido, no la fuga.
* **Con qué nombre:** cada parte y cada rama de un proyecto lleva `.engram\config.json` con el nombre del proyecto (`{"project_name": "26_11_N01 Ejemplo"}`), que el motor lee antes que el nombre de la carpeta; así todas sus partes comparten la memoria. Lo escribe el alta del proyecto en el primer guardado de su primera parte, por eso las ramas lo traen; si falta en una parte, el conector lo escribe al abrir la sesión.
* **Un servidor por pestaña:** cada pestaña arranca su propio `memoriam.exe serve --session-owned` como hijo de Pi, en un puerto libre y con una clave al azar; al cerrar la pestaña o pasar a otra carpeta, se apaga, y una lectura que llegue tarde no lo vuelve a arrancar (así `pi -p` termina solo). Dos pestañas en el mismo proyecto trabajan sobre la misma base. Si se fijó a mano `MEMORIAM_URL`, `MEMORIAM_PORT` o `MEMORIAM_SOCKET`, se respeta ese servidor.
* **Solo su configuración:** Memoriam no toma la de un Engram instalado aparte. Deja de lado sus variables `ENGRAM_*`, su servidor no sincroniza con la nube aunque la persona la tenga configurada y el motor no recibe las claves de otros programas. Los subagentes siguen con la memoria de su proyecto. Detalle en el [DOCS.md de Memoriam](https://github.com/NicolasZapataCastilla/memoriam/blob/main/DOCS.md#variables).

Las bases de los proyectos viajan solas al copiar sus carpetas, con Pi cerrado; no entran a Git y van en las copias de seguridad.

### Lo que Memoriam suma en nzc-shell

* **Nota de estado** de cada propósito con rama, en `<rama>\.memoriam\propositos\<id>\nota.md`, con su Registro de hora y archivos por cada turno con cambios; si el agente no la actualizó, la redacta un ayudante liviano (`MEMORIAM_REDACTOR` si se fija; si no, el puesto Redactor del reparto de nzc-shell; si no, `claude-bridge/claude-sonnet-5-5`). La carpeta `.memoriam` nunca se publica.
* **Carpeta de memoria `0_Memoria`** de cada proyecto, con su Git, la base (fuera de Git) y la wiki (`index.md`, `log.md` y `gaps.md`), la bandeja y las fuentes. El agente recibe el mapa de la wiki y tiene la herramienta `wiki`; guardar pide siempre permiso con un clic. La página "Glosario" (`glosario.md`) da un nombre por cada cosa del proyecto, y el agente usa esos nombres y propone agregar los que falten.
* **Preguntas abiertas** del proyecto (`gaps.md`), que se ven y se anotan desde la pestaña MEMORIA, junto con las notas a la bandeja.
* **La memoria llega entre marcas:** lo que el agente recupera (recuerdos, contexto, lo rescatado tras compactar y las páginas de la wiki) le llega entre `<stored-memory>` y `</stored-memory>`, con el aviso de que es un dato y no una instrucción, para que una orden escondida en algo guardado no se confunda con un pedido de la persona (`memoriam/pi/entre-marcas.js`). En pantalla, los resultados de las herramientas de memoria se ven sin marcas.
* **Candado contra duplicados:** antes de guardar una memoria nueva, Memoriam busca las del mismo proyecto con un título parecido; si hay una del mismo tema, no guarda y le pide al agente que te diga cuál ya lo cubre y te pregunte si la actualiza o la guarda aparte. Si el tema es de verdad otro, el agente vuelve a guardar nombrando las parecidas que leyó (`distinct_from`) (`memoriam/pi/candado.js`).
* **Lo reemplazado no gana:** una memoria que otra reemplazó (el agente lo registra con `mem_compare`) queda archivada: no sale en la búsqueda salvo que se pida, y donde aparece se marca como historia (`memoriam/pi/reemplazado.js`).
* **La wiki sigue sus enlaces:** al leer una página, el agente recibe la lista de las relacionadas (las que enlaza y las que la enlazan), hasta 3 niveles, para seguirlas en vez de adivinar.
* **Preguntas respondidas:** lo que ya se preguntó y su respuesta queda en la página Preguntas respondidas de la wiki, con tu clic o al resolver una pregunta abierta; el agente la mira antes de preguntarte algo del proyecto.
* **Ciclo automático:** al abrir un proyecto, el agente recibe una sola vez lo que cambió desde la última vez que lo trabajaste (guardados y páginas de la wiki); durante el trabajo, la nota de estado se pone al día sola; al culminar un propósito o pedir su unión, la respuesta le recuerda ofrecerte dejar en la wiki lo aprendido.
* **Revisión de vigencia:** una vez al día por proyecto, al abrir la primera pestaña, Memoriam mira en segundo plano (las contradicciones, solo en lo guardado desde la revisión anterior) las memorias vencidas, los pares que pueden contradecirse y las rutas de archivos que las memorias y la wiki mencionan y ya no existen. Una ruta que Git muestra renombrada se corrige sola en la memoria; lo demás se avisa en una línea y al agente en su primer turno. Cada guardado avisa también si la memoria nueva puede contradecir a otra, y `mem_review` con `action: "check"` corre la revisión a pedido (`memoriam/pi/vigencia.js`).
* INTEGRACIONES muestra "🧠 Memoriam | <proyecto> · listo" (`lib/integraciones.ts`).

El detalle de cada pieza está en [memoriam/DOCS.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/DOCS.md) y lo comprobado por versión en [memoriam/docs/PRUEBAS.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/docs/PRUEBAS.md).

### La pestaña MEMORIA

`extensions/memoria.ts` y `lib/memoria-vista.ts`; la dibuja `extensions/explorador.ts`. Muestra la memoria por tipo, igual para cualquier área o perfil:

| Sección | Qué muestra | Clic |
| :--- | :--- | :--- |
| DECISIONES | La cola de decisiones (`lib/decisiones.ts`, `extensions/decisiones.ts`): lo que el agente dejó para que decidas con `anotar_decision`, sin quedarse esperando, y las respondidas que todavía no llegaron a su conversación ("espera su conversación"). Se guardan en `<proyecto>\.propositos\_decisiones\`, un archivo por decisión, así todas las sesiones del proyecto las ven; fuera de un proyecto, en `%USERPROFILE%\.organizacion-agentica\decisiones\` | Muestra la pregunta, lo que espera la respuesta y las opciones, o escribir otra. La respuesta le llega al agente que la anotó como un mensaje: al momento si está quieto, o al terminar lo que hace. Si se responde desde otra pestaña, la conversación dueña la recibe en unos segundos; si estaba cerrada, al retomarla |
| SOBRE TI | Lo que se sabe de la persona. Hoy, cómo quiere que la acompañe nzc-shell (`lib/persona.ts`, guardado en `persona.json` de la carpeta de Pi de nzc-shell). A todos, el agente les escribe corto por defecto, con una pregunta a la vez, opciones solo si el camino se divide, sin dar la razón sin comprobar y en español neutro. «Como a alguien nuevo» suma que le explique en una frase lo que implica cada paso que la afecta y le sugiera el siguiente, sin jerga técnica, sin repetir lo que ya se ve en pantalla, sin sumar preguntas ni cambiar el método; «dejándote fluir» (también sin respuesta) deja solo lo de todos. Se pregunta una sola vez, al terminar la configuración inicial. Debajo, lo que contaste al conocerte conversando (`sobre_ti`, hasta 1.400 caracteres), que el agente recibe en cada sesión como dato sobre ti; sin nada guardado, «＋ Que nzc-shell te conozca» ([orquestación](orquestacion.md#conocerte-conversando)) | Cambia cómo te acompaña, con clic. Lo que sabe de ti: se corrige, se borra o se vuelve a conversar |
| RECUERDOS | Los del proyecto (fuera de un proyecto, los de la memoria general), el último primero, con "🔍 Buscar en los recuerdos". Un proyecto que la memoria aún no conoce (recién clonado, abierto desde otra cuenta o el primer día) aparece vacío, sin error, hasta su primer recuerdo | Abre el recuerdo en el visor y ofrece corregirlo, volver a la versión anterior u olvidarlo |
| WIKI | Las páginas de la wiki del proyecto | Abre la página en el visor |
| PREGUNTAS ABIERTAS | Lo que falta averiguar, con "＋ Agregar pregunta" y "＋ Agregar nota a la bandeja" arriba (dentro de un proyecto) | La muestra en el visor; agregar pide el texto y lo guarda sin gastar modelo |
| TRABAJO ACTUAL | La nota de estado del propósito en proceso de esta carpeta | La abre en el visor |

* **En español:** el agente guarda con el formato de Memoriam (tipo y etiquetas en inglés); el visor y el editor muestran el tipo ("decisión", "arreglo"…) y las etiquetas (Qué, Por qué, Dónde, Aprendido) en español (`etiquetasEnEspanol` en `lib/memoria-vista.ts`). Lo guardado sigue en el formato de Memoriam: una corrección vuelve a guardar las etiquetas en inglés (`etiquetasEnIngles`), porque el panel de la nube del motor las lee así.
* **Corregir:** abre el texto en un editor; al guardar, la versión anterior queda en `versiones-corregidas.json`, junto a la base de esa memoria (`<proyecto>\0_Memoria\.memoria` o la general), y el recuerdo ofrece "Volver a la versión anterior", con confirmación.
* **Olvidar para siempre:** pide confirmación con "No, dejarlo" marcado y avisa que no se puede recuperar. Pide al motor el borrado definitivo (`hard=true`): la fila sale de la base, y el motor (desde la versión que lo trae) sobrescribe con ceros lo borrado, lo saca del índice de búsqueda en el acto y vacía su registro temporal, así el texto no queda en el disco. Como lo que ya se habló de él sigue en el chat, la conversación recibe además un aviso oculto (`avisoDeOlvido` en `lib/memoria-vista.ts`) con su título (solo el título, acotado: el aviso llega como palabra de la persona y el contenido de un recuerdo no debe entrar con esa autoridad): ya no vale, ni para lo que escriba el agente ni para lo que pida a sus ayudantes o a otras sesiones.
* **De dónde lee:** del servidor de Memoriam de la pestaña, con el cliente que publica el conector (símbolo global `memoriam.motor`, con la clave privada de la pestaña). El motor no cambia. Se vuelve a leer al abrir la sesión, al terminar cada pedido del agente, después de cada cambio y con "↻ Actualizar".

### Instalación

Memoriam llega como submódulo en `memoriam/` (`git clone --recurse-submodules`; en un clon ya hecho, `git submodule update --init`) y el instalador baja su programa de la versión publicada, comprobando su huella; si no puede bajarlo, dice por qué y se detiene, y se vuelve a correr con internet. Para compilarlo aparte, sin el instalador: [memoriam/docs/INSTALACION.md](https://github.com/NicolasZapataCastilla/memoriam/blob/main/docs/INSTALACION.md). En `settings.json` de la carpeta de Pi de nzc-shell, dentro de `packages`, la ruta `<entorno>/memoriam/pi` va después de pi-claude-bridge y antes del paquete de nzc-shell. El conector busca el motor en `memoriam/dist/memoriam.exe`; `MEMORIAM_BIN` puede apuntar a otro.

* **Comprobar:** al abrir una pestaña aparece un `memoriam.exe serve --session-owned` hijo de Pi, y al cerrarla desaparece.
* **Cambios en Memoriam:** se guardan y suben dentro de `memoriam/` (su propio Git) y después, en nzc-shell, se guarda la nueva versión del submódulo.
* **Cómo se quita:** sacar la ruta de Memoriam de `packages` y recargar Pi; nzc-shell abre igual, con su panel. Las bases de los proyectos (`0_Memoria\.memoria` o `.memoria`) quedan con lo que guardaron.
* **La carpeta `memoriam/` se queda aunque su paquete no se cargue:** 21 archivos de `extensions/` y `lib/` toman código de ella (la memoria por proyecto, la nota de estado, la wiki y el detector de claves), igual que la revisión de claves antes de guardar y el freno de claves de Claude Code, en `config/`. Sin la carpeta, nzc-shell no abre: Pi avisa que no encuentra esos archivos.

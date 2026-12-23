[← Volver al README](../README.md)

# Metodología de trabajo

ODD (Organic Driven Development) es el flujo con el que trabajan los agentes de nzc-shell: explorar, implementar y comprobar en proporción a lo que cuesta que algo salga mal. La persona dirige, los agentes ejecutan y la evidencia responde. Vale para toda subárea y todo arnés, y se inyecta en las instrucciones del agente, en Pi y en Claude Code.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* ODD corre en cada pedido sin que la persona pida un plan ni un seguimiento.
* Las preguntas se responden dejando todo como está; los cambios pasan por los siete pasos.
* Lo grande lleva su plan en la **nota de estado del propósito** y se retoma desde ahí.
* La revisión va según el riesgo y se ata a una copia congelada del cambio.
* Una tarea está hecha cuando hay evidencia observable.

## Detalle

### El protocolo ODD

Siete pasos, siempre en el mismo orden; según el caso cambia cuánto pesa cada uno.

1. **Autorizar:** distingue una pregunta de un cambio. La pregunta se responde sin tocar nada; el cambio se anuncia con lo que se cambia y lo que queda fuera. Ante una ambigüedad, una sola pregunta.
2. **Explorar:** lee primero lo que ya existe, en proporción al pedido; lo existente manda.
3. **Resolver:** aclara solo las decisiones reales, una vez y a tiempo. Si el trabajo puede seguir sin la respuesta, la decisión va a la cola de decisiones (`anotar_decision`) y el agente sigue con lo que no depende de ella; si nada puede seguir, pregunta y espera (`preguntar`).
4. **Clasificar:** chico o grande con la prueba de continuidad, más su nivel en la matriz de consecuencias.
5. **Registrar antes de escribir:** lo grande abre su propósito con su rama y deja el plan en la nota de estado, y se le muestra a la persona el resumen del plan.
6. **Implementar tarea por tarea:** cada tarea con su cambio pequeño, su prueba y su guardado revisable; un guardado que toca algo irreversible va solo. Pruebas primero cuando hay una que se pueda correr: una que falla por cada regla pedida y otra que muestra que lo que ya funcionaba sigue igual; si no hay prueba posible, se dice por qué y se comprueba de otra forma.
7. **Cerrar con la verdad:** antes de entregar, el pedido se repasa punto por punto y el resultado se usa como lo usaría la persona, empezando sin tocar nada. Se dice lo comprobado, lo que quedó sin comprobar y el siguiente paso. El turno no se cierra mientras quede un paso autorizado que se pueda correr; solo se para ante una decisión real o una espera.

* **Principio:** el proceso pesa siempre menos que el problema. Silencio para lo trivial y ceremonia donde fallar es caro, para que el sistema siga encendido y proteja lo que importa.
* **El modelo juzga, el código certifica:** el modelo dice qué encontró, dónde, con qué gravedad y con qué prueba; el código congela, cuenta, valida y decide el paso.
* **Tamaño:** es grande lo que otra persona no podría terminar con el pedido y lo hecho hasta ahora; la cantidad de archivos o de líneas nunca lo decide.
* **La nota de estado:** guarda el pedido de la persona textual, un resumen corto que la persona pueda contarle a otra (hasta tres oraciones, con sus palabras: qué cambia para ella, qué queda igual y cómo sabrá que funcionó; si no puede contarlo, el plan todavía no se aprueba), el objetivo (qué podrá hacer el usuario y qué resultado obtiene frente a una referencia acordada), los límites (lo que se respeta y el fuera de alcance explícito), la prueba, las tareas numeradas con su criterio de aceptación (la que necesita otra antes dice `depende de: N`, y así se sabe qué tareas se pueden repartir en paralelo), la evidencia y el siguiente paso. Cada casilla se marca con una prueba observada. Cerrar el propósito o pedir la unión con alguna casilla sin marcar se frena (`frenoDelCierre` en `lib/guarda-plan.ts`, en la herramienta `proyectos`): el agente termina esas tareas o, si la persona acepta dejarlas fuera, las pasa al siguiente paso, que al cerrar queda como "Quedó abierto". Al pedir la unión no cuenta la tarea de unir, que se marca sola al unir; lo que hace la persona desde el menú no se frena. Cuando el agente marca la última casilla, el código le recuerda lo que queda (`avisoDeListaCompleta` en `lib/guarda-plan.ts`, desde `extensions/riesgo.ts`): la revisión, si el nivel la pide y todavía no hay recibo de lo que hay, y cerrar con la verdad, con lo que quede abierto en el siguiente paso.
* **Retomar:** manda la nota de estado, no el recuerdo del chat. Al retomar se lee la nota y se concilia con el código y la evidencia.
* **Delegación:** el modelo de la conversación hace el trabajo él mismo; delega solo con un motivo que el código comprueba, nunca por tamaño ni para ahorrar con un modelo más barato ([cuándo](sesiones.md#trabajo-en-equipo)). Cada encargo apunta a la nota en vez de resumirla, y los ayudantes arrancan livianos.
* **Versión mínima primero:** cuando no está claro cómo hacer algo, se construye la versión más pequeña que funciona, se muestra y se mejora en pasos cortos consultando a la persona; no se planifica todo antes de probar, y tampoco se itera sin fin: ni revisiones ni reintentos en bucle, porque cada vuelta gasta el cupo de quien tiene una o dos suscripciones pequeñas.
* **Lo más simple:** la solución más simple que cumple el objetivo, dentro de los límites del plan. Se trabaja como ya trabaja el proyecto, se nombra la evidencia de lo que se construye, y un estado, bandera, reintento o candado nuevo entra solo si un requisito lo pide.
* **Ante un error:** se corrige el plan en la nota de estado.
* **Medir, no sentir:** un cambio de nzc-shell, y la auditoría de eficiencia, se juzgan con lo medido: en Estadísticas, el tiempo del agente y las vueltas hasta la aprobación por pedido, del período antes del cambio contra el de después. Sentir que se va más rápido no cuenta como evidencia.
* **Instrucciones estables:** el texto fijo del agente se mantiene igual entre pedidos, para aprovechar la caché del modelo.
* **Idioma de las instrucciones:** lo que solo lee el modelo (el bloque de contexto, el recordatorio de ODD, el cuerpo y la descripción de cada habilidad, la descripción de cada herramienta y el texto de cada puesto o encargo) va en inglés, que gasta entre 17 y 30 % menos tokens que el español para lo mismo. Lo que lee la persona va en su idioma: respuestas, documentos, notas de estado, memorias, guardados, textos de la pantalla y los `AGENTS.md`.

```mermaid
flowchart TD
    A[Pedido] --> B{¿Es un cambio?}
    B -->|No| C[Responder sin tocar nada]
    B -->|Sí| D[Explorar lo existente]
    D --> E[Resolver solo las decisiones reales]
    E --> F{¿Pasa la prueba de continuidad?}
    F -->|Sí, es chico| H[Implementar la tarea]
    F -->|No, es grande| G[Propósito, rama y plan en la nota]
    G --> H
    H --> I[Prueba y guardado revisable]
    I --> J{Nivel de riesgo}
    J -->|Casi nada o molesto| K[Sigue en silencio]
    J -->|Caro| L[Revisión contra el pedido]
    J -->|Irreversible| M[Cuatro lentes y decisión de la persona]
    K --> N{¿Quedan tareas?}
    L --> N
    M --> N
    N -->|Sí| H
    N -->|No| O[Cerrar con la verdad]
```

### Matriz de consecuencias (desarrollo de software)

| Nivel | Qué toca el cambio | Plan | Revisión |
| :--- | :--- | :--- | :--- |
| Casi nada | Textos, documentación y el registro del trabajo (las notas de estado de `.memoriam`) | Se hace y se reporta | En silencio |
| Molesto | Experiencia o estilo | Una comprobación | En silencio |
| Caro | Lógica de negocio o un contrato que otros usan | En la nota de estado, si es grande | Contra el pedido, antes de entregar; la independiente, si lo construyó el equipo y antes de subir, unir o cerrar |
| Irreversible | Pagos, seguridad, secretos, datos guardados, migraciones, concurrencia o entrega | En la nota, con su fuera de alcance | Las cuatro lentes, con la seguridad completa, antes de subir, unir o cerrar, y la aprobación de la persona para unir |

El nivel lo calcula el código por la ruta y el contenido del cambio (`lib/riesgo.ts`; por ejemplo, un archivo o una función de migración, aunque no esté en una carpeta de migraciones, cuenta como datos guardados): en Pi, con la herramienta `riesgo`; en Claude Code o en una terminal, con `node config/odd/riesgo.mjs`. Cada entorno por subárea define su propia matriz.

**Se fija una vez, al inicio** (`lib/riesgo-fijado.ts`, en Pi): al abrir la sesión se anota el guardado de Git de ese momento (la base). Cuando una herramienta que escribe (`write`, `edit` o un comando) deja el primer cambio, el nivel de todo lo cambiado desde la base queda fijado; después solo sube. Guardar los cambios o deshacer una parte no lo baja, porque se sigue midiendo contra la base, así la revisión que pide la matriz no se esquiva a mitad de camino. Cuando se fija o sube, el agente lo lee junto al resultado de esa herramienta, con lo que pide el nivel; queda guardado en la conversación (se mantiene al retomarla) y la herramienta `riesgo` lo informa junto al nivel de los cambios actuales. Vale para la sesión en su carpeta: otra sesión, o la pestaña en otra carpeta, empieza de nuevo.

**La guarda del plan** (`lib/guarda-plan.ts`, en Pi): con el nivel fijado en irreversible, o en caro dentro de la rama de un propósito (el trabajo grande: su carpeta aparte en `worktrees\` o la rama `proposito-<id>` puesta en la misma carpeta), el siguiente cambio de archivos (escribir, editar o un comando que no solo lee ni solo comprueba) se frena hasta que una nota de estado en proceso de esa carpeta tenga el plan completo: en Intención, el pedido de la persona entre comillas, una línea que empieza con `Resumen:` y el objetivo; en Alcance, el fuera de alcance explícito; en Lista, las tareas, cada una con lo que prueba que está hecha. El agente recibe qué falta y dónde escribirlo. Escribir la nota misma, leer y correr comprobaciones siempre pasan. Como el nivel se conoce con el primer cambio, la guarda frena desde el segundo.

### Revisión del cambio exacto

* **Copia congelada:** la revisión se ata al guardado exacto; la aprobación se valida otra vez al subir, unir o cerrar, y un cambio posterior pide una revisión nueva. En Pi lo hace el recibo (`lib/recibo.ts`): cuando el verificador (`delegar` con motivo `verificar`) termina con veredicto "pass" o "pass with concerns" y su bloque RESULT en "done", el código guarda la foto exacta de la carpeta (el árbol de Git con lo guardado, lo sin guardar y lo nuevo, hecho con un índice aparte que no toca el de la persona; deja fuera las notas de estado de `.memoriam`, así anotar la evidencia después de la revisión no pide otra). Guardar en el equipo (`git commit`) no se frena. Con el nivel fijado en caro o irreversible, subir, unir, pedir la unión y cerrar el propósito sin rama (`proyectos` → estado culminado) necesitan un recibo de exactamente lo que hay; en lo irreversible, `git merge` se frena siempre porque unir lo decide la persona.
* **La seguridad crece cuando el trabajo sale:** cada revisión dice su `destino`. Con `local` (el trabajo sigue en el equipo) se mira primero el pedido y el uso, y de seguridad solo una clave expuesta, datos que se pierden o algo dañino al correrlo. Con `sale` (se sube, se une, se publica o se entrega) la revisión de seguridad completa es obligatoria. El recibo guarda ese destino: subir, y cualquier cierre de lo irreversible, no acepta el de una revisión local.
* **Si la carpeta cambió** después de la revisión, el agente recibe que hace falta una revisión nueva. Los guardados automáticos de nzc-shell (los puntos) no pasan por el recibo.
* **Verificador:** de contexto limpio; prueba lo construido como lo usaría la persona, lo compara con su pedido, revisa el código y deja que corrija quien lo hizo. **El código le pasa las palabras exactas de la persona** (`lib/equipo.ts`), no el resumen del autor: lo que el autor llame «a propósito» es una opinión y no descarta un hallazgo. El código suma a su encargo dónde está la nota de estado con el plan y desde qué guardado mirar los cambios (la base del nivel fijado), así el encargo apunta a la nota en vez de resumirla (`contextoDelEncargo` en `lib/hallazgos.ts`). Los hallazgos menores que causó el cambio y la persona notaría se corrigen en la misma ronda; los demás y lo que ya existía se le listan como pendientes. Para probar lo que halla, el verificador puede crear y correr scripts solo en una carpeta temporal propia de esa revisión, que se borra al terminar, y correr sin cambiarlos los que ya existan en la carpeta temporal del equipo (las pruebas que dejó quien construyó) y las comprobaciones del propio proyecto (`node verificacion/x.mjs`); el código saca la foto del proyecto antes y después, y si cambió algo la revisión no vale, no hay recibo y el agente se lo dice a la persona (`fotoDeLaRevision` y `proyectoCambiadoEnLaRevision` en `lib/hallazgos.ts`). La foto mira los archivos del proyecto (sin `.memoriam`) y el estado de Git: dónde está HEAD, las ramas y demás referencias, toda la configuración que Git lee, el índice (lo que el próximo guardado guardaría, con los indicadores `--assume-unchanged` y `--skip-worktree`, que sacan un archivo de los guardados), las operaciones a medias (`MERGE_HEAD`, `MERGE_MODE`, `MERGE_MSG`, `SQUASH_MSG`, `CHERRY_PICK_HEAD`, `REVERT_HEAD` y las carpetas `rebase-merge`, `rebase-apply` y `sequencer`; con `MERGE_HEAD`, el próximo guardado sale con dos padres), lo que cambia el próximo comando de Git (la carpeta `rr-cache`, que con solo existir activa rerere y aplica sus resoluciones en la próxima unión, `info/grafts`, `shallow`, `objects/info/alternates` e `info/sparse-checkout`), las exclusiones y los atributos locales y los hooks, así un script no puede guardar, cambiar de rama, dejar algo listo para el próximo guardado ni un hook que después corra en la sesión principal sin que se note; leer con `git status` o `git diff` no la cambia. Si una lectura de Git no termina (tiempo límite, tope de salida o no arranca), la foto lo marca y la revisión tampoco vale, con un aviso que dice qué no se leyó; una lectura que termina con error, como la de la rama con HEAD en un guardado suelto, cuenta como respuesta. Lo mismo si en una carpeta con Git no se pudo leer el árbol de trabajo; solo sin Git no hay foto. **Límite conocido:** no mira lo que Git ignora, lo que está fuera del proyecto (fuera de la configuración de Git y sus hooks) ni otros archivos internos de Git que no cambian el próximo guardado, como los de los submódulos, la búsqueda binaria (`BISECT_*`), `ORIG_HEAD` y `FETCH_HEAD`; un script que escribe ahí no invalida la revisión.
* **Lentes:** Riesgo (seguridad), Legibilidad, Confiabilidad (pruebas) y Resiliencia (fallas). El agente elige las que aplican y dice por qué.
* **Hallazgos:** en formato fijo validado por el código (`lib/hallazgos.ts`), con más de 80 % de certeza; cero hallazgos es un resultado válido. El verificador los escribe en un bloque `FINDINGS`, uno por renglón (`- H1 | file: … | line: … | severity: grave | proof: … | cause: …`, o `none`). El código comprueba que el archivo y la línea existen, que la gravedad es grave o minor y que la prueba y la causa no están vacías; un hallazgo mal armado no cuenta y vuelve al agente, y un informe sin el bloque queda "sin comprobar". **El veredicto lo calcula el código:** aprueba solo si no queda ningún hallazgo grave válido con prueba observable, y recién ahí se toma el recibo.
* **Qué se corrige:** lo grave que causó el cambio, todo junto en una sola ronda. Si el proyecto ya tiene pruebas, cada arreglo trae la suya (falla sin él y queda en la batería); si no tiene, no se piden. Lo que ya existía queda como pendiente, y lo dudoso lo decide la persona. **Un hallazgo grave sin prueba observable** (un comando, una salida, un test que falla, o los pasos con el valor o el mensaje que se vio) es una opinión: lo marca el código, no frena y lo decide la persona, sin otra llamada a un modelo.
* **Corrección acotada** (contada por el código): hasta dos rondas de corrección, cada una con su revisión de lo corregido, para llegar a un resultado bueno sin caer en un bucle; los arreglos, dentro de la mitad de las líneas del cambio original (y al menos 200), en sus mismos archivos y en los de prueba, medidos entre la foto de la primera pasada con hallazgos graves y la carpeta actual. Al tope, o con los arreglos fuera de eso, se frena la siguiente verificación y decide la persona; si pide seguir, la cuenta empieza otra vez con lo que quedó abierto. Una revisión que no termina se repite una sola vez. No hay tope de tiempo. Los hallazgos graves quedan en un registro de la sesión: la pasada siguiente recibe solo lo corregido y mira esos arreglos con sus pruebas, sin repasar todo el cambio. La revisión termina con una pasada sin hallazgos graves.
* **Evidencia:** la salida observable del sistema frente a la referencia acordada, producida por herramientas separadas de quien escribió el código. Si una herramienta falla, el resultado es "sin comprobar".
* **A pedido:** puestos de revisión, y un panel de tres refutadores cuando la persona lo pide.
* **Etapa visible:** explorando, implementando o revisando, en el indicador de trabajo y en AGENTES AHORA, con el nivel de riesgo fijado al lado. La decide el código por las herramientas del pedido en curso (`lib/etapa.ts`): cada pedido empieza explorando; escribir o editar pasa a implementando (leer después no lo devuelve); correr pruebas o revisores, o delegar con motivo `verificar`, pasa a revisando; y escribir de nuevo vuelve a implementando.

### Tres reglas de oro

1. Decidir cuánto puede salir mal antes de decidir cuánto proceso usar.
2. Escribir el acuerdo antes del código.
3. Cerrar solo lo que se vio funcionar.

Esta metodología llega al agente como instrucciones: los siete pasos de `config/odd/recordatorio.md`, con texto fijo, en Pi (`extensions/contexto.ts`) y en Claude Code fuera de nzc-shell (un hook al abrir, retomar, limpiar o compactar la sesión, que se suma a mano con `config/claude-code/activar-hook.mjs`). En Pi, el paso 5 lo guía además la skill `planear-proposito` ([docs/referencia.md](referencia.md#skills)), que el agente carga solo ante un trabajo grande y que termina diciendo lo que sigue; queda solo en Pi porque usa sus herramientas (`proyectos`, `riesgo`, `presentar_plan`) y se apoya en sus frenos. Se hace cumplir con el código de nzc-shell: el nivel de riesgo calculado en código, la guarda del plan, el freno al cerrar con tareas sin marcar, la revisión antes de cada guardado, la guardia, `delegar` y las pruebas de pantalla. Lo demás depende de que el modelo la siga, y se comprueba observando sesiones reales.

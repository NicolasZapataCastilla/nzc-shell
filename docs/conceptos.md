[← Volver al README](../README.md)

# Conceptos de la forma de trabajo

La forma de trabajo que está detrás de las herramientas, separada de las herramientas mismas. Las herramientas cambian; los principios quedan. Con este documento se puede reemplazar cualquier pieza (Pi, Memoriam o un proveedor de IA) sin perder el criterio, y aplicar el mismo criterio fuera de la programación (marketing, contabilidad u otras áreas).

* [El patrón que se repite](#el-patrón-que-se-repite)
* [Los conceptos, uno por uno](#los-conceptos-uno-por-uno)

## El patrón que se repite

Detrás de cada herramienta de nzc-shell hay el mismo razonamiento:

1. **Detectar una limitación real del modelo de IA.** Olvida al cerrar la sesión, se pierde en tareas largas, se revisa mal a sí mismo, improvisa sin proceso.
2. **Sacar la solución fuera del modelo**, a una estructura que no depende de que la IA "se acuerde" u "obedezca": una base de datos, un archivo de reglas, un comando, un paso obligatorio.
3. **Proporcionalidad.** Lo chico se resuelve directo; lo grande lleva registro y control. Ni burocracia para todo ni improvisación para lo importante.
4. **Evidencia antes que confianza.** Una tarea se cierra cuando hay prueba de que funciona, no cuando el agente dice que terminó.
5. **El humano decide lo irreversible.** Borrar, publicar, gastar o salir del proyecto pasa por una persona.
6. **Todo queda versionado y medible.** Cada paso se puede deshacer y cada consumo se puede ver.
7. **Pensar en los agentes como un equipo.** Roles claros, cada uno con su contexto y su responsabilidad, como en una empresa.

Este patrón es lo que se busca aprender y replicar en cualquier área.

## Los conceptos, uno por uno

Cada concepto se describe así: el problema, el principio, cómo lo resuelve hoy nzc-shell y cómo se traslada fuera del código.

### Agente propio, mínimo y extensible
* **Problema:** los agentes cerrados traen sus propias reglas y no se pueden adaptar a fondo.
* **Principio:** usar un motor de agente pequeño (el bucle que conversa con el modelo y usa herramientas) y construir encima todo lo propio.
* **Hoy:** Pi (`@earendil-works/pi-coding-agent`), en capas: proveedores (`pi-ai`), bucle y herramientas (`pi-agent-core`), interfaz (`pi-tui`) y la línea de comandos. nzc-shell es un paquete de Pi con extensiones, skills y configuración.
* **Fuera del código:** el mismo motor sirve para un agente de marketing o de contabilidad; cambian sus reglas, skills y herramientas, no el motor.

### Lanzador con carpeta propia y versión fija
* **Problema:** una actualización ajena puede romper nzc-shell, y dos configuraciones mezcladas chocan.
* **Principio:** abrir el agente con un paquete y una carpeta de configuración aislada, sobre una versión fija del motor.
* **Hoy:** el lanzador `nzc` abre Pi 1.5.0 con `PI_CODING_AGENT_DIR=%USERPROFILE%\.organizacion-agentica\agent`, sin tocar el Pi común, desde cualquier terminal o desde el perfil de Windows Terminal ([docs/terminal.md](terminal.md#el-comando-nzc)).
* **Fuera del código:** un lanzador por área (desarrollo, marketing, contabilidad), cada uno con su configuración.

### Proveedor de IA intercambiable
* **Problema:** depender de un solo proveedor expone a cortes, cambios de precio o de política.
* **Principio:** el modelo es una pieza reemplazable; la configuración, las reglas y la memoria no dependen de él.
* **Hoy:** Claude por la suscripción (con `pi-claude-bridge`), ChatGPT por la suya y DeepSeek por clave de API; se conectan con clics desde `/ayuda` → Modelos. Pi admite más proveedores ([docs/orquestacion.md](orquestacion.md#conectar-una-cuenta)).
* **Fuera del código:** cada área puede usar el modelo que mejor rinda por costo para su tarea.

### Memoria fuera de la sesión
* **Problema:** cada sesión del modelo tiene una ventana de contexto limitada y se pierde al cerrarse.
* **Principio:** guardar lo valioso (decisiones, hallazgos, errores corregidos, preferencias) en una base externa, y que el agente busque solo lo que necesita para la tarea.
* **Hoy:** Memoriam, con un motor en Go, SQLite y búsqueda de texto. Así guarda:
  * cada memoria tiene un **tipo** (decisión, arquitectura, error corregido, preferencia, configuración, patrón, hallazgo, política, resumen de sesión);
  * una **clave de tema** (`topic_key`) hace que una decisión que evoluciona se actualice en la misma memoria en vez de duplicarse;
  * evita duplicados exactos y borra de forma reversible;
  * marca una **fecha de revisión** según el tipo (configuración y preferencia, 3 meses; decisión, patrón y hallazgo, 6 meses; arquitectura, error corregido y política, 12 meses). Son avisos para revisar, no vencimientos.

  Además, Memoriam separa la memoria con una base por proyecto y suma la nota de estado de cada propósito y la wiki de cada proyecto ([docs/memoria.md](memoria.md)).
* **Fuera del código:** la memoria de marketing guarda qué campañas funcionaron; la de contabilidad, los criterios aplicados en cada cierre.

### Instrucciones por capas
* **Problema:** un archivo de reglas gigante gasta tokens en cada sesión y mezcla temas.
* **Principio:** reglas cortas y heredadas por niveles; cada nivel agrega solo lo suyo.
* **Hoy:** Pi carga `AGENTS.md` (o `CLAUDE.md`) de la carpeta del agente, de la carpeta del proyecto y de todas las carpetas superiores; nzc-shell agrega sus bloques fijos (como `<entorno>`, `<cambios_ajenos>`, `<comentarios>`, `<fuentes_externas>`, `<scripts>`, `<comprobar>` y `<odd>`) en cada turno.
* **Fuera del código:** reglas de toda la empresa, luego del área y luego del proyecto.

### Skills bajo demanda
* **Problema:** cargar todo el conocimiento en cada sesión desperdicia contexto.
* **Principio:** paquetes de instrucciones para una tarea concreta que el agente carga solo cuando la tarea aparece, con la especificación abierta Agent Skills (`SKILL.md`).
* **Hoy:** Pi las carga de la carpeta de nzc-shell y del proyecto; cada taller de un área trae las suyas.
* **Fuera del código:** una skill para el cierre mensual contable o para armar una campaña.

### Proceso proporcional al riesgo (ODD, Organic Driven Development)
* **Problema:** sin proceso, la IA improvisa; con proceso pesado para todo, se pierde tiempo.
* **Principio:** autorizar, explorar, resolver la incertidumbre, clasificar (chico o grande), registrar lo grande con su lista de tareas, implementar tarea por tarea (con pruebas primero cuando aplica) y cerrar con un reporte de lo verificado y lo pendiente.
* **Hoy:** cada propósito tiene su nota de estado (intención, alcance, lista, evidencia y siguiente paso) y la lista TAREAS muestra el avance.
* **Fuera del código:** igual para cualquier encargo: entender, preguntar lo que falta, medir su tamaño y cerrar con evidencia.

### Subagentes con roles y contexto limpio
* **Problema:** un solo agente que investiga, construye y se revisa a sí mismo acumula contexto y sesgo.
* **Principio:** separar roles, cada uno con su propio contexto: explorar, ejecutar y verificar. Se usan solo cuando la tarea lo justifica.
* **Hoy:** la herramienta `delegar` con los puestos explorador, trabajador y verificador, y sus admisiones en código ([docs/sesiones.md](sesiones.md)).
* **Fuera del código:** quien redacta no es quien aprueba.

### Revisión con evidencia
* **Problema:** el agente cree que terminó aunque haya fallas.
* **Principio:** una revisión independiente del cambio exacto, más estricta cuanto más riesgo tiene el trabajo.
* **Hoy:** el puesto verificador y las recetas de Playwright, que se corren sin IA ([docs/pruebas.md](pruebas.md)).
* **Fuera del código:** una segunda revisión ciega antes de enviar un estado financiero o publicar una pieza.

### Guardas y permisos
* **Problema:** un agente puede ejecutar algo destructivo o salir de su área.
* **Principio:** reglas que se ejecutan solas: preguntar antes de borrar o publicar; modos de permiso según la confianza.
* **Hoy:** la guardia, el candado de claves y los modos Normal, YOLO y Plan ([docs/modos-de-permiso.md](modos-de-permiso.md)).
* **Fuera del código:** ningún agente paga, publica ni envía nada afuera sin aprobación.

### Visibilidad del trabajo y del consumo
* **Problema:** sin ver qué hace el agente ni cuánto gasta, se pierde el control.
* **Principio:** paneles con agentes activos, cambios, tareas, contexto usado y consumo del cupo.
* **Hoy:** el panel izquierdo (MAIN con sus PROCESOS, PROYECTOS, GIT) y la barra (contexto, uso de las ventanas de la cuenta en uso, gasto equivalente y tokens).
* **Fuera del código:** un tablero por área con avance y costo.

### Pasos chicos y puntos de retorno
* **Problema:** un cambio grande que sale mal se lleva todo.
* **Principio:** avanzar en unidades pequeñas, cada una guardada; si algo se rompe, se vuelve al punto anterior.
* **Hoy:** un punto automático antes de cada pedido a la IA y ↶ Deshacer el último pedido ([docs/git-y-puntos.md](git-y-puntos.md)).
* **Fuera del código:** versiones de cada documento o entrega.

### Coordinación entre sesiones
* **Problema:** varias sesiones o áreas trabajando a la vez se pisan o se duplican.
* **Principio:** cada sesión publica de qué trata y las demás pueden consultarla.
* **Hoy:** la pestaña PROYECTOS, la herramienta `avance` y los pedidos entre sesiones ([docs/sesiones.md](sesiones.md)).
* **Fuera del código:** es la base de la organización agéntica: las áreas conectadas bajo una dirección.

[← Volver al README](../README.md)

# Visión

Para qué existe nzc-shell y cómo se ordenan sus entornos y proyectos. La forma de trabajo detrás de las herramientas está en [docs/conceptos.md](conceptos.md).

### Principios

* **Un ecosistema propio:** una metodología (ODD, [docs/metodologia.md](metodologia.md)), un arnés y las herramientas y modelos pertinentes, propios o de la comunidad.
* **Entornos replicables:** con ese ecosistema se arman entornos agénticos (talleres) para cualquier área, cambiando solo las piezas que cada una necesita.
* **Piezas modulares:** cada pieza es portable y reemplazable, se prueba antes de adoptarse y se cambia sin romper las demás.
* **El cauce.** Los modelos de IA son el caudal y nzc-shell es su cauce. La persona dice en el chat qué busca; nzc-shell ya trae la metodología, los pasos correctos, las restricciones y el ahorro de tokens, para que quien no programa obtenga un trabajo bien hecho.
* **La escalera de confianza.** El trabajo con agentes sube por peldaños: local y observando todo, después agentes que actúan solos ante una señal, y al final cambios que se integran solos y se revisan después. Se sube un peldaño solo cuando la verificación lo permite.
* **Verificación que cierra el bucle.** El agente comprueba su trabajo usándolo como lo usaría la persona: actúa, comprueba, se corrige con lo que falló y vuelve a intentar, con un tope de intentos. Eso asegura que el trabajo es correcto, aunque no necesariamente bueno. Las verificaciones que se usan a mano son las mismas que usará después un agente automático. Primero van recetas sin IA, y la IA entra solo para leer un fallo.
* **Base mínima y extras a elección.** Cada entorno arranca con lo básico; las herramientas, conexiones y skills extra se eligen desde un catálogo que dice dónde está cada una, y se suman solo cuando se van a usar. Lo que está cargado y no se usa ocupa contexto y confunde al modelo al elegir herramienta.
* **Reglas en capas.** Las skills y las reglas escritas son suaves: el agente puede olvidarlas y gastan tokens en cada sesión. Los hooks, las revisiones automáticas y la estructura son duros: se cumplen sí o sí y no gastan tokens. Nunca se depende solo de lo suave, y se diseña para que el camino más corto del agente sea el correcto.
* **Cambios pequeños, documentos vigentes.** Cada guardado hace una sola cosa. Los documentos y los comentarios describen solo lo vigente: para qué sirve cada pieza y por qué está así.
* **Trabajo en paralelo, sin esperas.** El taller acepta varias tareas encargadas a la vez. Cada grupo de agentes tiene su cola y la resuelve tarea por tarea, mientras otros grupos trabajan en segundo plano en otras actividades. Todo lo que no depende de lo que ya se está haciendo avanza al mismo tiempo.
* **Rigor proporcional y costo controlado.** Cada tarea estima su costo antes de empezar, tiene un tope de consumo y recibe tanto proceso como lo que está en juego.
* **Modelo y esfuerzo por rol.** Cada agente declara su modelo y su esfuerzo de razonamiento según lo que hace:
  * especificación y plan: modelo fuerte con esfuerzo alto;
  * revisión de seguridad y de cierre: modelo fuerte con esfuerzo alto;
  * pruebas e implementación por tarea: esfuerzo bajo o medio;
  * revisores por lente: esfuerzo bajo o un modelo pequeño;
  * correr pruebas, leer resultados y resumir: modelo pequeño.

  El revisor ideal es de otra familia de modelos, para no compartir los puntos ciegos de quien construyó.
* **Usar sin casarse.** Se usan las herramientas que ya existen y se construye solo lo que diferencia a nzc-shell o lo que no existe. Para cada herramienta: versión fija, contenido propio en formatos abiertos dentro de Git y una salida anotada en su documento de `docs/`. La dependencia real es el proveedor del modelo, por eso el taller nunca queda atado a uno solo.
* **Mecanismo estándar y contenido variable.** Cada pieza tiene un mecanismo que vale para cualquier entorno y un contenido que cambia por área. El mecanismo "toda tarea declara su riesgo y, si es alto, la revisa otro" es común; la lista de qué cuenta como riesgo alto es de cada área.
  * Núcleo común: protocolo de decisión, base de permisos, motor de memoria, motor de riesgo, medición de costo, lanzador y lo visual (colores, banner y sonidos).
  * Por entorno: skills, lista de riesgos, verificadores, conexiones, modelo por rol y reglas propias del área.
  * Una herramienta es solo el motor actual de una pieza; lo que guarda es del usuario y se exporta.
* **Orquestación: mecanismo en el arnés, puestos en el meta arnés.** El arnés trae la capacidad de delegar: lanzar un agente, pasarle el encargo, recibir su informe, ponerle límites y elegir con qué modelo trabaja. El meta arnés trae los puestos de cada área (qué puestos hay, sus skills, qué modelo ocupa cada uno y quién aprueba), como configuración.
* **Conocimiento como mejora continua.** nzc-shell aprende de cómo se trabaja y se queda siempre con la forma más actualizada:
  1. **Detectar:** señales de falla durante el trabajo (correcciones de la persona, bloqueos de la guardia, errores, retrabajos, pruebas que fallan y casos no previstos), mirando cómo trabajó el agente y no solo lo que entregó.
  2. **Proponer:** el agente anota la lección o la mejora en un diario, sin cambiar nada todavía.
  3. **Aprobar:** la persona responsable del área decide, una por una.
  4. **Adoptar:** la mejora pasa a donde rige: una regla, una skill, un puesto o una conexión. Se elige el destino más duro posible: primero eliminar el problema; si no, una revisión automática (hook, lint o prueba); y recién si no se puede, una regla o una skill.
  5. **Reemplazar:** lo superado se borra de lo vigente y nunca le gana a lo nuevo.
  6. **Revisar:** limpieza periódica de reglas y skills que se acumulan, se contradicen, quedan desactualizadas, nadie usa o quedaron largas.
* **Skills portables.** Las skills se escriben con la especificación abierta Agent Skills (`SKILL.md` con sus scripts, referencias y recursos; https://agentskills.io/specification), que Pi implementa. Las skills críticas se evalúan cuando cambian: subagentes de un modelo barato las ponen a prueba con una rúbrica, un juez de otra familia de modelos califica y hay un tope de vueltas.

### Mapa de entornos y proyectos

Un entorno agéntico se define una sola vez y se invoca en la carpeta donde se necesite: se instala una vez y trabaja en la carpeta donde se abre. Las definiciones no se copian dentro de cada proyecto.

```
<disco>\
├─ Entornos\                    las definiciones: un entorno por área
├─ <espacio de proyectos>\      el trabajo de cada proyecto
│  └─ AA_MM_Nxx Nombre\         sin Git; el código no se repite entre espacios
│     ├─ 0_Memoria\             memoria con su Git: wiki, bandeja, fuentes y la base
│     ├─ 1 <parte>\             cada parte numerada con su propio Git
│     │  └─ worktrees\          las ramas de los propósitos en paralelo
│     └─ ...                    las demás partes del catálogo
└─ <otro espacio>\              más proyectos, de la misma forma
```

Cada espacio de trabajo puede ir en el disco que elija cada equipo ([docs/portabilidad.md](portabilidad.md)); el detalle de las partes y los propósitos está en [docs/proyectos-y-propositos.md](proyectos-y-propositos.md).

* **Invocar:** nzc-shell se abre dentro de la parte del proyecto; carga sus reglas, skills y agentes desde su definición y toma de la carpeta del proyecto su información y su memoria. Cada proyecto anota qué versión de nzc-shell usa, para que una mejora no le cambie las reglas a mitad de camino.
* **Comunicación:** los entornos no conversan entre sí; se pasan documentos acordados en `0_Memoria`.
* **Agregar o quitar un entorno:** agregar es abrirlo en una parte nueva del proyecto; quitar es dejar de invocarlo y archivar, entregar o eliminar su carpeta. Los demás no se enteran, porque solo dependen de `0 Común`.
* **Lecciones:** lo que se aprende con un proyecto vuelve a la definición de nzc-shell como lección general, sin datos del proyecto.

**Reglas de convivencia:**
1. Cada entorno escribe solo en su parte; en `0_Memoria` escribe solo el dueño de cada documento y todos leen.
2. Pi y Claude Code también leen las instrucciones de las carpetas superiores: en la carpeta del proyecto va solo lo común a todos sus entornos, nunca reglas de uno solo.
3. La memoria va una por proyecto, con candado físico entre proyectos ([docs/memoria.md](memoria.md)).

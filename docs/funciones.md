[← Volver al README](../README.md)

# Todo lo que puedes hacer

La lista completa, por tema. Cada punto lleva al documento que lo explica.

* [Empezar sin perderte](#empezar-sin-perderte)
* [Ordenar tu trabajo](#ordenar-tu-trabajo)
* [Trabajar con la IA, con evidencia](#trabajar-con-la-ia-con-evidencia)
* [Guardar y volver atrás](#guardar-y-volver-atrás)
* [Una memoria a pedido](#una-memoria-a-pedido)
* [Tú tienes el control](#tú-tienes-el-control)
* [Cuidar tu gasto](#cuidar-tu-gasto)
* [Ver y ampliar](#ver-y-ampliar)

## Empezar sin perderte

* **La primera vez, sin IA:** una ventana te deja conectar tus cuentas, decir cuánto quieres gastar (Ahorro, Equilibrado o Sin límite) y elegir el modelo de cada nivel: alto (decide y hace el trabajo), medio (revisa) y bajo (ayuda). La sugerencia viene con su motivo, y nada queda elegido sin tu clic. [Más](orquestacion.md#configuración-inicial)
* **Un recorrido por la pantalla:** catorce tarjetas, cada una junto a la zona de la que habla, la primera vez que lo abres y cuando quieras volver a verlo. [Más](recorrido.md)
* **Un manual práctico:** ocho guías, una por tema, de lo más simple a lo más completo. Cada paso dice dónde hacer clic y qué verás, y cada guía cierra con un reto. Se abre desde /ayuda → Ayuda → Manual. [Más](manual/01-entrar-y-ubicarte.md)
* **A tu medida:** si eres nuevo, el agente te explica en una frase lo que implica cada paso que te afecta y te sugiere el siguiente. [Más](memoria.md#la-pestaña-memoria)
* **Todo con clics:** al escribir "/" solo ves /ayuda, /btw y /mcps; lo demás está en menús y botones. El comando `nzc` abre nzc-shell desde cualquier terminal, en la carpeta donde estás. [Comandos](comandos.md) · [nzc](terminal.md#el-comando-nzc)

## Ordenar tu trabajo

* **Tres columnas:** tus carpetas y lo que pasa a la izquierda, el visor al medio (con colores también al editar) y la conversación a la derecha, con su barra de modelo, modo, memoria y uso. [Más](espacio-de-trabajo.md)
* **Proyectos y propósitos:** monolítico, de un solo trabajo (la carpeta abierta es el proyecto), o modular, con partes que se unen, cada una con su Git; la carpeta Proyectos los ordena en `Monolítico` y `Modular`, y un monolítico que crece pasa a modular con un clic, con su memoria; la memoria y la wiki van en `0_Memoria`. Lo grande lleva propósito, con su nota de estado para retomarlo si se corta. [Más](proyectos-y-propositos.md)
* **Traer, mover o copiar un proyecto** sin perder su historial de chats, sus ramas ni su lugar en la lista. [Más](proyectos-y-propositos.md#mover-o-copiar-un-proyecto)
* **Tiempo y tokens por proyecto:** /ayuda → Estadísticas suma todas sus partes y ramas. [Más](espacio-de-trabajo.md)

## Trabajar con la IA, con evidencia

* **El plan se entiende antes de empezar:** todo plan grande trae un resumen de hasta tres oraciones que puedes contarle a otra persona: qué cambia, qué queda igual y cómo sabrás que funcionó. [Más](metodologia.md)
* **Cada cambio con su nivel de riesgo:** la revisión se ata a una copia congelada del cambio; lo de riesgo bajo pasa en silencio, y lo irreversible recibe cuatro lentes y tu decisión. [Más](metodologia.md#revisión-del-cambio-exacto)
* **Ayudantes en paralelo:** comparten un tablero de tareas; en AGENTES AHORA ves qué hace cada uno y lo que gasta, y detienes uno con un clic. [Más](sesiones.md#subagentes)
* **Siempre sabes qué modelo trabaja:** cada encargo dice con qué modelo y esfuerzo corre, y la pestaña ORQUESTACIÓN reparte tres niveles entre tus cuentas con un clic (Alto decide y hace el trabajo, Medio revisa y Bajo ayuda), y los respaldos se ponen solos para que trabaje más la suscripción con la que no conversas. [Más](orquestacion.md#la-pestaña-orquestación)
* **Tus sesiones y propósitos, por proyecto:** la pestaña PROYECTOS muestra las sesiones que esperan tu respuesta y los propósitos abiertos de cada proyecto, y abre una sesión nueva en cualquiera de ellos. [Más](sesiones.md#la-pestaña-proyectos)

## Guardar y volver atrás

* **💾 Guardar** con el nombre que propone la IA, un punto automático antes de cada pedido y **↶ Deshacer**, que vuelve los archivos y la conversación. [Más](git-y-puntos.md)
* **Código revisado antes de guardar:** un guardado con errores de tipos o de lint no se hace y muestra el archivo y la línea, sin gastar tokens. [Más](git-y-puntos.md#revisión-del-código-antes-de-guardar)
* **Versiones en paralelo:** otra pestaña avanza un tema en su propia copia del proyecto mientras tú sigues; ves qué cambió y lo unes o lo descartas con un clic. [Más](manual/06-versiones-paralelas.md)

## Una memoria a pedido

* **Guarda cuando se lo pides** ("guarda…", "actualiza…", "borra…"); lo dicho al pasar no se guarda, y si algo vale la pena, la IA te pregunta con un clic si lo guarda. Cada cosa va donde sirve: las decisiones a la memoria, una forma de trabajar a las reglas o a una skill, y el trabajo de ahora a la nota del propósito. [Más](memoria.md)
* **La pestaña MEMORIA:** lo que nzc-shell recuerda del proyecto, en palabras y por tipo. Cada recuerdo se abre, se corrige con vuelta a la versión anterior o se olvida. [Más](memoria.md#la-pestaña-memoria)
* **Memoriam**, una memoria por proyecto, en tu computadora. [Más](memoria.md)

## Tú tienes el control

* **Modos Normal, ⚡ YOLO y 📋 Plan:** Normal pregunta antes de lo delicado, YOLO deja de preguntar lo que se puede deshacer y Plan solo investiga hasta que apruebas; el modo se recuerda. Las acciones graves siempre piden confirmación y las destructivas se bloquean. [Más](modos-de-permiso.md)
* **La guardia de comandos** lee lo que el agente va a correr en bash, PowerShell o cmd antes de correrlo. [Más](modos-de-permiso.md)
* **Tus claves, cerradas:** el agente no abre los archivos de claves que reconoce, y una clave pegada en el chat se oculta antes de llegar a la IA. [Más](conexiones.md)
* **Fuera del proyecto, un clic:** crear o editar un archivo fuera de la carpeta del proyecto lo pide, también en YOLO. [Más](modos-de-permiso.md)
* **Una carpeta ajena carga su configuración, su código y sus skills solo si confías.** [Más](modos-de-permiso.md#confianza-en-una-carpeta)
* **Conexiones MCP apagadas al abrir:** se prenden con un clic en `/mcps`, y su confirmación muestra todo lo que va a correr. [Más](conexiones.md)
* **Lo que llega de afuera no da órdenes:** una página, un archivo o el resultado de una herramienta son datos para el agente; si traen órdenes escondidas, no las sigue y te avisa. [Más](sesiones.md#lo-que-el-agente-sabe-de-nzc-shell)

## Cuidar tu gasto

* **A la IA le llega solo lo que cada tarea necesita:** cada sesión declara las herramientas de su lugar, los ayudantes arrancan con 3 a 6 mil tokens en vez de 27 mil, y nzc-shell estima sin gastar tokens cuánto recibe el modelo. [Más](referencia.md#herramientas-por-lugar)
* **Aviso antes del tope:** avisa antes del límite de cada ventana de uso y, en el tope, pone en pausa lo automático y pide confirmación antes de cada pedido. Lee el uso de Claude y de ChatGPT, y el saldo de DeepSeek. [Más](referencia.md#tope-del-cupo)
* **Medición base de cada modelo:** una tarea fija y corta, calificada por el código, que dice antes cuánto puede gastar. [Más](orquestacion.md#medición-base-hoy)
* **Formato abierto:** cada proyecto usa `AGENTS.md`, que leen Pi y Claude Code. Probado con tres proveedores: la suscripción de Claude, la de ChatGPT y DeepSeek por clave de API, cada uno con su consumo en la barra. Los modelos locales, que Pi también admite, quedan por probar. [Más](referencia.md#archivos-de-instrucciones)

## Ver y ampliar

* **PROCESOS, en MAIN:** lo que la IA deja corriendo, con su puerto (la sección aparece solo mientras algo corre); se abre en Chrome o se detiene con un clic. [Más](procesos.md)
* **Pruebas con Playwright:** recetas que revisan solas que una página funcione, sin gastar IA. [Más](pruebas.md)
* **Navegador y web:** la IA mira páginas en un Chrome propio, busca y lee en internet, y consulta la documentación al día de las librerías. [Más](navegador-y-web.md)
* **Conexiones:** cada herramienta externa registrada sin claves y activa solo en su proyecto. [Más](conexiones.md)
* **Aprende de sus errores:** cuando la corriges, anota qué falló y lo tiene en cuenta desde la próxima sesión; si se repite, te propone volverlo una skill o un hook. [Más](memoria.md#errores-aprendidos)
* **Tus skills y hooks, en 🧩 Skills y hooks (MAIN):** pídele a la IA una skill o una regla que se cumpla siempre; las escribe, las prueba y las guarda en tu carpeta. Ahí mismo las lees, las mejoras con su versión anterior guardada, las apagas o las quitas, y te avisa cuál conviene revisar. Lo que escribió otra persona entra por **＋ Traer de fuera**: se revisa, te dice qué hace y espera tu clic. [Skills](referencia.md#skills) · [Traer de fuera](referencia.md#traer-de-fuera-con-seguridad) · [Hooks](referencia.md#hooks)
* **Tu propio arnés, en Perfiles:** junta skills, hooks, conexiones e instrucciones para un oficio, préndelo solo donde sirve y llévalo a otro equipo ([perfiles](referencia.md#perfiles)).
* **Voz y sonidos:** dicta con Ctrl + Espacio, sin internet, y escucha un sonido distinto para cada aviso. [Dictado](dictado.md) · [Sonidos](sonidos.md)
* **Terminal propia** con tema TokyoNight y JetBrains Mono, y **herdr** (en prueba) para varios agentes en una ventana. [Terminal](terminal.md) · [herdr](herdr.md)

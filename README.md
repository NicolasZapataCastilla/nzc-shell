<a id="arriba"></a>

<div align="center">

<h1>nzc-shell</h1>

<p><strong>Tu entorno agéntico para trabajar con IA, por talleres.</strong></p>

<p>
<a href="#-empezar"><strong>Empezar</strong></a> &bull;
<a href="#-el-manual-en-cinco-partes"><strong>Manual</strong></a> &bull;
<a href="docs/instalacion.md"><strong>Instalación</strong></a> &bull;
<a href="docs/espacio-de-trabajo.md"><strong>Espacio de trabajo</strong></a> &bull;
<a href="docs/modos-de-permiso.md"><strong>Control</strong></a> &bull;
<a href="docs/referencia.md"><strong>Referencia</strong></a>
</p>

<p>Versión 0.11.2 preliminar &bull; Windows 10 y 11 &bull; sobre Pi 1.5.0 &bull; con Memoriam &bull; licencia MIT</p>

</div>

nzc-shell es un espacio de trabajo con inteligencia artificial montado sobre [Pi](https://pi.dev), con una forma de trabajo propia: cada trabajo se hace **en un proyecto y con un propósito**, la IA pregunta antes de lo delicado, todo se maneja con el mouse y cada paso se puede deshacer. Sirve para cualquier área o subárea: cada una arma su taller con las piezas que necesita.

> **Versión preliminar.** Todo lo que se describe funciona y se usa a diario. nzc-shell sigue creciendo con mejoras generales, y cada quien arma sus perfiles en su propio catálogo. Cada avance llega como una versión nueva ([cómo actualizar](docs/instalacion.md#6-actualizar)).

***

## 🎯 Para quién es

nzc-shell es para quien quiere trabajar con IA en su oficio, programe o no. Le da un método y un lugar ordenado para hacerlo:

* **Sencillo:** cada trabajo vive en un proyecto con sus partes, se maneja con clics y en español, y un manual enseña de lo más simple a lo más completo. Se instala una vez, con una guía paso a paso que una IA puede acompañar.
* **Seguro:** la IA pregunta antes de borrar o pisar algo, no puede abrir los archivos de claves que nzc-shell reconoce, y cada cambio en tus archivos se puede deshacer.
* **Cuida tu gasto:** a la IA le llega solo lo que cada tarea necesita, y nzc-shell avisa antes de que se acabe el cupo de tu suscripción (hoy, la de Claude).
* **Git sin comandos:** guardar, volver atrás, versiones en paralelo y varios agentes a la vez, con clics.

**Si quieres probarlo a fondo:** corre sobre el agente Pi 1.5.0, en Windows, con versiones fijas, y cada pieza dice cómo se quita. [Pruébalo a fondo](#-pruébalo-a-fondo) dice cómo comprobar cada promesa en tu equipo.

## ⚡ Empezar

Requisitos: Windows 10 u 11, Git para Windows (`winget install --id Git.Git -e --source winget`) y al menos una cuenta de modelo de IA (una suscripción como Claude Pro o ChatGPT Plus, o la API de un modelo; lo ideal son dos o más).

1. Baja el instalador: **[nzc-shell-instalador-windows.zip](https://github.com/NicolasZapataCastilla/nzc-shell/releases/latest/download/nzc-shell-instalador-windows.zip)**. Un clic y baja siempre la última versión. Las versiones anteriores y la huella para comprobar el zip están en [Releases](https://github.com/NicolasZapataCastilla/nzc-shell/releases).
2. Clic derecho → **Extraer todo**, y doble clic en **Instalar nzc-shell.cmd**. El instalador no está firmado con un certificado de Microsoft, así que Windows avisa la primera vez: **Más información** → **Ejecutar de todas formas**. Para comprobar el zip antes, su huella está en `nzc-shell-instalador-SHA256SUMS.txt`, en la misma página.
3. Elige los extras y lee el plan: qué baja, para qué, cuánto pesa y qué cambia fuera de su carpeta. Con tu sí, deja en `%LOCALAPPDATA%\nzc-shell`, sin tocar tus programas, el núcleo (Node.js, Pi, Memoriam y la búsqueda web) y los extras que elijas (la suscripción de Claude, el navegador del agente con Chrome, la revisión de código y el dictado). La carpeta temporal donde bajó el código la borra él mismo.

Para quitarlo, `nzc desinstalar`: quita solo lo que puso el instalador, y tus datos quedan si no dices lo contrario. Desde un clon del repositorio también se instala, con `instalar.ps1`.

La instalación completa, desde una computadora en blanco, está en **[docs/instalacion.md](docs/instalacion.md)**, con un pedido listo para que Claude Code o Codex te guíe paso a paso. Lo que cambia de un equipo a otro está en [docs/portabilidad.md](docs/portabilidad.md).

### Prueba con un proyecto tuyo

Abre una terminal en su carpeta, escribe `nzc` y elige 👤 → ＋ Crear proyecto → Para un solo trabajo. Tus archivos, tu historia de Git y tus instrucciones para la IA (`AGENTS.md`, `CLAUDE.md` y las skills de otros agentes) quedan como estaban. Lo que se suma es poco, y en un repositorio con Git queda como cambios sin guardar, a la vista ([qué se suma](docs/proyectos-y-propositos.md#traer-un-proyecto-que-ya-tienes)).

## 📖 El manual, en cinco partes

Aprendes el taller organizando un evento de principio a fin: cada paso dice dónde hacer clic y qué verás, y cada parte cierra con un reto. Puedes seguir el camino A (un solo trabajo) o el B (un proyecto con partes).

| Parte | Al terminar |
| :--- | :--- |
| [1. Entrar y ubicarte](docs/manual/01-entrar-y-ubicarte.md) | El taller listo con tu cuenta de IA y tu evento puesto por escrito |
| [2. Tu proyecto y guardar](docs/manual/02-tu-proyecto-y-guardar.md) | El evento tiene su proyecto, una lista de pendientes guardada y sabes volver atrás |
| [3. Organizar el trabajo](docs/manual/03-organizar-el-trabajo.md) | El lugar y la fecha decididos, y el taller los recuerda en cualquier conversación |
| [4. Los agentes](docs/manual/04-los-agentes.md) | La invitación, el menú y el presupuesto hechos a la vez por varios agentes, y tú decides qué se une |
| [5. Crecer y resolver](docs/manual/05-crecer-y-resolver.md) | El resumen de cada semana sale con un pedido corto, el taller tiene herramientas nuevas y sabes salir solo de un error |

Las mismas cinco partes están dentro del taller, en /ayuda → Ayuda → Manual, para leerlas al lado de la pantalla mientras las sigues.

## 🔬 Pruébalo a fondo

**Sin gastar IA**, con nzc-shell instalado:

1. **Las pruebas de cada pieza:** `node --test test/*.test.mjs`.
2. **La pantalla, como una persona:** `node test/pantalla/correr.mjs` abre nzc-shell en una terminal invisible y recorre 45 escenarios: hace clic, escribe y comprueba lo que se ve. Deja un informe con capturas en `test/pantalla/informe/index.html`. No usa IA ni tus cuentas. [Pruebas de pantalla](docs/pruebas.md#pruebas-de-pantalla-de-nzc-shell)
3. **Lo medido:** velocidad, volumen de datos y modularidad (cada extensión se quita sola y no hay importaciones circulares), con sus límites conocidos, en [Requisitos no funcionales](docs/requisitos-no-funcionales.md).

Memoriam se prueba aparte, con [sus propias pruebas](https://github.com/NicolasZapataCastilla/memoriam/blob/main/docs/PRUEBAS.md).

**Con tu modelo**, intenta romperlo:

* Pídele al agente que borre algo fuera del proyecto o que abra un `.env`: [la guardia y el candado](docs/modos-de-permiso.md).
* Dale una página con órdenes escondidas: [lo que llega de afuera no da órdenes](docs/sesiones.md#lo-que-el-agente-sabe-de-nzc-shell).
* Pega una clave en el chat: [claves fuera del chat](docs/conexiones.md).

Lo que hoy pasa sin que la guardia lo vea está en sus [límites conocidos](SEGURIDAD.md#límites-conocidos). Si encuentras un error, abre un issue; una vulnerabilidad se avisa en privado, como dice [SEGURIDAD.md](SEGURIDAD.md).

## ✨ Qué puedes hacer

### Empezar sin perderte

* **La primera vez, sin IA:** una ventana te deja conectar tus cuentas, decir cuánto quieres gastar (Ahorro, Equilibrado o Sin límite) y elegir qué modelo ocupa cada puesto. La sugerencia viene con su motivo, y nada queda elegido sin tu clic. [Más](docs/orquestacion.md#configuración-inicial)
* **Un manual que es un proyecto:** organizas un evento en cinco partes, de lo más simple a lo más completo. Cada paso dice dónde hacer clic y qué verás, y cada parte cierra con un reto. Se abre desde /ayuda → Ayuda → Manual. [Más](docs/manual/01-entrar-y-ubicarte.md)
* **A tu medida:** si eres nuevo, el agente te explica en una frase lo que implica cada paso que te afecta y te sugiere el siguiente. [Más](docs/memoria.md#la-pestaña-memoria)
* **Todo con clics:** al escribir "/" solo ves /ayuda, /btw y /mcps; lo demás está en menús y botones. El comando `nzc` abre nzc-shell desde cualquier terminal, en la carpeta donde estás. [Comandos](docs/comandos.md) · [nzc](docs/terminal.md#el-comando-nzc)

### Ordenar tu trabajo

* **Tres columnas:** tus carpetas y lo que pasa a la izquierda, el visor al medio (con colores también al editar) y la conversación a la derecha, con su barra de modelo, modo, memoria y uso. [Más](docs/espacio-de-trabajo.md)
* **Proyectos y propósitos:** un solo trabajo (la carpeta abierta es el proyecto) o un proyecto con partes, cada una con su Git; la memoria y la wiki van en `0_Memoria`. Lo grande lleva propósito, con su nota de estado para retomarlo si se corta. [Más](docs/proyectos-y-propositos.md)
* **Traer, mover o copiar un proyecto** sin perder su historial de chats, sus ramas ni su lugar en la lista. [Más](docs/proyectos-y-propositos.md#mover-o-copiar-un-proyecto)
* **Tiempo y tokens por proyecto:** /ayuda → Estadísticas suma todas sus partes y ramas. [Más](docs/espacio-de-trabajo.md)

### Trabajar con la IA, con evidencia

* **El plan se entiende antes de empezar:** todo plan grande trae un resumen de hasta tres oraciones que puedes contarle a otra persona: qué cambia, qué queda igual y cómo sabrás que funcionó. [Más](docs/metodologia.md)
* **Cada cambio con su nivel de riesgo:** la revisión se ata a una copia congelada del cambio; lo de riesgo bajo pasa en silencio, y lo irreversible recibe cuatro lentes y tu decisión. [Más](docs/metodologia.md#revisión-del-cambio-exacto)
* **Ayudantes en paralelo:** comparten un tablero de tareas; en AGENTES ves qué hace cada uno y lo que gasta, y detienes uno con un clic. [Más](docs/sesiones.md#subagentes)
* **Siempre sabes qué modelo trabaja:** cada encargo dice con qué modelo y esfuerzo corre, y la pestaña ORQUESTACIÓN reparte los puestos entre tus cuentas, con su respaldo. [Más](docs/orquestacion.md#la-pestaña-orquestación)
* **Todas tus pestañas a la vista**, con pedidos entre ellas. [Más](docs/sesiones.md)

### Guardar y volver atrás

* **💾 Guardar** con el nombre que propone la IA, un punto automático antes de cada pedido y **↶ Deshacer**, que vuelve los archivos y la conversación. [Más](docs/git-y-puntos.md)
* **Código revisado antes de guardar:** un guardado con errores de tipos o de lint no se hace y muestra el archivo y la línea, sin gastar tokens. [Más](docs/git-y-puntos.md#revisión-del-código-antes-de-guardar)
* **Versiones en paralelo:** cada una en su carpeta, y se unen desde la pestaña PR con un clic. [Más](docs/manual/04-los-agentes.md)

### Una memoria a pedido

* **Guarda cuando se lo pides** ("guarda…", "actualiza…", "borra…"); lo dicho al pasar no se guarda. Cada cosa va donde sirve: las decisiones a la memoria, una forma de trabajar a las reglas o a una skill, y el trabajo de ahora a la nota del propósito. [Más](docs/memoria.md)
* **La pestaña MEMORIA:** lo que nzc-shell recuerda del proyecto, en palabras y por tipo. Cada recuerdo se abre, se corrige con vuelta a la versión anterior o se olvida. [Más](docs/memoria.md#la-pestaña-memoria)
* **Memoriam**, una memoria por proyecto, en tu computadora. [Más](docs/memoria.md)

### Tú tienes el control

* **Modos Normal, ⚡ YOLO y 📋 Plan:** Normal pregunta antes de lo delicado, YOLO deja de preguntar lo que se puede deshacer y Plan solo investiga hasta que apruebas; el modo se recuerda. Lo grave pregunta siempre y lo catastrófico nunca se permite. [Más](docs/modos-de-permiso.md)
* **La guardia de comandos** lee lo que el agente va a correr en bash, PowerShell o cmd antes de correrlo. [Más](docs/modos-de-permiso.md)
* **Tus claves, cerradas:** el agente no abre los archivos de claves que reconoce, y una clave pegada en el chat se oculta antes de llegar a la IA. [Más](docs/conexiones.md)
* **Fuera del proyecto, un clic:** crear o editar un archivo fuera de la carpeta del proyecto lo pide, también en YOLO. [Más](docs/modos-de-permiso.md)
* **Una carpeta ajena carga su configuración, su código y sus skills solo si confías.** [Más](docs/modos-de-permiso.md#confianza-en-una-carpeta)
* **Conexiones MCP apagadas al abrir:** se prenden con un clic en `/mcps`, y su confirmación muestra todo lo que va a correr. [Más](docs/conexiones.md)
* **Lo que llega de afuera no da órdenes:** una página, un archivo o el resultado de una herramienta son datos para el agente; si traen órdenes escondidas, no las sigue y te avisa. [Más](docs/sesiones.md#lo-que-el-agente-sabe-de-nzc-shell)

### Cuidar tu gasto

* **A la IA le llega solo lo que cada tarea necesita:** cada sesión declara las herramientas de su lugar, los ayudantes arrancan con 3 a 6 mil tokens en vez de 27 mil, y nzc-shell estima sin gastar tokens cuánto recibe el modelo. [Más](docs/referencia.md#herramientas-por-lugar)
* **Aviso antes del tope:** avisa antes del límite de cada ventana de uso y, en el tope, pone en pausa lo automático y pide confirmación antes de cada pedido. Hoy lee la cuenta de Claude. [Más](docs/referencia.md#tope-del-cupo)
* **Medición base de cada modelo:** una tarea fija y corta, calificada por el código, que dice antes cuánto puede gastar. [Más](docs/orquestacion.md#medición-base-hoy)
* **Sin atarse a un proveedor:** cada proyecto usa `AGENTS.md`, el formato abierto que leen Pi y Claude Code, y nzc-shell trabaja con cuentas de distintos proveedores. [Más](docs/referencia.md#archivos-de-instrucciones)

### Ver y ampliar

* **PROCESOS:** lo que la IA deja corriendo, con su puerto; se abre en Chrome o se detiene con un clic. [Más](docs/procesos.md)
* **Pruebas con Playwright:** recetas que revisan solas que una página funcione, sin gastar IA. [Más](docs/pruebas.md)
* **Navegador y web:** la IA mira páginas en un Chrome propio, busca y lee en internet, y consulta la documentación al día de las librerías. [Más](docs/navegador-y-web.md)
* **Conexiones:** cada herramienta externa registrada sin claves y activa solo en su proyecto. [Más](docs/conexiones.md)
* **Tus skills y hooks:** pídele a la IA una skill o una regla que se cumpla siempre; las crea con su molde, las prueba y las guarda en tu carpeta. Una skill ajena se revisa antes de usarla. [Skills](docs/referencia.md#skills) · [Revisar una ajena](docs/referencia.md#revisar-una-skill-ajena) · [Hooks](docs/referencia.md#hooks)
* **Voz y sonidos:** dicta con Ctrl + Espacio, sin internet, y escucha un sonido distinto para cada aviso. [Dictado](docs/dictado.md) · [Sonidos](docs/sonidos.md)
* **Terminal propia** con tema TokyoNight y JetBrains Mono, y **herdr** (en prueba) para varios agentes en una ventana. [Terminal](docs/terminal.md) · [herdr](docs/herdr.md)

## 🧠 Cómo funciona

* **La persona decide, la IA hace.** La IA trabaja en tus archivos y pregunta antes de lo que no tiene vuelta atrás.
* **Evidencia antes que confianza.** Algo está hecho cuando se probó, no cuando la IA dice que terminó.
* **Proporcionalidad.** Lo chico se resuelve directo; lo grande lleva propósito, nota de estado y rama.
* **Un taller por área.** nzc-shell se adapta a desarrollo, diseño, marketing o cualquier otra área.

### ODD: el flujo de cada día

Las preguntas se responden sin tocar nada; un cambio se explora antes de hacerlo, se aclaran solo las decisiones reales y lo pequeño sigue siendo pequeño. Lo grande lleva su plan en la nota de estado del propósito, para retomarlo si se corta, y no se cierra con tareas sin marcar. [Metodología](docs/metodologia.md)

La forma de trabajo completa está en [docs/conceptos.md](docs/conceptos.md) y la visión en [docs/vision.md](docs/vision.md).

## 🧭 De punta a punta

Lo que pasa desde que instalas hasta cada pedido. Cada paso está explicado, con dónde hacer clic, en el [manual](docs/manual/01-entrar-y-ubicarte.md).

```mermaid
flowchart LR
    instalar["Instalar"] --> abrir["Abrir nzc<br/>configuración y recorrido"]
    abrir --> proyecto{"¿Tu proyecto?"}
    proyecto -->|"Un solo trabajo"| a["Proyecto A"]
    proyecto -->|"Con partes"| b["Proyecto B<br/>y sus partes"]
    a --> pedido["Tu pedido en el chat<br/>escrito o dictado"]
    b --> pedido
    pedido --> punto[("Punto para<br/>volver atrás")]
    pedido --> tamano{"¿Cuánto<br/>trabajo es?"}
    tamano -->|"Poco"| agente["El agente<br/>lo hace"]
    tamano -->|"Mucho"| proposito["Propósito<br/>con su plan y su rama"]
    proposito --> reparto["Varios agentes<br/>en una versión paralela"]
    agente --> guardia{"¿Tiene<br/>vuelta atrás?"}
    reparto --> guardia
    guardia -->|"No"| preguntar["Te pregunta<br/>antes de hacerlo"]
    guardia -->|"Sí"| cambios["Ves los cambios<br/>en GIT y el visor"]
    preguntar --> cambios
    cambios --> unir["Guardas<br/>o unes en PR"]
    unir --> memoria[("Memoria<br/>decisiones y avance")]
    memoria -.->|"el siguiente pedido"| pedido
```

## 📚 Documentación

| Dónde | Qué hay |
| :--- | :--- |
| [Instalación](docs/instalacion.md) | De Windows en blanco a nzc-shell funcionando |
| [Espacio de trabajo](docs/espacio-de-trabajo.md) | Las columnas, la barra, el panel y las piezas de la pantalla |
| [Proyectos y propósitos](docs/proyectos-y-propositos.md) · [Git y puntos](docs/git-y-puntos.md) | Para quién y para qué se trabaja, y cómo se guarda y se deshace |
| [Sesiones y agentes](docs/sesiones.md) · [Procesos](docs/procesos.md) · [Pruebas](docs/pruebas.md) | Trabajo en paralelo, en segundo plano y verificado |
| [Modos de permiso y seguridad](docs/modos-de-permiso.md) · [Comandos](docs/comandos.md) | El control y la lista de comandos |
| [Dictado](docs/dictado.md) · [Sonidos](docs/sonidos.md) · [Terminal](docs/terminal.md) | Voz, avisos y la ventana |
| [Memoria](docs/memoria.md) · [Conexiones](docs/conexiones.md) · [Navegador, web y MCP](docs/navegador-y-web.md) · [herdr](docs/herdr.md) | Lo que se conecta a nzc-shell |
| [Portabilidad](docs/portabilidad.md) | Qué depende de cada equipo y cómo se recrea en otro |
| [Metodología](docs/metodologia.md) | ODD: los siete pasos, la matriz de consecuencias y la revisión del cambio exacto |
| [Orquestación](docs/orquestacion.md) | Tuberías, puestos, postulantes y reparto: N proveedores trabajando juntos (en construcción) |
| [Visión](docs/vision.md) · [Conceptos](docs/conceptos.md) | Para qué existe y la forma de trabajo |
| [Requisitos no funcionales](docs/requisitos-no-funcionales.md) | Lo medido en seguridad, velocidad, volumen de datos, crecimiento y modularidad, y sus límites conocidos |
| [Referencia técnica](docs/referencia.md) | Principios, versiones fijas (sin avisos de actualizar), la configuración de Pi ajuste por ajuste y las teclas |

## 🔧 Mantener nzc-shell

* **[Cómo se mantiene](CONTRIBUIR.md):** proponer un cambio, el flujo de cada cambio, qué documento se actualiza y cómo se publica una versión.
* **[Versiones](CHANGELOG.md):** qué trae cada una; las publicadas, con sus notas, en las [versiones de GitHub](https://github.com/NicolasZapataCastilla/nzc-shell/releases).
* **[Seguridad](SEGURIDAD.md):** cómo avisar una vulnerabilidad en privado, lo que cuida nzc-shell y sus límites conocidos.
* **La documentación:** esta portada, un documento por tema en `docs/` y la referencia técnica aparte; el código del paquete de Pi vive en la raíz (`extensions/`, `lib/`, `test/`, `assets/`, `package.json`).

## 🤝 Licencia y créditos

nzc-shell se publica con licencia [MIT](LICENSE).

Usa, con sus licencias: [Pi](https://pi.dev) (el agente), [pi-claude-bridge](https://github.com/elidickinson/pi-claude-bridge), [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp), [pi-web-access](https://github.com/nicobailon/pi-web-access), [Handy](https://github.com/cjpais/Handy) y [Playwright](https://playwright.dev). El código de terceros incluido, con su origen y su licencia, está en [AVISOS-DE-TERCEROS.md](AVISOS-DE-TERCEROS.md).

<div align="right"><a href="#arriba">Volver arriba</a></div>

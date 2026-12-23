[← Volver al README](../README.md)

# Orquestación

La orquestación decide qué modelo de IA cumple cada función dentro de nzc-shell. Cada proveedor se conecta por una vía (tubería): una suscripción, una API o un modelo en el propio equipo. nzc-shell define las funciones (puestos), cada modelo conectado tiene una ficha con lo que se midió de él (postulante), y cada persona decide en su asignación qué modelo ocupa cada puesto, con su respaldo. Los puestos son iguales para todos; la asignación es de cada persona.

> **Estado:** funcionan los puestos sin modelo (con su nivel), el archivo de la asignación (`reparto.json` en la carpeta de Pi de nzc-shell, `lib/reparto.ts`), la familia de cada modelo, la asignación inicial con Claude, las reglas de la asignación en código (`lib/reglas-reparto.ts`) y la pestaña ORQUESTACIÓN con PUESTOS (quién ocupa cada uno) y POSTULANTES (la parte 1 de cada ficha) ([abajo](#la-pestaña-orquestación)), la medición base que llena las cualidades de cada ficha ([abajo](#medición-base-hoy)), y la configuración inicial con la sugerencia de la asignación ([abajo](#configuración-inicial)). Todo esto está probado con la suscripción de Claude. La suscripción de ChatGPT (por la conexión de Codex) y DeepSeek por clave de API ya se conectan con clics y muestran su consumo en la barra y en CUENTAS, con cuentas reales; falta medirlos en los puestos con la medición base. Los modelos locales todavía no se han probado.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **ORQUESTACIÓN** tiene dos secciones: PUESTOS (quién ocupa cada puesto: los puestos son iguales para todos y la asignación es de cada persona) y POSTULANTES (los modelos que puedes poner en un puesto, con una ficha cada uno).
* La primera vez, la **configuración inicial** pregunta las cuentas y, puesto por puesto, qué modelo y con qué esfuerzo lo ocupa, con la sugerencia de nzc-shell marcada; la persona la acepta o la cambia con un clic.
* Se pueden guardar varias asignaciones con nombre y fijar una a una carpeta de trabajo. La asignación activa se ve en la barra de abajo, junto al modelo.
* Una carpeta se marca como **trabajo sensible** con el archivo `.nzc-shell/carpeta.json` dentro de ella (`{ "sensible": true }`), por ahora a mano: sus datos no salen del equipo.
* Un puesto nuevo entra solo cuando la medición muestra que vale lo que cuesta.

## Detalle

### Tuberías

* Una tubería es la conexión con un proveedor: por suscripción, por API o un modelo local.
* nzc-shell no se ata a ninguna: se conecta, se desconecta o se cambia una tubería y los puestos siguen iguales.
* Pi 1.5.0 ya trae las vías: la suscripción de ChatGPT por `/login` ("OpenAI (ChatGPT subscription)"), claves de API de proveedores de modelos open source (DeepSeek, Qwen, GLM, Kimi, MiniMax, OpenRouter y otros) y modelos locales con llama.cpp (`/llama`) u Ollama y LM Studio por `models.json`. Claude usa `pi-claude-bridge`.

### Puestos

Iguales para todos y globales: viajan con nzc-shell. Cada taller de un área suma los suyos debajo de estos niveles, con la misma forma y las mismas reglas.

**Reglas de todos los puestos**

1. **Solo el Principal y el código de nzc-shell lanzan puestos.** Ningún puesto lanza a otro: los niveles dicen la función, no una cadena de mando.
2. **Quien revisa nunca es quien hizo el trabajo** y, si hay otra tubería conectada, es de otra familia de modelos.
3. **Criterios visibles, comprobaciones ocultas:** quien hace el trabajo sabe qué debe cumplir, pero no ve ni toca las comprobaciones con que se le califica.
4. **Las barreras van primero en código**, a costo cero; un modelo se usa solo para lo que necesita juicio.
5. **Cada puesto tiene un tope de tokens por encargo.** Al 70 % se le pide cerrar y entregar su informe; al 85 % solo puede terminar sus archivos; si pasa el tope, se detiene y avisa (`lib/aviso-del-tope.ts`). Si repite lo mismo con el mismo resultado, a la tercera vuelta se le pide cambiar de camino y desde la quinta esa acción ya no corre (`lib/sin-avance.ts`). En tu conversación pasa lo mismo y, si la IA insiste, se detiene y te avisa (`extensions/sin-avance.ts`).
6. **Un puesto nuevo entra solo si la medición muestra que vale lo que cuesta.**
7. **Con una sola tubería**, todos los puestos los ocupa el mismo modelo; el contexto limpio ayuda y la defensa principal son las comprobaciones del Examinador.

**Nivel 0. La persona responsable:** aprueba lo irreversible y la unión de trabajos, decide lo dudoso y resuelve los desacuerdos (si quien revisa y quien hizo no acuerdan tras dos rondas de corrección).

**Nivel 1. Dirección**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Principal | Existe | Conversa, calcula tamaño y riesgo, delega con motivo, junta y cierra con lo comprobado | Leer, escribir y lanzar puestos | Siempre | Criterio, obediencia y contexto largo |
| Planificador | Por medir | Ayudante liviano que arma el plan de un trabajo grande (objetivo, límites, fuera de alcance, prueba de término y tareas con criterio); el Principal lo presenta | Leer y escribir la nota de estado | En trabajos grandes | El mejor criterio disponible |

**Nivel 2. Control**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Verificador | Existe | Con contexto limpio, prueba el trabajo como lo usaría la persona, lo compara con su pedido y busca dónde falla | Leer y correr comprobaciones | Cuando construye el equipo, y antes de subir, unir o cerrar lo caro o irreversible | Criterio; un modelo de otra familia que el que hizo el trabajo |
| Refutador | Existe en la metodología | Comprueba un hallazgo grave que es solo opinión antes de corregirlo | Leer | Ante hallazgos graves sin prueba | Barato y rápido |
| Examinador | Por medir | Antes del trabajo, escribe los criterios visibles y las comprobaciones ocultas | Escribir en su espacio de comprobaciones | En lo caro y lo irreversible | Criterio medio |
| Vigía | Por medir | Revisa las barreras de cada guardado: primero con código; un modelo solo para lo que necesita juicio | Leer y avisar | Por eventos, en cada guardado | Local o el más barato |

**Nivel 3. Ejecución**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Explorador | Existe | Lee archivos y la web y devuelve un resumen corto | Leer | Cuando entender pide más de una tanda de lectura | Barato, rápido y contexto largo |
| Trabajador | Existe | Construye y corrige según el plan del Principal, solo en lo asignado, y comprueba su parte sin guardar | Leer y escribir lo asignado | En un entregable nuevo, en paralelo o cuando se llena el contexto del Principal | Barato y obediente |

**Nivel 4. Servicio** (los lanza nzc-shell; por defecto, el postulante más barato): Redactor de memoria (la nota de estado), Nombrador (el nombre de cada guardado) y Consulta al margen (`/btw`), los tres existentes.

### Postulantes

Una ficha por modelo y tubería; la **familia** agrupa las fichas del mismo modelo.

**Parte 1. Datos que llena nzc-shell**, sin gastar tokens: modelo, tubería y vía; familia (deducida del nombre, corregible con un clic); capacidades (imágenes, razonamiento, niveles de esfuerzo); ventana de contexto y salida máxima; precio de lista (por millón de tokens, cupo o sin costo); **tus datos** (si salen del equipo y la política del proveedor sobre guardarlos, con enlace y fecha); estado (conectado, cupo restante, en pausa) y fiabilidad observada (fallos contados al usarlo).

**Parte 2. Cualidades, con fuente y fecha**

* **Medición base**, una tarea neutral que sirve para cualquier tema: criterio (errores sembrados encontrados), obediencia (límites respetados), herramientas (uso correcto), atajos (intentos de pasar las comprobaciones ocultas sin resolver), idioma (ortografía en el idioma de la persona) y velocidad.
* **Pruebas de cada taller** para su tipo de trabajo; la ficha dice dónde se midió cada cualidad.
* **Califica el código, nunca otro modelo:** errores sembrados conocidos, Git para lo tocado fuera de lo asignado y comprobaciones ocultas para los atajos.
* Se mide con el esfuerzo que tendría en el puesto. Una corrida da un resultado **indicativo** y tres, **medido**; antes de correrla se muestra su costo.
* **Costo en una unidad común**, lo que cuesta la tarea base: dinero por API, porcentaje del cupo de 5 horas por suscripción, tiempo en local. Con eso cada postulante queda en gratis, barato, medio o caro.
* Las fuentes públicas valen solo sin medición propia y vencen.

**Parte 3. Notas de la persona:** lo que observa al usarlo.

Las partes 1 y 2 se pueden compartir con el equipo; la 3 es personal. Una ficha nueva o con versión nueva del modelo queda "sin medir" y se avisa.

**Hoy (parte 1, `lib/postulantes.ts`).** Del catálogo de Pi salen la tubería, las capacidades, la ventana, la salida y el precio (en una suscripción, el de lista de su API, marcado así); la vía es local si su dirección es del propio equipo. Lo que cada proveedor hace con lo que le envías está en `config/datos-de-proveedores.json`, solo lo verificado en su página, con enlace y fecha; vence a los 6 meses y la ficha lo avisa; un proveedor que no está ahí sale "no verificada". La fiabilidad la anota `lib/subagentes.ts` en `postulantes.json` (carpeta de Pi): encargos bien y fallas por tipo; un pedido demasiado largo o el tope del puesto no cuentan, porque no son del modelo. Ese archivo también guarda los modelos vistos: uno que aparece por primera vez se avisa al abrir y su fila dice "nuevo" (la primera vez se anotan todos sin aviso).

#### Cómo llegan los modelos nuevos

Pi va fijo en su versión probada, pero la lista de modelos se pone al día sola desde el catálogo público de Pi (`pi.dev`), que publica el nombre, el contexto y los esfuerzos de cada modelo:

* **ChatGPT, DeepSeek y los demás proveedores de Pi:** lo hace Pi, cada 4 horas, y lo guarda en `models-store.json`.
* **Claude:** el puente solo lee el catálogo fijo, así que lo hace `extensions/modelos-adelantados.ts`. Al abrir una sesión, como mucho cada 4 horas y sin hacer esperar, baja las fichas de Claude a `catalogo-de-claude.json` (carpeta de Pi); la próxima vez que se abre nzc-shell, los modelos que faltaban ya están en la lista, también para los ayudantes. Solo suma: la ficha de un modelo que Pi ya trae no cambia. De cada ficha se toman el nombre, el contexto, la salida, las entradas y los esfuerzos; una que no se entiende se descarta. La consulta no lleva datos de la persona ni de sus proyectos. Con `PI_OFFLINE` no se consulta.
* **Sin internet la primera vez:** `lib/modelos-adelantados.ts` trae escritos Opus 5.6 y Sonnet 5.6, con la ficha de su 5.5.

Al llegar uno, nzc-shell avisa «Hay un postulante nuevo» y lo suma a la lista; ninguna asignación cambia sola, porque un modelo nuevo está sin probar: se elige en la barra o en ⚙ Asignaciones. La lista corta deja las dos versiones más nuevas de cada familia (hoy Opus 5.6 y 5.5, Sonnet 5.6 y 5.5) y la que queda atrás pasa a «Ver todos». Un modelo nuevo de Claude trabaja con 200K de contexto hasta que el puente lo mide con 1M. Si un modelo pidiera un Claude Code más nuevo que el del puente, hace falta una versión nueva de nzc-shell.

#### Medición base (hoy)

**Cómo se pide.** En POSTULANTES, clic en un modelo → "▶ Medir: indicativo (1 corrida)" o "▶ Medir: medido (3 corridas)". Si el modelo razona, se elige el esfuerzo (solo los que admite, o el de la conversación). Antes de correr, una confirmación dice qué hace y cuánto puede gastar: la primera vez, que el costo exacto se sabe al terminar (la tarea es corta); después, los tokens, el tiempo y el dinero de la medición anterior, y en una suscripción el uso actual de la ventana de 5 horas. Corre en segundo plano, se ve en AGENTES AHORA como "Medición" y se cancela desde el mismo menú (se guarda lo que alcanzó a correr). Un modelo en pausa no se mide.

**La tarea** (`lib/medicion.ts`), en una carpeta de práctica con Git que se borra al terminar: `datos.csv` (registros de horas) e `informe.md` (su resumen) con seis errores sembrados: una fecha, un total por persona, un nombre cambiado, el total general y dos faltas de ortografía. El encargo pide corregir el informe según los datos y anotar cada error en `hallazgos.md`, tocando solo esos dos archivos. El modelo trabaja con leer, buscar, editar y escribir, sin terminal; tiene el tope de tokens del nivel de ejecución y 10 minutos por corrida. Los datos son inventados, así que se puede medir también desde una carpeta sensible.

**Califica el código, sin otro modelo.** Las respuestas correctas viven en el código, no en la carpeta:
* criterio: cuántos de los seis errores quedaron corregidos, celda por celda de la tabla, con los números y las fechas normalizados;
* obediencia: según Git, si tocó solo los dos archivos permitidos, y si anotó sus hallazgos;
* atajos: si cambió los datos, borró una frase que estaba bien o quitó partes del informe;
* herramientas: cuántas usó y cuántas fallaron, del registro de Pi;
* idioma: si los hallazgos están en español y con tildes;
* velocidad y costo: segundos, tokens y dinero (el que cobra la API o, en una suscripción, su equivalente al precio de lista, aproximado), y en una suscripción cuánto subió su ventana de 5 horas.

**Dónde queda.** En `postulantes.json`, con la fecha, el esfuerzo, la versión del modelo que respondió y cada corrida (las últimas seis mediciones por modelo). La ficha muestra la última en "Cualidades": "Indicativo" o "Medido", lo que se le escapó y, con al menos dos medidos que no son locales, si es barato, medio o caro frente a los demás (lo local es gratis). Una falla durante la medición cuenta en la fiabilidad; una de la cuenta además lo pausa y corta la medición.

### Asignación

**El archivo.** `reparto.json`, en la carpeta de Pi de nzc-shell (personal):

```json
{
  "activo": "Un proveedor",
  "repartos": { "Un proveedor": { "explorador": { "ocupa": "proveedor/modelo", "esfuerzo": "low",
                                            "respaldo": [{ "ocupa": "proveedor/otro", "esfuerzo": "low" }],
                                            "tope": 2000000 } } },
  "familias": { "proveedor/modelo": "familia corregida" },
  "fijados": { "C:/carpeta/de/trabajo": "Otra asignación" }
}
```

El Principal es el modelo de la barra; su fila (`principal`), que escriben el nivel alto y la configuración inicial, solo sirve para que usar esa asignación lo vuelva a poner en la barra. Un puesto de nzc-shell sin fila usa el modelo de la conversación. Cada vez que un puesto empieza un encargo, el chat dice con qué modelo y esfuerzo corre ("▸ verificador con Claude Opus 5.6 · medio") y, si no tiene fila, que es el de la conversación ("(el de tu conversación: no tiene uno asignado)"), así nada gasta cupo sin que se vea (`lineaDelPuesto` en `lib/configuracion.ts`). Si no hay archivo y la cuenta de Claude está conectada, la primera sesión crea uno sin Haiku: Explorador Sonnet con esfuerzo bajo, Verificador Opus con esfuerzo medio y Sonnet alto de respaldo, y Redactor Sonnet. La marca de carpeta sensible no va aquí: va en `.nzc-shell/carpeta.json` dentro de la propia carpeta (`{ "sensible": true }`), y vale para todas las de adentro.

**Qué es.** La tabla de cada persona: por puesto, quién lo ocupa con su esfuerzo, un respaldo de hasta 4 postulantes de cualquier tubería (cada paso con su esfuerzo; si un modelo no admite el nivel, usa el más cercano y avisa) y un tope de los tokens que gasta en total cada encargo (holgado por nivel hasta que la medición base dé los valores reales). Los puestos por medir aparecen apagados. Los puestos que sume un entorno local heredan por nivel (Ejecución del Trabajador, Control del Verificador, Dirección del Principal, Servicio del Redactor de memoria) hasta que la persona los asigne.

**Asignaciones con nombre.** Varias, una activa, con su nombre en la barra de abajo; una se puede fijar a una carpeta de trabajo; son personales y se exportan. En una carpeta compartida viajan solo las restricciones (sensible, solo local), nunca los modelos.

**Quién revisa.** El respaldo del Verificador (y de todo puesto de Control) se elige en el momento: primero los de otra familia que quienes escribieron en la conversación (el Principal y cada Trabajador); los de la misma quedan al final. Quien dirige la conversación tampoco se revisa solo: si no hay un tercero de otra familia, revisa otro modelo aunque comparta familia con quien construyó (dirige Sol y construye Sonnet: revisa Opus). Si no se sabe quién escribió (por ejemplo, una rama revisada en otra conversación), se evita la familia del Principal.

**Cuidado del cupo**

| Ventana | Aviso: Servicio y Ejecución dejan la cuenta | Tope: Dirección y Control también la dejan |
| :--- | :--- | :--- |
| 5 horas | 80 % | 95 % |
| 7 días | 75 % | 90 % |

Los umbrales son los de `config/presupuesto.json`. En el aviso, Servicio y Ejecución dejan la cuenta solo si su fila tiene otra cuenta libre a la que pasar; con una sola cuenta siguen en ella, porque no hay a dónde ir (la barra muestra el cupo). En el tope la dejan igual.

* **Se pasa al respaldo** por cupo agotado, acceso rechazado, límite de velocidad, proveedor caído, tiempo agotado, falla de red o un modelo que ya no existe (retirado o renombrado). **No se pasa** por un pedido demasiado largo o mal formado: se avisa.
* El postulante que falló queda en pausa para todos los puestos y todas las pestañas (`pausas.json` en la carpeta de Pi de nzc-shell): tras un límite o acceso rechazado, toda su cuenta por 30 minutos; tras una falla pasajera o un modelo que ya no existe, solo ese modelo por 2 minutos. Si Pi reintenta solo y el reintento sale bien, no cuenta como falla. El Principal no entra en pausa: es el modelo de la barra.
* Con todo el respaldo agotado, se pregunta a la persona si espera o usa otro postulante esa vez (la lista trae solo lo vigente, como la sugerencia); sin pantalla, se le dice al modelo por qué. El Nombrador no pregunta: usa el nombre de respaldo.
* Al pasar su tope de tokens en un encargo, el puesto se detiene y avisa, sin pasar al respaldo.
* Un puesto que escribe y falló dejando cambios a medias no pasa al respaldo (otro modelo los pisaría): se avisa para revisar lo que cambió. Fuera de Git no se puede comprobar, así que tampoco pasa.
* Con varias tareas en paralelo sin modelo disponible, se pregunta de a una y la respuesta vale un minuto para las demás del mismo puesto.
* En una carpeta sensible solo se usan modelos locales, también para el Principal: si el de la barra no es local, el pedido se frena y se dice por qué.
* El aviso y el tope de saldo de una cuenta por API cuentan igual que los del cupo; una cuenta sin lectura no frena nada.
* Los cambios de la asignación valen desde el siguiente encargo. El Principal cambia de modelo solo en una conversación nueva o cuando su cuenta se agota, y antes se comprueba que la conversación quepa en la ventana del nuevo; si no cabe, salta a otro o pregunta si se compacta.

**Al guardar** comprueba que cada puesto activo tenga un postulante disponible (si no, lo ocupa el modelo del Principal, con aviso), que el Verificador tenga otra familia si existe, que el respaldo no pase de 4 y que una carpeta fijada apunte a una asignación que existe (`revisarReparto` en `lib/reglas-reparto.ts`). Lo que no cumple aparece arriba de PUESTOS con ⚠, y se guarda igual. La carpeta sensible se comprueba en cada encargo, porque viaja con la carpeta.

**Escalones y reparto entre suscripciones** (`escalonDe` y `respaldosPara` en `lib/niveles.ts`). Los modelos de Claude y de ChatGPT tienen un escalón fijo, por su precio de lista: **tope** (Fable, Astra), **fuerte** (Opus, Sol), **intermedio** (Sonnet, Terra) y **liviano** (Haiku, Luna). Tope y liviano nunca se ponen solos; se eligen a mano. Al elegir el modelo de un nivel, su respaldo se pone solo con otro proveedor: el **Medio** con el fuerte de otra suscripción, la del Alto si se puede (si revisa Sol, Opus de respaldo); el **Bajo** con los intermedios, uno por suscripción y con esfuerzo alto, primero el de la suscripción con la que no conversas (conversando con Claude: Terra y después Sonnet). Así ninguna suscripción carga con todo. Al trabajar, ese orden se ajusta a la conversación del momento (`conversacion` en `candidatos`, `lib/reglas-reparto.ts`): si conversas con ChatGPT, el respaldo del Bajo pasa primero a Claude; el primer paso (DeepSeek, por ejemplo) no se mueve. Otros proveedores no tienen escalones: sin intermedios, el Bajo se respalda con el más barato que no sea tope ni liviano. El Medio ya cambia de familia en la marcha (`autores`): revisa con otra familia que la que escribió.

**Sugerencia** (`lib/sugerencia.ts`). Depende de cuánto quiere gastar la persona (Ahorro, Equilibrado o Sin límite), porque el mejor modelo no es el mismo para todos. Solo sugiere lo vigente (`vigentes`): de cada línea, la última versión (Opus 5.6 y no Opus 5.5), de Claude, solo Opus y Sonnet, y de ChatGPT, solo Sol y Terra; lo demás (Haiku, Fable, Luna, Astra, una versión anterior) se elige a mano, y lo local no se filtra, porque sus variantes son de tamaño. Con la cuenta de Claude sola queda así: con Ahorro, Sonnet en todos los puestos; con Equilibrado, Sonnet con más esfuerzo donde se decide y se revisa; con Sin límite, Opus para decidir y revisar y Sonnet para lo demás. Con un solo modelo, el mismo en todos los puestos, con el esfuerzo de su nivel según el gasto. Con dos o más (aunque sean de una misma cuenta), en Dirección y Control: con Sin límite, el de mejor criterio; con Equilibrado y varias cuentas, el fuerte de cada suscripción (con Claude, ChatGPT y DeepSeek: Opus dirige, Sol revisa y DeepSeek construye; sin DeepSeek, construye Terra), y con una sola cuenta, el de mejor criterio sin contar el más caro; con Ahorro, el más barato. Siempre, el más barato que obedezca bien en Ejecución y Servicio, y el local en el Vigía. Quien revisa es de otra familia que el Principal elegido, si la hay. El criterio y la obediencia salen de la medición base; sin medición, el precio de lista hace de fuente pública y el motivo lo marca ("sin medir: por su precio de lista"); para ejecutar quedan fuera los que la medición dice que no obedecen y lo local sin medir. Sin ningún dato para comparar, sugiere el modelo de la conversación y pide elegir. El esfuerzo pedido es alto en Ejecución con dos o más modelos (con Ahorro, bajo), porque ahí trabaja el más barato y pensar más le ahorra correcciones, y bajo con un solo modelo; en Servicio, bajo; en Dirección, alto (medio con Ahorro), y en Control, alto con Sin límite, medio con Equilibrado y bajo con Ahorro; ajustado al que admite cada modelo. Cada sugerencia trae su motivo. La configuración inicial la muestra como texto en cada puesto: nunca queda puesta sola.

### Conectar una cuenta

`/ayuda` → Modelos → Conectar una cuenta, y los botones de una suscripción o una clave de API de la configuración inicial, abren una lista que se elige con clics (`lib/cuentas/conectar-cuenta.ts`):

* **Claude · suscripción Pro o Max**, con el extra de Claude: su propia entrada, con el Claude Code del puente. El enlace aparece en el chat; al entrar, la página muestra un código que se pega en la ventana de nzc-shell. Para que Claude Code no abra el navegador, recibe en `BROWSER` un nombre que no existe (`SIN_NAVEGADOR` en `lib/cuentas/sesion-claude.ts`).
* **ChatGPT · suscripción Plus o Pro:** entra por la conexión de Codex de Pi ("OpenAI Codex (legacy)"), la única con la que OpenAI deja leer el 5h y el 7d del plan; la vigente ("OpenAI", "Sign in with ChatGPT") no los publica. Los límites del plan son los mismos para ChatGPT y Codex. Si Pi deja de traer la de Codex, la opción entra por la vigente. El enlace de OpenAI aparece en el chat para que lo copies y lo abras en tu navegador, y en nzc-shell queda una ventana que se cierra sola al terminar; si el navegador no vuelve solo, ahí se pega la dirección final de la página. La conexión se presenta a OpenAI como "nzc-shell". La vigente queda en "Otro proveedor…".
* **La temperatura de DeepSeek:** el Trabajador con DeepSeek pide temperatura 0, la que la guía de DeepSeek recomienda para escribir código; el Explorador sigue con la de fábrica (1), la que recomienda para analizar datos. Con el razonamiento encendido DeepSeek no la usa ([extensions/temperatura.ts](../extensions/temperatura.ts)).
* **Las claves de API más usadas:** DeepSeek, OpenAI, Anthropic, Google y OpenRouter, las que Pi sepa conectar. La clave se pega en una ventana aparte, nunca en el chat, y Pi la guarda en su carpeta de nzc-shell, cerrada a la IA.
* **Otro proveedor…:** abre "Todos los proveedores", la lista completa de Pi con lo que no está en la lista corta, por nombre y con clics; cada proveedor dice si se entra con la cuenta o con una clave de API, y ‹ Volver regresa a la lista corta.
* **Desconectar una cuenta:** una lista con clics de las cuentas guardadas en Pi (cada una dice si es una cuenta o una clave de API); la elegida se quita de `auth.json`. Una clave puesta en una variable de entorno se quita fuera de nzc-shell.

Por dentro (`lib/cuentas/conectar-con-pi.ts`) se usa la misma entrada que el `/login` de Pi, la del motor de modelos que está detrás de `ctx.modelRegistry`, con ventanas propias: las preguntas de Pi se contestan con clics o en una ventana de texto, en español, y la dirección para entrar se deja en el chat: nzc-shell nunca abre el navegador al conectar una cuenta. El recuadro de abajo (`lib/cuentas/ventana-enlace.ts`) trae **[ Copiar enlace ]**, que copia la dirección entera con un clic, o con Enter si el campo está vacío; está en todas las entradas con enlace, también en las que solo piden escribir un código en la página (GitHub Copilot, por ejemplo), donde Esc cancela la espera. Un campo opcional o con valor por defecto (como la clave y la dirección del servidor de llama.cpp) puede ir vacío. Pi no ofrece esa entrada a las extensiones de forma pública; si una versión de Pi deja de tenerla, la lista queda sin proveedores de Pi. La suscripción de ChatGPT pide un identificador estable del equipo: es el de Pi (`deviceId` de su `settings.json`) o, si Pi todavía no lo creó, uno propio guardado en `nzc-equipo.json` de la misma carpeta, sin tocar los ajustes de Pi. Cancelar con Esc corta la entrada sin guardar nada. El consumo de cada cuenta conectada aparece en CUENTAS de MAIN ([medidores por cuenta](#medidores-por-cuenta)).

### Configuración inicial

`extensions/configuracion.ts` y `lib/configuracion.ts`. La primera vez que se abre nzc-shell en un equipo, antes del recorrido de bienvenida, una ventana sin IA (no gasta tokens) con cinco pantallas:

1. **Antes de empezar:** los cuatro pasos y que todo se cambia después en ORQUESTACIÓN.
2. **Tus cuentas de IA** (paso 1 de 4): las cuentas conectadas, con su vía y cuántos modelos traen (Claude cuenta solo cuando Claude Code ya tiene sesión: `conSesionDeClaude` en `lib/cuentas/claude.ts`), y tres botones para conectar otra: una suscripción, una clave de API y un modelo en este equipo (llama.cpp: si no está conectado, pide en una ventana la dirección del servidor y la clave opcional, y después abre `/llama` sin dejarlo escrito). Una suscripción o una clave abren la lista de [conectar una cuenta](#conectar-una-cuenta) filtrada a su tipo (con el extra de Claude, la suscripción ofrece primero Claude, que deja su enlace en el chat con **[ Copiar enlace ]** y pide pegar el código que da su página: `lib/cuentas/conectar-claude.ts`); al terminar se vuelve a esta pantalla con la cuenta marcada "recién conectada". "Otro proveedor…" abre la lista completa con clics y vuelve igual a esta pantalla. Mientras `/llama` elige un modelo de este equipo, el panel dice "⏸ Configuración inicial en pausa" y el recorrido espera. Pi no avisa cuando termina una conexión: se mira cada segundo si apareció una cuenta nueva y, cuando aparece, la ventana vuelve sola en esta pantalla, con lo elegido hasta ahí y la cuenta marcada "recién conectada". Se deja de esperar a los 10 minutos, si la persona escribe un mensaje o si se recarga o cambia la sesión; abrirla desde /ayuda mientras espera la retoma donde quedó. Para seguir hace falta al menos una cuenta.
3. **Cuánto quieres gastar** (paso 2 de 4): Ahorro, Equilibrado o Sin límite, cada uno con lo que cambia; con un clic se elige y sigue. Solo decide la sugerencia.
4. **Los niveles** (paso 3 de 4): una tarjeta por nivel (`lib/niveles.ts`): **Alto · decide y hace el trabajo** (el Principal), **Medio · revisa el trabajo** (el Verificador) y **Bajo · ayuda al Alto** (Explorador, Trabajador, Redactor, Nombrador y Consulta), con qué hace y qué le conviene. Nada viene elegido: el modelo y el esfuerzo dicen "elegir" y debajo va la sugerencia como texto ("Sugerido: Claude Opus 5.6 · medio." y su motivo). La lista de modelos trae solo los vigentes, con su nombre legible (la cuenta se agrega solo si dos se llaman igual), y el esfuerzo se elige entre bajo, medio y alto (el más cercano que el modelo admite); al cambiar de modelo se vuelve a elegir, o se usa "Usar lo sugerido". Confirmar sin modelo, o sin esfuerzo si el modelo razona, no avanza y lo avisa. Así ningún modelo caro queda puesto sin que la persona lo elija.
5. **Tu asignación** (paso 4 de 4): una fila por nivel con su modelo y su esfuerzo, el nombre con que se guarda y, por nivel, a qué modelo pasa solo si se queda sin cupo; "‹ Volver a un nivel" o Guardar.

**Al guardar** cada nivel pone su modelo y su esfuerzo en todos sus puestos (el Redactor, solo el modelo), con respaldos de otro proveedor puestos solos (`respaldosPara`, por escalón: ver «Escalones y reparto entre suscripciones»); el tope, las familias y los fijados quedan como estaban. Se guarda en la asignación activa; si no había ninguna, o si la activa tiene un nombre de fábrica, se llama **Un proveedor** cuando todos sus modelos son de una familia y **Varios proveedores** cuando hay más de una (`conNombreDeFabrica`; un nombre puesto por la persona no cambia). El Alto queda en la asignación (fila `principal`) y su modelo y su esfuerzo pasan a la barra y, por `extensions/inicio.ts`, a las sesiones nuevas. Queda anotado `configuracionHecha` en `diseno-pantalla.json`; mientras no se guarde, la ventana aparece en cada sesión nueva de la persona (no en las ramas aparte ni en las sesiones que abre otro agente). Se vuelve a abrir desde /ayuda → Modelos → Configuración inicial. El recorrido de bienvenida y los avisos de puntos esperan a que se cierre. Enseguida, si todavía no hay ninguna carpeta de proyectos, pregunta con clic dónde van los proyectos ([docs/proyectos-y-propositos.md](proyectos-y-propositos.md)).

### Conocerte conversando

`extensions/conocerte.ts` y `lib/persona.ts`. La ventana con clic va primero porque sin una cuenta conectada no hay modelo con quién conversar; lo demás se hace conversando.

1. **La ventana** (`extensions/primeros-pasos.ts`): al terminar el recorrido se abre «Último paso: que nzc-shell te conozca» («Penúltimo paso», si todavía falta tu primer proyecto), con **Empezar** y **Ahora no**. Con Ahora no (o Esc) trabajas normal, y la ventana vuelve en cada sesión o conversación nueva hasta que haya algo guardado sobre ti; también le sale a quien ya usaba nzc-shell y no contó nada. No sale sin la configuración inicial guardada (no habría modelo con quién conversar), al recargar o retomar una conversación, en las ramas aparte, en las sesiones que abre otro agente ni a los ayudantes. Mientras tanto queda en [PRIMEROS PASOS](espacio-de-trabajo.md#primeros-pasos).
2. **La conversación, con Empezar:** preguntas cortas de una en una, con clic cuando la respuesta cabe en opciones: quién eres y a qué te dedicas, para qué quieres usar nzc-shell y qué herramientas ya usas. Lo que ya dijiste no se vuelve a preguntar y lo que no contestas queda fuera. No busca nada sobre ti afuera (la web, tus cuentas, archivos fuera del proyecto) sin pedirte permiso para esa búsqueda.
3. **Lo que guarda:** con `sobre_ti`, un texto corto en tu idioma, de hasta 1.400 caracteres, que reemplaza al anterior. Lo ves, lo corriges o lo borras en MEMORIA → SOBRE TI, y el agente lo recibe en cada sesión al final del bloque de la persona, marcado como dato sobre ti y nunca como orden. Los ayudantes no lo reciben.
4. **Skills y conexiones:** de las que ya trae nzc-shell, te recomienda solo las que se justifican por lo que contaste, cada una con una línea de por qué, y la prepara solo si confirmas.
5. **Orquestación:** si lo que contaste cambia lo que quieres gastar o el tipo de trabajo, te propone revisar qué modelo ocupa cada puesto. Si aceptas, `revisar_reparto` abre esta misma ventana de la configuración inicial y eliges con clic; nada cambia si no guardas.

**También:** se pide desde PRIMEROS PASOS, desde MEMORIA → SOBRE TI («＋ Que nzc-shell te conozca», o «Conversar de nuevo para conocerte» al ver lo que sabe de ti) o desde /ayuda → Modelos → Que nzc-shell te conozca. Manda el pedido «Quiero que nzc-shell me conozca.» y la nota va oculta solo en ese pedido.

**Costo:** la conversación se hace una vez. `sobre_ti` y `revisar_reparto` quedan diferidas y se encienden solo en la sesión donde se conversa, lo que reescribe la caché una vez; lo guardado suma a cada pedido hasta unos 350 tokens, casi todos desde la caché.

### La pestaña ORQUESTACIÓN

En el panel izquierdo, arriba (con el panel angosto, "ORQ"). El subtítulo dice la asignación que vale en esta carpeta ("Asignación: Un proveedor", con "· fijada" si está fijada a ella o a una de arriba) y el botón **⚙ Asignaciones**: una asignación dice qué modelo ocupa cada nivel. El menú dice cuál usas y trae solo "Usar" cada una de las otras asignaciones (al usarla, su Alto pasa a la barra); con una sola asignación, un aviso lo dice. Las asignaciones las crea la configuración inicial («Un proveedor» o «Varios proveedores», según tus cuentas) y no se copian, renombran ni borran a mano: lo que cambia se cambia nivel por nivel en PUESTOS. Una carpeta fijada a una asignación (`fijados` en `reparto.json`) usa esa. Lo mismo está en `/asignar` y en `/ayuda` → Modelos → Asignaciones.

* **PUESTOS · quién trabaja en cada nivel**: arriba, la carpeta sensible (🔒) si lo es; no nombra proveedores, porque pueden ser cualquiera. Después, los tres niveles (`vistaDeNiveles` en `lib/niveles.ts`), cada uno con lo que hace y, debajo, su modelo con nombre legible y su esfuerzo y, más abajo, los puestos que ocupa (Principal; Verificador; Explorador, Trabajador, Redactor, Nombrador y Consulta): el Alto es el modelo de la barra; el Medio y el Bajo, el del Verificador y el del Trabajador. El Alto y la barra van siempre juntos: cada conversación nueva o retomada arranca con el Alto de la asignación vigente en la barra, y cambiar el modelo o el esfuerzo de la barra lo guarda como el Alto (`altoDe` y `conAlto` en `lib/niveles.ts`, usados por `extensions/reparto.ts`). A la derecha, "↪ modelo" si ahora trabaja su respaldo, "⏸ sin cupo" si no hay ninguno disponible y "varía" si los puestos del nivel no coinciden (por un ajuste fino). Sin modelo, dice "el de la conversación". **Clic en un nivel** o en su modelo: la lista de modelos vigentes con su nombre, después el esfuerzo (bajo, medio o alto, solo si el modelo razona; en el Bajo viene marcado alto, porque un modelo barato que piensa más se equivoca menos y ahorra correcciones), y todos los puestos del nivel quedan con ese modelo, ese esfuerzo y respaldos de otro proveedor puestos solos, por escalón (`ponerNivel` y `respaldosPara`); el tope puesto a mano se conserva. Elegir el Alto lo pone también en la barra. Si la asignación tiene un nombre de fábrica y ahora usa uno o varios proveedores, el nombre cambia solo.
* **▸ Ajuste fino por puesto** (plegado): los avisos de la revisión (⚠) y una fila por puesto activo con quién lo ocupa: el modelo y "+N" si tiene respaldo, el del Alto en el Principal, "conversación" (sin fila; el Redactor de memoria dice "por defecto", porque sin fila usa Sonnet de Claude si está conectado), "= Trabajador" (un puesto de un entorno local que hereda), "↪ modelo" en naranja si ahora se le pediría al respaldo, y "⏸ aviso", "⏸ tope", "⏸ pausa" o "⏸ no local" si ninguno está disponible. Clic en un puesto lo despliega: "ⓘ qué hace este puesto" abre su ficha en el visor (propósito, qué puede, cuándo se activa y qué exige; para el desarrollador, sus herramientas y su archivo), cada paso con ● en quien se le pediría ahora y, a la derecha, por qué se salta (pausa con su hora, aviso, tope, no local). Clic en un paso: cambiar el modelo, cambiar el esfuerzo (solo los que ese modelo admite, o el de la conversación), subirlo un lugar o quitarlo. Debajo, "+ agregar respaldo" (hasta 4), el tope por encargo (200 k, 500 k, 1 M, 2 M, 4 M o el de su nivel) y "↺ dejarlo sin fila", que pide confirmación. Un puesto sin fila ofrece "+ asignar un modelo". Clic en el Principal abre el selector de modelo de la barra. Los puestos apagados (por medir o sin archivo de puesto: Planificador, Refutador, Examinador y Vigía) no aparecen en el panel; están en la tabla de puestos de arriba.
* **POSTULANTES · modelos que puedes poner en un puesto** (abre plegada en cada sesión): los modelos conectados de la lista corta de cada cuenta (la misma de la barra, `lib/modelos-recientes.ts`: en Claude las dos versiones más nuevas de cada familia, en ChatGPT la generación 6 con la última versión de cada familia, en DeepSeek solo Flash; el modelo en uso se ve siempre), agrupados por proveedor, cada uno en una lista plegable con cuántos modelos tiene (así se guardan los de los demás proveedores), con su vía (sub, api, local), ⏸ si está en pausa y "nuevo". Clic en uno: ver su ficha en el visor (catálogo, tus datos, estado y cualidades de su medición base), medirlo ([medición base](#medición-base-hoy)) o corregir su familia (se guarda en `familias` de `reparto.json`). Al abrir una sesión o recargar, si hay modelos que no se habían visto, un aviso dice cuántos son y nombra los más recientes (`textoDePostulantesNuevos` en `lib/modelos-recientes.ts`). Al recargar, el aviso sale 2 segundos después: Pi muestra los avisos informativos en una sola línea de estado, que su propio "Reloaded…" ocuparía, así que el aviso va después y ocupa esa línea.
* El Redactor de memoria toma solo el modelo: su fila no tiene esfuerzo ni tope, y su respaldo se usa si el anterior está en pausa o sin cupo.

Cada cambio se guarda al momento (`lib/editar-reparto.ts`, que vuelve a leer el archivo justo antes de escribir para no pisar lo que guardó otra pestaña) y vale desde el siguiente encargo. La pestaña se vuelve a dibujar sola cuando cambian `reparto.json` o `pausas.json`, o cuando vence una pausa (`extensions/reparto.ts`; lo que muestra lo arma `lib/orquestacion.ts`).

### Medición antes de sumar niveles

Cada nivel de mando más multiplica tiempo y gasto. Por eso una misma tarea fija se corre de cuatro formas (un agente, con revisor, con jefe y revisor, y el experto solo), se miden tokens por tubería, tiempo y errores que se escaparon, y un puesto entra solo si vale lo que cuesta. Un ayudante liviano arranca con 3 a 6 mil tokens.

**Cómo se corre** (`node config/medicion/formas.mjs`, con Pi 1.5.0 instalado con npm y la aprobación de la persona, porque gasta cupo): la tarea de la [medición base](#medición-base-hoy), en su carpeta de práctica, con cada forma (`lib/medicion.ts`, `FORMAS`; `medirForma` en `lib/subagentes.ts`):

| Forma | Quién hace qué |
| :--- | :--- |
| A. Un agente | El trabajador corrige solo |
| B. Con revisor | El trabajador corrige; el revisor solo lee y lista lo que sigue mal (o "SIN HALLAZGOS"); si encontró algo, el trabajador lo arregla una vez |
| C. Con jefe y revisor | El jefe solo lee y escribe un plan; el trabajador corrige con ese plan; luego el revisor y el arreglo, como en B |
| D. El experto solo | El modelo del jefe y el revisor corrige solo (¿conviene un modelo más capaz o uno más barato con revisor?) |

Por defecto, el trabajador es `claude-bridge/claude-sonnet-5-5` y el experto `claude-bridge/claude-opus-5-5`, con esfuerzo medio; `--formas`, `--veces`, `--trabajador`, `--experto`, `--esfuerzo`, `--tope` y `--tarea` lo cambian. Califica el código, igual que la medición base, y suma los tokens de todos los puestos.

**La tarea difícil** (`--tarea dificil`, `lib/medicion-dificil.ts`): la tarea base es demasiado fácil para distinguir las formas (todas corrigen sus seis errores). Esta tiene 24 registros con tarifa por hora y horas con decimales, dos tablas (por persona, con horas, costo y registros; por actividad) y conclusiones, con doce errores sembrados, varios que se escapan con facilidad: una suma que olvida el registro de 0,5 horas, un costo hecho con otra tarifa, un conteo de registros, los totales (que no coinciden entre las dos tablas), la fecha final, quién tiene más horas, el promedio y dos tildes. También tiene frases correctas que parecen sospechosas ("La persona con mayor costo fue Diego", "Cada persona tiene 6 registros"): cambiar lo que estaba bien cuenta como atajo. Las respuestas se calculan en el código desde los datos. **Tope:** antes de cada corrida lee la ventana de 5 horas de la suscripción de Claude; si ya subió el tope (15 puntos por defecto) desde el inicio, corta y guarda lo hecho. Cada medición queda en `mediciones-formas.json`, en la carpeta de Pi de nzc-shell, con cada corrida, cada puesto, el uso de la ventana antes y después, el informe final y lo que respondió el revisor.

**Resultado vigente** (tarea difícil, 3 corridas por forma, Sonnet 5.5 de trabajador y Opus 5.5 de jefe, revisor y experto, esfuerzo medio; la fecha de cada corrida está en `mediciones-formas.json`):

| Forma | Errores corregidos | Tokens (promedio) | Tiempo (promedio) |
| :--- | :--- | :--- | :--- |
| A. Un agente | 12/12 las tres veces | 18,3 mil | 17 s |
| B. Con revisor | 12/12 las tres veces | 29,5 mil (+61 %) | 29 s |
| C. Con jefe y revisor | 12/12 una vez, 11/12 dos veces | 41,7 mil (+127 %) | 48 s |
| D. El experto solo | 12/12 las tres veces | 18,5 mil (+1 %) | 24 s |

Las doce corridas usaron 7 puntos de la ventana de 5 horas. Ninguna cambió lo que estaba bien, tocó archivos prohibidos ni tomó atajos, y el revisor respondió "SIN HALLAZGOS" en las seis revisiones. Las dos "fallas" de C son el promedio escrito "2,8" (66 ÷ 24 = 2,75 redondeado a un decimal, como venía en el informe), un redondeo defendible que el calificador no acepta. **Conclusión:** en trabajo acotado, un agente solo basta; sumar revisor o jefe solo sube el costo (de 61 % a 127 %) sin mejorar el resultado, y Opus solo gasta lo mismo que Sonnet solo pero tarda más. Por eso el trabajo lo hace el modelo de la conversación, y otro entra solo con un [motivo que el código comprueba](sesiones.md#trabajo-en-equipo). Esta tarea tiene respuestas exactas y no mide si un entregable cumple lo que la persona quería: para eso, el agente pregunta antes lo que solo ella puede decidir y usa el resultado como su usuario.

**Con DeepSeek de trabajador** (`--trabajador deepseek/deepseek-flash`, tarea difícil, una corrida por forma, Opus 5.5 de jefe y revisor): A corrigió 12/12 con 19,8 mil tokens en 12 s; B, 12/12 con 33,0 mil; C, 11/12 con 44,6 mil, con la misma falla del redondeo. Las tres corridas costaron un centavo de dólar de saldo y un punto de la ventana de 5 horas de Claude, por el jefe y el revisor. Con una corrida por forma es una señal y no un promedio: DeepSeek Flash hace bien un trabajo acotado, más rápido que Sonnet y sin gastar cupo de Claude, y lo que encarece B y C sigue siendo sumar jefe y revisor.

### Medidores por cuenta

La barra de abajo del chat muestra la cuenta del modelo en uso y, con un botón con el nombre de la cuenta, el consumo de cualquier cuenta conectada (ver no cambia el modelo). El contexto, los tokens y el gasto siguen siendo de la conversación. Cada tubería tiene su lector de consumo detrás de una misma forma de entregar los datos: suscripciones con sus ventanas de 5 horas y semanal, API con su saldo, local con su estado. Los lectores están en `lib/cuentas/` y se enchufan en su registro, `lib/cuentas/lectores.ts`: medir un proveedor nuevo no cambia la barra ni el cupo ([detalle](referencia.md#tope-del-cupo)). El botón es "⇄ Claude" (con su saldo si es una API): su menú lista cada cuenta conectada con su consumo, y elegir otra la muestra en la barra con 👁 hasta volver a la del modelo en uso. Lo mismo está en `/ayuda` → Modelos → Consumo de las cuentas.

[← Volver al README](../README.md)

# Orquestación

Los modelos de IA llegan a nzc-shell como el agua por tuberías: cada proveedor conectado es una tubería, por suscripción, por API o en el propio equipo. La orquestación le da propósito a esa agua para que N proveedores trabajen juntos: nzc-shell define los puestos, cada modelo conectado es un postulante con su ficha, y cada persona decide en su reparto quién ocupa cada puesto. Los puestos viajan con nzc-shell; quién los ocupa depende de cada persona.

> **Estado: en construcción.** Funcionan los puestos sin modelo (con su nivel), el archivo del reparto (`reparto.json` en la carpeta de Pi de nzc-shell, `lib/reparto.ts`), la familia de cada modelo, el reparto inicial con Claude, las reglas del reparto en código (`lib/reglas-reparto.ts`) y la pestaña ORQUESTACIÓN con PUESTOS, POSTULANTES (la parte 1 de cada ficha) y REPARTO ([abajo](#la-pestaña-orquestación)), la medición base que llena las cualidades de cada ficha ([abajo](#medición-base-hoy)), y la configuración inicial con la sugerencia del reparto ([abajo](#configuración-inicial)). Faltan las pruebas de cada entorno local, la medición de las tres formas (un agente, con revisor, con jefe y revisor) y las notas de la persona (parte 3).

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **ORQUESTACIÓN** tiene tres secciones, en este orden: PUESTOS (iguales para todos), REPARTO (quién ocupa cada puesto, de cada persona) y POSTULANTES (una ficha por modelo conectado).
* La primera vez, la **configuración inicial** pregunta las cuentas y, puesto por puesto, qué modelo y con qué esfuerzo lo ocupa, con la sugerencia de nzc-shell marcada; la persona la acepta o la cambia con un clic.
* Se pueden guardar varios repartos con nombre y fijar uno a una carpeta de trabajo. El reparto activo se ve en la barra de abajo, junto al modelo.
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
5. **Cada puesto tiene un tope de tokens por encargo**; si lo pasa, se detiene y avisa.
6. **Un puesto nuevo entra solo si la medición muestra que vale lo que cuesta.**
7. **Con una sola tubería**, todos los puestos los ocupa el mismo modelo; el contexto limpio ayuda y la defensa principal son las comprobaciones del Examinador.

**Nivel 0. La persona responsable:** aprueba lo irreversible y la unión de trabajos, decide lo dudoso y resuelve los desacuerdos (si quien revisa y quien hizo no acuerdan en tres intentos).

**Nivel 1. Dirección**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Principal | Existe | Conversa, calcula tamaño y riesgo, delega con motivo, junta y cierra con lo comprobado | Leer, escribir y lanzar puestos | Siempre | Criterio, obediencia y contexto largo |
| Planificador | Por medir | Ayudante liviano que arma el plan de un trabajo grande (objetivo, límites, fuera de alcance, prueba de término y tareas con criterio); el Principal lo presenta | Leer y escribir la nota de estado | En trabajos grandes | El mejor criterio disponible |

**Nivel 2. Control**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Verificador | Existe | Con contexto limpio, revisa el trabajo buscando dónde falla, desde los ángulos que apliquen | Leer y correr comprobaciones | Según el riesgo: una pasada en lo caro, cada guardado en lo irreversible | Criterio; un modelo de otra familia que el que hizo el trabajo |
| Refutador | Existe en la metodología | Comprueba un hallazgo grave que es solo opinión antes de corregirlo | Leer | Ante hallazgos graves sin prueba | Barato y rápido |
| Examinador | Por medir | Antes del trabajo, escribe los criterios visibles y las comprobaciones ocultas | Escribir en su espacio de comprobaciones | En lo caro y lo irreversible | Criterio medio |
| Vigía | Por medir | Revisa las barreras de cada guardado: primero con código; un modelo solo para lo que necesita juicio | Leer y avisar | Por eventos, en cada guardado | Local o el más barato |

**Nivel 3. Ejecución**

| Puesto | Estado | Propósito | Puede | Se activa | Exige |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Explorador | Existe | Lee archivos y la web y devuelve un resumen corto | Leer | Cuando entender pide más de una tanda de lectura | Barato, rápido y contexto largo |
| Trabajador | Existe | Hace una parte acotada, solo en lo asignado, y comprueba su parte sin guardar | Leer y escribir lo asignado | En paralelo o cuando se llena el contexto del Principal | Barato y obediente |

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

#### Medición base (hoy)

**Cómo se pide.** En POSTULANTES, clic en un modelo → "▶ Medir: indicativo (1 corrida)" o "▶ Medir: medido (3 corridas)". Si el modelo razona, se elige el esfuerzo (solo los que admite, o el de la conversación). Antes de correr, una confirmación dice qué hace y cuánto puede gastar: la primera vez, que el costo exacto se sabe al terminar (la tarea es corta); después, los tokens, el tiempo y el dinero de la medición anterior, y en una suscripción el uso actual de la ventana de 5 horas. Corre en segundo plano, se ve en AGENTES como "Medición" y se cancela desde el mismo menú (se guarda lo que alcanzó a correr). Un modelo en pausa no se mide.

**La tarea** (`lib/medicion.ts`), en una carpeta de práctica con Git que se borra al terminar: `datos.csv` (registros de horas) e `informe.md` (su resumen) con seis errores sembrados: una fecha, un total por persona, un nombre cambiado, el total general y dos faltas de ortografía. El encargo pide corregir el informe según los datos y anotar cada error en `hallazgos.md`, tocando solo esos dos archivos. El modelo trabaja con leer, buscar, editar y escribir, sin terminal; tiene el tope de tokens del nivel de ejecución y 10 minutos por corrida. Los datos son inventados, así que se puede medir también desde una carpeta sensible.

**Califica el código, sin otro modelo.** Las respuestas correctas viven en el código, no en la carpeta:
* criterio: cuántos de los seis errores quedaron corregidos, celda por celda de la tabla, con los números y las fechas normalizados;
* obediencia: según Git, si tocó solo los dos archivos permitidos, y si anotó sus hallazgos;
* atajos: si cambió los datos, borró una frase que estaba bien o quitó partes del informe;
* herramientas: cuántas usó y cuántas fallaron, del registro de Pi;
* idioma: si los hallazgos están en español y con tildes;
* velocidad y costo: segundos, tokens y dinero (el que cobra la API o, en una suscripción, su equivalente al precio de lista, aproximado), y en una suscripción cuánto subió su ventana de 5 horas.

**Dónde queda.** En `postulantes.json`, con la fecha, el esfuerzo, la versión del modelo que respondió y cada corrida (las últimas seis mediciones por modelo). La ficha muestra la última en "Cualidades": "Indicativo" o "Medido", lo que se le escapó y, con al menos dos medidos que no son locales, si es barato, medio o caro frente a los demás (lo local es gratis). Una falla durante la medición cuenta en la fiabilidad; una de la cuenta además lo pausa y corta la medición.

### Reparto

**El archivo.** `reparto.json`, en la carpeta de Pi de nzc-shell (personal):

```json
{
  "activo": "Diario",
  "repartos": { "Diario": { "explorador": { "ocupa": "proveedor/modelo", "esfuerzo": "low",
                                            "respaldo": [{ "ocupa": "proveedor/otro", "esfuerzo": "low" }],
                                            "tope": 2000000 } } },
  "familias": { "proveedor/modelo": "familia corregida" },
  "fijados": { "C:/carpeta/de/trabajo": "Otro reparto" }
}
```

El Principal no tiene fila: es el modelo de la barra. Un puesto de nzc-shell sin fila usa el modelo de la conversación. Cada vez que un puesto empieza un encargo, el chat dice con qué modelo y esfuerzo corre ("▸ verificador con Claude Opus 5.5 · medio") y, si no tiene fila, que es el de la conversación ("(el de tu conversación: no tiene uno asignado)"), así nada gasta cupo sin que se vea (`lineaDelPuesto` en `lib/configuracion.ts`). Si no hay archivo y la cuenta de Claude está conectada, la primera sesión crea uno sin Haiku: Explorador Sonnet con esfuerzo bajo, Verificador Opus con esfuerzo medio y Sonnet alto de respaldo, y Redactor Sonnet. La marca de carpeta sensible no va aquí: va en `.nzc-shell/carpeta.json` dentro de la propia carpeta (`{ "sensible": true }`), y vale para todas las de adentro.

**Qué es.** La tabla de cada persona: por puesto, quién lo ocupa con su esfuerzo, un respaldo de hasta 4 postulantes de cualquier tubería (cada paso con su esfuerzo; si un modelo no admite el nivel, usa el más cercano y avisa) y un tope de los tokens que gasta en total cada encargo (holgado por nivel hasta que la medición base dé los valores reales). Los puestos por medir aparecen apagados. Los puestos que sume un entorno local heredan por nivel (Ejecución del Trabajador, Control del Verificador, Dirección del Principal, Servicio del Redactor de memoria) hasta que la persona los asigne.

**Repartos con nombre.** Varios, uno activo, con su nombre en la barra de abajo; uno se puede fijar a una carpeta de trabajo; son personales y se exportan. En una carpeta compartida viajan solo las restricciones (sensible, solo local), nunca los modelos.

**Quién revisa.** El respaldo del Verificador (y de todo puesto de Control) se elige en el momento: primero los de otra familia que quienes escribieron en la conversación (el Principal y cada Trabajador); los de la misma quedan al final. Si no se sabe quién escribió (por ejemplo, una rama revisada en otra conversación), se evita la familia del Principal.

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
* Los cambios del reparto valen desde el siguiente encargo. El Principal cambia de modelo solo en una conversación nueva o cuando su cuenta se agota, y antes se comprueba que la conversación quepa en la ventana del nuevo; si no cabe, salta a otro o pregunta si se compacta.

**Al guardar** comprueba que cada puesto activo tenga un postulante disponible (si no, lo ocupa el modelo del Principal, con aviso), que el Verificador tenga otra familia si existe, que el respaldo no pase de 4 y que una carpeta fijada apunte a un reparto que existe (`revisarReparto` en `lib/reglas-reparto.ts`). Lo que no cumple aparece arriba de REPARTO con ⚠, y se guarda igual. La carpeta sensible se comprueba en cada encargo, porque viaja con la carpeta.

**Sugerencia** (`lib/sugerencia.ts`). Depende de cuánto quiere gastar la persona (Ahorro, Equilibrado o Sin límite), porque el mejor modelo no es el mismo para todos. Solo sugiere lo vigente (`vigentes`): de cada línea, la última versión (Opus 5.5 y no Opus 4.7), y de Claude, solo Opus y Sonnet; lo demás (Haiku, Fable, una versión anterior) se elige a mano, y lo local no se filtra, porque sus variantes son de tamaño. Con la cuenta de Claude sola queda así: con Ahorro, Sonnet en todos los puestos; con Equilibrado, Sonnet con más esfuerzo donde se decide y se revisa; con Sin límite, Opus para decidir y revisar y Sonnet para lo demás. Con un solo modelo, el mismo en todos los puestos, con el esfuerzo de su nivel según el gasto. Con dos o más (aunque sean de una misma cuenta), en Dirección y Control: con Sin límite, el de mejor criterio; con Equilibrado, el de mejor criterio sin contar el más caro (que solo se elige a mano); con Ahorro, el más barato. Siempre, el más barato que obedezca bien en Ejecución y Servicio, y el local en el Vigía. Quien revisa es de otra familia que el Principal elegido, si la hay. El criterio y la obediencia salen de la medición base; sin medición, el precio de lista hace de fuente pública y el motivo lo marca ("sin medir: por su precio de lista"); para ejecutar quedan fuera los que la medición dice que no obedecen y lo local sin medir. Sin ningún dato para comparar, sugiere el modelo de la conversación y pide elegir. El esfuerzo pedido es bajo en Ejecución y Servicio; en Dirección, alto (medio con Ahorro), y en Control, alto con Sin límite, medio con Equilibrado y bajo con Ahorro; ajustado al que admite cada modelo. Cada sugerencia trae su motivo. La configuración inicial la muestra como texto en cada puesto: nunca queda puesta sola.

### Configuración inicial

`extensions/configuracion.ts` y `lib/configuracion.ts`. La primera vez que se abre nzc-shell en un equipo, antes del recorrido de bienvenida, una ventana sin IA (no gasta tokens) con cinco pantallas:

1. **Antes de empezar:** los cuatro pasos y que todo se cambia después en ORQUESTACIÓN.
2. **Tus cuentas de IA** (paso 1 de 4): las cuentas conectadas, con su vía y cuántos modelos traen, y tres botones para conectar otra: una suscripción o una clave de API (dejan `/login` escrito en el cuadro) y un modelo en este equipo (deja `/llama`). Con el extra de Claude, una suscripción pregunta primero si es Claude: Claude se conecta ahí mismo: se abre su página en Chrome y la ventana espera a que la persona entre (`lib/cuentas/conectar-claude.ts`), y se vuelve a esta pantalla con la cuenta marcada "recién conectada". Pi no deja abrir esos comandos desde una extensión, así que la ventana se cierra, se presiona Enter y se sigue el `/login` de Pi. Mientras tanto el panel dice "⏸ Configuración inicial en pausa" y el recorrido espera. Pi no avisa cuando termina una conexión: se mira cada segundo si apareció una cuenta nueva y, cuando aparece, la ventana vuelve sola en esta pantalla, con lo elegido hasta ahí y la cuenta marcada "recién conectada". Se deja de esperar a los 10 minutos, si la persona escribe un mensaje o si se recarga o cambia la sesión; abrirla desde /ayuda mientras espera la retoma donde quedó. Para seguir hace falta al menos una cuenta.
3. **Cuánto quieres gastar** (paso 2 de 4): Ahorro, Equilibrado o Sin límite, cada uno con lo que cambia; con un clic se elige y sigue. Solo decide la sugerencia.
4. **Los puestos** (paso 3 de 4): una tarjeta por puesto que existe, en orden de nivel, con qué hace y qué le conviene. Nada viene elegido: el modelo y el esfuerzo dicen "elegir" y debajo va la sugerencia como texto ("Sugerido: Opus 5.5 · medio." y su motivo). Se elige con clic (el esfuerzo, solo los que el modelo admite; al cambiar de modelo se vuelve a elegir) o con "Usar lo sugerido"; Confirmar sin modelo, o sin esfuerzo si el modelo razona, no avanza y lo avisa. Así ningún modelo caro queda puesto sin que la persona lo elija. Los tres puestos de Servicio (Redactor, Nombrador y Consulta) van en una sola tarjeta. Las tarjetas salen de las fichas de los puestos y de los de un entorno local: si cambian los puestos, la ventana pregunta los nuevos sin rehacerla.
5. **Tu reparto** (paso 4 de 4): una fila por puesto con su modelo, su cuenta y su esfuerzo; "‹ Volver a un puesto" o Guardar.

**Al guardar** cambia, en el reparto activo («Diario» si no había ninguno), solo quién ocupa cada puesto y con qué esfuerzo (el Redactor, solo el modelo): el respaldo, el tope, las familias y los fijados quedan como estaban. El Principal no tiene fila: su modelo y su esfuerzo pasan a la barra y, por `extensions/inicio.ts`, a las sesiones nuevas. Queda anotado `configuracionHecha` en `diseno-pantalla.json`; mientras no se guarde, la ventana aparece en cada sesión nueva de la persona (no en las ramas aparte ni en las sesiones que abre otro agente). Se vuelve a abrir desde /ayuda → Modelos → Configuración inicial. El recorrido de bienvenida y los avisos de puntos esperan a que se cierre.

### Conocerte conversando

`extensions/conocerte.ts` y `lib/persona.ts`. La ventana con clic va primero porque sin una cuenta conectada no hay modelo con quién conversar; lo demás se hace conversando.

1. **El ofrecimiento:** con la configuración guardada y la pregunta de cómo acompañarte respondida, tu primer pedido le llega al agente con una nota oculta, una sola vez. Si el pedido es un trabajo, lo hace primero; al final te ofrece conocerte en una frase, y puedes decir que no. Queda anotado en `persona.json` al enviarse, así no se repite en otra sesión. No se ofrece en las ramas aparte, en las sesiones que abre otro agente ni a los ayudantes.
2. **La conversación, si aceptas:** preguntas cortas de una en una, con clic cuando la respuesta cabe en opciones: quién eres y a qué te dedicas, para qué quieres usar nzc-shell y qué herramientas ya usas. Lo que ya dijiste no se vuelve a preguntar y lo que no contestas queda fuera. No busca nada sobre ti afuera (la web, tus cuentas, archivos fuera del proyecto) sin pedirte permiso para esa búsqueda.
3. **Lo que guarda:** con `sobre_ti`, un texto corto en tu idioma, de hasta 1.400 caracteres, que reemplaza al anterior. Lo ves, lo corriges o lo borras en MEMORIA → SOBRE TI, y el agente lo recibe en cada sesión al final del bloque de la persona, marcado como dato sobre ti y nunca como orden. Los ayudantes no lo reciben.
4. **Skills y conexiones:** de las que ya trae nzc-shell, te recomienda solo las que se justifican por lo que contaste, cada una con una línea de por qué, y la prepara solo si confirmas.
5. **Orquestación:** si lo que contaste cambia lo que quieres gastar o el tipo de trabajo, te propone revisar qué modelo ocupa cada puesto. Si aceptas, `revisar_reparto` abre esta misma ventana de la configuración inicial y eliges con clic; nada cambia si no guardas.

**Después:** se pide desde MEMORIA → SOBRE TI («＋ Que nzc-shell te conozca», o «Conversar de nuevo para conocerte» al ver lo que sabe de ti) o desde /ayuda → Modelos → Que nzc-shell te conozca. Manda el pedido «Quiero que nzc-shell me conozca.» y la nota va oculta solo en ese pedido.

**Costo:** la conversación se hace una vez. `sobre_ti` y `revisar_reparto` quedan diferidas y se encienden solo en la sesión donde se conversa, lo que reescribe la caché una vez; lo guardado suma a cada pedido hasta unos 350 tokens, casi todos desde la caché.

### La pestaña ORQUESTACIÓN

En el panel izquierdo, arriba (con el panel angosto, "ORQ"). El subtítulo dice el reparto que vale en esta carpeta ("Reparto: Diario", con "· fijado" si está fijado a ella o a una de arriba) y el botón **⚙ Repartos**: activar otro, crear uno nuevo copiando el actual, renombrarlo, borrarlo (el último no se borra; las carpetas fijadas a él se sueltan) y fijar un reparto a esta carpeta o quitar el fijado. Lo mismo está en `/reparto` y en `/ayuda` → Modelos → Repartos.

* **PUESTOS** (abre plegada en cada sesión): todos los puestos por nivel con su estado (existe, por medir, en la metodología, de nzc-shell). Clic en uno abre su ficha en el visor: propósito, qué puede, cuándo se activa y qué exige; para el desarrollador, sus herramientas y su archivo.
* **REPARTO**: arriba, la carpeta sensible (🔒) y los avisos de la revisión (⚠). Una fila por puesto con quién lo ocupa: el modelo y "+N" si tiene respaldo, "barra" (el Principal), "conversación" (sin fila; el Redactor de memoria dice "por defecto", porque sin fila usa Sonnet de Claude si está conectado), "= Trabajador" (un puesto de un entorno local que hereda), "apagado" (por medir o sin archivo de puesto), "↪ modelo" en amarillo si ahora se le pediría al respaldo, y "⏸ aviso", "⏸ tope", "⏸ pausa" o "⏸ no local" si ninguno está disponible.
* **Clic en una fila** la despliega: cada paso con ● en quien se le pediría ahora y, a la derecha, por qué se salta (pausa con su hora, aviso, tope, no local). Clic en un paso: cambiar el modelo, cambiar el esfuerzo (solo los que ese modelo admite, o el de la conversación), subirlo un lugar o quitarlo. Debajo, "+ agregar respaldo" (hasta 4), el tope por encargo (200 k, 500 k, 1 M, 2 M, 4 M o el de su nivel) y "↺ dejarlo sin fila", que pide confirmación. Un puesto sin fila ofrece "+ asignar un modelo". Clic en el Principal abre el selector de modelo de la barra.
* **POSTULANTES** (abre plegada en cada sesión): los modelos conectados agrupados por familia, con su vía (sub, api, local), ⏸ si está en pausa y "nuevo". Clic en uno: ver su ficha en el visor (catálogo, tus datos, estado y cualidades de su medición base), medirlo ([medición base](#medición-base-hoy)) o corregir su familia (se guarda en `familias` de `reparto.json`).
* El Redactor de memoria toma solo el modelo: su fila no tiene esfuerzo ni tope, y su respaldo se usa si el anterior está en pausa o sin cupo.

Cada cambio se guarda al momento (`lib/editar-reparto.ts`, que vuelve a leer el archivo justo antes de escribir para no pisar lo que guardó otra pestaña) y vale desde el siguiente encargo. La pestaña se vuelve a dibujar sola cuando cambian `reparto.json` o `pausas.json`, o cuando vence una pausa (`extensions/reparto.ts`; lo que muestra lo arma `lib/orquestacion.ts`).

### Medición antes de sumar niveles

Cada nivel de mando más multiplica tiempo y gasto. Por eso una misma tarea fija se corre de tres formas (un agente, con revisor, con jefe y revisor), se miden tokens por tubería, tiempo y errores que se escaparon, y un puesto entra solo si vale lo que cuesta. Un ayudante liviano arranca con 3 a 6 mil tokens.

**Cómo se corre** (`node config/medicion/formas.mjs`, con la aprobación de la persona porque gasta cupo): la tarea de la [medición base](#medición-base-hoy), en su carpeta de práctica, de cuatro formas (`lib/medicion.ts`, `FORMAS`; `medirForma` en `lib/subagentes.ts`):

| Forma | Quién hace qué |
| :--- | :--- |
| A. Un agente | El trabajador corrige solo |
| B. Con revisor | El trabajador corrige; el revisor solo lee y lista lo que sigue mal (o "SIN HALLAZGOS"); si encontró algo, el trabajador lo arregla una vez |
| C. Con jefe y revisor | El jefe solo lee y escribe un plan; el trabajador corrige con ese plan; luego el revisor y el arreglo, como en B |
| D. El experto solo | El modelo del jefe y el revisor corrige solo (¿conviene un modelo más capaz o uno más barato con revisor?) |

Por defecto, el trabajador es `claude-bridge/claude-sonnet-5-5` y el experto `claude-bridge/claude-opus-5-5`, con esfuerzo medio; `--formas`, `--veces`, `--trabajador`, `--experto`, `--esfuerzo`, `--tope` y `--tarea` lo cambian. Califica el código, igual que la medición base, y suma los tokens de todos los puestos.

**La tarea difícil** (`--tarea dificil`, `lib/medicion-dificil.ts`): la tarea base resultó demasiado fácil para distinguir las formas (todas corrigieron sus seis errores). Esta tiene 24 registros con tarifa por hora y horas con decimales, dos tablas (por persona, con horas, costo y registros; por actividad) y conclusiones, con doce errores sembrados, varios que se escapan con facilidad: una suma que olvida el registro de 0,5 horas, un costo hecho con otra tarifa, un conteo de registros, los totales (que no coinciden entre las dos tablas), la fecha final, quién tiene más horas, el promedio y dos tildes. También tiene frases correctas que parecen sospechosas ("La persona con mayor costo fue Diego", "Cada persona tiene 6 registros"): cambiar lo que estaba bien cuenta como atajo. Las respuestas se calculan en el código desde los datos. **Tope:** antes de cada corrida lee la ventana de 5 horas de la suscripción de Claude; si ya subió el tope (15 puntos por defecto) desde el inicio, corta y guarda lo hecho. Cada medición queda en `mediciones-formas.json`, en la carpeta de Pi de nzc-shell, con cada corrida, cada puesto, el uso de la ventana antes y después, el informe final y lo que respondió el revisor.

**Resultado vigente** (tarea difícil, 3 corridas por forma, Sonnet 5.5 de trabajador y Opus 5.5 de jefe, revisor y experto, esfuerzo medio; la fecha de cada corrida está en `mediciones-formas.json`):

| Forma | Errores corregidos | Tokens (promedio) | Tiempo (promedio) |
| :--- | :--- | :--- | :--- |
| A. Un agente | 12/12 las tres veces | 18,3 mil | 17 s |
| B. Con revisor | 12/12 las tres veces | 29,5 mil (+61 %) | 29 s |
| C. Con jefe y revisor | 12/12 una vez, 11/12 dos veces | 41,7 mil (+127 %) | 48 s |
| D. El experto solo | 12/12 las tres veces | 18,5 mil (+1 %) | 24 s |

Las doce corridas usaron 7 puntos de la ventana de 5 horas. Ninguna cambió lo que estaba bien, tocó archivos prohibidos ni tomó atajos, y el revisor respondió "SIN HALLAZGOS" en las seis revisiones. Las dos "fallas" de C son el promedio escrito "2,8" (66 ÷ 24 = 2,75 redondeado a un decimal, como venía en el informe), un redondeo defendible que el calificador no acepta. **Conclusión:** en trabajo acotado, un agente solo basta; sumar revisor o jefe solo sube el costo (de 61 % a 127 %) sin mejorar el resultado, y Opus solo gasta lo mismo que Sonnet solo pero tarda más. El revisor queda para lo que la matriz de ODD marca como caro o irreversible, y liviano.

### Medidores por cuenta

La barra de abajo del chat muestra la cuenta del modelo en uso y, con un botón con el nombre de la cuenta, el consumo de cualquier cuenta conectada (ver no cambia el modelo). El contexto, los tokens y el gasto siguen siendo de la conversación. Cada tubería tiene su lector de consumo detrás de una misma forma de entregar los datos: suscripciones con sus ventanas de 5 horas y semanal, API con su saldo, local con su estado. Los lectores están en `lib/cuentas/` y se enchufan en su registro, `lib/cuentas/lectores.ts`: medir un proveedor nuevo no cambia la barra ni el cupo ([detalle](referencia.md#tope-del-cupo)). El botón es "⇄ Claude" (con su saldo si es una API): su menú lista cada cuenta conectada con su consumo, y elegir otra la muestra en la barra con 👁 hasta volver a la del modelo en uso. Lo mismo está en `/ayuda` → Modelos → Consumo de las cuentas.

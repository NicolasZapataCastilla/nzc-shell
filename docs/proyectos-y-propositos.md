[← Volver al README](../README.md)

# Proyectos y propósitos

Todo trabajo se hace en un proyecto y con un propósito. Un proyecto es de **un solo trabajo** (la carpeta misma, que la persona ordena como quiera) o **con partes** (una carpeta con partes numeradas, cada parte con su Git). En los dos, la memoria y la wiki van en `0_Memoria`.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **Con un clic en 👤** se crea un proyecto (en una carpeta que todavía no lo es) o, dentro de uno, se elige el propósito y se ve todo el proyecto.
* **Al crear un proyecto, nzc-shell pregunta para qué es la carpeta abierta:**
  * **Para un solo trabajo:** esa carpeta, con su nombre, queda como proyecto. Se ordena como quiera la persona y cualquier perfil trabaja en cualquiera de sus carpetas; ninguna queda ligada a un perfil.
  * **Para un proyecto grande con partes:** el proyecto va en la carpeta de proyectos (el disco se elige solo la primera vez), con su código `AA_MM_Nxx`, y cada parte es una carpeta con su perfil.
* **Partes del proyecto:** cada parte es una carpeta con su propio Git, sin número ni orden, con el nombre del perfil que trabaja en ella, elegido del catálogo de perfiles (sin catálogo, se escribe y se confirma: no se cambia después). `0_Memoria` reúne lo que usan dos o más partes (wiki, bandeja, fuentes y la base de la memoria).
* **＋ Agregar parte** (menú 👤 de un proyecto con partes) crea otra parte y pregunta de qué partes recibe el resultado: ninguna, una o varias. **Conexiones de esta parte**, desde una parte, las cambia: empieza con las de hoy y con "Listo" marcado, así un Enter las deja como estaban; "Quitar todas y marcar de nuevo" empieza de cero. **Ir a otra parte** abre la parte elegida en una pestaña nueva, ya asociada al proyecto por su carpeta; la pestaña actual sigue igual. Ninguna parte se conecta sola por el orden: solo lo marcado queda en la ficha.
* **Ramas solo con propósito:** para trabajar en paralelo, un propósito derivado abre su rama en `<parte>\worktrees\<propósito>` (en un proyecto de un solo trabajo, en `<carpeta>\worktrees\<propósito>`); al terminar se pide la unión y la persona decide en la pestaña PR.
* **+ Nueva** abre otra pestaña que sigue con el mismo proyecto y propósito.
* **Mover o copiar un proyecto:** con nzc-shell cerrado, se mueve o se copia su carpeta como cualquier otra (a otro disco, a otra carpeta o a otra laptop). Al abrirlo en el lugar nuevo, nzc-shell pregunta si trae su historial de chats y repara sus ramas; con un clic queda todo como estaba. [Detalle](#mover-o-copiar-un-proyecto)

## Detalle

### Cómo se ordena un proyecto

Con partes:

```
<espacio>\<AA_MM_Nxx> <nombre>\        agrupa al proyecto; nunca tiene Git
    proyecto.json                      nombre, código, fecha y ubicación
    .propositos\<id>\proposito.json    copia de trabajo de cada propósito
    0_Memoria\                         memoria con su Git (wiki, bandeja, fuentes y conexiones)
        .memoria\                      la base de la memoria, fuera de Git
    <perfil>\                          cada parte, con el nombre de su perfil y su propio Git
        worktrees\<propósito>\         la carpeta aparte de cada rama
```

De un solo trabajo:

```
<carpeta>\                             el proyecto y su única parte, con su Git
    proyecto.json                      nombre, fecha, ubicación y "modo": "unico" (fuera de Git)
    .propositos\<id>\proposito.json    copia de trabajo de cada propósito (fuera de Git)
    0_Memoria\                         memoria con su propio Git (el de la carpeta la ignora)
        .memoria\                      la base de la memoria, fuera de Git
    worktrees\<propósito>\             la carpeta aparte de cada rama
    ...                                lo que la persona quiera
```

* **Espacios de proyectos:** las carpetas donde viven los proyectos con partes, una lista en `%USERPROFILE%\.organizacion-agentica\espacios.json` ("proyectos"). El primer alta con partes pregunta con clic entre los discos del equipo (el de nzc-shell primero) o una ruta escrita; después usa ese espacio sin preguntar, y con varios espacios pregunta en cuál va y ofrece sumar otro.
* **Proyectos de un solo trabajo:** la lista `"trabajos"` del mismo archivo, con la carpeta de cada uno. No suman espacios.
* **El código** `AA_MM_Nxx` (año, mes y número; la N evita que se lea como fecha) sale de las carpetas de todos los espacios, así nunca se repite. Un proyecto de un solo trabajo no lleva código: su nombre es el de su carpeta.
* La ficha de cada proyecto es `proyecto.json`: una carpeta es un proyecto solo si su ficha se lee y tiene nombre, la misma regla para la lista, la memoria, la wiki, las conexiones y las herramientas. Los espacios salen solo de la lista `"proyectos"` y los proyectos de un solo trabajo, de la lista `"trabajos"`.
* El agente no crea proyectos: solo la persona, desde 👤.

### Alta de un proyecto

**＋ Crear proyecto** (clic en "👤 Sin proyecto") pregunta primero "¿Para qué vas a usar esta carpeta?", solo si la carpeta abierta puede ser un proyecto de un solo trabajo: no es la raíz de un disco, la carpeta personal ni un espacio, no es ni está dentro de un proyecto, no vive dentro de otro repositorio de Git y no contiene otros, salvo sus submódulos (`lib/alta-en-sitio.ts`). Si no puede, dice el motivo (salvo en la raíz de un disco, la carpeta personal o un espacio, donde lo natural son las partes) y sigue con el alta con partes.

* **Para un solo trabajo:** la carpeta abierta recibe su ficha, su Git (si no lo tenía; su `.gitignore` deja fuera la ficha, los propósitos, `0_Memoria` y las ramas), su `AGENTS.md` de un solo trabajo, su `0_Memoria` con su propio Git y su lugar en la lista "trabajos"; la pestaña empieza una conversación asociada al proyecto. Si la carpeta ya tenía Git, su historial no cambia: lo nuevo queda como cambios para guardarlos.
* **Para un proyecto grande con partes:** pide el espacio (solo la primera vez, o si hay más de uno), el nombre y el perfil de la primera parte (o su nombre, si no hay catálogo). Se crean la carpeta, `0_Memoria` y la primera parte con su Git y su proyecto de memoria, y la pestaña pasa a la primera parte.

### Traer un proyecto que ya tienes

Cualquier carpeta de trabajo, con Git o sin él, puede pasar a ser un proyecto de un solo trabajo para ver cómo se comporta nzc-shell con ella:

1. Abre una terminal en la carpeta y escribe `nzc` (o abre Windows Terminal y elige la carpeta).
2. Clic en **👤 Sin proyecto** → **＋ Crear proyecto** → **Para un solo trabajo**.

**Lo que se suma:** la ficha `proyecto.json`, `0_Memoria` (la memoria, con su propio Git), `.engram/config.json` (el nombre de su memoria), unas líneas al final del `.gitignore` para que lo de nzc-shell no entre a tu historial, y `AGENTS.md` solo si la carpeta no tiene instrucciones para la IA.

**Lo que queda igual:** cada archivo, y en un repositorio con Git, sus guardados, ramas, etiquetas, cambios a medias (en el índice o sin agregar), lo apartado con `git stash` y sus submódulos. Lo que suma el alta queda como cambios, para que lo guardes cuando quieras. Sin Git, nzc-shell lo activa y hace el primer guardado sin las claves (`.env`) ni las dependencias (`node_modules` y similares).

**Seguir desde donde quedó:** si la carpeta ya tenía trabajo (archivos o Git), al terminar el alta queda escrito en el cuadro el pedido «Lee este proyecto una vez y deja su mapa en la wiki: qué es, cómo está ordenado, qué tiene hecho según su Git y qué falta». No se envía solo, porque leer el proyecto gasta tokens: lo envías con Enter cuando quieras, o lo borras. Con el mapa en la wiki, las conversaciones siguientes parten de lo que el proyecto ya tiene (`PEDIDO_DE_MAPA` en `lib/alta-en-sitio.ts`).

**Si ya usas otro agente:** el agente lee el `AGENTS.md` o el `CLAUDE.md` que ya tengas, y no se crea otro. Las skills se cargan desde `.agents/skills`, `.pi/skills` y también `.claude/skills`, la carpeta de Claude Code, con el mismo formato; antes, nzc-shell pregunta si confías en la carpeta ([confianza](modos-de-permiso.md#confianza-en-una-carpeta)).

**Lo que no se puede traer:** una carpeta que guarda otros proyectos sueltos con Git (se trae cada uno por separado), la raíz de un disco, tu carpeta personal o una carpeta dentro de otro repositorio. Al crear el proyecto, nzc-shell dice el motivo y sigue con el alta de un proyecto con partes; si cancelas, no escribe nada.

**Una carpeta con Git de otro usuario de Windows** (otra cuenta del equipo o un disco de otra computadora) se trae después de confiar en ella: hasta entonces, Crear proyecto dice que primero hay que hacerlo en la pestaña GIT (**▶ Confiar en esta carpeta**, [guardar y volver atrás](git-y-puntos.md)) y no escribe nada en la carpeta. Ya confiada, se trae como cualquier otra y su historia queda igual.

Las pruebas de todo esto, con una carpeta sin Git, un repositorio con historia, uno con submódulo y proyectos de otros agentes: `test/traer-un-proyecto.test.mjs` y el escenario de pantalla `traer-carpeta-con-proyectos`.

### Partes y catálogo de perfiles

`lib/partes.ts`. El catálogo vive en `%USERPROFILE%\.organizacion-agentica\catalogo\perfiles.json` (`{ "perfiles": [{ "nombre": "…", "descripcion": "…" }] }`) y lo instala el catálogo de cada uso; la base no trae ninguno, así no queda atada a un uso. La ficha anota cada parte en `"partes"`, con su perfil y `"recibeDe"`, la lista de partes cuyo resultado recibe; "Ver todo el proyecto" y el agente la ven. Los proyectos de antes, con partes numeradas como `1 Principal`, siguen funcionando.

### El menú del proyecto (👤)

Solo lo del propósito y ver el proyecto: Elegir propósito (sin propósito) o Estado del propósito y Cambiar de propósito, y Ver todo el proyecto (en el visor; se actualiza solo). En un proyecto con partes suma Ir a otra parte (en una pestaña nueva), ＋ Agregar parte y, desde una parte, Conexiones de esta parte. Toda ventana abierta desde el menú tiene "‹ Volver".

* **La memoria del proyecto** (agregar una pregunta o una nota a la bandeja, ver las preguntas abiertas) está en la pestaña MEMORIA ([Memoria](memoria.md)).
* **Los pedidos de unión** se deciden en la pestaña PR y en la ventana que avisa con sonido cuando llega uno.
* **Una pestaña no cambia de proyecto:** otro proyecto se abre en su carpeta, en una pestaña nueva.

### Propósitos

* Toda sesión empieza libre. Al abrirse dentro de la carpeta de un proyecto se asocia sola a ese proyecto; **+ Nueva** y una conversación nueva heredan proyecto, propósito y rama (marca en `%USERPROFILE%\.organizacion-agentica\sesiones\heredar\`, válida 2 minutos y solo en su carpeta). Cada asociación nueva le pone a la conversación el nombre del proyecto y del propósito ("Práctica · Semana 1"); una conversación retomada desde ☰ Historial vuelve a su proyecto y propósito, y conserva su nombre, también el que le puso la persona (prueba: escenario `retomar-conserva-el-nombre`).
* Estados: sin iniciar → en proceso → culminado, con su historial y su resultado (qué se hizo y dónde quedó). Al culminar, la sesión suelta el propósito. El agente no lo culmina ni pide la unión con tareas sin marcar en la nota de estado, y con nivel caro o irreversible necesita antes la revisión del cambio exacto ([Metodología](metodologia.md#revisión-del-cambio-exacto)); lo que hace la persona desde el menú no se frena.
* **Tablero:** un propósito en proceso tiene su asignado: la persona y su número de sesión, y el equipo (`asignado`, `lib/proyectos.ts`). Queda al tomarlo (el agente con `proyectos` → asociar, o la persona al elegirlo en el menú 👤) y se suelta al culminar. **Regla de tomar:** el agente no toma uno en proceso con otro asignado; le responde quién lo tiene y en qué equipo. En este equipo, si esa sesión se cerró, queda libre; de otro equipo cuenta como ocupado hasta que una persona lo tome desde su menú 👤 (lo que hace la persona no se frena). «Ver todo el proyecto» muestra el tablero en cuatro columnas: por hacer, en proceso (con su asignado), por unir y culminado; el agente ve lo mismo en la lista de `proyectos`. Entre varios equipos el asignado viaja en el espejo de Git, así que se ve al subir y bajar. Pruebas: `test/tablero-propositos.test.mjs` y el escenario `tablero-de-propositos`.
* Cada propósito tiene su espejo `proposito.json` en Git y su nota de estado (Memoriam), dentro de la parte donde se trabaja. Un espejo que llegó por Git crea el propósito en la copia local o la pone al día si es más reciente, sin tocar el pedido de unión local.
* La lista de propósitos (`listarPropositos`, al abrir una sesión del proyecto y en los menús) busca las partes una vez y lee cada `proposito.json` una vez: con 50 partes y 500 propósitos tarda medio segundo. Prueba: `test/listar-propositos.test.mjs`.
* La parte del propósito y las carpetas de su historial se guardan relativas al proyecto (`1 Principal`, `1 Principal/worktrees/Precios`), así siguen valiendo si el proyecto cambia de lugar; en memoria se usan completas. Los propósitos guardados con la ruta completa se siguen leyendo.

### Ramas y uniones

* Con una sola sesión no hacen falta ramas. Para trabajar en paralelo, una sesión abre otra para un propósito derivado (herramienta `sesiones` → abrir): se guarda lo pendiente, se crea la rama `proposito-<id>` en el Git de la parte y se abre en `<parte>\worktrees\<propósito>` (anotado en `.git/info/exclude`, así no cuenta como cambio). La pestaña nueva trabaja ahí sobre los archivos originales, sin copias.
* Al terminar, esa sesión pide la unión con un resumen (`proyectos` → `pedir_union`); cada pedido que le llega de otra sesión se lo recuerda al final, para que no dependa de cómo se redactó. **La persona decide siempre**: suena el aviso y una ventana ofrece ver los cambios, unir y dar por culminado, unir y seguir, o rechazar. Al unir cerrando, la rama y su carpeta se borran; la carpeta `worktrees` se queda. Si la ventana se cierra con Esc, el pedido espera: se retoma en la pestaña PR (clic en su rama y en **[ Unir a main ]**) y vuelve solo al empezar otra conversación del proyecto en su carpeta principal.
* Si la unión no se hace, el aviso dice su causa (`motivoDeUnionFallida`, en `lib/proyectos.ts`). Lo que la rama puede arreglar, un choque o archivos sin guardar en su carpeta (nombrados), le llega a su pestaña como rechazo. Lo que no depende de ella, archivos sin guardar en la carpeta principal (nombrados) o una falla de Git sin choque (con su mensaje), deja el pedido esperando y se retoma en PR. Prueba: `test/union-motivos.test.mjs`.

### Mover o copiar un proyecto

`lib/mudanza.ts`. La ficha `proyecto.json` anota en `ubicacion` la carpeta donde vive el proyecto (al crearlo, o al abrirlo si no la tiene). Si una sesión se abre dentro de un proyecto cuya ubicación anotada es otra, hubo mudanza: **movido** si el lugar anotado ya no tiene el proyecto, **copiado** si sigue ahí. nzc-shell pregunta "El proyecto cambió de lugar" con dos opciones, "Sí, traer y reparar" y "Ahora no" (lo vuelve a ofrecer la próxima vez). Al aceptar:

1. **Historial de chats:** Pi guarda las conversaciones en la carpeta de Pi de nzc-shell (`sessions\--<ruta>--`), una carpeta por cada carpeta de trabajo, y cada conversación anota en su primera línea dónde se trabajó. Las de las partes y ramas del proyecto pasan a la carpeta que corresponde a su ruta nueva, con esa línea corregida, así ☰ Historial las muestra y se abren en el lugar nuevo. Al mover, antes se copian tal cual a `sessions-respaldo\mudanza-<fecha>`; al copiar, el original no se toca y cada copia del proyecto tiene sus chats (en Estadísticas, "Todos" los cuenta una vez).
2. **Ramas abiertas:** `git worktree repair` en cada parte, con la carpeta nueva de cada rama de `worktrees\`.
3. **Propósitos:** las rutas completas del lugar anterior pasan a relativas.
4. **Espacio:** si la carpeta que contiene al proyecto no es un espacio de proyectos, se suma a la lista, así el proyecto aparece en 👤. Un proyecto de un solo trabajo no suma espacios: se anota él mismo en la lista "trabajos" y sale de ella el lugar anterior si ya no tiene su ficha.
5. **Ubicación:** la ficha anota la nueva (solo si el historial pasó bien; si no, se vuelve a ofrecer).

Al terminar avisa cuántos chats trajo, cuántas ramas y propósitos reparó, el espacio sumado y dónde quedó la copia de seguridad. **Memoria:** la memoria viaja con la carpeta (`0_Memoria\.memoria`). Si la carpeta nueva no era un espacio conocido, la conversación abierta arrancó con la memoria general; al aceptar, la pestaña pasa sola a una conversación nueva en la misma carpeta, que ya usa la memoria del proyecto, y la anterior queda en ☰ Historial (`memoriaDelProyectoActiva`). Con "Ahora no", el aviso dice que mientras tanto se usa la memoria general. Repetirlo no duplica nada. Una conversación que trabajaba en una rama guarda la carpeta completa de la rama: al retomarla después de la mudanza, si esa carpeta ya no existe pero Pi la abrió en una carpeta con esa misma rama, la sesión sigue en la rama, en su carpeta nueva (`ramaReubicada`, que solo lee Git). Se mueve con nzc-shell cerrado: Windows no deja mover una carpeta mientras una pestaña trabaja dentro de ella.

### Pestaña PR

Los pedidos de unión: las ramas con trabajo que todavía no está en la principal, con sus guardados y líneas. Clic despliega qué se hizo, sus archivos (clic: la diferencia en el visor) y **[ Unir a main ]**, con confirmación; si hay conflicto no queda nada a medias. En la rama de un propósito, **[ Unir a main ]** abre la misma ventana de su pedido de unión (ver los cambios, unir y dar por culminado, unir y seguir, o rechazar), así el propósito culmina y su pestaña se entera; si su pestaña todavía no pidió la unión, no la une y lo explica. Lo mismo hace Unir a main en el menú de la rama, en RAMAS. Una pestaña sin proyecto asociado busca el de su carpeta, como al arrancar. Pruebas: `test/unir-rama-de-proposito.test.mjs` y la prueba de pantalla `unir-rama-de-proposito`. Con remoto de GitHub y `gh` con sesión, lista también sus pedidos de unión abiertos (solo para ver).

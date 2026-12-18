[← Volver al README](../../README.md)

# Tu proyecto y guardar

**Parte 2 de 5.** **Al terminar:** el evento tiene su proyecto, una lista de pendientes guardada y sabes volver atrás cuando algo sale mal.

**El problema:** hoy **evento.md** está en una carpeta suelta. El taller no sabe que es un proyecto: no recuerda nada entre conversaciones ni guarda la historia de lo que cambia. Y te falta una lista de pendientes que no se pierda.

## Elige tu camino

| Camino | Elígelo cuando… | En el evento |
| :--- | :--- | :--- |
| **A · Un solo trabajo** | todo tu trabajo es una sola cosa | el evento entero en una carpeta |
| **B · Con partes** | tu trabajo se divide en productos que avanzan cada uno por su lado | **Logística** (lugar, comida y presupuesto) y **Difusión** (invitación y confirmaciones), que usa lo que decide Logística |

¿Quieres conocer los dos? Empieza por el **B**: la carpeta Evento queda libre y después haces el **A** en ella (en **Si algo no sale**, al final).

## Crear el proyecto · camino A (en Evento)

**Para qué:** que la carpeta Evento pase a ser un proyecto, con su memoria y su historial.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Clic en **👤 Sin proyecto (clic para asociar)**, arriba del chat → **＋ Crear proyecto** | "¿Para qué vas a usar esta carpeta?" |
| 2 | **Para un solo trabajo** | Arriba, "👤 Evento · sin propósito"; en ARCHIVOS, **▸ 0_Memoria** (la memoria del proyecto), **.gitignore** y **AGENTS.md** (las reglas que lee el agente). El chat empieza una conversación nueva, ya dentro del proyecto |
| 3 | Escribe `Crea una carpeta Invitados con un archivo confirmados.md para anotar quién confirma` → Enter | **▸ Invitados** en ARCHIVOS |

## Crear el proyecto · camino B (desde Evento)

**Para qué:** dividir el evento en partes que avanzan por su lado, y decir cuál usa el resultado de cuál.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Clic en **👤 Sin proyecto (clic para asociar)**, arriba del chat → **＋ Crear proyecto** | "¿Para qué vas a usar esta carpeta?" |
| 2 | **Para un proyecto grande con partes** | "¿En qué carpeta van los proyectos?": los proyectos con partes viven juntos en una carpeta Proyectos |
| 3 | La opción con **★** (la carpeta Proyectos de tu disco) | "Proyecto nuevo: nombre" |
| 4 | Escribe `Evento con partes` → Enter | "¿Qué perfil trabaja en esta parte?" o "Nombre de la parte" |
| 5 | Si te pregunta el perfil: **✎ Otro nombre (escribirlo)**. Después escribe `Logística` → Enter → **Sí, crearla** | Arriba, "👤 26_12_N01 Evento con partes" (el código lo pone el taller); en ARCHIVOS, **▾ Logística** |
| 6 | Clic en la línea **👤** → **＋ Agregar parte** → repite el paso 5 con `Difusión` | "¿De qué parte recibe el resultado "Difusión"?" |
| 7 | **Logística** | "Parte creada", con **Sí, pasar** marcado |
| 8 | Clic en **Quedarme aquí** (no presiones Enter) | En el chat, Parte "Difusión" creada. Sigues en Logística |
| 9 | Clic en la línea **👤** → **Ver todo el proyecto** | En el visor: "Difusión; recibe el resultado de: Logística" |

Desde ahora, en el camino B trabajas en **Logística**. **evento.md** se queda en la carpeta Evento: no hace falta para seguir.

## Guardar y volver atrás (Evento en el A, Logística en el B)

**Para qué:** que nada se pierda: guardas cuando algo queda bien y deshaces cuando el agente se equivoca.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Escribe `Crea tareas.md con cinco pendientes del evento: lugar, fecha, invitación, menú y presupuesto` → Enter | **tareas.md** en ARCHIVOS |
| 2 | Clic en **GIT**, arriba del panel → clic en **▸ CAMBIOS**, **▸ HISTORIAL** y **▸ PUNTOS** para desplegarlas (quedan así) | En CAMBIOS, tareas.md con una **U** (en el camino A, también Invitados/confirmados.md, del paso 3): **U** es nuevo y todavía no está guardado |
| 3 | **💾 Guardar cambios** → espera unos segundos la ventana del nombre → Enter (debajo dice "Sugerido: «…»": el nombre que propone la IA) | "Cambios guardados: …"; CAMBIOS dice "todo está guardado" y el nombre sube a HISTORIAL |
| 4 | Escribe `Borra de tareas.md el pendiente del menú` → Enter | tareas.md vuelve a CAMBIOS. Imagina que fue un error: el menú sí hace falta |
| 5 | En PUNTOS, **↶ Deshacer el último pedido** | La ventana ⚠ Deshacer, con **★ Cancelar** marcado |
| 6 | **Sí, volver archivos y conversación** | "Listo: se deshizo…": tareas.md tiene otra vez sus cinco pendientes y ese pedido ya no está en el chat. En PUNTOS queda apagado, con "deshecho" |

**HISTORIAL** son los guardados: los tuyos, cuando algo quedó bien, y los que hace el taller al cerrar un tema. **PUNTOS** son automáticos: uno por cada pedido, para deshacer como Ctrl+Z.

## Reto

Escribe `Agrega a tareas.md un sexto pendiente: la música` y presiona Enter. Después, **💾 Guardar cambios** y, en la ventana del nombre, escribe `Sexto pendiente` antes de presionar Enter. Lo lograste si "Sexto pendiente" aparece en HISTORIAL.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| No te pregunta la carpeta de proyectos | Ya tienes una: el taller la usa y sigue en "Proyecto nuevo: nombre" |
| "¿Con qué nombre quieres firmar tus puntos guardados?" | Escribe tu nombre → Enter; en "¿Y tu correo?", tu correo o solo Enter. Se pregunta una vez |
| El agente te pregunta algo antes de hacerlo | Clic en la opción que propone, o escribe `sí` → Enter |
| Quieres hacer el A después del B | Con el taller abierto, clic en el **+** de Windows Terminal → baja con **↓** hasta **Evento** → Enter, y sigue el camino A |
| Al abrir el taller entra en Difusión y no en Logística | Clic en la línea **👤** → **Ir a otra parte** → **Logística**, y cierra la pestaña de Difusión con su **X** |

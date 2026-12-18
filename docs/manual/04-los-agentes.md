[← Volver al README](../../README.md)

# Los agentes

**Parte 4 de 5.** **Al terminar:** la invitación, el menú y el presupuesto están escritos, hechos a la vez por varios agentes, y tú decidiste qué se une al evento.

**El problema:** faltan dos semanas y hay mucho por hacer a la vez. Un solo agente lo haría todo en fila; el taller reparte el trabajo entre varios y te deja decidir qué entra.

* **Puesto:** un trabajo del equipo (el Explorador lee, el Trabajador escribe, el Verificador revisa). Cada puesto lo ocupa un modelo.
* **Reparto:** quién ocupa cada puesto. El tuyo se llama **Diario**.
* **Versión paralela:** una copia de trabajo del proyecto, en su propia carpeta, donde otra pestaña avanza sin tocar tus archivos. Nace con un propósito y desaparece cuando lo unes.

Toda esta parte se hace en Evento (camino A) o en Logística (camino B).

## Quién hace cada cosa

**Para qué:** saber qué modelo hace cada trabajo y cambiarlo cuando quieras, por ejemplo a uno que gaste menos.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Clic en **ORQUESTACIÓN**, arriba del panel → clic en **▸ REPARTO** para desplegarla (queda así) | "Reparto: Diario" y, en REPARTO, el modelo de cada puesto |
| 2 | **▸ PUESTOS** → **Verificador** | En el visor, "PUESTO · VERIFICADOR": qué hace y qué exige. PUESTOS trae todos los puestos del taller por nivel (Dirección, Control, Ejecución y Servicio), también los que todavía no se usan ("por medir"); en REPARTO están solo los que tienen un modelo |
| 3 | Escribe `Usa al Explorador para leer tareas.md y decirme qué pendientes quedan` → Enter | En el chat, "▸ explorador con…" y, en AGENTES, "↳ explorador": otro agente leyó y le contó al tuyo |
| 4 | **⚙ Repartos** → **Crear uno nuevo copiando "Diario"** → escribe `Ahorro` → Enter | En la barra, **Ahorro**: un segundo reparto, para cuando quieras gastar menos |
| 5 | Abajo del chat, en la barra, clic en **Ahorro** (al lado de **Normal**) → **Activar otro reparto** → **Diario** | En la barra, **Diario** otra vez: vuelves a tu reparto de siempre, y **Ahorro** queda guardado |

## Varios agentes a la vez

**Para qué:** ver al agente partir un trabajo en tareas y repartirlo entre varios ayudantes a la vez, y detener lo que corre de fondo.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 6 | Clic en **MAIN**, abajo del panel → escribe `Con una lista de tareas en TAREAS, revisa cada archivo .md de esta carpeta y dime en una línea qué tiene cada uno` → Enter | En TAREAS, una fila por archivo, con ✓ en cada una al terminar (si alcanzas a verlo, ◐ en la que está haciendo): así sigues un trabajo largo |
| 7 | Escribe `Usa dos Trabajadores en paralelo: uno escribe invitacion.md con la invitación al evento (16 de enero, 7 de la noche, en el salón) y el otro menu.md con un menú para 35 personas` → Enter | En AGENTES, dos "↳ trabajador:" en curso, al mismo tiempo |
| 8 | **▦ ver el tablero** | En el visor, "TABLERO DE TAREAS"; al final, "Hecho (2)" y **invitacion.md** y **menu.md** en ARCHIVOS |
| 9 | Escribe `Deja corriendo en segundo plano un contador que escriba cada 10 segundos cuántos días faltan para el 16 de enero` → Enter → clic en **PROCESOS** | El contador con ● verde: sigue corriendo aunque el agente ya terminó |
| 10 | Clic en el contador → **Detenerlo** | "Detenido:" en el chat y "PROCESOS ○" |

## Una versión paralela para el presupuesto

**Para qué:** que otra pestaña avance un tema por su cuenta, en su propia carpeta, y que tú decidas si su trabajo se une al tuyo.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 11 | Clic en **SESIONES**, abajo del panel | "①" con tu proyecto: tu pestaña |
| 12 | Escribe `Abre otra sesión con el propósito Presupuesto y pídele que escriba presupuesto.md con lo que cuesta el salón, la comida y la música` → Enter | Una pestaña nueva, la ②, que trabaja sola; en SESIONES, "②" con "● trabajando" |
| 13 | Quédate en tu pestaña → clic en **ARCHIVOS** → **▸ worktrees** | La carpeta **Presupuesto**: es la versión paralela, donde trabaja la ②. Tus archivos no cambian mientras tanto. Si la ventana del paso 14 sale antes, haz este paso igual: la ventana espera |
| 14 | Espera el aviso | La ventana "… Presupuesto pide unir: …": la ② terminó y te pide unir su trabajo al tuyo |
| 15 | **Esc** | "El pedido de unión de "Presupuesto" queda esperando: decídelo en la pestaña PR…": no se pierde si no decides ahora |
| 16 | Clic en **PR**, arriba del panel → en PEDIDOS DE UNIÓN, clic en **proposito-presupuesto** | Qué se hizo, sus archivos y **[ Unir a main ]**. PR reúne los pedidos de unión; con el proyecto en GitHub, también los de allá |
| 17 | Clic en **presupuesto.md** | En el visor, sus líneas nuevas con + |
| 18 | **[ Unir a main ]** → en la ventana del paso 14, **Unir y dar por culminado** | "Unido: … quedó culminado"; la ② se cierra sola, **presupuesto.md** aparece en ARCHIVOS y la carpeta **Presupuesto** ya no está dentro de **▸ worktrees**, que queda vacía hasta la próxima versión paralela |

## Reto

Escribe `Usa dos Exploradores en paralelo: uno lee invitacion.md y el otro menu.md, y dime en una línea qué dice cada uno` y presiona Enter. Lo lograste si **▦ ver el tablero** muestra a los dos en "Hecho (2)" y el agente te resume cada archivo.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| El agente te pregunta algo antes de hacerlo | Clic en la opción que propone (la que tiene **★**), o escribe `sí` → Enter |
| No aparece "▸ explorador": el agente lo leyó él mismo | Escribe `Hazlo con el Explorador, es para practicar` → Enter |
| TAREAS sigue en "sin tareas por ahora" | Escribe `Hazlo con la lista de tareas, es para practicar` → Enter |
| El agente dice que no conviene trabajar en paralelo | Escribe `Hazlo así, es para practicar` → Enter |
| En el paso 4, "Ya hay un reparto llamado "Ahorro"": ya lo creaste en el otro camino | **⚙ Repartos** → **Activar otro reparto** → **Ahorro**, y sigue en el paso 5 |
| La ② terminó y no pidió la unión | Clic en su nombre en SESIONES → escribe `Pide la unión` → Enter |
| En PR, "ninguna rama tiene trabajo nuevo" | La ② todavía no pidió la unión: espera el aviso del paso 14 |
| ⚠ arriba de REPARTO | Tienes cuentas de dos proveedores y el Verificador no usa la otra: sigue igual |

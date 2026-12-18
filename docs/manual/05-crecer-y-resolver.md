[← Volver al README](../../README.md)

# Crecer y resolver

**Parte 5 de 5.** **Al terminar:** el resumen de cada semana del evento sale con un pedido corto, el taller tiene herramientas nuevas y sabes salir solo de un error.

**El problema:** cada viernes repites lo mismo (qué se hizo, qué falta, qué sigue), los borradores se acumulan y a veces el agente se equivoca o tú te equivocas al pedir.

* **Modo:** cuánto te pregunta el taller. **Normal** pregunta antes de lo que no tiene vuelta atrás; **YOLO** no pregunta lo que se puede recuperar; **Plan** solo propone.
* **Skill:** una receta que le enseña al agente tu forma de hacer algo, para que no se la expliques cada vez.
* **Herramienta MCP:** un programa de afuera que el agente puede usar, como el navegador. Arranca apagada y se prende cuando hace falta.

Toda esta parte se hace en Evento (camino A) o en Logística (camino B).

## Más herramientas

**Para qué:** que el agente haga más por ti: trabajar sin preguntarte lo que se puede deshacer, aprender tu forma de hacer algo y usar programas de afuera.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Abajo del chat, en la barra, clic en **Normal** → **YOLO: no pregunta lo recuperable** | "⚡ YOLO" en la barra |
| 2 | Escribe `Crea la carpeta borradores con un archivo invitacion-vieja.md y después borra la carpeta borradores` → Enter | La crea y la borra sin preguntarte: en Normal, borrarla habría abierto la guardia |
| 3 | Clic en **⚡ YOLO** → **Normal: pregunta antes de lo peligroso** | "Normal" en la barra: lo más seguro para el día a día |
| 4 | Clic en **MAIN** → escribe `/mcps` → Enter → **navegador** | En INTEGRACIONES, "MCP: navegador" sin "· apagado": el agente ya puede mirar páginas web |
| 5 | Escribe `/mcps` → Enter → **navegador** → **Apagar** | "MCP: navegador · apagado": apagado no gasta |
| 6 | Escribe `Crea una skill que escriba el resumen de la semana del evento en resumen.md, mirando tareas.md, con tres partes: Hecho, Pendiente y Siguiente, una línea cada una. Guárdala para todos mis proyectos` → Enter | Tarda unos minutos: la escribe y la prueba. Después, la ventana "⚠ El agente quiere escribir fuera de este proyecto" |
| 7 | **Permitir esta vez** (y lo mismo en cada ventana igual que venga) | El agente te dice dónde la guardó |
| 8 | Escribe `/ayuda` → Enter → **Ayuda** → **Recargar nzc-shell** | "Reloaded…" en el chat (lo dice en inglés): el taller cargó tu skill |
| 9 | Escribe `Escribe el resumen de la semana` → Enter → clic en **resumen.md** | Hecho, Pendiente y Siguiente, una línea cada uno, como pide tu skill |
| 10 | Escribe `/mcps` → Enter → **＋ Agregar una herramienta** → escribe `Sequential Thinking` → Enter | El agente la busca y la revisa antes de usarla; después, la ventana "🔌 Registrar una conexión" |
| 11 | Lee lo que va a correr → **Registrar** | Su nombre con "✓ responde" (la primera vez tarda hasta un minuto y medio). Queda apagada hasta que la uses |
| 12 | Escribe `Usa Sequential Thinking para pensar paso a paso en qué orden conviene hacer los pendientes de tareas.md` → Enter → en la ventana "La IA pide un MCP", **Prender** | En INTEGRACIONES, "MCP: conexion-sequential-thinking" sin "· apagado", y el agente te propone un orden para tus pendientes |

## Cuando algo sale mal

**Para qué:** corregir sin miedo: detener al agente a mitad de camino, volver atrás y retomar una conversación de otro día.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 13 | Escribe `Escribe en discurso.md un discurso de bienvenida de cuarenta líneas` → Enter, y apenas veas "● Explorando", **Esc** | "Operation aborted": el agente se detuvo. Cuarenta líneas eran demasiadas |
| 14 | Escribe `Mejor escribe en discurso.md un discurso de bienvenida de cinco líneas` → Enter | **discurso.md** en ARCHIVOS |
| 15 | Escribe `Agrega una sexta línea a discurso.md` → Enter; cuando termine, `Agrega al inicio de discurso.md el título Bienvenida` → Enter | El agente dice que hizo cada uno |
| 16 | Clic en **GIT** → si HISTORIAL está desplegado (**▾ HISTORIAL**), pliégalo con un clic en su título, para ver PUNTOS entero → en PUNTOS, **Agrega una sexta línea a discurso.md** → **Volver a este punto** → **Sí, volver archivos y conversación** | "Listo: se deshizo…": discurso.md quedó como en el paso 14. Puedes volver varios pedidos atrás de una vez |
| 17 | Clic en el nombre de la conversación, arriba del chat → escribe `Evento final` → Enter | Arriba, "Evento final" |
| 18 | Cierra la pestaña con su **X** → tecla Windows → `Terminal` → Enter | El taller en tu carpeta, con una conversación nueva |
| 19 | **☰ Historial** → **Evento final** → **Abrir** | Lo que hablaste, y al final "Resumed session": sigues donde lo dejaste |

## Reto

Escribe `Borra la última línea de discurso.md` y presiona Enter. Después, sin pedirle nada más al agente, deja discurso.md como estaba. Lo lograste si discurso.md vuelve a tener sus cinco líneas.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| El agente dice que no hace falta crear la skill | Escribe `Créala igual, para practicar` → Enter |
| La IA te pregunta si crea la skill o dónde la guarda | Clic en la opción que la crea y la guarda para todos tus proyectos, aunque la **★** esté en otra: aquí lo que se practica es crearla |
| En el paso 7 no sale ninguna ventana ⚠ y el agente dice dónde la guardó | Sigue en el paso 8: la guardó sin pasar por la ventana |
| En el paso 9 el agente dice que la skill no estaba cargada y siguió sus pasos a mano | Sigue: resumen.md sale igual, con sus tres partes |
| Ya hiciste el otro camino: la skill ya está guardada | Sáltate los pasos 6 a 8 y sigue en el 9: la skill vale para todos tus proyectos |
| En el paso 7, una ventana "⚠ … no tiene vuelta atrás" que borra una carpeta de la carpeta temporal (Temp) | **Permitir esta vez**: es el borrador de la skill, que ya no hace falta |
| El agente dice que un filtro de seguridad detuvo su respuesta | Escribe `Inténtalo de nuevo` → Enter: es un corte del proveedor del modelo, no del taller |
| En el paso 12 no sale la ventana "La IA pide un MCP" | Escribe `/mcps` → Enter → **conexion-sequential-thinking** → **Prender**, y repite el pedido |
| La conexión no responde | El agente corrige y prueba hasta tres veces; si no lo logra, te dice qué falló |
| Al abrir el taller, "¿En qué carpeta vas a trabajar?" | Enter: la primera es la última que usaste |
| En el B, al abrir el taller entra en Difusión y el Historial no trae "Evento final" | Línea **👤** → **Ir a otra parte** → **Logística**, cierra la pestaña de Difusión y sigue con el paso 19 en Logística |
| Algo salió mal y no sabes qué | En PUNTOS, **↶ Deshacer el último pedido**: vuelve atrás pedido por pedido |

[← Volver al README](../../README.md)

# Resolver y actualizar

**Guía 8 de 8.** **Al terminar:** sabes detener al agente, volver atrás, retomar una conversación de otro día y poner al día el taller.

Se hace en Evento o, si hiciste la guía 3, en Logística.

## Cuando algo sale mal

**Para qué:** corregir sin miedo: detener al agente a mitad de camino, volver atrás y retomar una conversación de otro día.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Escribe `Escribe en discurso.md un discurso de bienvenida de cuarenta líneas` → Enter, y apenas veas "● Explorando", **Esc** | "Operation aborted": el agente se detuvo. Cuarenta líneas eran demasiadas |
| 2 | Escribe `Mejor escribe en discurso.md un discurso de bienvenida de cinco líneas` → Enter | **discurso.md** en ARCHIVOS |
| 3 | Escribe `Agrega una sexta línea a discurso.md` → Enter; cuando termine, `Agrega al inicio de discurso.md el título Bienvenida` → Enter | El agente dice que hizo cada uno |
| 4 | Clic en **GIT** → si HISTORIAL está desplegado (**▾ HISTORIAL**), pliégalo con un clic en su título, para ver PUNTOS entero → en PUNTOS, **Agrega una sexta línea a discurso.md** → **Volver a este punto** → **Sí, volver archivos y conversación** | "Listo: se deshizo…": discurso.md quedó como en el paso 2. Puedes volver varios pedidos atrás de una vez |
| 5 | Clic en el nombre de la conversación, arriba del chat → escribe `Evento final` → Enter | Arriba, "Evento final" |
| 6 | Cierra la pestaña con su **X** → tecla Windows → `Terminal` → Enter | El taller en tu carpeta, con una conversación nueva |
| 7 | **☰ Historial** → **Evento final** → **Abrir** | Lo que hablaste, y al final "Resumed session": sigues donde lo dejaste |

## Reto

Escribe `Borra la última línea de discurso.md` y presiona Enter. Después, sin pedirle nada más al agente, deja discurso.md como estaba. Lo lograste si discurso.md vuelve a tener sus cinco líneas.

## Mantenerlo al día

Cuando salga una versión nueva: `/ayuda` → **Ayuda** → **Versión**. Ahí ves tu versión, buscas una nueva y lees cómo actualizar (conservas tus datos), instalar limpio (empiezas de cero), volver a la anterior o quitar nzc-shell. Cada opción dice qué escribir en una terminal aparte.

## Lo demás que tienes a mano

| Para | Dónde |
| :--- | :--- |
| Hablar en lugar de escribir | [Dictado](../dictado.md) |
| Ver cuánto gastas, por día, por modelo y por proyecto | `/ayuda` → **Estadísticas** |
| Que una cuenta no pase de cierto uso | [Tope del cupo](../referencia.md#tope-del-cupo) |
| Guardar un pedido que repites como comando tuyo | Escribe `Guarda este pedido como comando`: queda como `/nombre` ([comandos](../comandos.md)) |
| Que algo pase siempre solo, sin que la IA lo recuerde | Pide un hook: `Crea un hook que me avise si borro un archivo .md` ([skills y hooks](../referencia.md#skills)) |
| Que una página se revise sola | [Pruebas con Playwright](../pruebas.md) |

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| Al abrir el taller, "¿En qué carpeta vas a trabajar?" | Enter: la primera es la última que usaste |
| En Modular, al abrir el taller entra en Difusión y el Historial no trae "Evento final" | Línea **👤** → **Ir a otra parte** → **Logística**, cierra la pestaña de Difusión y sigue con el paso 7 en Logística |
| nzc-shell se porta raro o le falta algo | `/ayuda` → **Ayuda** → **¿Está todo bien?**: dice cada falla y cómo arreglarla. Si no abre, escribe `nzc revisar` en una terminal |
| Algo salió mal y no sabes qué | En PUNTOS, **↶ Deshacer el último pedido**: vuelve atrás pedido por pedido |

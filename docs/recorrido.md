[← Volver al README](../README.md)

# El recorrido por la pantalla

La primera vez que abres nzc-shell, catorce tarjetas te muestran dónde está cada cosa. No gasta IA. Cada tarjeta sale junto a la zona de la que habla, y esa zona se remarca en color.

<img src="imagenes/recorrido.png" alt="La tarjeta «La pantalla» del recorrido, con las tres columnas remarcadas: el panel en naranja, el visor en verde y el chat en morado." width="100%">

* **Avanzar y volver:** Enter, → o un clic en **[ Siguiente › ]** avanzan; ← o **[ ‹ Anterior ]** vuelven.
* **Verlo otra vez:** `/ayuda` → **Ayuda** → **Recorrido de bienvenida**. Desde ahí también se puede saltar.
* **Lo que sigue:** la [guía 1](manual/01-entrar-y-ubicarte.md) te lleva de la mano en tu primer pedido.

## Las catorce tarjetas

| # | Tarjeta | Dónde | Qué te cuenta |
| :-- | :--- | :--- | :--- |
| 1 | **Bienvenido a nzc-shell** | Al centro | Tu taller de trabajo con IA. Tus proyectos viven en la carpeta Proyectos, de dos tipos: Monolítico: un solo trabajo, en una carpeta. Modular: partes que comparten la memoria. Si uno crece, pasa a Modular con un clic. Te muestro dónde está cada cosa: primero el chat y después el panel, pestaña por pestaña. Si no sabes qué hacer, escribe /ayuda. |
| 2 | **La pantalla** | Toda la pantalla | Izquierda (naranja): tus archivos y lo que pasa. Centro (verde): el visor, para leer y editar. Derecha (morado): el chat y, debajo, la barra con tu modelo y tu cupo. |
| 3 | **Hablar con el agente** | El cuadro del chat | Escribe en el cuadro y presiona Enter: el agente trabaja en tus archivos. Antes de algo sin vuelta atrás, te pregunta. |
| 4 | **La barra** | Debajo del chat | Debajo del cuadro, tu modelo y el modo: Normal, YOLO o Plan (en Plan, la IA propone y nada cambia hasta que apruebas). En la segunda fila, cuánto llevas: ctx es esta conversación; 5h y 7d, el cupo de tu cuenta. |
| 5 | **Tu proyecto y sus propósitos** | Línea 👤, arriba del chat | Con un clic en 👤 creas tu proyecto: va en tu carpeta Proyectos, en Monolítico si es un solo trabajo y en Modular si tiene partes que se unen; si uno monolítico crece, el mismo 👤 lo pasa a Modular con todo lo que tiene. Cada meta con final dentro de él es un propósito (en un evento, «Lugar y fecha» o «Presupuesto»), con su nota de avance para retomarlo otro día. |
| 6 | **Cuando algo sale mal** | Arriba del chat | Aquí, ☰ Historial retoma una conversación y + Nueva empieza otra. Esc detiene al agente, y para deshacer lo que hizo la IA está PUNTOS, en GIT. Casi todo tiene arreglo. |
| 7 | **ARCHIVOS** | Panel, arriba | Las carpetas y archivos de tu proyecto. Un clic en un archivo lo abre en el visor, para leerlo o editarlo. |
| 8 | **MEMORIA** | Panel, arriba | La IA guarda lo que le pides recordar ("Guarda: la reunión es los lunes"), y si ve algo que vale la pena, te pregunta con un clic si lo guarda. Aquí lo ves y lo corriges. Cuando la corriges a ella, anota el error para no repetirlo. |
| 9 | **GIT** | Panel, arriba | 💾 Guardar cambios guarda tu trabajo, y en PUNTOS, ↶ Deshacer vuelve atrás lo que hizo la IA, pedido por pedido. |
| 10 | **UNIR** | Panel, arriba | Pide «abre otra sesión con el propósito Presupuesto» y una pestaña nueva trabaja en una copia de tu proyecto, en ▸ worktrees, sin tocar tus archivos. Puedes tener varias a la vez. Cuando una termina, te pide unir: aquí ves qué cambió, archivo por archivo, y decides si la unes, si sigue trabajando o si la rechazas. |
| 11 | **ORQUESTACIÓN** | Panel, arriba | El modelo con quien conversas hace el trabajo. Si pides ayudantes ("que lo construya otro modelo", "dos en paralelo"), entran los demás niveles: Bajo construye y Medio revisa. Aquí eliges el modelo de cada nivel con un clic; si uno se queda sin cupo, entra otro de tus cuentas. |
| 12 | **MAIN** | Panel, abajo | Las TAREAS que cumple la IA, en AGENTES AHORA quiénes trabajan en este momento, tus CUENTAS con su consumo y las INTEGRACIONES. Ahí, 🧩 Skills y hooks le enseña tu forma de hacer algo, y los MCP son los programas de afuera que la IA puede usar, como el navegador: arrancan apagados para no gastar, los prendes con /mcps, y la IA te pide prender uno cuando lo necesita. |
| 13 | **PROYECTOS** | Panel, abajo | Cada proyecto con sus pestañas abiertas y sus propósitos; las que te necesitan, arriba. Un clic en una pestaña te lleva a ella. |
| 14 | **Listo** | Al centro | Cada tema, paso a paso, en las ocho guías: /ayuda → Ayuda → Manual. Este recorrido también está en /ayuda → Ayuda, y en /ayuda → Ayuda → Versión actualizas o quitas nzc-shell. Ya puedes empezar. |

<img src="imagenes/recorrido-git.png" alt="La tarjeta GIT del recorrido, junto al panel remarcado en naranja: explica cómo guardar y cómo deshacer." width="100%">

El detalle de cada zona está en [Espacio de trabajo](espacio-de-trabajo.md), y cómo funciona el recorrido por dentro, en [Recorrido de bienvenida](espacio-de-trabajo.md#recorrido-de-bienvenida).

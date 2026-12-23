[← Volver al README](../../README.md)

# Versiones paralelas

**Guía 6 de 8.** **Al terminar:** otra pestaña hizo un trabajo en su propia copia del proyecto, y tú decidiste si se unía.

* **Versión paralela:** una copia de trabajo del proyecto, en su propia carpeta, donde otra pestaña avanza sin tocar tus archivos. Nace con un propósito y desaparece cuando lo unes.

**Por qué conviene:** mientras tú sigues con una cosa, otra pestaña avanza la siguiente. Si sale bien, la unes con un clic; si no, la rechazas y tu proyecto queda como estaba. En un proyecto Modular, cada parte tiene sus propias versiones paralelas.

Se hace en Evento o, si hiciste la guía 3, en Logística.

## Pedirla, revisarla y unirla

**Para qué:** que otra pestaña arme el presupuesto por su cuenta y que tú decidas si su trabajo se une al tuyo.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Clic en **PROYECTOS**, abajo del panel | Tu proyecto abierto y, dentro, "①": tu pestaña |
| 2 | Escribe `Abre otra sesión con el propósito Presupuesto y pídele que escriba presupuesto.md con lo que cuesta el salón, la comida y la música` → Enter | Una pestaña nueva, la ②, que trabaja sola; en PROYECTOS, "②" con "● trabajando", dentro de tu proyecto |
| 3 | Quédate en tu pestaña → clic en **ARCHIVOS** → **▸ worktrees** | La carpeta **Presupuesto**: es la versión paralela, donde trabaja la ②. Tus archivos no cambian mientras tanto. Si la ventana del paso 4 sale antes, haz este paso igual: la ventana espera |
| 4 | Espera el aviso | La ventana "… Presupuesto pide unir: …": la ② terminó y te pide unir su trabajo al tuyo |
| 5 | **Esc** | "El pedido de unión de "Presupuesto" queda esperando: decídelo en la pestaña UNIR…": no se pierde si no decides ahora |
| 6 | Clic en **UNIR**, arriba del panel → en PEDIDOS DE UNIÓN, clic en **proposito-presupuesto** | **[ Unir a main ]**, qué se hizo y sus archivos. UNIR reúne los pedidos de unión; con el proyecto en GitHub, también los de allá |
| 7 | Clic en **presupuesto.md** | En el visor, sus líneas nuevas con + |
| 8 | **[ Unir a main ]** → en la ventana del paso 4, **Unir y dar por culminado** | "Unido: … quedó culminado"; la ② se cierra sola, **presupuesto.md** aparece en ARCHIVOS y la carpeta **Presupuesto** ya no está dentro de **▸ worktrees**, que queda vacía hasta la próxima versión paralela |

## Rechazarla y descartarla

**Para qué:** decir que no sin que quede rastro en tus archivos.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 9 | Clic en **MAIN** → escribe `Abre otra sesión con el propósito Música y pídele que escriba musica.md con tres canciones para la fiesta` → Enter | Otra pestaña nueva que trabaja sola en su versión paralela, **Música**, dentro de **▸ worktrees**. Tus archivos no cambian |
| 10 | Espera la ventana "… Música pide unir: …" → **Rechazar** → escribe `Mejor elijo la música yo` → Enter | "No se unió "Música"": musica.md no llega a tus archivos, y la pestaña de Música recibe tu motivo, para corregir y volver a pedir |
| 11 | Cierra la pestaña de Música con su **X** → clic en **UNIR** → en RAMAS, clic en **Música** → **Descartar** → **Sí, descartar y cerrar su propósito** | "Descartada: "Música"…": se borran su carpeta y sus guardados, su propósito queda cerrado y tus archivos quedan igual |

**Si dos cambian lo mismo,** no se une nada a medias: el taller lo avisa, la pestaña de la versión paralela lo resuelve y, si es una decisión tuya, te pregunta cuál de las dos queda.

**Si tu proyecto está en GitHub,** UNIR muestra también los pedidos de cambio abiertos allá. Cuando unes uno aquí, pídele a la IA `Sube main a GitHub`: allá queda como unido. Hace falta el programa `gh` con tu cuenta conectada.

## Reto

Pide otra versión paralela con un tema tuyo y, cuando pida unirse, elige **Ver los cambios** antes de decidir. Lo lograste si, al terminar, **RAMAS** solo muestra **main**.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| El agente dice que no conviene trabajar en paralelo | Escribe `Hazlo así, es para practicar` → Enter |
| La ② terminó y no pidió la unión | Clic en su nombre en PROYECTOS → escribe `Pide la unión` → Enter |
| En UNIR, "ninguna rama tiene trabajo nuevo" | La ② todavía no pidió la unión: espera el aviso del paso 4 |
| "No se unió: … cambiaron lo mismo en …" | La versión paralela y tu carpeta cambiaron el mismo archivo, y no quedó nada a medias. Clic en su pestaña → escribe `Resuelve el choque con main y vuelve a pedir la unión` → Enter |
| Al descartar, "La carpeta de … está en uso" | Cierra primero la pestaña de esa versión paralela y vuelve a **Descartar** |

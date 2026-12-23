[← Volver al README](../../README.md)

# Conectar herramientas

**Guía 7 de 8.** **Al terminar:** sabes prender, sumar y quitar una herramienta, y el agente aprendió una forma tuya de hacer algo.

* **Herramienta MCP:** un programa de afuera que el agente puede usar, como el navegador. Arranca apagada y se prende cuando hace falta.
* **Skill:** una receta que le enseña al agente tu forma de hacer algo, para que no se la expliques cada vez.
* **Conexión:** una herramienta MCP que sumaste tú. Vive en el proyecto donde la registras; en uno Modular, la usan todas sus partes.

Se hace en Evento o, si hiciste la guía 3, en Logística.

## Prender y apagar una que ya viene

**Para qué:** que el agente mire páginas web como lo haría una persona. Ya viene incluida.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Clic en **MAIN** → escribe `/mcps` → Enter → **navegador** | En INTEGRACIONES, "MCP: navegador" sin "· apagado": el agente ya puede mirar páginas web. Si no la ves, clic en "▾ … más", al pie del panel |
| 2 | Escribe `/mcps` → Enter → **navegador** → **Apagar** | "MCP: navegador · apagado": apagado no gasta |

## Sumar una y quitarla

**Para qué:** usar un programa de afuera desde el chat. Basta con su nombre: el agente lo busca, lo revisa y te muestra lo que va a correr antes de registrarlo. Aquí, una que piensa paso a paso y no pide claves; con otras (GitHub, por ejemplo) te dice qué clave falta y dónde ponerla, nunca en el chat.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 3 | Escribe `/mcps` → Enter → **＋ Agregar una herramienta** → escribe `Sequential Thinking` → Enter | El agente la busca y la revisa antes de usarla; después, la ventana "🔌 Registrar una conexión" |
| 4 | Lee lo que va a correr → **Registrar** | Su nombre con "✓ responde" (la primera vez tarda hasta un minuto y medio). Queda apagada hasta que la uses |
| 5 | Escribe `Usa Sequential Thinking para pensar paso a paso en qué orden conviene hacer los pendientes de tareas.md` → Enter → en la ventana "La IA pide un MCP", **Prender** | En INTEGRACIONES, "MCP: conexion-sequential-thinking" sin "· apagado", y el agente te propone un orden para tus pendientes |
| 6 | Escribe `/mcps` → Enter → **conexion-sequential-thinking** → **Quitar** → en "Borrar la conexión …", **Quitar** | "🔌 Sequential Thinking: conexión quitada", y sale de INTEGRACIONES: así sacas lo que ya no usas |

## Enseñarle tu forma de hacer algo

**Para qué:** no explicar lo mismo cada semana: una skill se escribe una vez y vale para todos tus proyectos.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 7 | Escribe `Crea una skill que escriba el resumen de la semana del evento en resumen.md, mirando tareas.md, con tres partes: Hecho, Pendiente y Siguiente, una línea cada una. Guárdala para todos mis proyectos` → Enter | La escribe y, para guardarla, sale la ventana "⚠ El agente quiere escribir fuera de este proyecto" |
| 8 | **Permitir esta vez** (y lo mismo en cada ventana igual que venga) | El agente la prueba con tu proyecto y te dice qué hace |
| 9 | Escribe `/ayuda` → Enter → **Ayuda** → **Recargar nzc-shell** | "Reloaded…" en el chat (lo dice en inglés): el taller cargó tu skill |
| 10 | Escribe `Escribe el resumen de la semana` → Enter → clic en **resumen.md** | Hecho, Pendiente y Siguiente, una línea cada uno, como pide tu skill |
| 11 | Clic en **MAIN** → **🧩 Skills y hooks** → tu skill, y después Esc | Aquí la lees, la mejoras, la apagas o vuelves a su versión anterior. Los errores que la IA repite también se ofrecen aquí para volverse una skill |

**¿La skill la escribió otra persona?** En **🧩 Skills y hooks → ＋ Traer de fuera** pegas su enlace o su carpeta: el taller la revisa, te dice qué hace y la guarda solo con tu clic. Si trae una trampa, no entra y te dice por qué.

## Juntar todo para un oficio

**Para qué:** que un proyecto tenga justo lo que ese trabajo necesita, y los demás no. Eso es un **perfil**: tu propio arnés, con skills, hooks, conexiones y tu forma de trabajar.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 12 | Clic en **MAIN** → **🧩 Skills y hooks** → **Perfiles** → **＋ Crear un perfil** → escribe `Eventos` → Enter → `Organizar eventos` → Enter | "Qué lleva Eventos", con tus skills y tus conexiones |
| 13 | Clic en tu skill (queda con **☑**) → **Listo, crear el perfil** → escribe `Escribe corto y en listas` → Enter | "Eventos", con lo que lleva y cómo trabaja |
| 14 | **Usarlo en este proyecto** → **Recargar ahora** | Desde aquí la IA trabaja con tu perfil en este proyecto; en los otros no cambia nada |
| 15 | **🧩 Skills y hooks** → **Perfiles** → **Eventos** → **Dejar de usarlo aquí** → **Dejar de usarlo** → **Después** | El proyecto queda como estaba y tu perfil sigue guardado |

**Llevarlo a otro equipo** arma un `.zip` en tus Descargas, sin tus claves. En el otro equipo entra por **＋ Traer de fuera → Un perfil**.

## Reto

Escribe `/mcps` → Enter y prende **context7**, que busca la documentación de los programas. Después, apágalo. Lo lograste si en INTEGRACIONES vuelve a decir "· apagado".

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| La IA te pregunta si crea la skill o dónde la guarda | Clic en la opción que la crea y la guarda para todos tus proyectos, aunque la **★** esté en otra: aquí lo que se practica es crearla |
| En el paso 8 no sale ninguna ventana ⚠ y el agente dice dónde la guardó | Sigue en el paso 9: la guardó sin pasar por la ventana |
| En el paso 10 el agente dice que la skill no estaba cargada y siguió sus pasos a mano | Sigue: resumen.md sale igual, con sus tres partes |
| La skill ya está guardada, de otra vez | Sáltate los pasos 7 a 9 y sigue en el 10: vale para todos tus proyectos |
| El agente dice que un filtro de seguridad detuvo su respuesta | Escribe `Inténtalo de nuevo` → Enter: es un corte del proveedor del modelo, no del taller |
| En el paso 5 no sale la ventana "La IA pide un MCP" | Escribe `/mcps` → Enter → **conexion-sequential-thinking** → **Prender**, y repite el pedido |
| Dice que falta el revisor de skills | **Instalar el revisor**: se baja una sola vez y toma unos dos minutos. Sin él, ninguna skill de fuera entra |
| La conexión no responde | El agente corrige y prueba hasta tres veces; si no lo logra, te dice qué falló |

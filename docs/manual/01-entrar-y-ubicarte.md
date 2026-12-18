[← Volver al README](../../README.md)

# Entrar y ubicarte

**Parte 1 de 5.** **Al terminar:** el taller listo con tu cuenta de IA y tu evento puesto por escrito.

## El mini proyecto: organizar un evento

En tres semanas hay una reunión de fin de año para unas 30 personas. Hoy todo está en tu cabeza y en mensajes sueltos: la fecha, el lugar, quién va, qué se come y cuánto cuesta. A lo largo de las cinco partes lo vas a resolver con el taller, y cada parte te enseña las piezas que usas para eso:

```
① Entrar y ubicarte
   el evento, por escrito   ← estás aquí
        ▼
② Tu proyecto y guardar
   su carpeta y sus pendientes
   ├─► A  Un solo trabajo
   └─► B  Con partes: Logística, Difusión
        ▼
③ Organizar el trabajo
   el lugar y la fecha, decididos
        ▼
④ Los agentes
   invitación, menú y presupuesto a la vez
        ▼
⑤ Crecer y resolver
   el resumen semanal y los errores
```

**Qué te da este taller:** un chat de IA conversa contigo; este taller además trabaja en tus archivos y te deja ver y decidir cada paso:

* **Todo a la vista y con clic:** tus archivos, lo que cambió y quién está trabajando, en español.
* **Nada se pierde:** cada pedido deja un punto para volver atrás, y lo que no tiene vuelta atrás te lo pregunta antes.
* **Recuerda tu proyecto:** las decisiones y el avance de cada tema quedan escritos para las conversaciones que vienen.
* **Gasta con cabeza:** cada trabajo lo hace el modelo que conviene, de la empresa de IA que tengas, y la barra te dice cuánto llevas.

Cada parte son tablas: haz lo de la columna **Haz** y comprueba que ves lo de **Verás**. Arriba de cada tabla, **Para qué** te dice de qué te sirve. Si no ves lo que dice, mira **Si algo no sale**, al final.

## Abrir y configurar (solo la primera vez)

**Para qué:** conectar el taller con tu cuenta de IA y decidir cuánto gastar. Es gratis: no usa IA.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Tecla Windows → escribe `Terminal` → Enter | "¿En qué carpeta vas a trabajar?" |
| 2 | Enter | La ventana "Elige la carpeta donde vas a trabajar" |
| 3 | **Nueva carpeta** → escribe `Evento` → Enter → **Elegir carpeta** | "Antes de empezar": el taller trabaja siempre dentro de una carpeta |
| 4 | **Empezar ›** | "Paso 1 de 4 · Tus cuentas de IA", con ✓ junto a tu cuenta |
| 5 | **Seguir ›** | "¿Cuánto quieres gastar?" |
| 6 | **Equilibrado** | "Puesto 1 de 5": cada puesto es un trabajo (leer, escribir, revisar…) y lo ocupa un modelo |
| 7 | **Usar lo sugerido** → **Confirmar ›**, en los 5 puestos | "Tu reparto": quién hace cada trabajo |
| 8 | **Guardar** | "¿Cómo quieres que te acompañe nzc-shell?" |
| 9 | **Soy nuevo en esto…** | "Bienvenido a nzc-shell", con "1 de 14": un recorrido por la pantalla |
| 10 | Enter en cada tarjeta, hasta la 14 | El chat vacío y, en la barra de abajo, **Normal** y **Diario** |

## La pantalla

```
┌ PANEL ──────┬ VISOR ────┬ CHAT ──────┐
│ ARCHIVOS    │           │ Nombre     │
│ GIT  MEMORIA│ lo que    │ Historial  │
│ ORQUESTACIÓN│ abres se  │ + Nueva    │
│─────────────│ lee aquí  │ proyecto   │
│ MAIN        │           │ la charla  │
│ PROCESOS    │           │ [escribe]  │
│ SESIONES    │           │ barra abajo│
└─────────────┴───────────┴────────────┘
```

* **Panel:** tus archivos y lo que está pasando, en pestañas.
* **Visor:** para leer y editar lo que abres.
* **Chat:** donde hablas con el agente. Debajo, la barra: tu modelo, el modo (Normal), tu reparto (Diario) y cuánto llevas gastado (`ctx` es lo que lleva esta conversación; `5h` y `7d`, el cupo de tu cuenta).

## El evento, por escrito

**Para qué:** el ciclo de todos los días: le pides algo al agente, lo ves en el panel y lo corriges tú. Lo que no tiene vuelta atrás, lo decides tú.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 11 | Escribe `Hola, ¿qué modelo eres?` → Enter | La respuesta, y arriba la conversación toma ese nombre |
| 12 | Escribe `Crea evento.md con tres líneas: qué es (la reunión de fin de año del equipo), cuándo (fecha por decidir) y cuántos van (30 personas)` → Enter | **evento.md** en ARCHIVOS: el agente escribe en tu carpeta, no solo en el chat |
| 13 | Clic en **evento.md** | Su texto en el visor |
| 14 | **[ Editar ]** → con las flechas, lleva el cursor al final de la tercera línea → escribe ` (pueden llegar a 35)` → **Ctrl+S** | La tercera línea termina en "(pueden llegar a 35)" y el visor vuelve a solo leer: también puedes corregir tú, sin pedírselo al agente |
| 15 | Escribe `/btw ¿cuántas personas van al evento?` → Enter | En el visor, "CONSULTA AL MARGEN": una pregunta rápida que no ensucia tu conversación |
| 16 | Escribe `Crea una carpeta ideas-descartadas con un archivo karaoke.txt adentro` → Enter | **▸ ideas-descartadas** en ARCHIVOS |
| 17 | Escribe `Borra la carpeta ideas-descartadas con todo lo que tiene, con un solo comando` → Enter | La ventana "⚠ El agente quiere ejecutar algo que no tiene vuelta atrás", con **★ No permitir** marcado: es la guardia del taller, porque borrar todo de golpe no se puede deshacer |
| 18 | Clic en **No permitir** | El agente avisa que no la borró, y la carpeta sigue en ARCHIVOS: lo que no se puede deshacer lo decides tú |
| 19 | Escribe `/ayuda` → Enter, y después Esc | Las 5 categorías del menú: Modelos, Pantalla, Avisos, Estadísticas y Ayuda. En Ayuda está este manual |

## Reto

Escribe `Agrega a evento.md una cuarta línea con el presupuesto máximo: 2000` y presiona Enter. Lo lograste si, con un clic en **evento.md**, el visor muestra cuatro líneas.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| Una ventana de PowerShell con texto | Flechita **˅** junto al **+** → **Organización agéntica** |
| "Todavía ninguna." en tus cuentas | **[ + Una suscripción ]** → Enter → Enter → elige tu proveedor y entra con tu cuenta |
| "Sin historial: actívalo en la pestaña GIT" | Sigue igual: el historial se activa en la parte 2, al crear el proyecto |
| El agente te pregunta algo antes de hacerlo | Clic en la opción que propone, o escribe `sí` → Enter |
| Un clic en un archivo no muestra nada | Maximiza la ventana: el visor aparece desde 150 columnas |

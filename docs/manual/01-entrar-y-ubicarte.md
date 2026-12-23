[← Volver al README](../../README.md)

# Entrar y ubicarte

**Guía 1 de 8.** **Al terminar:** el taller listo con tu cuenta de IA, y sabes pedir algo, verlo y corregirlo.

## Las ocho guías

Cada guía enseña un tema. Si es tu primera vez, síguelas en orden: usan un mismo ejemplo corto, un evento, solo para tener algo que escribir. Si ya usas el taller, abre la que necesites.

```
① Entrar y ubicarte     ← estás aquí
        ▼
② Proyecto Monolítico
   una carpeta, un solo trabajo
        ▼  si crece, un clic
③ Proyecto Modular
   partes que comparten la memoria
        ▼
④ Propósitos, modos y memoria
⑤ Agentes y niveles
⑥ Versiones paralelas
⑦ Conectar herramientas
⑧ Resolver y actualizar
```

**¿Monolítico o Modular?** Todos tus proyectos viven en una carpeta general, **Proyectos**, dividida en dos:

| Tipo | Elígelo cuando… | Por ejemplo |
| :--- | :--- | :--- |
| **Monolítico** (un solo trabajo) | todo es una sola cosa, en una carpeta | una página web, un informe, un curso |
| **Modular** (con partes que se unen) | son varios productos que avanzan por su lado y comparten lo decidido | un sistema y su página web |

Si dudas, empieza con Monolítico: pasa a Modular con un clic, sin rehacer nada (guía 3). Las guías 4 a 8 funcionan igual en los dos.

**Qué te da este taller:** un chat de IA conversa contigo; este taller además trabaja en tus archivos y te deja ver y decidir cada paso:

* **Todo a la vista y con clic:** tus archivos, lo que cambió y quién está trabajando, en español.
* **Nada se pierde:** cada pedido deja un punto para volver atrás, y lo que no tiene vuelta atrás te lo pregunta antes.
* **Recuerda tu proyecto:** las decisiones y el avance de cada tema quedan escritos para las conversaciones que vienen.
* **Gasta con cabeza:** cada trabajo lo hace el modelo que conviene, de la empresa de IA que tengas, y la barra te dice cuánto llevas.
* **Varios trabajos a la vez, sin pisarse:** pides una versión paralela y otra pestaña avanza un tema en su propia copia del proyecto. Tus archivos no cambian hasta que tú decides unirla, y si no te convence, la descartas sin dejar rastro.
* **Conecta programas de afuera:** el navegador ya viene incluido y puedes sumar otras herramientas con un clic. La IA te pide prenderlas solo cuando le hacen falta, así no gastan mientras no se usan.

Cada guía son tablas: haz lo de la columna **Haz** y comprueba que ves lo de **Verás**. Si no ves lo que dice, mira **Si algo no sale**, al final.

## Abrir y configurar (solo la primera vez)

**Para qué:** conectar el taller con tu cuenta de IA y decidir cuánto gastar. Es gratis: no usa IA.

| # | Haz | Verás |
| :-- | :--- | :--- |
| 1 | Tecla Windows → escribe `Terminal` → Enter | "¿En qué carpeta vas a trabajar?" |
| 2 | Enter | La ventana "Elige la carpeta donde vas a trabajar" |
| 3 | **Nueva carpeta** → escribe `Proyectos` → Enter → doble clic en **Proyectos** → **Nueva carpeta** → escribe `Evento` → Enter → **Elegir carpeta** | "Antes de empezar": el taller trabaja siempre dentro de una carpeta |
| 4 | **Empezar ›** | "Paso 1 de 4 · Tus cuentas de IA", con ✓ junto a tu cuenta |
| 5 | **Seguir ›** | "¿Cuánto quieres gastar?" |
| 6 | **Equilibrado** | "Nivel 1 de 3 · Alto · decide y hace el trabajo": el trabajo se reparte en tres niveles (alto decide y hace el trabajo, medio revisa, bajo ayuda) y cada uno lo ocupa un modelo |
| 7 | **Usar lo sugerido** → **Confirmar ›**, en los 3 niveles | "Tu asignación": quién trabaja en cada nivel |
| 8 | **Guardar** → en "¿En qué carpeta van los proyectos?", la primera opción (la carpeta Proyectos donde está Evento) | "¿Cómo quieres que te acompañe nzc-shell?". Dentro de Proyectos, el taller creó **Monolítico** y **Modular** |
| 9 | **Soy nuevo en esto…** → en "¿Qué hace la IA antes de algo peligroso?", **Normal** → en "¿Con qué nombre quieres firmar…?", tu nombre → Enter → en "¿Y tu correo?", tu correo o solo Enter (si ya usas Git con tu nombre, estas dos no salen) | "Bienvenido a nzc-shell", con "1 de 14": un [recorrido por la pantalla](../recorrido.md) |
| 10 | Enter en cada tarjeta, hasta la 14 → en "Penúltimo paso: que nzc-shell te conozca", **Ahora no** (lo haces cuando quieras, desde PRIMEROS PASOS, en MAIN) | El chat vacío y, en la barra de abajo, **Normal** y **Un proveedor** (con más de una cuenta conectada, **Varios proveedores**) |

## La pantalla

```
┌ PANEL ──────┬ VISOR ────┬ CHAT ──────┐
│ ARCHIVOS    │           │ Nombre     │
│ MEMORIA UNIR│ lo que    │ Historial  │
│ GIT  ORQUES.│ abres se  │ + Nueva    │
│─────────────│ lee aquí  │ proyecto   │
│ MAIN        │           │ la charla  │
│ PROYECTOS   │           │ [escribe]  │
│             │           │ barra abajo│
└─────────────┴───────────┴────────────┘
```

* **Panel:** tus archivos y lo que está pasando, en pestañas.
* **Visor:** para leer y editar lo que abres.
* **Chat:** donde hablas con el agente. Debajo, la barra: tu modelo, el modo (Normal), tu asignación (Un proveedor) y cuánto llevas gastado (`ctx` es lo que lleva esta conversación; `5h` y `7d`, el cupo de tu cuenta).

## Pedir, ver y corregir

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
| 19 | Escribe `/ayuda` → Enter, y después Esc | Las 6 categorías del menú: Modelos, Skills, hooks y MCP, Pantalla, Avisos, Estadísticas y Ayuda. En Ayuda está este manual |

## Reto

Escribe `Agrega a evento.md una cuarta línea con el presupuesto máximo: 2000` y presiona Enter. Lo lograste si, con un clic en **evento.md**, el visor muestra cuatro líneas.

## Si algo no sale

| Ves | Haz |
| :--- | :--- |
| Una ventana de PowerShell con texto | Flechita **˅** junto al **+** → **Organización agéntica** |
| Ya tienes una carpeta **Proyectos** | En el paso 3, entra a ella y crea **Evento** adentro |
| "Todavía ninguna." en tus cuentas | **[ + Una suscripción ]** → clic en tu suscripción (Claude o ChatGPT) → **[ Copiar enlace ]** → pégalo en tu navegador y entra con tu cuenta. Con Claude, pega en la ventana el código que te muestra la página |
| En una conversación nueva vuelve la ventana "…que nzc-shell te conozca" | **Ahora no** para seguir, o **Empezar** para contestar unas preguntas cortas. Deja de salir cuando le cuentas algo de ti |
| "Sin historial: actívalo en la pestaña GIT" | Sigue igual: el historial se activa en la guía 2, al crear el proyecto |
| El agente te pregunta algo antes de hacerlo | Clic en la opción que propone, o escribe `sí` → Enter |
| Un clic en un archivo no muestra nada | Maximiza la ventana: el visor aparece desde 150 columnas |

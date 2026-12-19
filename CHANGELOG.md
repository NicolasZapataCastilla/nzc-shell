# Versiones

Qué trae cada versión de nzc-shell, de la más nueva a la más antigua. Cada versión publicada tiene su página en **[Releases de GitHub](https://github.com/NicolasZapataCastilla/nzc-shell/releases)**, con el instalador listo para bajar.

## Cómo se numeran

* Tres números, `X.Y.Z` ([versionado semántico](https://semver.org/lang/es/)): el del medio sube cuando llega algo nuevo, el último cuando solo se arregla algo, y el primero cuando un cambio obliga a hacer algo para seguir usándolo. Mientras se construye, el primer número es 0.
* Cada versión publicada lleva su etiqueta en Git (`v0.11.4`) y su número en `package.json`, en la portada y en la guía de instalación.
* Un cambio que obliga a hacer algo para seguir usando nzc-shell se marca como **⚠ obliga** y dice qué hacer.

## 0.11.4

* **Sumar un extra después de instalar:** el instalador ya no falla cuando se suma uno solo, por ejemplo el dictado, con el navegador ya instalado.
* **La versión, a la vista:** /ayuda → Ayuda → Versión muestra la de nzc-shell y la de Pi.
* **Pruebas más aisladas:** las de pantalla cargan el código del repositorio aunque el equipo tenga nzc-shell instalado, y no dejan carpetas temporales en tu lista de carpetas recientes.

## 0.11.3

* **Bajar el instalador con un clic:** la portada enlaza directo al zip de la última versión.
* **La cuenta de Claude** figura como conectada solo cuando Claude Code ya tiene tu sesión: la configuración inicial no deja seguir sin conectarla ([docs/orquestacion.md](docs/orquestacion.md)).
* **Sin el aviso de skills al abrir:** la ficha de la skill `crear-mcp` se lee bien.

## 0.11.2

* **Proyecto movido a una carpeta nueva:** al aceptar «Sí, traer y reparar», la pestaña pasa sola a una conversación nueva que ya usa la memoria del proyecto; la anterior queda en ☰ Historial ([docs/proyectos-y-propositos.md](docs/proyectos-y-propositos.md)).
* **Documentos al día:** la portada, la guía de instalación, la terminal y la orquestación dicen solo lo que funciona hoy.

## 0.11.1

* **Memoriam 0.13.0:** la memoria usa el motor de Engram 3.8.0, que queda fijo. Las memorias que ya existen se abren sin cambios.
* **La revisión antes de guardar** deja pasar los comentarios originales del motor heredado de Memoriam, como ya hacía la revisión de comentarios ([docs/git-y-puntos.md](docs/git-y-puntos.md)).
* **Pruebas más firmes:** la del tablero de propósitos usa una terminal ancha, así un nombre de equipo largo no parte sus columnas, y la de la pestaña MEMORIA espera a que el motor esté listo.

## 0.11.0

Primera versión publicada. Trae:

* **Instalador para Windows:** un zip con doble clic que deja todo en una carpeta propia, comprueba cada bajada con su huella y se quita con `nzc desinstalar` ([docs/instalacion.md](docs/instalacion.md)).
* **Todo con clics:** tres columnas (proyectos y pestañas, chat, paneles), menús y ventanas que se cliquean; al escribir "/" solo aparecen /ayuda, /btw y /mcps.
* **Proyectos y propósitos:** cada trabajo se hace en un proyecto y con un propósito, con su nota de estado, su tablero y el tiempo y los tokens de cada uno ([docs/proyectos-y-propositos.md](docs/proyectos-y-propositos.md)).
* **ODD, el método de trabajo:** el plan se entiende antes de empezar, cada cambio lleva su nivel de riesgo y el plan aprobado corre solo hasta que hace falta una decisión tuya ([docs/metodologia.md](docs/metodologia.md)).
* **Guardar y volver atrás:** puntos de vuelta, Git con clics y el código revisado antes de cada guardado ([docs/git-y-puntos.md](docs/git-y-puntos.md)).
* **Memoria a pedido con Memoriam:** el agente guarda solo cuando se lo pides, y la pestaña MEMORIA muestra, corrige y olvida lo guardado ([docs/memoria.md](docs/memoria.md)).
* **Tú tienes el control:** los modos Normal, ⚡ YOLO y 📋 Plan, la guardia de comandos, el candado de claves y lo que llega de afuera como datos, no como órdenes ([docs/modos-de-permiso.md](docs/modos-de-permiso.md)).
* **Cuidar tu gasto:** a la IA le llega solo lo que cada tarea necesita y un aviso llega antes del tope de tu suscripción.
* **Ayudantes en paralelo:** puestos con su modelo y su nivel, y un revisor de otra familia ([docs/orquestacion.md](docs/orquestacion.md)).
* **Conexiones, skills y hooks propios:** conexiones MCP apagadas al abrir, herramientas propias que el agente guarda con tu clic y un recetario de comandos.
* **Voz, sonidos, navegador y pruebas:** dictado local, avisos con sonido, navegador para la web y recetas de Playwright ([docs/pruebas.md](docs/pruebas.md)).
* **El manual en cinco partes,** para aprender usándolo ([docs/manual](docs/manual)).

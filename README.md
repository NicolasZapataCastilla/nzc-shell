<a id="arriba"></a>

<div align="center">

<h1>nzc-shell</h1>

<p><strong>Trabaja con IA en tus proyectos, viendo cada cambio y con la última palabra.</strong></p>

<p>
<a href="#-empezar"><strong>Empezar</strong></a> &bull;
<a href="docs/recorrido.md"><strong>Recorrido</strong></a> &bull;
<a href="#-el-manual-en-ocho-guías"><strong>Manual</strong></a> &bull;
<a href="docs/funciones.md"><strong>Todo lo que hace</strong></a> &bull;
<a href="docs/README.md"><strong>Documentación</strong></a> &bull;
<a href="SEGURIDAD.md"><strong>Seguridad</strong></a>
</p>

<p>Versión 1.0.0 &bull; Windows 10 y 11 &bull; en español &bull; licencia MIT</p>

<img src="docs/imagenes/pantalla.png" alt="La pantalla de nzc-shell: a la izquierda los archivos del proyecto, al medio el presupuesto de una feria y a la derecha la conversación con la IA, que explica qué cambió." width="100%">

</div>

nzc-shell es un programa para trabajar con inteligencia artificial sobre tus propios archivos: documentos, páginas web, código o lo que uses en tu oficio. Tienes tus carpetas, lo que se está haciendo y la conversación en una sola ventana, y casi todo se maneja con el mouse. Usa la cuenta de IA que ya tienes: hoy, Claude, ChatGPT o DeepSeek.

## 🎯 Para quién es

* **Para quien quiere usar IA en su trabajo, programe o no:** escribes lo que necesitas, ves qué cambió y decides si queda.
* **Para quien ya usa un agente de IA** y quiere orden: un lugar por proyecto, memoria, varias cuentas y varios trabajos a la vez.

## 💡 Qué lo hace distinto

### Ves cada cambio y puedes volver atrás

Lo que la IA agrega o quita se ve en colores antes de guardarlo. Antes de cada pedido queda un punto de regreso: **↶ Deshacer** devuelve los archivos y la conversación. Git trabaja por debajo, sin que tengas que aprender sus comandos.

<img src="docs/imagenes/cambios.png" alt="La pestaña GIT con el archivo presupuesto.md y, al lado, las líneas que cambiaron: en rojo lo que había y en verde lo nuevo." width="100%">

### Te pregunta antes de lo delicado

Borrar, publicar o tocar algo fuera de tu proyecto espera tu clic. La IA no abre los archivos de claves que nzc-shell reconoce, y lo que llega de internet no le da órdenes. Ninguna protección lo ve todo: los [límites conocidos](SEGURIDAD.md#límites-conocidos) están escritos.

<p align="center"><img src="docs/imagenes/permiso.png" alt="Una ventana que avisa que la IA quiere borrar la carpeta Afiches, con las opciones para permitirlo o no." width="620"></p>

### Recuerda tu proyecto y reparte el trabajo entre tus cuentas

* **Memoria:** guarda las decisiones que le pides recordar, por proyecto y en tu computadora. En otra conversación, u otro día, ya las sabe.
* **Tus cuentas:** eliges qué modelo decide y hace el trabajo, cuál revisa y cuál ayuda. Avisa antes de que se acabe tu cupo.
* **A tu medida:** le enseñas tu forma de trabajar y la guardas en un [perfil](docs/referencia.md#perfiles) para tu oficio. Lo que escribió otra persona [se revisa antes de entrar](docs/referencia.md#traer-de-fuera-con-seguridad).

La lista completa está en [Todo lo que puedes hacer](docs/funciones.md).

## ⚡ Empezar

Necesitas Windows 10 u 11, [Git para Windows](https://git-scm.com/downloads/win) y al menos una cuenta de IA: una suscripción como Claude Pro o ChatGPT Plus, o la clave de API de un modelo.

1. **Baja el instalador:** [nzc-shell-instalador-windows.zip](https://github.com/NicolasZapataCastilla/nzc-shell/releases/latest/download/nzc-shell-instalador-windows.zip).
2. **Ábrelo:** clic derecho → **Extraer todo**, y doble clic en **Instalar nzc-shell.cmd**. Windows avisa la primera vez, porque el instalador no tiene un certificado de Microsoft: **Más información** → **Ejecutar de todas formas**. Si quieres comprobar el archivo antes, su huella está en [Releases](https://github.com/NicolasZapataCastilla/nzc-shell/releases).
3. **Lee el plan y acepta:** dice qué baja, cuánto pesa y qué cambia. Al terminar, escribe `nzc` en una terminal y sigue los pasos de la pantalla.

Todo queda en su propia carpeta, sin tocar tus otros programas. `nzc actualizar` trae la última versión, `nzc revisar` dice si algo está mal y cómo arreglarlo, y `nzc desinstalar` lo quita y conserva tus datos, si no dices lo contrario.

La primera vez, un [recorrido de catorce tarjetas](docs/recorrido.md) te muestra dónde está cada cosa, sin gastar IA.

¿Primera vez con una terminal, o una computadora en blanco? La [guía de instalación](docs/instalacion.md) va paso a paso.

```mermaid
flowchart LR
    A["Instalar"] --> B["Conectar<br/>tu cuenta de IA"] --> C["Crear o traer<br/>un proyecto"] --> D["Pedir algo<br/>en el chat"]
```

## 📂 Con un proyecto que ya tienes

Abre una terminal en su carpeta, escribe `nzc` y elige 👤 → **＋ Crear proyecto** → **Monolítico · un solo trabajo**. Tus archivos, tu historia de Git y tus instrucciones para otras IA quedan como estaban. Si usabas Claude Code en esa carpeta, puedes traer también lo que recordaba. [Qué se suma y qué no se toca](docs/proyectos-y-propositos.md#traer-un-proyecto-que-ya-tienes).

## 🔁 Cómo es cada pedido

```mermaid
flowchart TB
    A["Pides algo y queda un punto para volver"] --> C{"¿Es delicado?"}
    C -->|"Sí"| D["Te pregunta"]
    C -->|"No"| E["Lo hace y lo comprueba"]
    D -->|"Con tu clic"| E
    E --> F["Ves los cambios"]
    F --> G["Guardas"]
    F --> H["Deshaces"]
```

Lo chico se hace directo. Lo grande lleva un plan que entiendes antes de empezar y puedes retomar otro día. Algo está terminado cuando se comprobó, no cuando la IA dice que terminó. El recorrido entero está en [De punta a punta](docs/README.md#de-punta-a-punta) y la forma de trabajo, en [Metodología](docs/metodologia.md).

## 📖 El manual, en ocho guías

Cada paso dice dónde hacer clic y qué verás. También están dentro del programa, en `/ayuda` → Ayuda → Manual.

| Guía | Al terminar |
| :--- | :--- |
| [1. Entrar y ubicarte](docs/manual/01-entrar-y-ubicarte.md) | Tienes tu cuenta conectada y sabes pedir algo, verlo y corregirlo |
| [2. Proyecto Monolítico](docs/manual/02-proyecto-monolitico.md) | Tienes un proyecto con memoria, y sabes guardar y volver atrás |
| [3. Proyecto Modular](docs/manual/03-proyecto-modular.md) | Tu proyecto creció a dos partes que comparten la memoria |
| [4. Propósitos, modos y memoria](docs/manual/04-propositos-modos-y-memoria.md) | Decidiste un tema y nzc-shell lo recuerda en cualquier conversación |
| [5. Agentes y niveles](docs/manual/05-agentes-y-niveles.md) | Sabes qué modelo hace cada trabajo y cómo poner a varios a la vez |
| [6. Versiones paralelas](docs/manual/06-versiones-paralelas.md) | Otra pestaña trabajó en su copia y tú decidiste si se unía |
| [7. Conectar herramientas](docs/manual/07-conectar-herramientas.md) | Sabes sumar programas, enseñarle tu forma de trabajar y traer lo de otros con seguridad |
| [8. Resolver y actualizar](docs/manual/08-resolver-y-actualizar.md) | Sabes detener, volver atrás, retomar otro día y actualizar |

## 🔧 Por dentro

nzc-shell corre sobre el agente [Pi](https://pi.dev) 1.5.0 y guarda sus recuerdos con [Memoriam](https://github.com/NicolasZapataCastilla/memoriam). Sus piezas tienen versión fija y cada extensión se puede quitar sola.

* **[Documentación](docs/README.md):** un documento por tema y el mapa completo.
* **[Compruébalo en tu equipo](docs/pruebas.md#comprueba-nzc-shell-en-tu-equipo):** las pruebas que puedes correr sin gastar IA, y cómo poner a prueba sus defensas.
* **[Seguridad](SEGURIDAD.md):** qué cuida, qué no alcanza a ver y cómo avisar una falla en privado.
* **[Versiones](CHANGELOG.md)** y **[cómo proponer un cambio](CONTRIBUIR.md)**.

> **Hasta dónde llega hoy.** Funciona en Windows, para una persona, y está probado con Claude, ChatGPT y DeepSeek. Más proveedores, y los modelos que corren en tu propia computadora, quedan para próximas versiones.

## 🤝 Licencia y créditos

nzc-shell se publica con licencia [MIT](LICENSE).

¿Encontraste una falla o quieres sumar algo? [Cuéntalo en Issues](https://github.com/NicolasZapataCastilla/nzc-shell/issues) o manda un pull request: [cómo proponer un cambio](CONTRIBUIR.md).

Usa, con sus licencias: [Pi](https://pi.dev), [pi-claude-bridge](https://github.com/elidickinson/pi-claude-bridge), [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp), [pi-web-access](https://github.com/nicobailon/pi-web-access), [Handy](https://github.com/cjpais/Handy) y [Playwright](https://playwright.dev). El código de terceros incluido, con su origen y su licencia, está en [AVISOS-DE-TERCEROS.md](AVISOS-DE-TERCEROS.md).

<div align="right"><a href="#arriba">Volver arriba</a></div>

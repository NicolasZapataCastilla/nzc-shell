[← Volver al README](../README.md)

# Documentación de nzc-shell

Para aprender a usarlo, empieza por el [manual, en ocho guías](manual/01-entrar-y-ubicarte.md). Aquí está el detalle de cada tema.

| Dónde | Qué hay |
| :--- | :--- |
| [Todo lo que puedes hacer](funciones.md) | La lista completa de funciones, por tema |
| [El recorrido por la pantalla](recorrido.md) | Las catorce tarjetas que te reciben la primera vez |
| [Instalación](instalacion.md) | De Windows en blanco a nzc-shell funcionando |
| [Espacio de trabajo](espacio-de-trabajo.md) | Las columnas, la barra, el panel y las piezas de la pantalla |
| [Proyectos y propósitos](proyectos-y-propositos.md) · [Git y puntos](git-y-puntos.md) | Para quién y para qué se trabaja, y cómo se guarda y se deshace |
| [Sesiones y agentes](sesiones.md) · [Procesos](procesos.md) · [Pruebas](pruebas.md) | Trabajo en paralelo, en segundo plano y verificado |
| [Modos de permiso y seguridad](modos-de-permiso.md) · [Comandos](comandos.md) | El control y la lista de comandos |
| [Dictado](dictado.md) · [Sonidos](sonidos.md) · [Terminal](terminal.md) | Voz, avisos y la ventana |
| [Memoria](memoria.md) · [Conexiones](conexiones.md) · [Navegador, web y MCP](navegador-y-web.md) · [herdr](herdr.md) | Lo que se conecta a nzc-shell |
| [Portabilidad](portabilidad.md) | Qué depende de cada equipo y cómo se recrea en otro |
| [Metodología](metodologia.md) | ODD: los siete pasos, la matriz de consecuencias y la revisión del cambio exacto |
| [Orquestación](orquestacion.md) | Qué modelo cumple cada función, con su respaldo y su costo medido. Probada con Claude, ChatGPT y DeepSeek trabajando en equipo |
| [Visión](vision.md) · [Conceptos](conceptos.md) | Para qué existe y la forma de trabajo |
| [Requisitos no funcionales](requisitos-no-funcionales.md) | Lo medido en seguridad, velocidad, volumen de datos, crecimiento y modularidad, y sus límites conocidos |
| [Referencia técnica](referencia.md) | Principios, versiones fijas (sin avisos de actualizar), la configuración de Pi ajuste por ajuste y las teclas |

## De punta a punta

Lo que pasa desde que instalas hasta cada pedido, en un solo mapa.

```mermaid
flowchart TB
    subgraph primera ["La primera vez"]
        direction LR
        instalar["Instalar"] --> abrir["Abrir nzc"] --> config["Configuración<br/>cuentas, modelos y permisos"] --> carpeta["Elegir tu carpeta<br/>Proyectos"] --> recorrido["Recorrido<br/>por la pantalla"]
    end
    subgraph proyecto ["Tu proyecto, en la carpeta Proyectos"]
        direction LR
        tipo{"¿Un solo trabajo<br/>o varios productos?"}
        tipo -->|"Un solo trabajo"| mono["Monolítico<br/>una carpeta"]
        tipo -->|"Varios productos"| modu["Modular<br/>partes que comparten<br/>la memoria"]
        mono -->|"Si crece, un clic:<br/>pasa con todo lo que tiene"| modu
    end
    subgraph pedido ["Cada pedido"]
        direction TB
        chat["Tu pedido en el chat<br/>escrito o dictado"] --> punto[("Punto para<br/>volver atrás")]
        chat --> tamano{"¿Cuánto<br/>trabajo es?"}
        tamano -->|"Un pedido"| agente["Lo hace el modelo<br/>con quien conversas;<br/>sin cupo, entra otro"]
        tamano -->|"Un trabajo grande"| equipo["Propósito con su plan<br/>y ayudantes si los pides"]
        tamano -->|"Aparte"| paralela["Versión paralela<br/>otra pestaña, en su copia"]
        afuera["Tus skills y hooks<br/>y programas por MCP"] -.-> agente
        afuera -.-> equipo
        agente --> guardia{"¿Tiene<br/>vuelta atrás?"}
        equipo --> guardia
        paralela --> guardia
        guardia -->|"No"| preguntar["Te pregunta<br/>antes de hacerlo"]
        guardia -->|"Sí"| cambios["Ves los cambios<br/>en GIT y el visor"]
        preguntar --> cambios
        cambios --> decides["Guardas en GIT<br/>o unes en UNIR"]
        cambios -->|"Algo falló:<br/>la corriges"| aprende["Anota el error;<br/>si se repite, se vuelve<br/>skill o hook con tu clic"]
        aprende -.-> afuera
        cambios -.->|"Deshacer"| punto
        decides --> memoria[("Memoria<br/>del proyecto")]
        memoria -.->|"el siguiente pedido"| chat
    end
    primera --> proyecto --> pedido
```

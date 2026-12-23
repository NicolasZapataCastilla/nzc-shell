[← Volver al README](../README.md)

# Procesos en segundo plano

Lo que la IA deja corriendo aparte (la página o el sistema de un proyecto para revisarlo, un vigilante, una compilación larga) se ve y se controla desde la sección PROCESOS de MAIN.

* [Cómo se usa](#cómo-se-usa)
* [Detalle](#detalle)

## Cómo se usa

* **PROCESOS**, en MAIN (abajo a la izquierda), junta los procesos de todas las pestañas, por proyecto y parte, con su puerto. Aparece solo mientras algo corre, y la pestaña MAIN lleva ● mientras tanto.
* **Clic en uno:** abrirlo en Chrome, ver su salida o detenerlo.
* **Siguen vivos** aunque se cierre la pestaña que los lanzó, y se cortan al cerrar la última pestaña de nzc-shell.

## Detalle

### La herramienta segundo_plano

`extensions/segundo-plano.ts`, con el arranque en `lib/segundo-plano.ts` (que también usa la grabación de recetas de `extensions/pruebas.ts`): el agente inicia, ve, lista y detiene servidores, vigilantes y compilaciones largas. Corre con el mismo bash de Pi (`getShellConfig`), hasta 6 a la vez; sus comandos pasan por la guardia como los de bash, y la regla del límite de 120 s manda los servidores aquí. Avisa en pantalla cuando uno termina.

### Registro compartido

`lib/procesos.ts`: cada proceso se anota en `%USERPROFILE%\.organizacion-agentica\procesos\<número>.json` con su proyecto y parte (o la carpeta), la pestaña que lo lanzó y su puerto. El puerto sale de su salida si dice `localhost:3000`; si no, se le pregunta a Windows qué puerto escucha el proceso o alguno de sus hijos, en segundo plano y a lo sumo cada 15 s por proceso entre todas las pestañas. Un hijo cuenta solo si nació después que su padre: Windows deja en un proceso el número de su padre aunque este haya muerto, y ese número le puede tocar a un proceso nuevo, que sin esta regla se quedaría con el puerto de otro programa (el 135 de Windows). Un proceso que ya no existe no tiene puerto. El agente ve con `listar` los de todas las pestañas.

### Ciclo de vida

* Cada proceso corre en su propia consola oculta con la salida directa a su archivo, así sigue vivo aunque se cierre la pestaña que lo lanzó. El archivo se abre para escribir desde el principio y no para agregar: los programas de Git Bash (`echo`, `date`, un bucle de bash) no escriben nada en un archivo abierto para agregar (`abrirSalida` en `lib/procesos.ts`). Detener corta también sus hijos (`taskkill /T`); se marca "detenido" antes, para que no avise "terminó con código 1".
* La última pestaña que se cierra bien detiene todos. Si la ventana se cerró de golpe, los detiene un vigía sin ventana (`lib/vigia-procesos.mjs`), que vive solo mientras haya procesos. Al abrir nzc-shell se limpia lo que quedó de la vez anterior.
* Antes de detener un proceso de otra pestaña se comprueba su hora de inicio, porque Windows reutiliza los números. Si Windows no contesta a tiempo, no se corta a ciegas: el proceso sigue en la lista como corriendo, se avisa que no se pudo detener y el vigía lo intenta en su próxima vuelta.
* Sin pantalla (agentes delegados, `pi -p`) se detienen solo los suyos al salir.

### La sección PROCESOS

En MAIN, abajo a la izquierda, solo mientras algo corre: los procesos de todas las pestañas agrupados por proyecto o carpeta, con ● en la pestaña MAIN, y el tiempo de minuto en minuto ("<1 min", "12 min"). Clic en uno abre su puerto y desde hace cuánto corre, con ‹ Volver, Abrir en Chrome (si tiene puerto), Ver su salida (en el visor, con el comando y la carpeta) y Detenerlo, o Quitar de la lista si ya terminó. Si la ventana no se puede abrir, lo dice en pantalla y queda en `clics.log` de la carpeta de salidas.

Prueba: `test/procesos.test.mjs`.
